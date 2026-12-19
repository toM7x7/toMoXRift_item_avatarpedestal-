import {Vector3,type Scene} from 'three'
import {takeLook,type Stage} from '../stage'
import {CLOSED,open,tag,type Display} from '../meeting'
import type {Exhibit,Room} from '../exhibit'

type Fixture={who?:string;open?:boolean;sign?:number[]}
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
  up:{who:e.display?.owner??null,open:!!e.display&&open(e.display)&&e.meeting.confirmed},
  worn:{who:e.meeting.who},confirmed:e.meeting.confirmed,
 })
 hooks.put=(next,wearers)=>{
  if(next){
   const owner=next.who??e.display!.owner
   let sign=next.sign??(!next.who&&e.display?.source.sign)
   if(!sign){
    const pos=room.users.getMovement(owner)?.position
    const r=pos&&takeLook(scene,{userId:owner,isLocal:false,feet:new Vector3(pos.x,pos.y,pos.z),eyeHeight:null},null)
    sign=r?.ok?r.look.sign:[1,1,1,1]
    if(r?.ok)r.look.dispose()
   }
   const d:Display={owner,token:next.who?tag():e.display!.token,source:{kind:'scene',sign},round:next.open?tag():CLOSED}
   room.publish(d)
   e.bind(d)
   e.receive(owner,{kind:'offer',live:true,token:d.token,round:d.round},room.now())
  }
  if(wearers&&e.display){
   const {token,round}=e.display
   for(const who of new Set([...e.meeting.who,...wearers]))
    e.receive(who,{kind:'wear',token,round,joined:wearers.includes(who)?room.now():null},room.now())
  }
 }
 return ()=>{hooks.stages.delete(id);delete hooks.put;delete hooks.state}
}
