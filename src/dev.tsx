import {Canvas,useFrame,useThree} from '@react-three/fiber'
import {Physics,RigidBody} from '@react-three/rapier'
import {ItemProvider,XRiftProvider,type ItemPlacer,type PlayerMovement,type UsersContextValue} from '@xrift/world-components'
import {DevEnvironment} from '@xrift/world-components/dev'
import {useEffect,useMemo,useState,useSyncExternalStore} from 'react'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {clone} from 'three/addons/utils/SkeletonUtils.js'
import mannequinUrl from '../dev-assets/mannequin.glb?url'
import {createRoot} from 'react-dom/client'
import * as THREE from 'three'
import {Item} from './Item'
import {MuseumPedestal} from '../world/MuseumPedestal'
import type {Stage} from './stage'
import {bone,HostAvatar,makePerson,type Person} from './dev/person'
import {joinRoom} from './dev/room'

// (no query)  walk round the empty stand in the official DevEnvironment
// ?lab        three avatars from this machine (?me= ?a= ?b= file names in the pose lab's vrm folder) and a fixed
//             camera, driven from window.__ped (scripts/capture.mjs)
// ?lab&preview  the placement preview
// ?lab&thumb    a wooden figure on the stand, for the marketplace picture (no real avatar in it)
// ?lab&room=name&as=user-me (or user-a, user-b) one local tab per user, see scripts/meeting.mjs
const params=new URLSearchParams(location.search)
const roomName=params.has('lab')?params.get('room'):null
const localId=roomName?params.get('as')??'user-me':'user-me'
const VRM='D:/personal_dev/XRift/lab/xrift-avatar-pose-control/vrm/'
const file=(k:string,d:string)=>VRM+(params.get(k)??d)
const ME:ItemPlacer={id:'user-me',displayName:'me',avatarUrl:null,isLocalUser:localId==='user-me'}
const hook={stages:new Map<string,Stage>()} as {stages:Map<string,Stage>;put?:(up:object|null,worn?:string[])=>void;state?:()=>{up:unknown;worn:unknown}}
;(globalThis as {__pedestalDev?:unknown}).__pedestalDev=hook

const people:Person[]=[
 makePerson('user-me',file('me','female004_20250310221401.vrm'),[1.3,0,1.4],Math.PI),
 makePerson('user-a',file('a','toMo001.vrm'),[-1.3,0,1.4],Math.PI),
 makePerson('user-b',file('b','yoshida.vrm'),[-2.2,0,0.6],Math.PI),
]
let here=people.slice(),listeners=new Set<()=>void>(),built=0
const changed=()=>{here=here.slice();for(const l of listeners)l()}
const of=(id:string)=>people.find(p=>p.id===id)!
if(!of(localId))throw new Error('Choose as=user-me, user-a or user-b')
const room=roomName?joinRoom(roomName,localId,ids=>{here=people.filter(p=>ids.has(p.id));changed()}):null
const subscribe=(l:()=>void)=>{listeners.add(l);return ()=>{listeners.delete(l)}}
const noSubscription=()=>()=>{}
const clock={frozen:false,ms:Date.now()}
const nowMs=()=>clock.frozen?clock.ms:Date.now()
const move=(p:Person):PlayerMovement=>({position:p.at,direction:{x:0,z:0},horizontalSpeed:0,verticalSpeed:0,rotation:{yaw:p.yaw,pitch:0},isGrounded:true,isJumping:false})
const cam={p:new THREE.Vector3(0,1.4,4.6),t:new THREE.Vector3(0,0.9,0),first:false,selfie:false}

function Scenery({solid=false}){
 const ground=<mesh position={[0,-0.1,0]} receiveShadow><boxGeometry args={[40,0.2,40]}/><meshStandardMaterial color="#8b93a0" roughness={0.95}/></mesh>
 return <>
  <color attach="background" args={['#c3ccd8']}/>
  <hemisphereLight args={['#f4f6ff','#8a8478',1.3]}/>
  <directionalLight position={[2.5,5,3.5]} intensity={2} castShadow shadow-mapSize-width={2048} shadow-mapSize-height={2048} shadow-camera-left={-4} shadow-camera-right={4} shadow-camera-top={4} shadow-camera-bottom={-3} shadow-camera-far={14} shadow-bias={-0.0004} shadow-normalBias={0.01}/>
  {solid?<RigidBody type="fixed" colliders="cuboid">{ground}</RigidBody>:ground}
 </>
}

