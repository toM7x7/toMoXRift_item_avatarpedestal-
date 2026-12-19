import {Vector3,type Scene} from 'three'
import {takeLook,type Stage} from '../stage'
import {tag,type Display} from '../meeting'
import type {Exhibit,Room} from '../exhibit'

type Fixture={who:string;sign?:number[]}
interface Hooks{
 stages:Map<string,Stage>
 put?:(up:Fixture|null,wearers?:string[])=>void
 state?:()=>unknown
}

// Single-page lab fixtures. Production has no handle to the stage or to this simulator.
export function connectLab(scene:Scene,id:string,e:Exhibit,room:Room){
 const hooks=(globalThis as {__pedestalDev?:Hooks}).__pedestalDev
 if(!hooks)return
 hooks.stages.set(id,e.stage)
 hooks.state=()=>({
  up:{who:e.display?.owner??null},
  worn:{who:[...e.meeting.who]},confirmed:e.meeting.confirmed,
 })
 hooks.put=(next,wearers)=>{
  if(next){
   const owner=next.who
   let sign=next.sign
   if(!sign){
    const pos=room.users.getMovement(owner)?.position
    const r=pos&&takeLook(scene,{userId:owner,isLocal:false,feet:new Vector3(pos.x,pos.y,pos.z),eyeHeight:null},null)
    sign=r?.ok?r.look.sign:[1,1,1,1]
    if(r?.ok)r.look.dispose()
   }
   const d:Display={owner,token:tag(),source:{kind:'scene',sign}}
   room.publish(d)
   e.bind(d)
   e.receive(owner,{kind:'offer',live:true,token:d.token},room.now())
  }
  if(wearers&&e.display){
   const {token}=e.display
   for(const who of new Set([...e.meeting.who,...wearers]))
    e.receive(who,{kind:'wear',token,joined:wearers.includes(who)?room.now():null},room.now())
  }
 }
 return ()=>{hooks.stages.delete(id);delete hooks.put;delete hooks.state}
}
