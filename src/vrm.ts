import {LoadingManager,Scene,Vector3,type Mesh,type SkinnedMesh,type Texture} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import type {SharedFileInfo} from '@xrift/world-components'
import {takeLook} from './stage'
import type {BodySign} from './look'
import {validId} from './meeting'

export const LIMIT=30*1024*1024
export const EXT='.vrm'
export const SHARED_EXT='.glb'
export const SOURCE='avatar-pedestal'
const CDN='https://assets.xrift.net/'
function check(ok:unknown):asserts ok{if(!ok)throw new Error('Unsupported shared avatar')}

// Only a self-contained GLB with a VRM humanoid. Reject external resources before invoking the loader.
export function inspect(bytes:ArrayBuffer){
 const data=new DataView(bytes)
 const word=(offset:number)=>data.getUint32(offset,true)
 check(bytes.byteLength<=LIMIT&&word(0)===0x46546c67&&word(4)===2&&word(8)===bytes.byteLength)
 const end=20+word(12)
 check(word(16)===0x4e4f534a&&end+8<bytes.byteLength&&word(end+4)===0x004e4942&&end+8+word(end)===bytes.byteLength)
 const json=JSON.parse(new TextDecoder().decode(new Uint8Array(bytes,20,end-20)))
 const modern=json.extensions?.VRMC_vrm
 const vrm=modern??json.extensions?.VRM
 check(vrm?.humanoid?.humanBones&&json.buffers.length===1&&json.buffers[0].uri===undefined)
 check(json.nodes.length<=4096&&json.accessors.length<=8192&&(json.images??[]).length<=128)
 for(const img of json.images??[])check(img.uri===undefined&&Number.isInteger(img.bufferView)&&['image/png','image/jpeg'].includes(img.mimeType))
 let count=0
 for(const a of json.accessors){
  check(Number.isSafeInteger(a.count)&&a.count>0&&a.count<=3000000)
  count+=a.count
 }
 check(count<=12000000)
 const meta=vrm.meta
 const restricted=modern?meta?.allowRedistribution!==true||meta?.avatarPermission!=='everyone':
  meta?.licenseName==='Redistribution_Prohibited'||meta?.allowedUserName!=='Everyone'
 return {legacy:!modern,restricted}
}

function release(scene:Scene){
 const resources=new Set<{dispose():void}>()
 const images=new Set<ImageBitmap>()
 scene.traverse(obj=>{
  const mesh=obj as Mesh
  if(!mesh.isMesh)return
  resources.add(mesh.geometry)
  if((mesh as SkinnedMesh).skeleton)resources.add((mesh as SkinnedMesh).skeleton)
  for(const mat of [mesh.material].flat()){
   resources.add(mat)
   for(const value of Object.values(mat)){
    const t=value as Texture
    if(t?.isTexture){
     resources.add(t)
     if(typeof ImageBitmap!=='undefined'&&t.image instanceof ImageBitmap)images.add(t.image)
    }
   }
  }
 })
 for(const r of resources)r.dispose()
 for(const image of images)image.close()
 scene.clear()
}

export async function fromFile(bytes:ArrayBuffer,sign:BodySign|null){
 const {legacy}=inspect(bytes)
 const manager=new LoadingManager()
 manager.setURLModifier(url=>{check(url.startsWith('blob:'));return url})
 const model=await new GLTFLoader(manager).parseAsync(bytes,'')
 // This scene is never attached to the world or mistaken for the local player's skeleton.
 const scene=new Scene()
 scene.add(model.scene)
 try{
  if(legacy)model.scene.rotation.y=Math.PI
  scene.updateMatrixWorld(true)
  const result=takeLook(scene,{userId:'',isLocal:true,feet:new Vector3(),eyeHeight:null},sign)
  if(!result.ok)throw new Error(result.why)
  result.look.releaseFile=()=>release(scene)
  return result.look
 }catch(error){release(scene);throw error}
}

type SharedAsset=Pick<SharedFileInfo,'id'|'fileName'|'fileSize'|'publicUrl'|'metadata'>
export function sharedPath(info:SharedAsset,token:string){
 check(validId(info.id)&&info.metadata?.source===SOURCE&&info.metadata.pedestal===token&&[EXT,SHARED_EXT].some(ext=>info.fileName.toLowerCase().endsWith(ext)))
 check(Number.isSafeInteger(info.fileSize)&&info.fileSize>0&&info.fileSize<=LIMIT)
 const url=new URL(info.publicUrl)
 check(url.origin+'/'===CDN&&!url.username&&!url.password&&url.pathname.length>1)
 return url.pathname.slice(1)+url.search
}

export async function download(info:SharedAsset,token:string,signal:AbortSignal){
 const path=sharedPath(info,token)
 const res=await fetch('https://assets.xrift.net/'+path,{signal,credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',cache:'no-store'})
 check(res.ok&&res.body)
 const reader=res.body.getReader()
 const bytes=new Uint8Array(info.fileSize)
 let pos=0
 try{
  while(true){
   const {value,done}=await reader.read()
   if(done)break
   check(value.length+pos<=bytes.length)
   bytes.set(value,pos)
   pos+=value.length
  }
  check(pos===bytes.length)
  return bytes.buffer
 }finally{await reader.cancel().catch(()=>{})}
}