const thumb=params.has('thumb'),groupShot=thumb&&params.has('group')
function Figure(){
 const [o,set]=useState<THREE.Object3D|null>(null)
 useEffect(()=>{new GLTFLoader().loadAsync(mannequinUrl).then(g=>{g.scene.name='thumb-figure';set(g.scene)})},[])
 const guests=useMemo(()=>o&&groupShot?['user-a','user-b'].map((id,i)=>{
  const avatar=clone(o)
  avatar.name='wooden-guest'
  const yaw=i===0?0.53:-0.53
  of(id).at.set(i===0?-1.08:1.08,0,0.23)
  return <group key={id} position={of(id).at} rotation={[0,yaw,0]}>
   <group userData={{id:'remote-player-'+id,onInteract(){}}}/>
   <primitive object={avatar}/>
  </group>
 }):null,[o])
 return o?<><primitive object={o} position={[0,0,-7]}/>{guests}</>:null
}
if(thumb)of('user-me').at.set(0,0,-7)

/** A small, dark studio illuminated from both sides. Only the wooden mannequin is loaded here. */
function Studio(){
 return <>
  <color attach="background" args={['#102432']}/>
  <hemisphereLight args={['#e8f6ff','#ad8258',1.15]}/>
  <directionalLight position={[3,4,3]} color="#ffedcf" intensity={2.25} castShadow shadow-mapSize-width={2048} shadow-mapSize-height={2048} shadow-bias={-0.0003} shadow-normalBias={0.008}/>
  <directionalLight position={[-3,2,-2]} color="#99e9ff" intensity={3.2}/>
  <pointLight position={[0,1.6,-1.25]} color="#46cfed" intensity={4} distance={5}/>
  <mesh position={[0,-0.05,0]} receiveShadow><boxGeometry args={[30,0.1,30]}/><meshStandardMaterial color="#254254" roughness={0.7}/></mesh>
  <mesh position={[0,3,-3]}><planeGeometry args={[30,6]}/><meshStandardMaterial color="#183548"/></mesh>
  {[-3.1,-3, -1.01,-0.95,0.95,1.01,3,3.1].map(i=><mesh key={i} position={[i,3,-2.95]}>
   <boxGeometry args={[0.015,6,0.04]}/><meshStandardMaterial color="#bb9259" metalness={0.35}/>
  </mesh>)}
 </>
}

function Driver(){
 const scene=useThree(s=>s.scene),gl=useThree(s=>s.gl)
 useFrame(s=>{
  const c=s.camera as THREE.PerspectiveCamera
  c.layers.enable(0)
  if(cam.first&&!cam.selfie){c.layers.enable(9);c.layers.disable(10)}else{c.layers.enable(10);c.layers.disable(9)}
  if(cam.first&&!cam.selfie){
   const me=of(localId),h=bone(me,'head')
   if(h){h.updateWorldMatrix(true,false);h.getWorldPosition(c.position);c.position.y=me.at.y+me.eye;c.position.x-=Math.sin(me.yaw)*0.06;c.position.z-=Math.cos(me.yaw)*0.06}
   c.lookAt(cam.t)
  }else{c.position.copy(cam.p);c.lookAt(cam.t)}
  c.updateMatrixWorld()
  s.gl.render(s.scene,c)
 },1)
 useMemo(()=>{
  const api={
   hook,people,scene,gl,THREE,clone,stage:()=>[...hook.stages.values()][0]??null,
   localId,members:()=>here.map(p=>p.id),disconnect:()=>room?.close(),
   ready:()=>(thumb?!!scene.getObjectByName('thumb-figure'):here.every(p=>p.vrm))&&hook.stages.size>0,
   view(p:number[],t:number[],first=false,selfie=false){cam.p.fromArray(p);cam.t.fromArray(t);cam.first=first;cam.selfie=selfie},
   person(id:string,o:{at?:number[];yaw?:number;motion?:Person['motion'];blink?:number;file?:string}){const p=of(id);if(o.at)p.at.fromArray(o.at);if(o.yaw!==undefined)p.yaw=o.yaw;if(o.motion)p.motion=o.motion;if(o.blink!==undefined)p.blink=o.blink;if(o.file){p.file=VRM+o.file;p.vrm=null;changed()}},
   rebuild(){built++;changed()},
   leave(id:string){here=here.filter(p=>p.id!==id);changed()},
   come(id:string){here=[...here,of(id)];changed()},
   time(t:number){clock.frozen=true;clock.ms=t*1000},run(){clock.frozen=false},
   click(end:string){let done=false;scene.traverse(o=>{const d=o.userData as {id?:string;onInteract?:(id:string)=>void;enabled?:boolean};if(!done&&d.id?.endsWith(end)&&d.onInteract&&d.enabled!==false){d.onInteract(d.id);done=true}});return done},
   text(end:string){let x:string|null=null;scene.traverse(o=>{const d=o.userData as {id?:string;interactionText?:string};if(x===null&&d.id?.endsWith(end))x=d.interactionText??''});return x},
   /** avatar skeletons that a search of the scene finds between renders */
   bodies(){const s=new Set<unknown>();scene.traverse(o=>{const m=o as THREE.SkinnedMesh;if(m.isSkinnedMesh)s.add(m.skeleton)});return s.size},
   bone(id:string,n:string){return bone(of(id),n as never)?.getWorldPosition(new THREE.Vector3()).toArray()??null},
   /** the same bone of the body drawn over a wearer, in the world */
   wornBone(id:string,n:string){const w=api.stage()?.worn.get(id);const b=w?.puppet.rig.bones[n];return b?new THREE.Vector3().setFromMatrixPosition(b.matrixWorld).toArray():null},
   shownBone(n:string){const b=api.stage()?.shown?.rig.bones[n];return b?new THREE.Vector3().setFromMatrixPosition(b.matrixWorld).toArray():null},
   memory:()=>({...gl.info.memory}),
  }
  ;(window as unknown as {__ped:typeof api}).__ped=api
 },[scene,gl])
 return null
}
/** the item, built anew whenever the lab says so (as when the platform redraws it) */
function Rebuilt(){
 const n=useSyncExternalStore(subscribe,()=>built)
 const test=params.get('museum')
 if(test)return <MuseumPedestal key={n} placementId="lab" mode={params.has('display')?'display':'try'}
  {...(test==='fixed'?{vrm:'world-test.vrm',revision:'1'}:test==='open'?{access:'open' as const}:test==='closed'?{access:'closed' as const}:{exhibitorId:'user-me',exhibitorName:'Artist'})}/>
 return <ItemProvider key={n} id="ped-lab" placedBy={ME}><Item/></ItemProvider>
}
function Crowd(){
 const now=useSyncExternalStore(subscribe,()=>here)
 return <>{now.map(p=><HostAvatar key={p.id} p={p} file={p.file} local={p.id===localId} now={()=>nowMs()/1000}/>)}</>
}

