// Dev only: an avatar the way the platform keeps one (three-vrm, read from its public code 2026-12-17).
// The .vrm is read from this machine through the dev server; it is never copied into public/ or dist/.
import {useEffect,useMemo,useRef} from 'react'
import {useFrame} from '@react-three/fiber'
import {VRMLoaderPlugin,VRMUtils,type VRM,type VRMHumanBoneName} from '@pixiv/three-vrm'
import * as THREE from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'

/** stands in for the platform's VRMLookAtQuaternionProxy: it cannot be built again without its VRM, so cloning the tree breaks on it */
class LookAtProxy extends THREE.Object3D{constructor(lookAt:object){super();if(!lookAt)throw new Error('the look-at proxy was cloned')}}

export interface Person{id:string;file:string;at:THREE.Vector3;yaw:number;motion:'idle'|'walk'|'wave'|'sit'|'crouch'|'none';eye:number;vrm:VRM|null;blink:number}
export const makePerson=(id:string,file:string,at:[number,number,number],yaw:number):Person=>({id,file,at:new THREE.Vector3(...at),yaw,motion:'idle',eye:1.4,vrm:null,blink:0})

export const bone=(p:Person,n:VRMHumanBoneName)=>p.vrm?.humanoid.getRawBoneNode(n)??null
const set=(vrm:VRM,n:VRMHumanBoneName,x=0,y=0,z=0)=>{const k=vrm.meta.metaVersion==='0'?-1:1;vrm.humanoid.getNormalizedBoneNode(n)?.rotation.set(k*x,y,k*z)}

export function HostAvatar({p,local,file,now}:{p:Person;local:boolean;file:string;now:()=>number}){
 const holder=useRef<THREE.Group>(null)
 const st=useMemo(()=>({hips:0}),[])
 useEffect(()=>{
  let live=true,vrm:VRM|null=null
  const loader=new GLTFLoader()
  loader.register(x=>new VRMLoaderPlugin(x))
  loader.loadAsync('/@fs/'+file).then(g=>{
   const v=g.userData.vrm as VRM
   if(!live){VRMUtils.deepDispose(v.scene);return}
   vrm=v
   v.scene.rotation.set(0,v.meta.metaVersion==='0'?0:Math.PI,0)
   v.scene.traverse(o=>{if((o as THREE.Mesh).isMesh){o.castShadow=true;o.receiveShadow=false}})
   if(local&&v.firstPerson){
    v.firstPerson.setup({firstPersonOnlyLayer:9,thirdPersonOnlyLayer:10})
    v.scene.traverse(o=>{
     const e=o as THREE.Mesh
     if(!e.isMesh)return
     if(e.name.includes('(erase)')){e.castShadow=false;return}
     if(!e.layers.isEnabled(10)||e.layers.isEnabled(0)||e.layers.isEnabled(9))return
     e.layers.enable(0)
     e.material=Array.isArray(e.material)?e.material.map(m=>m.clone()):e.material.clone()
     e.onBeforeRender=(_r,_s,camera)=>{const on=camera.layers.isEnabled(10);for(const m of Array.isArray(e.material)?e.material:[e.material]){m.colorWrite=on;m.depthWrite=on}}
    })
   }
   if(v.lookAt){const proxy=new LookAtProxy(v.lookAt);proxy.name='lookAtQuaternionProxy';v.scene.add(proxy)}
   holder.current?.add(v.scene)
   v.scene.updateWorldMatrix(true,true)
   st.hips=v.humanoid.getNormalizedBoneNode('hips')!.position.y
   p.eye=v.humanoid.getRawBoneNode('head')!.getWorldPosition(new THREE.Vector3()).y-p.at.y+0.07
   p.vrm=v
  })
  return()=>{live=false;if(vrm){vrm.scene.removeFromParent();VRMUtils.deepDispose(vrm.scene);if(p.vrm===vrm)p.vrm=null}}
 },[file,local,p,st])
 useFrame((_,dt)=>{
  const g=holder.current,v=p.vrm
  if(!g)return
  g.position.copy(p.at);g.rotation.y=p.yaw
  if(!v)return
  const t=now()
  for(const n of ['hips','spine','chest','neck','head','leftUpperArm','rightUpperArm','leftLowerArm','rightLowerArm','leftHand','rightHand','leftUpperLeg','rightUpperLeg','leftLowerLeg','rightLowerLeg','leftFoot','rightFoot','leftIndexProximal','leftMiddleProximal'] as VRMHumanBoneName[])set(v,n)
  const hips=v.humanoid.getNormalizedBoneNode('hips')!
  hips.position.y=st.hips
  if(p.motion!=='none'){set(v,'leftUpperArm',0,0,-1.25);set(v,'rightUpperArm',0,0,1.25)}
  if(p.motion==='walk'){
   const a=Math.sin(t*6)
   set(v,'leftUpperLeg',0.5*a);set(v,'rightUpperLeg',-0.5*a);set(v,'leftLowerLeg',-Math.max(0,-Math.cos(t*6))*0.8);set(v,'rightLowerLeg',-Math.max(0,Math.cos(t*6))*0.8)
   set(v,'leftUpperArm',-0.5*a,0,-1.25);set(v,'rightUpperArm',0.5*a,0,1.25)
  }else if(p.motion==='wave'){set(v,'rightUpperArm',0,0,-0.6);set(v,'rightLowerArm',0,0,-0.9+0.3*Math.sin(t*5));set(v,'head',0,0.3,0.1);set(v,'spine',0,0.2,0);set(v,'leftMiddleProximal',0,0,-1.2);set(v,'leftIndexProximal',0,0,-1.2)}
  else if(p.motion==='sit'||p.motion==='crouch'){
   const k=p.motion==='sit'?1.5:1.0,len=st.hips
   set(v,'leftUpperLeg',k);set(v,'rightUpperLeg',k);set(v,'leftLowerLeg',-k*(p.motion==='sit'?1:2));set(v,'rightLowerLeg',-k*(p.motion==='sit'?1:2))
   if(p.motion==='crouch'){set(v,'leftFoot',k);set(v,'rightFoot',k)}
   hips.position.y=len*(p.motion==='sit'?0.52:0.58)
  }
  v.expressionManager?.setValue('blink',p.blink)
  v.update(Math.min(dt,0.05))
 })
 return(
  <group ref={holder}>
   {!local&&<group ref={g=>{if(g)g.userData={id:'remote-player-'+p.id,onInteract(){}}}}/>}
  </group>
 )
}
