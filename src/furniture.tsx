import {useEffect,useMemo} from 'react'
import * as THREE from 'three'

/** The stand, the step in front of it and the padlock: shapes only (Item.tsx makes them clickable). */
export const TOP=0.2
export const STEP_Z=1.2
export const LOCK_AT:[number,number,number]=[0.5,0,0.62]

function turned(points:[number,number][],segments=72){return new THREE.LatheGeometry(points.map(([r,y])=>new THREE.Vector2(r,y)),segments)}

export function useFurniture(){
 const kit=useMemo(()=>{
  const stone=new THREE.MeshStandardMaterial({color:'#e9e4da',roughness:0.62})
  const deep=new THREE.MeshStandardMaterial({color:'#2b3550',roughness:0.45,metalness:0.1})
  const brass=new THREE.MeshStandardMaterial({color:'#c79a4b',roughness:0.32,metalness:0.75,emissive:'#3a2508',emissiveIntensity:0.5})
  const glow=new THREE.MeshStandardMaterial({color:'#1b2030',emissive:'#ffd9a0',emissiveIntensity:0.2,roughness:0.5})
  const stepGlow=glow.clone()
  const geo={
   // a foot, a waist and a lip, so it reads as a pedestal and not as a disc
   base:turned([[0,0],[0.64,0],[0.65,0.012],[0.65,0.045],[0.635,0.058],[0.6,0.066],[0.585,0.08],[0.58,0.135],[0.59,0.148],[0.618,0.156],[0.625,0.168],[0.625,0.188],[0.615,0.199],[0.52,0.2]]),
   top:new THREE.CircleGeometry(0.5,64),
   ring:new THREE.RingGeometry(0.5,0.522,72),
   band:turned([[0.583,0.098],[0.592,0.101],[0.592,0.117],[0.583,0.12]]),
   step:turned([[0,0],[0.36,0],[0.37,0.01],[0.37,0.036],[0.355,0.05],[0.29,0.051]]),
   stepTop:new THREE.CircleGeometry(0.27,48),
   stepRing:new THREE.RingGeometry(0.27,0.292,60),
   foot:new THREE.ShapeGeometry(foot(),14),
   lock:new THREE.ExtrudeGeometry(lockBody(),{depth:0.05,bevelEnabled:true,bevelSize:0.007,bevelThickness:0.007,bevelSegments:3,curveSegments:16}),
   hole:new THREE.ShapeGeometry(keyhole(),16),
   shackle:shackle(),
  }
  return {stone,deep,brass,glow,stepGlow,geo}
 },[])
 useEffect(()=>()=>{for(const x of [kit.stone,kit.deep,kit.brass,kit.glow,kit.stepGlow])x.dispose();for(const g of Object.values(kit.geo))g.dispose()},[kit])
 return kit
}
export type Furniture=ReturnType<typeof useFurniture>

/** the print of a bare sole (one foot, 0.2 long) */
function foot(){
 const s=new THREE.Shape()
 s.moveTo(0,-0.1)
 s.bezierCurveTo(0.034,-0.1,0.034,-0.05,0.026,-0.02)
 s.bezierCurveTo(0.02,0.01,0.046,0.03,0.042,0.066)
 s.bezierCurveTo(0.038,0.105,-0.03,0.11,-0.036,0.066)
 s.bezierCurveTo(-0.042,0.03,-0.03,0.0,-0.03,-0.03)
 s.bezierCurveTo(-0.032,-0.07,-0.026,-0.1,0,-0.1)
 return s
}
function lockBody(){
 const s=new THREE.Shape(),w=0.06,h=0.1,r=0.018
 s.moveTo(-w+r,0);s.lineTo(w-r,0);s.quadraticCurveTo(w,0,w,r);s.lineTo(w,h-r);s.quadraticCurveTo(w,h,w-r,h)
 s.lineTo(-w+r,h);s.quadraticCurveTo(-w,h,-w,h-r);s.lineTo(-w,r);s.quadraticCurveTo(-w,0,-w+r,0)
 return s
}
function keyhole(){
 const s=new THREE.Shape()
 s.absarc(0,0.06,0.013,-Math.PI*0.3,Math.PI*1.3,false)
 s.lineTo(-0.011,0.026);s.lineTo(0.011,0.026)
 return s
}
function shackle(){
 const p:THREE.Vector3[]=[new THREE.Vector3(-0.036,0,0),new THREE.Vector3(-0.036,0.045,0)]
 for(let i=0;i<=10;i++){const a=Math.PI-i/10*Math.PI;p.push(new THREE.Vector3(0.036*Math.cos(a),0.05+0.036*Math.sin(a),0))}
 p.push(new THREE.Vector3(0.036,0.045,0),new THREE.Vector3(0.036,0.004,0))
 return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p),40,0.0095,12)
}

const FLAT:[number,number,number]=[-Math.PI/2,0,0]
export function Pedestal({kit}:{kit:Furniture}){
 return(
  <group>
   <mesh geometry={kit.geo.base} material={kit.stone} castShadow receiveShadow/>
   <mesh geometry={kit.geo.band} material={kit.brass}/>
   <mesh geometry={kit.geo.top} material={kit.deep} position={[0,TOP-0.002,0]} rotation={FLAT} receiveShadow/>
   <mesh geometry={kit.geo.ring} material={kit.glow} position={[0,TOP+0.001,0]} rotation={FLAT}/>
  </group>
 )
}
export function Step({kit}:{kit:Furniture}){
 return(
  <group position={[0,0,STEP_Z]}>
   <mesh geometry={kit.geo.step} material={kit.stone} castShadow receiveShadow/>
   <mesh geometry={kit.geo.stepTop} material={kit.deep} position={[0,0.05,0]} rotation={FLAT} receiveShadow/>
   <mesh geometry={kit.geo.stepRing} material={kit.stepGlow} position={[0,0.052,0]} rotation={FLAT}/>
   {/* two soles facing the stand: stand here, looking at it */}
   <mesh geometry={kit.geo.foot} material={kit.brass} position={[0.07,0.053,0]} rotation={FLAT}/>
   <mesh geometry={kit.geo.foot} material={kit.brass} position={[-0.07,0.053,0]} rotation={FLAT} scale={[-1,1,1]}/>
  </group>
 )
}
export function Padlock({kit,open}:{kit:Furniture;open:boolean}){
 return(
  <group position={LOCK_AT} rotation={[0,0.3,0]} scale={1.5}>
   <mesh geometry={kit.geo.lock} material={kit.brass} position={[0,0.007,-0.025]} castShadow/>
   <mesh geometry={kit.geo.hole} material={kit.deep} position={[0,0.007,0.0335]}/>
   {/* open: lifted, and turned on its left leg */}
   <group position={[-0.036,open?0.145:0.1,0]} rotation={[0,open?-2.2:0,0]}>
    <mesh geometry={kit.geo.shackle} material={kit.stone} position={[0.036,0,0]} castShadow/>
   </group>
  </group>
 )
}
