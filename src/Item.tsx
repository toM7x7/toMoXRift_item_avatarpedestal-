import {useCallback,useEffect,useMemo,useRef,useState} from 'react'
import {createPortal,useFrame,useThree} from '@react-three/fiber'
import {Html} from '@react-three/drei'
import {Interactable,useInstanceState,useItem,usePlacementState,useServerClock,useUsers,useViewpoint} from '@xrift/world-components'
import * as THREE from 'three'
import {createAbilityInput,type Ability,type AbilityInput} from './henshin/abilities'
import type {Wearer} from './henshin/reader'
import {Padlock,Pedestal,Step,TOP,useFurniture} from './furniture'
import {Stage,takeLook,type Owner} from './stage'
import type {BodySign} from './look'
import {keep,kept,unmounted} from './keep'
import * as W from './words'

export interface ItemProps{position?:[number,number,number];scale?:number}

/** Development only: the lab page looks inside (dev.tsx). */
type DevHook={stages?:Map<string,Stage>;put?:(up:Partial<Up>|null,worn?:string[])=>void;state?:()=>{up:Up;worn:Worn}}
const dev=()=>(globalThis as {__pedestalDev?:DevHook}).__pedestalDev

/**
 * Whose look is up. Only who, never the avatar: no file, no address. Every screen takes the look from that person's
 * avatar in its own scene (stage.ts).
 * open: everybody may take it (the owner decides; at first only the owner). sign: which body it was (look.ts).
 */
/** tok: made anew each time a look goes up. A look kept on this page answers only to the putting-up it was taken for,
 * so it can never show up on a stand in another room. */
interface Up{who:string|null;name:string;open:boolean;sign:BodySign|null;rev:number;tok?:string}
const keyOf=(u:Up)=>u.who?`${u.who}:${u.rev}:${u.tok??''}`:null
const token=()=>Math.random().toString(36).slice(2,10)+Date.now().toString(36)
const NOBODY:Up={who:null,name:'',open:false,sign:null,rev:0}
interface Worn{who:string[];rev:number}
const NONE:Worn={who:[],rev:0}
/** somebody who has left is let go after this long, by any screen that has been here a while */
const GONE_S=5,SETTLED_S=10
/** at most this many people wear one look at a time (each is a whole avatar to draw) */
const MOST=8
const LEAVE:Ability[]=[{id:'leave',label:W.LEAVE,keys:['KeyB'],xr:{hand:'left',button:4,name:'X'}}]

