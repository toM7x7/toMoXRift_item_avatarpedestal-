import {useEffect,useLayoutEffect,useMemo,useRef,useState} from 'react'
import {createPortal,useFrame,useThree} from '@react-three/fiber'
import {Html} from '@react-three/drei'
import {Interactable,useInstanceEvent,useInstanceState,useItem,usePlacementState,useServerClock,useUsers,useViewpoint} from '@xrift/world-components'
import type {Group} from 'three'
import {createAbilityInput,type Ability,type AbilityInput} from './henshin/abilities'
import {Padlock,Pedestal,Step,TOP,useFurniture,type Furniture} from './furniture'
import {Exhibit,type Room} from './exhibit'
import {isDisplay,LIMIT,open,type Display,type Signal} from './meeting'
import {connectLab} from './dev/control'
import * as W from './words'

export interface ItemProps{position?:[number,number,number];scale?:number}
const LEAVE:Ability[]=[{id:'leave',label:W.LEAVE,keys:['KeyB'],xr:{hand:'left',button:4,name:'X'}}]
const empty={height:0,wearing:false,unreadable:false,allowed:false,away:false,failed:false,changed:false,owner:false,count:0}

export function Item({position,scale=1}:ItemProps){
 const {id}=useItem()
 const preview=usePlacementState().mode==='preview'
 const kit=useFurniture()
 return <group position={position} scale={scale}>
  {preview?<><Pedestal kit={kit}/><Step kit={kit}/></>:<Placed key={id} id={id} kit={kit}/>}
 </group>
}

function Placed({id,kit}:{id:string;kit:Furniture}){
 const users=useUsers(),clock=useServerClock(),{getViewpoint}=useViewpoint()
 const me=users.localUser?.id
 const scene=useThree(s=>s.scene)
 const top=useRef<Group>(null)
 const ref=useRef<Exhibit|null>(null)
 const [state,publish]=useInstanceState<Display|null>(`avatar-pedestal:${id}:display:v2`,null)
 const display=isDisplay(state)?state:null
 const emit=useInstanceEvent<Signal>(`avatar-pedestal:${id}:events:v2`,({payload,senderId,timestamp})=>{
  ref.current?.receive(senderId,payload,timestamp)
 })
 useInstanceEvent('user-left',({userId})=>ref.current?.departed(userId))
 const room=useMemo<Room>(()=>({users,now:clock.now,emit,publish}),[])
 Object.assign(room,{users,now:clock.now,emit,publish})
 const [view,setView]=useState(empty)
 useLayoutEffect(()=>{
  const e=new Exhibit(scene,id,()=>top.current,room)
  ref.current=e
  const disconnect=import.meta.env.DEV?connectLab(scene,id,e,room):undefined
  return ()=>{disconnect?.();e.dispose();ref.current=null}
 },[scene,id,room,me])
 useLayoutEffect(()=>{ref.current?.bind(display)},[display,scene,id,me])

 const input=useRef<AbilityInput|null>(null)
 useEffect(()=>{
  if(!view.wearing)return
  const handle=createAbilityInput(LEAVE,()=>ref.current?.leave())
  input.current=handle
  return ()=>{handle.dispose();input.current=null}
 },[view.wearing])

 useFrame(({gl},dt)=>{
  const e=ref.current
  if(!e)return
  input.current?.pollXR(gl.xr.isPresenting?gl.xr.getSession():null)
  e.frame(getViewpoint()==='first-person')
  const s=e.stage,m=e.meeting
  const height=s.look?Math.max(0.28,Math.min(4,s.look.eye*1.12)):0
  const wearing=!!s.look&&m.joined!==null&&m.allowed
  const unreadable=!!me&&s.worn.get(me)?.status==='unreadable'
  const changed=!s.look&&(m.unavailable||s.why==='another avatar now')
  const allowed=!!s.look&&m.allowed,count=m.who.length
  if(view.height!==height||view.away!==e.away||view.wearing!==wearing||view.unreadable!==unreadable||
     view.changed!==changed||view.allowed!==allowed||view.failed!==e.failed||view.owner!==m.localOwner||view.count!==count)
   setView({height,away:e.away,wearing,unreadable,changed,allowed,failed:e.failed,owner:m.localOwner,count})
  const k=1-Math.exp(-8*dt)
  kit.glow.emissiveIntensity+=((height?1.45:0.32)-kit.glow.emissiveIntensity)*k
  kit.stepGlow.emissiveIntensity+=((wearing?2.2:allowed&&count<LIMIT?1.4:0.08)-kit.stepGlow.emissiveIntensity)*k
 })
 const mine=!!me&&display?.owner===me
 const name=users.remoteUsers.find(u=>u.id===display?.owner)?.displayName??''
 const unlocked=!!display&&open(display)
 useLayoutEffect(()=>{
  kit.glow.emissive.set(unlocked&&view.allowed?'#54eed4':'#ffd295')
  kit.stepGlow.emissive.set(view.wearing?'#b1dcff':unlocked?'#54eed4':'#ffd295')
 },[kit,unlocked,view.allowed,view.wearing])
 const standText=!display?(view.failed?W.CANNOT_PUT:W.PUT):mine?W.TAKE_DOWN:
  view.away?(view.height?W.AWAY_SHOWN:W.AWAY_HIDDEN):view.changed?W.CHANGED:W.of(name)
 const action=view.wearing?(view.unreadable?W.CANNOT_WEAR:W.UNWEAR):!display?W.EMPTY_STEP:
  !view.height?(view.away?W.AWAY_STEP:view.changed?W.CHANGED:W.WAITING):
  !view.allowed?W.LOCKED_STEP:view.count>=LIMIT?W.FULL:W.WEAR
 const toggle=()=>ref.current?.toggle()
 return <>
  <group ref={top} position={[0,TOP,0]}/>
  <Interactable id={`${id}:stand`} onInteract={()=>ref.current?.stand()} interactionText={standText} enabled={!!me}>
   <Pedestal kit={kit} count={view.count}/>
  </Interactable>
  <Interactable id={`${id}:step`} onInteract={toggle} interactionText={action} enabled={!!me}><Step kit={kit}/></Interactable>
  {/* The actual puppet exists only at render time. A cheap permanent hit volume covers the head and torso. */}
  {view.height>0&&<Interactable id={`${id}:figure`} onInteract={toggle} interactionText={action} enabled={!!me}>
   <mesh position={[0,TOP+view.height*0.54,0]} scale={[Math.min(0.48,view.height*0.22),view.height*0.95,Math.min(0.32,view.height*0.16)]}>
    <cylinderGeometry args={[0.95,1,1,12]}/>
    <meshBasicMaterial visible={false}/>
   </mesh>
  </Interactable>}
  {mine&&view.owner&&<Interactable id={`${id}:lock`} onInteract={()=>ref.current?.lock()} interactionText={unlocked?W.DISALLOW:W.ALLOW}>
   <Padlock kit={kit} open={unlocked}/>
  </Interactable>}
  {view.wearing&&<LeaveHint/>}
 </>
}

