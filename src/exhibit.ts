import {Vector3,type Scene,type Object3D} from 'three'
import type {UsersContextValue} from '@xrift/world-components'
import {clearLook,keep,kept,unmounted} from './keep'
import type {Look} from './look'
import {SharedExhibit,type FileTools} from './sharedExhibit'
import type {Wearer} from './henshin/reader'
import {Stage,takeLook} from './stage'
import {claimOutfit,releaseOutfit,keyOf,Meeting,tag,type Display,type Message,type Signal} from './meeting'

// If the host remounts the item, only the same scene's exact cached look carries its permissions.
const sessions=new WeakMap<Look,Meeting>()
const SETTLE_MS=10000,ABSENT_MS=5000
export type Room={users:UsersContextValue;now:()=>number;emit:(s:Signal)=>void;publish:(d:Display|null)=>void;files:FileTools}
export class Exhibit {
 readonly stage:Stage
 readonly files:SharedExhibit
 display:Display|null=null
 meeting=new Meeting()
 private since:number
 private absent=new Map<string,number>()
 private nextQuery=0
 private nextReport=0
 private nextReply=0
 private replyAt=Infinity
 private presentIds=new Set<string>()
 private nextSweep=0
 private people:Wearer[]=[]
 private pool=new Map<string,Wearer>()
 away=false
 failed=false
 private museum=false
 private wearer=''
 private relinquish=()=>this.leave()
 private release(){
  if(!this.wearer)return
  releaseOutfit(this.scene,this.wearer,this.relinquish)
  this.stage.worn.get(this.wearer)?.dispose()
  this.stage.worn.delete(this.wearer)
  this.wearer=''
 }
 install(token:string,look:Look){
  this.release()
  this.museum=true
  this.stage.setLook(null)
  this.meeting=new Meeting()
  this.display={owner:'@museum',token,source:{kind:'scene',sign:look.sign}}
  this.meeting.begin(this.display,this.me)
  this.meeting.confirmed=true
  this.stage.setLook(look)
  this.nextQuery=this.nextSweep=0
 }

 constructor(private scene:Scene,private id:string,top:()=>Object3D|null,private room:Room){
  this.stage=new Stage(scene,top)
  this.files=new SharedExhibit(room.files)
  this.since=room.now()
 }
 private get me(){return this.room.users.localUser?.id??''}
 private send(data:Message){
  const d=this.display
  if(d)this.room.emit({...data,token:d.token})
 }

 bind(d:Display|null,ownAction=false){
  const old=this.display
  if((old&&keyOf(old))!==(d&&keyOf(d))){
   this.release()
   this.files.reset()
   if(old?.source.kind==='file'&&old.owner===this.me)this.files.clearOwned(this.stage.look)
  }
  this.display=d
  if(!d){
   this.stage.setLook(null)
   if(old)clearLook(this.scene,this.id)
   else kept(this.scene,this.id,null)
   this.meeting=new Meeting()
   this.away=false
   this.absent.clear()
   this.pool.clear()
   return
  }
  const key=keyOf(d)
  if(!old||keyOf(old)!==key){
   this.stage.setLook(null)
   const look=kept(this.scene,this.id,key)
   this.stage.setLook(look)
   this.meeting=(look&&sessions.get(look))||new Meeting()
   if(look)sessions.set(look,this.meeting)
   this.absent.clear()
   this.pool.clear()
   this.away=false
  }
  this.meeting.begin(d,this.me,ownAction)
  if(this.meeting.joined!==null){
   this.wearer=this.me
   claimOutfit(this.scene,this.me,this.relinquish)
  }
  this.nextQuery=0
  this.nextReply=0
  this.replyAt=Infinity
  this.nextReport=0
  this.nextSweep=0
 }
 private commit(d:Display|null){
  this.bind(d,true)
  this.room.publish(d)
  this.report()
 }
 choose(){
  if(this.display||!this.me)return
  this.files.choose(this.me,(next,look)=>{
   keep(this.scene,this.id,keyOf(next),look)
   this.commit(next)
  })
 }
 stand(){
  const d=this.display
  if(!this.me)return
  if(d){
   if(d.owner===this.me||(this.away&&!this.present(d.owner)))this.commit(null)
   else if(this.files.remoteError){this.files.remoteError=false;this.nextQuery=0}
   return
  }
  if(this.files.busy)return
  const person=this.person(this.me)
  if(!person)return
  const r=takeLook(this.scene,person,null)
  this.failed=!r.ok
  if(!r.ok){console.warn('[avatar-pedestal] cannot display this avatar',r.why);return}
  const next:Display={owner:this.me,source:{kind:'scene',sign:r.look.sign},token:tag()}
  keep(this.scene,this.id,keyOf(next),r.look)
  this.commit(next)
 }
 toggle(){
  if(!this.me||!this.stage.look||!this.display)return
  const now=this.room.now()
  if(this.meeting.toggle(now)){
   if(this.meeting.joined===null)this.release()
   else{
    this.wearer=this.me
    claimOutfit(this.scene,this.me,this.relinquish)
   }
   this.send({kind:'wear',joined:this.meeting.joined})
   this.nextReport=now+12000+Math.random()*3000
  }
 }
 leave(){if(this.meeting.joined!==null)this.toggle()}

