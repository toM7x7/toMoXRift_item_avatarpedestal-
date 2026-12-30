import {useEffect,useLayoutEffect,useMemo,useRef,useState} from 'react'
import {createPortal,useFrame,useThree} from '@react-three/fiber'
import {Html} from '@react-three/drei'
import {Interactable,useInstanceEvent,useInstanceState,useItem,usePlacementState,useServerClock,useUsers,useViewpoint} from '@xrift/world-components'
import type {Group} from 'three'
import {useConfirm,useFileInput,useSharedFile,useWorldStorage} from '@xrift/world-components'
import {Museum,museumConfig} from './museum'
import {createAbilityInput,type Ability,type AbilityInput} from './henshin/abilities'
import {Pedestal,TOP,useFurniture,type Furniture} from './furniture'
import type {Stage} from './stage'
import {Exhibit,type Room} from './exhibit'
import {isDisplay,type Display,type Signal} from './meeting'
import {connectLab} from './dev/control'
import * as W from './words'

export interface ItemProps{position?:[number,number,number];scale?:number}
const LEAVE:Ability[]=[{id:'leave',label:W.LEAVE,keys:['KeyB'],xr:{hand:'left',button:4,name:'X'}}]
const empty={hit:null as Stage['hit'],manage:false,height:0,wearing:false,unreadable:false,away:false,failed:false,changed:false,notice:'',busy:false,remoteError:false,label:'',tryOn:false}

export function Item({position,scale=1}:ItemProps){
 const {id}=useItem()
 const preview=usePlacementState().mode==='preview'
 const kit=useFurniture()
 return <group position={position} scale={scale}>
  {preview?<Pedestal kit={kit}/>:<Placed key={id} id={id} kit={kit}/>}
 </group>
}

function Placed({id,kit}:{id:string;kit:Furniture}){
 const users=useUsers(),clock=useServerClock(),{getViewpoint}=useViewpoint()
 const me=users.localUser?.id
 const scene=useThree(s=>s.scene)
 const top=useRef<Group>(null)
 const ref=useRef<Exhibit|null>(null)
 const permanent=id.startsWith('museum:')
 const museum=useRef<Museum|null>(null)
 const {player,shared}=useWorldStorage()
 const announce=useInstanceEvent<{changed:true}>(`avatar-pedestal:${id}:refresh`,({senderId})=>museum.current?.changed(senderId))
 const [state,publish]=useInstanceState<Display|null>(`avatar-pedestal:${id}:display:v3`,null)
 const display=isDisplay(state)?state:null
 const emit=useInstanceEvent<Signal>(`avatar-pedestal:${id}:events:v3`,({payload,senderId,timestamp})=>{
  if(!permanent||museum.current?.tryOn)ref.current?.receive(senderId,payload,timestamp)
 })
 useInstanceEvent('user-left',({userId})=>ref.current?.departed(userId))
 const files={...useConfirm(),...useFileInput(),...useSharedFile()}
 const room=useMemo<Room>(()=>({users,now:clock.now,emit,publish,files}),[])
 Object.assign(room.files,files)
 Object.assign(room,{users,now:clock.now,emit,publish})
 const [view,setView]=useState(empty)
 useLayoutEffect(()=>{
  const e=new Exhibit(scene,id,()=>top.current,room)
  ref.current=e
  const disconnect=import.meta.env.DEV?connectLab(scene,id,e,room):undefined
  return ()=>{disconnect?.();e.dispose();ref.current=null}
 },[scene,id,room,me])
 useLayoutEffect(()=>{if(!permanent)ref.current?.bind(display)},[display,scene,id,me,permanent])
 useEffect(()=>{
  if(!permanent||!ref.current)return
  const config=museumConfig(top.current,id)
  if(!config)return
  const m=museum.current=new Museum(ref.current,room,config,player,shared,()=>announce({changed:true}))
  void m.refresh()
  const timer=config.exhibitorId||config.access==='open'?setInterval(()=>void m.refresh(),90000+Math.random()*30000):undefined
  return ()=>{clearInterval(timer);m.dispose();museum.current=null}
 },[scene,id,room,me,permanent])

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
  const puppet=s.shown
  const height=puppet?Math.max(0.28,(puppet.info.hipHeight+puppet.info.restHeadLocal.y+0.23*puppet.info.legLength)*puppet.look.size):0
  const wearing=!!s.look&&m.joined!==null&&m.confirmed
  const unreadable=!!me&&s.worn.get(me)?.status==='unreadable'
  const changed=!s.look&&(m.unavailable||s.why==='another avatar now')
  const {busy,remoteError}=e.files
  const notice=museum.current?.notice??e.files.notice,label=museum.current?.label??'',tryOn=!!museum.current?.tryOn
  const manage=!!museum.current?.mine
  if(view.hit!==s.hit||view.manage!==manage||view.height!==height||view.away!==e.away||view.wearing!==wearing||view.unreadable!==unreadable||
     view.notice!==notice||view.busy!==busy||view.remoteError!==remoteError||
     view.changed!==changed||view.failed!==e.failed||view.label!==label||view.tryOn!==tryOn)
   setView({hit:s.hit,manage,height,away:e.away,wearing,unreadable,changed,failed:e.failed,notice,busy,remoteError,label,tryOn})
  const k=1-Math.exp(-8*dt)
  kit.glow.emissiveIntensity+=((height?1.45:0.32)-kit.glow.emissiveIntensity)*k
 })
 const mine=!!me&&display?.owner===me
 const name=users.remoteUsers.find(u=>u.id===display?.owner)?.displayName??''
 useLayoutEffect(()=>{
  kit.glow.emissive.set(view.wearing?'#b1dcff':view.height?'#54eed4':'#ffd295')
 },[kit,view.height,view.wearing])
 const standText=permanent?(view.label||'展示設定を確認中'):!display?(view.busy?view.notice:view.failed?W.CANNOT_PUT:W.PUT):
  mine?(display?.source.kind==='file'?'展示と試着を終了し、共有ファイルの削除を試みる':W.TAKE_DOWN):
  view.remoteError&&!view.away?'VRMを取得できません。押して再試行':
  view.away?(view.height?W.AWAY_SHOWN:W.AWAY_HIDDEN):view.changed?W.CHANGED:!view.height?W.WAITING:W.of(name)
 const action=view.wearing?(view.unreadable?W.CANNOT_WEAR:W.UNWEAR):W.WEAR
 const toggle=()=>ref.current?.toggle()
 return <>
  <group ref={top} position={[0,TOP,0]}/>
  <Interactable id={`${id}:stand`} onInteract={()=>permanent?museum.current?.click():ref.current?.stand()} interactionText={standText} enabled={!!me&&(!view.height||!permanent||view.manage||!view.tryOn)}>
   <Pedestal kit={kit}/>
  </Interactable>
  {!permanent&&!display&&!view.busy&&<Interactable id={`${id}:file`} onInteract={()=>ref.current?.choose()} interactionText="VRMを選んで展示（公開前に確認）" enabled={!!me}>
   <group position={[0,TOP+0.012,0.34]} rotation={[-Math.PI/2,0,0]}>
    <mesh material={kit.brass} rotation={[Math.PI/2,0,0]}><cylinderGeometry args={[0.113,0.113,0.024,48]}/></mesh>
    <mesh material={kit.deep} position={[0,-0.012,0.015]}><boxGeometry args={[0.13,0.078,0.007]}/></mesh>
    <mesh material={kit.deep} position={[-0.032,0.035,0.015]}><boxGeometry args={[0.066,0.024,0.007]}/></mesh>
    <mesh material={kit.brass} position={[0,-0.012,0.02]}><boxGeometry args={[0.056,0.012,0.006]}/></mesh>
    <mesh material={kit.brass} position={[0,-0.012,0.02]}><boxGeometry args={[0.012,0.056,0.006]}/></mesh>
   </group>
  </Interactable>}
  {view.hit&&(!permanent||view.tryOn)&&<group position={[view.hit.center[0],TOP+view.hit.center[1],view.hit.center[2]]}>
   <Interactable id={`${id}:figure`} onInteract={toggle} interactionText={action} enabled={!!me}>
    <mesh scale={view.hit.size}>
     <boxGeometry args={[1,1,1]}/>
     <meshBasicMaterial transparent opacity={0} depthWrite={false} colorWrite={false}/>
    </mesh>
   </Interactable>
  </group>}
  {(view.wearing||view.notice)&&<LeaveHint notice={view.wearing?'':view.notice}/>}
 </>
}