const hintCss=`.xrift-pedestal-hint,.xrift-pedestal-hint *{pointer-events:none!important}
.xrift-pedestal-hint .ph-bar{position:absolute;right:18px;bottom:18px;display:flex;align-items:center;gap:8px;padding:6px 10px;background:rgba(28,32,44,.75);border-radius:8px;font:600 12px/1.3 "Yu Gothic",system-ui,sans-serif;color:#f3f6f4;user-select:none;white-space:nowrap}
.xrift-pedestal-hint .ph-title{color:#ffd9a0}
.xrift-pedestal-hint kbd{font:700 11px system-ui,sans-serif;border:1px solid #c9d1e080;border-radius:3px;padding:1px 5px;color:#fff;margin-right:4px}
.xrift-pedestal-hint .touch{display:none}
@media(pointer:coarse){.xrift-pedestal-hint .touch{display:inline}.xrift-pedestal-hint kbd{display:none}}`
function LeaveHint(){
 const camera=useThree(state=>state.camera),xr=useThree(state=>state.gl.xr)
 if(xr.isPresenting)return null
 return createPortal(<Html position={[0,0,-1]} fullscreen calculatePosition={(_el,_camera,size)=>[size.width/2,size.height/2]} wrapperClass="xrift-pedestal-hint">
  <style>{hintCss}</style>
  <div className="ph-bar" data-testid="pedestal-hint" role="note"><span className="ph-title">{W.HINT_TITLE}</span><span><kbd>B</kbd><span className="touch">展示をタップして</span>{W.LEAVE}</span></div>
 </Html>,camera)
}
