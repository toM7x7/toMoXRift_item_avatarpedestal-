// Copy into the world's src/. The world owns the asset base URL.
import {useMemo} from 'react'
import {Item,useXRift,type ItemProps} from '@xrift/world-components'

type Props=Omit<ItemProps,'itemId'>&{mode:'display'|'try'}&(
 |{vrm:string;revision:string;exhibitorId?:never}
 |{exhibitorId:string;exhibitorName?:string;vrm?:never;revision?:never}
 |{access:'open'|'closed';exhibitorId?:never;vrm?:never;revision?:never}
)
export function MuseumPedestal(props:Props){
 const {placementId,mode,vrm,revision,exhibitorId,position,rotation,scale}=props
 const access='access' in props?props.access:undefined
 const exhibitorName='exhibitorName' in props?props.exhibitorName:undefined
 const {baseUrl}=useXRift()
 const id='museum:'+placementId
 const config=useMemo(()=>{
  if(!/^[a-zA-Z0-9_-]{1,80}$/.test(placementId))throw Error('Invalid museum placementId')
  if(vrm){
   if(!/^[^:/\\?#]+(\/[^:/\\?#]+)*\.vrm$/i.test(vrm)||vrm.split('/').includes('..')||!revision)throw Error('Invalid museum asset')
   return {id,mode,revision,load:async(signal:AbortSignal)=>{
    const res=await fetch(baseUrl+vrm,{signal,credentials:'omit',redirect:'error'})
    if(!res.ok||Number(res.headers.get('content-length'))>30*1024*1024)throw Error('World asset unavailable')
    return res.arrayBuffer()
   }}
  }
  if(!exhibitorId&&!access)throw Error('Missing exhibitorId or access')
  return {id,mode,exhibitorId,exhibitorName,access}
 },[baseUrl,id,mode,placementId,vrm,revision,exhibitorId,exhibitorName,access])
 return <group key={JSON.stringify([id,mode,vrm,revision,exhibitorId,exhibitorName,access,baseUrl])} userData={{avatarMuseum:config}}>
  <Item position={position} rotation={rotation} scale={scale} placementId={id} itemId="42cc83f2-5194-4e50-986c-94fe97a12117"/>
 </group>
}
