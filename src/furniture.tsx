import {useEffect,useLayoutEffect,useMemo,useRef} from 'react'
import * as THREE from 'three'
import {LIMIT} from './meeting'

/** The stand, the step in front of it and the padlock: shapes only (Item.tsx makes them clickable). */
export const TOP=0.2
export const STEP_Z=1.2
export const LOCK_AT:[number,number,number]=[0.5,0,0.62]

function turned(points:[number,number][],segments=72){return new THREE.LatheGeometry(points.map(([r,y])=>new THREE.Vector2(r,y)),segments)}

export function useFurniture(){
 const kit=useMemo(()=>{
  const stone=new THREE.MeshStandardMaterial({color:'#e9e4da',roughness:0.62})
  const deep=new THREE.MeshStandardMaterial({color:'#192841',roughness:0.45,metalness:0.1})
  const brass=new THREE.MeshStandardMaterial({color:'#dfb46a',roughness:0.32,metalness:0.52,emissive:'#744412',emissiveIntensity:0.5})
  const glow=new THREE.MeshStandardMaterial({color:'#1b2030',emissive:'#ffd9a0',emissiveIntensity:0.2,roughness:0.5})
  const stepGlow=glow.clone()
  const geo={
   // a foot, a waist and a lip, so it reads as a pedestal and not as a disc
   base:turned([[0,0],[0.64,0],[0.65,0.012],[0.65,0.045],[0.635,0.058],[0.6,0.066],[0.585,0.08],[0.58,0.135],[0.59,0.148],[0.618,0.156],[0.625,0.168],[0.625,0.188],[0.615,0.199],[0.52,0.2]]),
   top:new THREE.CircleGeometry(0.5,64),
   ring:new THREE.RingGeometry(0.5,0.522,72),
   band:turned([[0.583,0.078],[0.592,0.083],[0.592,0.135],[0.583,0.14]]),
   trim:turned([[0.618,0.156],[0.627,0.16],[0.627,0.174],[0.618,0.18]]),
   stepTrim:turned([[0.361,0.008],[0.372,0.011],[0.372,0.023],[0.365,0.028]]),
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
// One draw call for the eight inset lights. They follow the occupancy of this display.
function Places({count}:{count:number}){
 const lights=useRef<THREE.InstancedMesh>(null)
 useLayoutEffect(()=>{
  const m=lights.current!,matrix=new THREE.Matrix4(),color=new THREE.Color()
  for(let i=0;i<LIMIT;i++){
   const a=(i-(LIMIT-1)/2)*0.115
   matrix.makeRotationY(a).setPosition(0.57*Math.sin(a),TOP,0.57*Math.cos(a))
   m.setMatrixAt(i,matrix)
   m.setColorAt(i,color.set(i<count?'#55ffe3':'#49546c'))
  }
  m.instanceMatrix.needsUpdate=true
  if(m.instanceColor)m.instanceColor.needsUpdate=true
  m.computeBoundingSphere()
 },[count])
 return <instancedMesh ref={lights} args={[undefined,undefined,LIMIT]}>
  <cylinderGeometry args={[0.017,0.019,0.006,12]}/>
  <meshBasicMaterial toneMapped={false}/>
 </instancedMesh>
}
export function Pedestal({kit,count=0}:{kit:Furniture;count?:number}){
 return(
  <group>
   <mesh geometry={kit.geo.base} material={kit.stone} castShadow receiveShadow/>
   <mesh geometry={kit.geo.band} material={kit.deep}/>
   <mesh geometry={kit.geo.trim} material={kit.brass}/>
   <Places count={count}/>
   <mesh geometry={kit.geo.top} material={kit.deep} position={[0,TOP-0.002,0]} rotation={FLAT} receiveShadow/>
   <mesh geometry={kit.geo.ring} material={kit.glow} position={[0,TOP+0.001,0]} rotation={FLAT}/>
  </group>
 )
}
export function Step({kit}:{kit:Furniture}){
 return(
  <group position={[0,0,STEP_Z]}>
   <mesh geometry={kit.geo.step} material={kit.stone} castShadow receiveShadow/>
   <mesh geometry={kit.geo.stepTrim} material={kit.brass}/>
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
  <group position={LOCK_AT} rotation={[0,0.3,0]} scale={1.7}>
   <mesh position={[0,0.075,0]}>
    <boxGeometry args={[0.16,0.16,0.085]}/>
    <meshBasicMaterial visible={false}/>
   </mesh>
   <mesh geometry={kit.geo.lock} material={kit.brass} position={[0,0.007,-0.025]} castShadow/>
   <mesh geometry={kit.geo.hole} material={kit.deep} position={[0,0.007,0.0335]}/>
   {/* open: lifted, and turned on its left leg */}
   <group position={[-0.036,open?0.145:0.1,0]} rotation={[0,open?-2.2:0,0]}>
    <mesh geometry={kit.geo.shackle} material={kit.stone} position={[0.036,0,0]} castShadow/>
   </group>
  </group>
 )
}