function Lab(){
 const instanceState=useSyncExternalStore(room?.subscribe??noSubscription,()=>room?.snapshot())
 const roster=useSyncExternalStore(subscribe,()=>here)
 const users=useMemo<UsersContextValue>(()=>({
  localUser:{id:localId,displayName:room?localId:'わたし',avatarUrl:null,isGuest:false},
  remoteUsers:roster.filter(p=>p.id!==localId).map(p=>({id:p.id,displayName:p.id,avatarUrl:null,isGuest:false})),
  getMovement:(id:string)=>{const p=here.find(x=>x.id===id);return p&&id!==localId?move(p):undefined},
  getLocalMovement:()=>move(of(localId)),
  getAvatarHeight:(id:string)=>({height:of(id).eye+0.12,eyeHeight:of(id).eye}),
  getLocalAvatarHeight:()=>({height:of(localId).eye+0.12,eyeHeight:of(localId).eye}),
 }),[roster])
 const view=()=>cam.first?'first-person' as const:'third-person' as const
 const viewpoint=useMemo(()=>({get viewpoint(){return view()},getViewpoint:view}),[])
 const serverClock=useMemo(()=>({now:nowMs,uncertainty:10,synced:true,trustworthy:true,timeJumpCount:0,lastTimeJumpMs:0}),[])
 return(
  <XRiftProvider baseUrl="/" usersImplementation={users} serverClockImplementation={serverClock} viewpointImplementation={viewpoint}
   itemLoaderImplementation={{load:async()=>({Item,sceneUrl:'/'})}}
   worldStorageImplementation={(window as Window & {__pedStorage?:import('@xrift/world-components').WorldStorageContextValue}).__pedStorage}
   sharedFileImplementation={(window as Window & {__pedFiles?:import('@xrift/world-components').SharedFileContextValue}).__pedFiles}
   instanceStateImplementation={instanceState} instanceEventImplementation={room?.eventImplementation}
   placementMode={params.has('preview')?'preview':'placed'}>
   <div style={{width:'100vw',height:'100vh'}}>
    <Canvas shadows camera={{fov:40,near:0.03,far:100}} gl={{preserveDrawingBuffer:true}}>
     <Physics><Driver/>{thumb?<><Studio/><Figure/></>:<><Scenery/>{!params.has('preview')&&<Crowd/>}</>}<Rebuilt/></Physics>
    </Canvas>
   </div>
  </XRiftProvider>
 )
}
function Walk(){
 return(
  <XRiftProvider baseUrl="/"><div style={{width:'100vw',height:'100vh'}}>
   <DevEnvironment spawnPosition={[0,0.9,4]}><Scenery solid/><ItemProvider id="ped-dev" placedBy={ME}><Item/></ItemProvider></DevEnvironment>
  </div></XRiftProvider>
 )
}
const host=window as unknown as {__root?:ReturnType<typeof createRoot>}
host.__root??=createRoot(document.getElementById('root')!)
host.__root.render(params.has('lab')?<Lab/>:<Walk/>)
