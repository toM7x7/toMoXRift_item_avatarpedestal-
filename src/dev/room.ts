import type {InstanceEventContextValue,InstanceStateContextValue} from '@xrift/world-components'

// Lab only. One tab per user. Peers exchange the item state and events in memory.
// Each tab loads its own fixtures. No avatar, URL, skeleton or mesh travels here.
type Packet =
 | {kind:'join'|'leave'}
 | {kind:'welcome';to:string;states:Map<string,unknown>}
 | {kind:'state';key:string;value:unknown}
 | {kind:'event';name:string;payload:unknown;timestamp:number}

export function joinRoom(name:string,localId:string,roster:(ids:Set<string>)=>void){
 const channel=new BroadcastChannel('pedestal-lab:'+name)
 const members=new Set([localId])
 const listeners=new Set<()=>void>()
 const events=new Map<string,Set<(data:unknown)=>void>>()
 let closed=false
 const send=(message:Packet)=>{if(!closed)channel.postMessage({...message,senderId:localId})}
 const deliver=(name:string,data:unknown)=>{for(const cb of events.get(name)??[])cb(data)}
 const eventImplementation:InstanceEventContextValue={
  subscribe(name,cb){
   let group=events.get(name)
   if(!group)events.set(name,group=new Set())
   group.add(cb)
   return ()=>{group.delete(cb)}
  },
  // BroadcastChannel excludes the sender, as does useInstanceEvent on XRift.
  emit(name,payload){send({kind:'event',name,payload,timestamp:Date.now()})},
 }
 let state:InstanceStateContextValue={
  states:new Map(),
  sendState(key,value){
   update(new Map(state.states).set(key,value))
   send({kind:'state',key,value})
  },
 }
 function update(states:Map<string,unknown>){
  // A new Map and provider value are needed for the SDK's store to notify subscribers.
  state={states,sendState:state.sendState}
  for(const notify of listeners)notify()
 }
 channel.onmessage=({data:m}:MessageEvent<Packet&{senderId:string}>)=>{
  const userId=m.senderId
  if(closed||userId===localId)return
  switch(m.kind){
   case 'join':
    send({kind:'welcome',to:userId,states:state.states})
    if(!members.has(userId)){
     members.add(userId);roster(members)
     deliver('user-joined',{userId,isGuest:false})
    }
    break
   case 'welcome':{
    if(m.to!==localId)return
    if(!members.has(userId)){members.add(userId);roster(members)}
    // A live update can arrive before another participant's initial snapshot.
    const next=new Map(state.states)
    for(const [k,v] of m.states)if(!next.has(k))next.set(k,v)
    if(next.size!==state.states.size)update(next)
    break
   }
   case 'leave':
    if(members.delete(userId)){roster(members);deliver('user-left',{userId})}
    break
   case 'state':
    update(new Map(state.states).set(m.key,m.value))
    break
   case 'event':
    deliver(m.name,{payload:m.payload,senderId:userId,timestamp:m.timestamp})
    break
  }
 }
 function close(){
  if(closed)return
  send({kind:'leave'})
  closed=true
  channel.close()
  window.removeEventListener('pagehide',close)
 }
 window.addEventListener('pagehide',close)
 import.meta.hot?.dispose(close)
 roster(members)
 send({kind:'join'})
 return {
  eventImplementation,
  subscribe(listener:()=>void){listeners.add(listener);return ()=>{listeners.delete(listener)}},
  snapshot:()=>state,
  close,
 }
}
