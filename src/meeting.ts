import type {BodySign} from './look'

/** Only the scene provider is enabled. An official catalog ID must go through an entitled host resolver. */
export type ExhibitSource={kind:'scene';sign:BodySign}|{kind:'catalog';avatarId:string}
export type Display={owner:string;token:string;source:Extract<ExhibitSource,{kind:'scene'}>}
export const LIMIT=8
export const tag=()=>Math.random().toString(36).slice(2)+Date.now().toString(36)
export const keyOf=(d:Display)=>JSON.stringify([d.owner,d.token,d.source.sign])
const validTag=(v:unknown)=>typeof v==='string'&&/^[a-z0-9]{1,48}$/.test(v)

// Instance state is input, never evidence that an owner agreed to show their avatar.
export function isDisplay(value:unknown):value is Display{
 const d=value as Display|null
 if(!d||typeof d.owner!=='string'||!d.owner||d.owner.length>128||!validTag(d.token)||'round' in d)return false
 if(d.source?.kind!=='scene')return false
 const sign=d.source.sign
 return Array.isArray(sign)&&sign.length===4&&sign.every(Number.isFinite)&&Number.isSafeInteger(sign[3])&&sign[3]>0
}

export type Message=
 |{kind:'query'}
 |{kind:'offer';live:boolean}
 |{kind:'wear';joined:number|null}
export type Signal={token:string}&Message
interface Entry{joined:number;seen:number}
const order=(a:[string,Entry],b:[string,Entry])=>a[1].joined-b[1].joined||(a[0]<b[0]?-1:a[0]>b[0]?1:0)

/** No shared read/modify/write roster. Each participant speaks for themselves.
 * Only the exhibitor can confirm the original source. A new display invalidates old messages. */
export class Meeting{
 private entries=new Map<string,Entry>()
 private last=new Map<string,number>()
 confirmed=false
 liveUntil=0
 unavailable=false
 who:string[]=[]
 private localId=''
 private owner=''
 private token=''
 private lastOffer=-Infinity

 begin(d:Display,me:string,ownAction=false){
  if(this.token===d.token&&this.owner===d.owner&&this.localId===me)return
  this.token=d.token
  this.localId=me
  this.owner=d.owner
  this.entries.clear()
  this.last.clear()
  this.lastOffer=-Infinity
  this.confirmed=ownAction&&me===d.owner
  this.liveUntil=0
  this.unavailable=false
  this.rank()
 }
 get joined(){return this.entries.get(this.localId)?.joined??null}
 private rank(){
  const ranked=[...this.entries].sort(order)
  this.who=ranked.slice(0,LIMIT).map(([id])=>id)
  // No queue. An overflow participant must click again to join when a place opens.
  for(let i=LIMIT;i<ranked.length;i++)this.entries.delete(ranked[i][0])
 }
 toggle(now:number){
  if(this.joined!==null)this.entries.delete(this.localId)
  else if(this.confirmed&&this.entries.size<LIMIT)this.entries.set(this.localId,{joined:now,seen:now})
  else return false
  this.rank()
  return true
 }
 receive(sender:string,signal:Signal,stamp:number,now:number){
  if(!signal||!sender||sender===this.localId||!this.token||signal.token!==this.token||!Number.isFinite(stamp))return
  if(signal.kind==='query')return 'respond'
  if(signal.kind==='offer'){
   if(sender!==this.owner||typeof signal.live!=='boolean'||stamp<this.lastOffer)return
   this.lastOffer=stamp
   this.confirmed=true
   this.liveUntil=signal.live?Math.min(stamp,now)+4000:0
   this.unavailable=!signal.live
   return
  }
  if(signal.kind!=='wear')return
  if(stamp<(this.last.get(sender)??-Infinity))return
  const joined=signal.joined
  if(joined!==null&&(!Number.isFinite(joined)||joined<0))return
  this.last.set(sender,stamp)
  if(joined===null)this.entries.delete(sender)
  else this.entries.set(sender,{joined,seen:now})
  this.rank()
 }
 left(user:string){
  if(user===this.owner)this.liveUntil=0
  if(this.entries.delete(user))this.rank()
  this.last.delete(user)
 }
 expire(now:number){
  for(const [user,entry] of this.entries)if(user!==this.localId&&now-entry.seen>45000)this.left(user)
 }
}