export function Item({position,scale=1}:ItemProps){
 const {id}=useItem()
 const preview=usePlacementState().mode==='preview'
 const users=useUsers(),clock=useServerClock(),{getViewpoint}=useViewpoint()
 const now=useRef(clock.now);now.current=clock.now
 const usersRef=useRef(users);usersRef.current=users
 const scene=useThree(s=>s.scene)
 const localId=users.localUser?.id??null
 const [up,setUp]=useInstanceState<Up>(`avatar-pedestal:${id}:up:v1`,NOBODY)
 const [worn,setWorn]=useInstanceState<Worn>(`avatar-pedestal:${id}:worn:v1`,NONE)
 const upRef=useRef(up);upRef.current=up
 const wornRef=useRef(worn);wornRef.current=worn
 const stage=useRef<Stage|null>(null)
 const top=useRef<THREE.Group>(null)
 const kit=useFurniture()
 const [ready,setReady]=useState(false)
 const [changed,setChanged]=useState(false)
 const [failed,setFailed]=useState(false)
 const [unreadable,setUnreadable]=useState(false)
 const since=useRef(-1)
 const [away,setAway]=useState(false)
 const awayRef=useRef(false)
 const gone=useRef(new Map<string,number>())

 const mine=!!localId&&up.who===localId
 const iWear=!!localId&&!preview&&worn.who.includes(localId)&&!!up.who&&(up.open||mine)

 useEffect(()=>{
  if(preview)return
  const s=new Stage(scene,()=>top.current)
  stage.current=s
  dev()?.stages?.set(id,s)
  return()=>{s.dispose();stage.current=null;keyRef.current=undefined;unmounted(id);dev()?.stages?.delete(id)}
 },[scene,preview,id])
 // another person's look, or the same person again: what was up comes down
 // (a look this page already holds for it is used again: it is never taken twice, the owner may have changed since)
 const keyRef=useRef<string|null|undefined>(undefined)
 const sync=useCallback((k:string|null)=>{
  const s=stage.current
  if(!s)return
  const look=kept(id,k)
  if(keyRef.current===k&&s.look===look)return
  keyRef.current=k
  if(s.look!==look){s.setLook(look);setReady(!!look)}
 },[id])

 const personOf=useCallback((userId:string):Owner|null=>{
  const u=usersRef.current,isLocal=userId===u.localUser?.id
  const mv=isLocal?u.getLocalMovement?.():u.getMovement(userId)
  if(!mv)return null
  const h=isLocal?u.getLocalAvatarHeight?.():u.getAvatarHeight?.(userId)
  return {userId,isLocal,feet:new THREE.Vector3(mv.position.x,mv.position.y,mv.position.z),eyeHeight:h?.eyeHeight??null}
 },[])

 const onStand=useCallback(()=>{
  const s=stage.current,me=usersRef.current.localUser
  if(!s||!me)return
  const cur=upRef.current
  if(cur.who===me.id){setUp({...NOBODY,rev:cur.rev+1});setWorn(w=>({who:[],rev:w.rev+1}));return}
  // the owner is not in the room: anybody may clear the stand (or it could never be used again)
  if(cur.who){if(awayRef.current){setUp({...NOBODY,rev:cur.rev+1});setWorn(w=>({who:[],rev:w.rev+1}))}return}
  const person=personOf(me.id)
  if(!person)return
  // taken here first: only a body that can be read goes up
  const r=takeLook(scene,person,null)
  if(!r.ok){console.warn('[avatar-pedestal] your avatar cannot be put up:',r.why);setFailed(true);return}
  setFailed(false)
  const next:Up={who:me.id,name:me.displayName??'',open:false,sign:r.look.sign,rev:cur.rev+1,tok:token()}
  keep(id,keyOf(next)!,r.look)
  sync(keyOf(next))
  // (the state comes back with the next commit; a frame may run before that)
  upRef.current=next
  setWorn(w=>w.who.length?{who:[],rev:w.rev+1}:w)
  setUp(next)
 },[personOf,scene,setUp,setWorn,sync])
 const onLock=useCallback(()=>{
  const cur=upRef.current
  if(!localId||cur.who!==localId)return
  // (the same rev: the look itself stays up)
  setUp({...cur,open:!cur.open})
  if(cur.open)setWorn(w=>({who:w.who.filter(x=>x===localId),rev:w.rev+1}))
 },[localId,setUp,setWorn])
 const leave=useCallback(()=>{if(localId)setWorn(w=>w.who.includes(localId)?{who:w.who.filter(x=>x!==localId),rev:w.rev+1}:w)},[localId,setWorn])
 const onStep=useCallback(()=>{
  const cur=upRef.current
  if(!localId)return
  if(wornRef.current.who.includes(localId)){leave();return}
  if(!stage.current?.look||!cur.who||!(cur.open||cur.who===localId))return
  setWorn(w=>w.who.includes(localId)||w.who.length>=MOST?w:{who:[...w.who,localId],rev:w.rev+1})
 },[leave,localId,setWorn])

 const leaveRef=useRef(leave);leaveRef.current=leave
 const input=useRef<AbilityInput|null>(null)
 useEffect(()=>{
  if(!iWear)return
  const inp=createAbilityInput(LEAVE,()=>leaveRef.current())
  input.current=inp
  return()=>{inp.dispose();input.current=null}
 },[iWear])

 useEffect(()=>{
  const d=dev()
  if(!d)return
  // what another screen would have written
  d.put=(next,who)=>{if(next)setUp(u=>({...u,...next,rev:u.rev+(next.who===undefined?0:1)}));if(who)setWorn(w=>({who,rev:w.rev+1}))}
  d.state=()=>({up:upRef.current,worn:wornRef.current})
 },[setUp,setWorn])

 const people=useMemo<Wearer[]>(()=>[],[])
 useFrame(state=>{
  const s=stage.current
  if(!s)return
  const t=now.current()/1000,cur=upRef.current
  if(since.current<0)since.current=t
  sync(keyOf(cur))
  /** has this person been away long enough to be let go? */
  const left=(userId:string,here:boolean)=>{
   if(here||t-since.current<SETTLED_S){gone.current.delete(userId);return false}
   const at=gone.current.get(userId)
   if(at===undefined){gone.current.set(userId,t);return false}
   return t-at>GONE_S
  }
  people.length=0
  if(!cur.who)awayRef.current=false
  if(cur.who){
   const owner=personOf(cur.who)
   // the look stays up when its owner leaves the room: the screens that have it go on showing it
   awayRef.current=left(cur.who,!!owner)
   if(owner){const took=s.seek(owner,cur.sign);if(took)keep(id,keyOf(cur)!,took)}
   for(const userId of wornRef.current.who){
    if(!cur.open&&userId!==cur.who)continue
    const p=personOf(userId)
    if(p)people.push({userId,isLocal:p.isLocal,feet:p.feet,eyeHeight:p.eyeHeight,firstPerson:p.isLocal&&getViewpoint()==='first-person',t})
    if(left(userId,!!p)){gone.current.delete(userId);setWorn(w=>w.who.includes(userId)?{who:w.who.filter(x=>x!==userId),rev:w.rev+1}:w)}
   }
  }
  s.update(t,people)
  input.current?.pollXR(state.gl.xr.isPresenting?state.gl.xr.getSession():null)
  if(!!s.look!==ready)setReady(!!s.look)
  if(awayRef.current!==away)setAway(awayRef.current)
  const other=!!cur.who&&!s.look&&s.why==='another avatar now'
  if(other!==changed)setChanged(other)
  const bad=!!localId&&s.worn.get(localId)?.status==='unreadable'
  if(bad!==unreadable)setUnreadable(bad)
  // the rings: the stand glows while a look is up, the step while this person may take it
  const k=1-Math.exp(-0.12),can=!!s.look&&(cur.open||cur.who===localId)
  kit.glow.emissiveIntensity+=((s.look?1.5:0.35)-kit.glow.emissiveIntensity)*k
  kit.stepGlow.emissiveIntensity+=((can?1.5:0.08)-kit.stepGlow.emissiveIntensity)*k
 })

 const stand=<group ref={top} position={[0,TOP,0]}/>
 if(preview)return <group position={position} scale={scale}><Pedestal kit={kit}/><Step kit={kit}/></group>
 const standText=!up.who?(failed?W.CANNOT_PUT:W.PUT):mine?W.TAKE_DOWN:away?(ready?W.awayShown(up.name):W.awayHidden(up.name)):changed?W.waiting(up.name):W.of(up.name)
 const may=ready&&(up.open||mine)
 const stepText=iWear?(unreadable?W.CANNOT_WEAR:W.UNWEAR):!up.who?W.EMPTY_STEP:changed?W.waiting(up.name):away&&!ready?W.AWAY_STEP:may?W.WEAR:W.LOCKED_STEP
 return(
  <group position={position} scale={scale}>
   {stand}
   <Interactable id={`${id}:stand`} onInteract={onStand} interactionText={standText} enabled={!!localId}><Pedestal kit={kit}/></Interactable>
   <Interactable id={`${id}:step`} onInteract={onStep} interactionText={stepText} enabled={!!localId}><Step kit={kit}/></Interactable>
   {mine&&<Interactable id={`${id}:lock`} onInteract={onLock} interactionText={up.open?W.DISALLOW:W.ALLOW}><Padlock kit={kit} open={up.open}/></Interactable>}
   {iWear&&<LeaveHint/>}
  </group>
 )
}

