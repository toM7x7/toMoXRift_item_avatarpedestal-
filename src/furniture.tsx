import {useEffect,useLayoutEffect,useMemo,useRef} from 'react'
import * as THREE from 'three'
import {LIMIT} from './meeting'

export const TOP=0.2

function turned(points:[number,number][],segments=72){return new THREE.LatheGeometry(points.map(([r,y])=>new THREE.Vector2(r,y)),segments)}

export function useFurniture(){
 const kit=useMemo(()=>{
  const stone=new THREE.MeshStandardMaterial({color:'#e9e4da',roughness:0.62})
  const deep=new THREE.MeshStandardMaterial({color:'#192841',roughness:0.45,metalness:0.1})
  const brass=new THREE.MeshStandardMaterial({color:'#dfb46a',roughness:0.32,metalness:0.52,emissive:'#744412',emissiveIntensity:0.5})
  const glow=new THREE.MeshStandardMaterial({color:'#1b2030',emissive:'#ffd9a0',emissiveIntensity:0.2,roughness:0.5})
  const geo={
   // a foot, a waist and a lip, so it reads as a pedestal and not as a disc
   base:turned([[0,0],[0.64,0],[0.65,0.012],[0.65,0.045],[0.635,0.058],[0.6,0.066],[0.585,0.08],[0.58,0.135],[0.59,0.148],[0.618,0.156],[0.625,0.168],[0.625,0.188],[0.615,0.199],[0.52,0.2]]),
   top:new THREE.CircleGeometry(0.5,64),
   ring:new THREE.RingGeometry(0.5,0.522,72),
   band:turned([[0.583,0.078],[0.592,0.083],[0.592,0.135],[0.583,0.14]]),
   trim:turned([[0.618,0.156],[0.627,0.16],[0.627,0.174],[0.618,0.18]]),
  }
  return {stone,deep,brass,glow,geo}
 },[])
 useEffect(()=>()=>{for(const x of [kit.stone,kit.deep,kit.brass,kit.glow])x.dispose();for(const g of Object.values(kit.geo))g.dispose()},[kit])
 return kit
}
export type Furniture=ReturnType<typeof useFurniture>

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