const hintCss=`.xrift-pedestal-hint,.xrift-pedestal-hint *{pointer-events:none!important}
.xrift-pedestal-hint .ph-bar{position:absolute;right:18px;bottom:18px;display:flex;align-items:center;gap:8px;padding:6px 10px;background:rgba(28,32,44,.75);border-radius:8px;font:600 12px/1.3 "Yu Gothic",system-ui,sans-serif;color:#f3f6f4;user-select:none;white-space:nowrap}
.xrift-pedestal-hint .ph-title{color:#ffd9a0}
.xrift-pedestal-hint kbd{font:700 11px system-ui,sans-serif;border:1px solid #c9d1e080;border-radius:3px;padding:1px 5px;color:#fff;margin-right:4px}
.xrift-pedestal-hint .touch{display:none}
@media(pointer:coarse){.xrift-pedestal-hint .touch{display:inline}.xrift-pedestal-hint kbd{display:none}}`
function LeaveHint({notice}:{notice:string}){
 const camera=useThree(state=>state.camera),xr=useThree(state=>state.gl.xr)
 if(xr.isPresenting)return null
 return createPortal(<Html position={[0,0,-1]} fullscreen calculatePosition={(_el,_camera,size)=>[size.width/2,size.height/2]} wrapperClass="xrift-pedestal-hint">
  <style>{hintCss}</style>
  {notice?<div className="ph-bar" role="status" style={{whiteSpace:'normal',maxWidth:'min(360px,85vw)',lineHeight:1.6}}>{notice}</div>:
   <div className="ph-bar" data-testid="pedestal-hint" role="note"><span className="ph-title">{W.HINT_TITLE}</span><span><kbd>B</kbd><span className="touch">展示をタップして</span>{W.LEAVE}</span></div>}
 </Html>,camera)
}