// The wearer's key strip, bottom right of their own screen (not in VR).
const hintCss=`.xrift-pedestal-hint,.xrift-pedestal-hint *{pointer-events:none!important}
.xrift-pedestal-hint .ph-bar{position:absolute;right:18px;bottom:18px;display:flex;align-items:center;gap:8px;padding:6px 10px;background:rgba(28,32,44,.62);border-radius:8px;font:600 11px/1.2 "Yu Gothic",system-ui,sans-serif;color:#f3f6f4;user-select:none;white-space:nowrap}
.xrift-pedestal-hint .ph-title{color:#ffd9a0}
.xrift-pedestal-hint kbd{font:700 10px system-ui,sans-serif;border:1px solid #c9d1e080;border-radius:3px;padding:1px 5px;color:#fff;margin-right:4px}
@media(max-width:720px){.xrift-pedestal-hint .ph-bar{right:10px;bottom:10px}}`
function LeaveHint(){
 const camera=useThree(state=>state.camera),xr=useThree(state=>state.gl.xr)
 if(xr.isPresenting)return null
 return createPortal(<Html position={[0,0,-1]} fullscreen calculatePosition={(_el,_camera,size)=>[size.width/2,size.height/2]} wrapperClass="xrift-pedestal-hint">
  <style>{hintCss}</style>
  <div className="ph-bar" data-testid="pedestal-hint" role="note"><span className="ph-title">{W.HINT_TITLE}</span><span><kbd>B</kbd>{W.LEAVE}</span></div>
 </Html>,camera)
}
