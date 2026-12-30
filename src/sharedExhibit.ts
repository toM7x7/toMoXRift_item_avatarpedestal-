import type {SharedFileInfo,useConfirm,useFileInput,useSharedFile} from '@xrift/world-components'
import {tag,validId,type Display,type FileSource} from './meeting'
import type {Look} from './look'
import {download,EXT,SHARED_EXT,fromFile,inspect,LIMIT,sharedPath,SOURCE} from './vrm'

export type FileTools=ReturnType<typeof useConfirm>&ReturnType<typeof useFileInput>&ReturnType<typeof useSharedFile>
const uploaded=new WeakMap<Look,string>()
const invalid='30 MiB 以下の、画像を内蔵した人型VRMを選んでください。'
const removal='共有ファイルを削除できませんでした。公開URLが残っている可能性があります。XRiftの共有ファイルを確認してください。'

export class SharedExhibit{
 private generation=0
 private loading?:AbortController
 private until=0
 private message=''
 busy=false
 remoteError=false
 constructor(private api:FileTools,private register?:(info:SharedFileInfo,token:string)=>Promise<void>,private displayOnly=false){}
 get notice(){return this.busy||performance.now()<this.until?this.message:''}
 private tell(message:string){
  this.message=message
  this.until=performance.now()+10000
 }
 reset(){
  this.generation++
  this.loading?.abort()
  this.loading=undefined
  this.remoteError=false
 }
 private async remove(id:string){
  try{await this.api.deleteSharedFile(id)}
  catch{this.tell(removal)}
 }
 clearOwned(look:Look|null){
  if(!look||!uploaded.has(look)){
   this.tell('共有ファイルの削除は確認できません。XRiftの共有ファイルを確認してください。')
   return
  }
  const id=uploaded.get(look)!
  uploaded.delete(look)
  this.tell('')
  void this.remove(id)
 }
 choose(owner:string,place:(d:Display,look:Look)=>void){
  if(this.busy)return
  const seq=++this.generation
  this.tell('')
  try{
   this.api.requestFileInput({
    id:'pedestal-'+tag(),accept:EXT,multiple:false,maxSize:LIMIT,
    onError:()=>{if(seq===this.generation)this.tell(invalid)},
    onCancel:()=>{if(seq===this.generation)this.generation++},
    onSelect:files=>{
     if(seq!==this.generation||this.busy)return
     if(files.length!==1){this.tell(invalid);return}
     void this.present(files[0],++this.generation,owner,place)
    },
   })
  }catch{this.tell('ファイル選択を開けませんでした。')}
 }
 private async present(file:File,seq:number,owner:string,place:(d:Display,look:Look)=>void){
  this.busy=true
  let look:Look|undefined,cleanup:string|undefined
  let error=invalid
  try{
   if(!file.name.toLowerCase().endsWith(EXT)||!file.size||file.size>LIMIT)throw new Error()
   this.tell('端末内でVRMを確認中…')
   const bytes=await file.arrayBuffer()
   const {restricted}=inspect(bytes)
   if(seq!==this.generation)return
   const name=file.name.replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu,'').slice(0,80)
   const warning=restricted?'このVRMには再配布または利用者の制限があります。権利者本人か、別途許可を得た方だけ進んでください。':''
   error='同意を確認できないため送信を中止しました。'
   const agreed=await this.api.requestConfirm({
    title:'VRMを公開して展示しますか？',
    message:[name+'（'+(file.size/1048576).toFixed(2)+' MiB）',
     '元のVRMを内容を変えずにGLB形式でXRiftの共有ファイルにアップロードします。公開URLを知る人は部屋の外でもファイルを保存できます。',
     this.displayOnly?'この台は展示のみです。':'部屋のみんなが試着できます。',
     this.register?'ワールドに公開URLを記録し、退室後も展示します。撤去後もファイルが残る場合があり、コピーは回収できません。':
      '退室してもファイルが残る場合があります。展示を片づけても保存済みのコピーは回収できません。',
     warning,this.displayOnly?'展示・再配布の権利を確認し、公開に同意しますか？':'展示・試着・再配布の権利を確認し、公開に同意しますか？'].filter(Boolean).join('\n\n'),
    confirmLabel:'同意して公開・展示',cancelLabel:'キャンセル',
   })
   if(agreed!==true||seq!==this.generation){this.tell('');return}
   error='このVRMの姿を読み取れませんでした。送信していません。'
   this.tell('試着用の姿を準備中…')
   look=await fromFile(bytes,null)
   if(seq!==this.generation)return
   const token=tag()
   this.tell('XRiftで共有中…')
   error='共有に失敗しました。展示していません。XRiftの共有ファイルを確認してください。'
   // inspect() verified a self-contained GLB 2.0 with a VRM humanoid.
   const info=await this.api.uploadSharedFile(new File([bytes],'avatar'+SHARED_EXT,{type:'model/gltf-binary'}),undefined,{
    metadata:{source:SOURCE,pedestal:token},
   })
   if(validId(info.id))cleanup=info.id
   sharedPath(info,token)
   if(info.fileSize!==bytes.byteLength)throw new Error()
   if(seq!==this.generation){this.tell('台の状態が変わったため、展示を中止しました。');return}
   if(this.register){
    error='登録できませんでした。共有ファイルを確認してください。'
    await this.register(info,token)
    cleanup=undefined
    if(seq!==this.generation)return
   }else uploaded.set(look,info.id)
   place({owner,token,source:{kind:'file',fileId:info.id,sign:look.sign}},look)
   cleanup=undefined
   look=undefined
   this.tell(this.register?'ワールドに展示を登録しました。':'VRMを公開しました。退室前に台を押して片づけてください。')
  }catch(cause){
   if(error.startsWith('共有に失敗')){
    const err=cause as {status?:number;response?:{status?:number};message?:string}|null
    const code=err?.response?.status??err?.status??String(err?.message??'').match(/\b[45]\d\d\b/)?.[0]
    if(Number(code)===400)error='XRiftがVRMの共有リクエストを受け付けませんでした（400）。登録していません。'
    if(Number(code)===413)error='ファイルがXRiftの共有上限を超えています。小さいVRMを選んでください。'
    if([401,403].includes(Number(code)))error='XRiftの共有権限を確認できません。ログイン状態を確認してください。'
   }
   this.tell(error)
  }
  finally{
   if(seq!==this.generation&&look)this.tell('台の状態が変わったため、展示を中止しました。')
   look?.dispose()
   if(cleanup)await this.remove(cleanup)
   this.busy=false
  }
 }
 // One request per display. A failed download can be retried deliberately by touching the base.
 resolve(source:FileSource,token:string,show:(look:Look)=>void){
  if(this.loading||this.remoteError)return
  void this.load(source,token,show)
 }
 private async load(source:FileSource,token:string,show:(look:Look)=>void){
  const controller=this.loading=new AbortController()
  const timeout=setTimeout(()=>controller.abort(),30000)
  try{
   const info=(await this.api.getSharedFiles()).find(x=>x.id===source.fileId)
   if(!info||controller.signal.aborted)throw new Error()
   const bytes=await download(info,token,controller.signal)
   if(controller.signal.aborted)throw new Error()
   const look=await fromFile(bytes,source.sign)
   if(controller.signal.aborted){look.dispose();throw new Error()}
   show(look)
  }catch{if(this.loading===controller)this.remoteError=true}
  finally{
   clearTimeout(timeout)
   if(this.loading===controller)this.loading=undefined
  }
 }
}