 private report(){
  const d=this.display,m=this.meeting
  if(!d)return
  if(m.confirmed&&d.owner===this.me&&this.stage.look){
   if(d.source.kind==='file')this.send({kind:'offer',fileId:d.source.fileId,live:true})
   else this.send({kind:'offer',live:this.stage.look.sourcePresent(this.scene)})
  }
  if(m.joined!==null)this.send({kind:'wear',joined:m.joined})
 }
 receive(sender:string,signal:Signal,stamp:number){
  if(this.museum&&signal?.kind==='offer')return
  const now=this.room.now(),m=this.meeting
  if(!this.display||!this.me||!this.present(sender))return
  const action=m.receive(sender,signal,stamp,now)
  if(action==='respond'){
   // Respond promptly for the display. Coalesce bursts of viewer queries into one
   // staggered wearer report, including queries arriving during the cooldown.
   if(this.me===this.display.owner&&now>=this.nextReply){
    this.nextReply=now+250
    this.report()
   }else if((this.me===this.display.owner||m.joined!==null)&&this.replyAt===Infinity){
    this.replyAt=Math.max(now,this.nextReply)+Math.random()*650
   }
  }
 }
 departed(id:string){this.meeting.left(id);this.pool.delete(id);this.presentIds.delete(id)}
 private present(id:string){
  if(id===this.me||this.presentIds.has(id))return true
  if(!this.room.users.remoteUsers.some(u=>u.id===id))return false
  this.presentIds.add(id)
  return true
 }
 private person(id:string){
  const u=this.room.users,local=id===this.me
  const mv=local?u.getLocalMovement():u.getMovement(id)
  if(!mv)return null
  const height=local?u.getLocalAvatarHeight?.():u.getAvatarHeight?.(id)
  let p=this.pool.get(id)
  if(!p){
   p={userId:id,isLocal:local,feet:new Vector3(),eyeHeight:null,firstPerson:false,t:0}
   this.pool.set(id,p)
  }
  p.feet.set(mv.position.x,mv.position.y,mv.position.z)
  p.eyeHeight=height?.eyeHeight??null
  return p
 }
 private gone(id:string,now:number){
  if(id===this.me||this.presentIds.has(id)||now-this.since<SETTLE_MS){this.absent.delete(id);return false}
  if(!this.absent.has(id))this.absent.set(id,now)
  return now-this.absent.get(id)!>=ABSENT_MS
 }
 private sweep(d:Display,now:number){
  const m=this.meeting,s=this.stage
  this.presentIds.clear()
  for(const u of this.room.users.remoteUsers)this.presentIds.add(u.id)
  this.away=!this.museum&&this.gone(d.owner,now)
  m.expire(now)
  for(const id of m.who)if(this.gone(id,now))this.departed(id)
  for(const id of this.pool.keys())if(id!==d.owner&&!m.has(id))this.pool.delete(id)
  for(const id of this.absent.keys())if(id!==d.owner&&!m.has(id))this.absent.delete(id)
  // A fresh viewer asks the owner to vouch for the current display, and wearers to announce themselves.
  if(now>=this.nextQuery){
   if(!this.nextQuery||(!this.away&&this.me!==d.owner&&(!m.confirmed||(!s.look&&!m.unavailable&&!this.files.remoteError))))
    this.send({kind:'query'})
   this.nextQuery=now+(m.confirmed?3500:2000)
  }
  if(now>=this.replyAt){
   this.report()
   this.replyAt=Infinity
   this.nextReply=now+750
   this.nextReport=now+12000+Math.random()*3000
  }else if(now>=this.nextReport){
   if(m.joined!==null)this.send({kind:'wear',joined:m.joined})
   this.nextReport=now+12000+Math.random()*3000
  }
 }
 frame(firstPerson:boolean){
  const d=this.display,m=this.meeting,s=this.stage,now=this.room.now()
  if(!d)return
  if(now>=this.nextSweep){this.sweep(d,now);this.nextSweep=now+250}
  // Do not copy a later outfit on the strength of a body signature alone.
  if(!s.look&&m.confirmed&&now<m.liveUntil&&this.present(d.owner)){
   if(d.source.kind==='file'){
    void this.files.resolve(d.source,d.token,look=>{
     s.setLook(look)
     keep(this.scene,this.id,keyOf(d),look)
     sessions.set(look,m)
    })
   }else{
    const person=this.person(d.owner)
    const look=person&&s.seek(person,d.source.sign)
    if(look){keep(this.scene,this.id,keyOf(d),look);sessions.set(look,m)}
   }
  }
  this.people.length=0
  if(s.look&&m.confirmed)for(const id of m.who){
   const p=this.person(id)
   if(!p)continue
   p.firstPerson=p.isLocal&&firstPerson
   p.thirdPerson=p.isLocal&&!firstPerson
   p.t=now/1000
   this.people.push(p)
  }
  s.update(now/1000,this.people)
 }
 dispose(){this.leave();this.release();this.files.reset();this.stage.dispose();if(!this.museum)unmounted(this.scene,this.id)}
}
