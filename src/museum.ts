import type {Object3D} from 'three'
import type {PlayerWorldStorage,SharedWorldStorage} from '@xrift/world-components'
import type {Exhibit,Room} from './exhibit'
import type {Look} from './look'
import {SharedExhibit} from './sharedExhibit'
import {download,fromFile,sharedPath,SOURCE,EXT} from './vrm'

type Config={id:string;mode:'display'|'try';access?:'open'|'closed';exhibitorId?:string;exhibitorName?:string;revision?:string;load?:(signal:AbortSignal)=>Promise<ArrayBuffer>}
type RecordData={token:string;fileId:string;url:string;size:number;owner?:string;name?:string}
function info(r:RecordData){
 if(!/^[a-z0-9]{1,48}$/.test(r.token)||typeof r.url!=='string'||r.url.includes('?')||r.url.includes('#'))throw Error()
 const file={id:r.fileId,publicUrl:r.url,fileSize:r.size,fileName:'avatar'+EXT,metadata:{source:SOURCE,pedestal:r.token}}
 sharedPath(file,r.token)
 return file
}
export function museumConfig(top:Object3D|null,id:string){
 for(let node=top;node;node=node.parent){
  const config=node.userData.avatarMuseum as Config|undefined
  if(config?.id===id)return config
 }
}

export class Museum{
 readonly files:SharedExhibit
 private record?:RecordData
 private request?:AbortController
 private reading=false
 private dirty=false
 private removing=false
 private disposed=false
 private error=''
 private warning=''
 private key:string
 private installed=''
 constructor(private e:Exhibit,private room:Room,private config:Config,private storage:PlayerWorldStorage,private shared:SharedWorldStorage,private notify:()=>void){
  this.key='pedestal:'+config.id
  this.files=new SharedExhibit(room.files,async(file,token)=>{
   if(!this.mine||this.disposed||this.record||await this.read())throw Error()
   const owner=this.room.users.localUser!
   const record:RecordData={token,fileId:file.id,url:file.publicUrl,size:file.fileSize}
   if(this.open){record.owner=owner.id;record.name=owner.displayName}
   info(record)
   if(this.disposed)throw Error()
   if(this.open){
    // Public pointer only. A user's record must independently match the pointer.
    await storage.set(this.key,record)
    try{
     if(await this.read())throw Error()
     await shared.set(this.key,{owner:owner.id,token})
     if((await this.read())?.token!==token)throw Error()
    }catch(error){
     if((await storage.get(this.key) as RecordData|null)?.token===token)await storage.delete(this.key)
     throw error
    }
   }else await storage.set(this.key,record)
   this.record=record
   this.notify()
  },config.mode==='display')
 }
 private get open(){return this.config.access==='open'}
 get mine(){
  const user=this.room.users.localUser
  return !!user&&!user.isGuest&&(this.open?(!this.record||user.id===this.record.owner):!!this.config.exhibitorId&&user.id===this.config.exhibitorId)
 }
 get tryOn(){return this.config.mode==='try'}
 get notice(){return this.warning||this.files.notice}
 get label(){
  const name=this.config.exhibitorName||(this.open&&typeof this.record?.name==='string'?this.record.name.slice(0,40):'')
  return (name?name+' ｜ ':'')+this.action
 }
 private get action(){
  if(this.config.access==='closed')return '空き台・登録不可'
  if(this.removing)return '撤去中…'
  if(this.reading&&!this.installed)return '展示を読み込んでいます'
  if(this.files.busy)return this.files.notice
  if(this.mine&&this.record)return this.error?'読み込めない展示の登録を解除する':'展示を撤去する'
  if(this.error)return this.error+'。押して再試行'
  if(!this.installed)return this.mine?'VRMを選んで常設展示に登録する':this.open?'ログインして自由登録':'出展準備中'
  return this.tryOn?'アバターを押して試着':'展示のみ'
 }
 private async read(){
  const pointer=this.open?await this.shared.get(this.key) as {owner:string;token:string}|null:null
  if(this.open&&pointer==null)return undefined
  if(pointer&&(!this.open||typeof pointer.owner!=='string'||!pointer.owner||pointer.owner.length>128||typeof pointer.token!=='string'))throw Error()
  const value=await this.storage.get(this.key,{userId:pointer?.owner??this.config.exhibitorId})
  if(value==null)return undefined
  const record=value as RecordData
  if(pointer&&(record.token!==pointer.token||record.owner!==pointer.owner))return undefined
  info(record)
  return record
 }
 private clear(){
  this.e.leave()
  const old=this.e.stage.look
  this.e.stage.setLook(null)
  old?.dispose()
  this.e.display=null
  this.installed=''
 }
 private show(token:string,look:Look){
  this.clear()
  this.installed=token
  this.error=''
  this.e.install(token,look)
 }
 changed(sender:string){
  if(this.open||(sender===this.config.exhibitorId&&!this.mine))void this.refresh()
 }
 async refresh(){
  if(this.config.access==='closed')return
  if(this.disposed||this.removing||this.files.busy)return
  if(this.reading){this.dirty=true;return}
  this.reading=true
  this.error=''
  const c=this.request=new AbortController()
  const timeout=setTimeout(()=>c.abort(),45000)
  try{
   let bytes:ArrayBuffer,token:string
   if(this.config.load){
    token='fixed-'+this.config.revision
    bytes=await this.config.load(c.signal)
   }else{
    const record=await this.read()
    if(this.disposed)return
    this.record=record
    if(!record){this.clear();return}
    token=record.token
    if(this.installed===token)return
    this.clear()
    bytes=await download(info(record),token,c.signal)
   }
   if(c.signal.aborted)throw Error()
   const look=await fromFile(bytes,null)
   if(this.disposed||this.dirty){look.dispose();return}
   this.show(token,look)
  }catch{this.error='展示を読み込めません'}
  finally{
   clearTimeout(timeout)
   this.reading=false
   if(this.dirty){this.dirty=false;void this.refresh()}
  }
 }
 async click(){
  if(this.disposed||this.reading||this.files.busy||this.removing)return
  this.warning=''
  if(this.mine&&this.record){
   const record=this.record
   this.removing=true
   try{
    if(!await this.room.files.requestConfirm({title:'常設展示の撤去',message:'展示と試着を終了して登録を解除します。共有ファイルの削除も試みます。保存されたコピーは回収できません。',confirmLabel:'撤去する',cancelLabel:'キャンセル'}))return
    if(this.disposed||!this.mine||(await this.read())?.token!==record.token)throw Error()
    if(this.open)await this.shared.delete(this.key)
    await this.storage.delete(this.key)
    this.clear()
    this.record=undefined
    this.error=''
    this.files.reset()
    this.notify()
    try{
     const own=(await this.room.files.getSharedFiles()).find(f=>f.id===record.fileId&&f.publicUrl===record.url)
     if(!own)throw Error()
     sharedPath(own,record.token)
     await this.room.files.deleteSharedFile(own.id)
    }catch{this.warning='登録を解除しました。共有ファイルが残っている可能性があります。'}
   }catch{this.warning='撤去できませんでした。登録状況を確認してください。'}
   finally{this.removing=false}
  }else if(this.error)void this.refresh()
  else if(this.mine)this.files.choose(this.room.users.localUser!.id,({token},look)=>this.show(token,look))
  else if(!this.config.load&&this.config.access!=='closed')void this.refresh()
 }
 dispose(){this.disposed=true;this.request?.abort();this.files.reset();this.clear()}
}
