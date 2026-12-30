// Requires the loopback lab. The shared-file service is an in-memory test double.
// Even the CDN response is fulfilled here. No actual file or consent is sent to XRift.
import assert from 'node:assert/strict'
import {existsSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {chromium} from 'playwright'

const exe=join(process.env.LOCALAPPDATA??'','ms-playwright','chromium-1243','chrome-win64','chrome.exe')
const browser=await chromium.launch({executablePath:existsSync(exe)?exe:undefined,args:['--use-angle=d3d11','--ignore-gpu-blocklist','--enable-gpu','--mute-audio']})
const ctx=await browser.newContext({viewport:{width:700,height:500},serviceWorkers:'block'})
const room='file-'+Date.now(),url='https://assets.xrift.net/mock/test'
const fixture=resolve('../../lab/xrift-avatar-pose-control/vrm/toMo001.vrm')
const errors=[]
let info,reads=0
await ctx.route('**/*',route=>{
 const u=route.request().url()
 // The SDK Item placeholder resolves a font while the local item is being loaded.
 const fonts='https://cdn.jsdelivr.net/gh/lojjic/unicode-font-resolver@v1.0.1/packages/data/'
 if(u===fonts+'font-meta/latin.json')return route.fulfill({
  json:[1,{id:'latin',ranges:'20-7e',typeforms:{'sans-serif':{normal:[400]}}}],
  headers:{'access-control-allow-origin':'*'},
 })
 if(u===fonts+'font-files/latin/sans-serif.normal.400.woff')
  return route.fulfill({path:resolve('node_modules/three/examples/fonts/ttf/kenpixel.ttf'),headers:{'access-control-allow-origin':'*'}})
 if(u.startsWith('https://cdn.jsdelivr.net/gh/lojjic/unicode-font-resolver@v1.0.1/packages/data/codepoint-index/')&&route.request().method()==='GET')
  return route.fulfill({json:[1,{}],headers:{'access-control-allow-origin':'*'}})
 if(u==='http://127.0.0.1:5464/world-test.vrm')return route.fulfill({path:fixture})
 if(u.startsWith('http://127.0.0.1:5464/'))return route.continue()
 // The SDK preloads UIKit font metrics even though this item draws no UIKit text.
 if(/^https:\/\/public\.xrift\.net\/fonts\/msdf\/NotoSansJP\/metrics\.json\?v=\d+$/.test(u)&&route.request().method()==='GET')
  return route.fulfill({json:{},headers:{'access-control-allow-origin':'*'}})
 if(u===url){
  reads++
  return route.fulfill({path:fixture,headers:{'access-control-allow-origin':'*'}})
 }
 console.log('blocked',route.request().method(),new URL(u).origin,new URL(u).pathname.slice(0,64))
 errors.push('unexpected request')
 return route.abort()
})
await ctx.exposeBinding('saveInfo',(_,value)=>{info=value})
await ctx.exposeBinding('listFiles',()=>info?[info]:[])
const records=new Map()
await ctx.exposeBinding('getEntry',(_,key)=>records.get(key)??null)
await ctx.exposeBinding('setEntry',(_,key,value)=>{if(value)records.set(key,value);else records.delete(key)})
await ctx.addInitScript(({url})=>{
 const user=()=>new URLSearchParams(location.search).get('as')
 window.__pedStorage={shared:{
  get:key=>window.getEntry('shared'+key),
  set:(key,value)=>window.setEntry('shared'+key,value),
  delete:key=>window.setEntry('shared'+key,null),
 },player:{
  get:(key,opts)=>window.getEntry((opts?.userId??user())+key),
  set:(key,value)=>window.setEntry(user()+key,value),
  delete:key=>window.setEntry(user()+key,null),
 }}
 window.calls={uploads:0,deletes:[],lists:0,mode:'ok'}
 window.__pedFiles={
  async uploadSharedFile(file,_progress,{metadata}){
   calls.uploads++
   if(file.type!=='model/gltf-binary'||file.name!=='avatar.glb')throw Error("Invalid GLB upload metadata")
   if(calls.mode==='reject')throw Error('unavailable')
   const result={contentType:file.type,fileName:file.name,id:'mock-'+calls.uploads,fileSize:file.size,metadata,publicUrl:url}
   await window.saveInfo(result)
   return result
  },
  getSharedFiles:()=>{calls.lists++;return window.listFiles()},
  async deleteSharedFile(id){
   calls.deletes.push(id)
   if(calls.mode==='locked')throw Error('locked')
   await window.saveInfo(null)
  },
 }
},{url})
async function open(id,extra=''){
 const p=await ctx.newPage()
 p.setDefaultNavigationTimeout(120000)
 p.on('pageerror',e=>{errors.push(e.message);console.log(e.message)})
 await p.goto('http://127.0.0.1:5464/?lab&room='+room+'&as='+id+extra)
 await p.waitForFunction(()=>window.__ped?.ready(),null,{timeout:45000})
 return p
}
async function click(p,key){
 assert.ok(await p.evaluate(k=>__ped.click(k),key),key)
}
async function select(p,approve,file=fixture,key=':file'){
 await p.waitForFunction(key=>!!__ped.text(key),key)
 const chooser=p.waitForEvent('filechooser')
 const prompt=approve!==null?p.waitForEvent('dialog'):null
 await click(p,key)
 await (await chooser).setFiles(file)
 if(prompt){
  const dialog=await prompt
  const message=dialog.message()
  await (approve?dialog.accept():dialog.dismiss())
  for(const word of ['公開URL','保存','再配布','試着','回収','制限'])assert.ok(message.includes(word))
 }
}
const status=(p,text)=>p.getByRole('status').filter({hasText:text}).first().waitFor({timeout:12000})
const shown=p=>p.waitForFunction(()=>!!__ped.stage().shown&&!!__ped.text(':figure'),null,{timeout:18000})
const clear=p=>p.waitForFunction(()=>!__ped.stage().shown&&!__ped.stage().worn.size&&!!__ped.text(':file'))
let a,b
try{
 if(!process.argv.includes('--museum-only')){
 a=await open('user-me')
 assert.match(await a.evaluate(()=>{
  const {THREE,scene}=__ped
  const ray=new THREE.Raycaster(new THREE.Vector3(0,1.4,2),new THREE.Vector3(0,0.212-1.4,0.34-2).normalize(),0,4)
  ray.layers.set(11)
  for(let o=ray.intersectObjects(scene.children,true)[0]?.object;o;o=o.parent)if(o.userData.onInteract)return o.userData.id
  return ''
 }),/:file$/)
 await select(a,null,{name:'invalid.vrm',mimeType:'application/octet-stream',buffer:Buffer.from('invalid')})
 await status(a,'人型VRM')
 await select(a,false)
 await clear(a)
 assert.equal(await a.evaluate(()=>calls.uploads),0)
 console.log('PASS invalid and cancelled files cause no upload or display')
 await a.evaluate(()=>calls.mode='reject')
 await select(a,true)
 await status(a,'共有に失敗')
 await clear(a)
 assert.equal(info,undefined)
 console.log('PASS rejected sharing leaves the stand empty')
 await a.evaluate(()=>calls.mode='ok')
 await select(a,true)
 await shown(a)
 assert.equal(info.fileName,'avatar.glb')
 assert.ok(info.contentType)
 assert.equal(info.metadata.source,'avatar-pedestal')
 assert.equal(await a.evaluate(()=>__ped.stage().worn.size),0)
 assert.equal(reads,0)
 const saved=info.publicUrl
 info.publicUrl='https://invalid.example/mock'
 b=await open('user-a')
 await b.waitForFunction(()=>__ped.text(':stand')?.includes('再試行'))
 assert.equal(reads,0)
 info.publicUrl=saved
 info.metadata.source='instance-chat'
 await click(b,':stand')
 await b.waitForFunction(()=>calls.lists>=2&&__ped.text(':stand')?.includes('再試行'))
 assert.equal(reads,0)
 info.metadata.source='avatar-pedestal'
 await click(b,':stand')
 await shown(b)
 assert.equal(reads,1)
 assert.deepEqual(await a.evaluate(()=>__ped.stage().look.sign),await b.evaluate(()=>__ped.stage().look.sign))
 console.log('PASS owner stays unchanged, guest rejects foreign URL and chat source, retries and loads same look')
 await click(b,':figure')
 for(const page of [a,b])await page.waitForFunction(()=>__ped.stage().worn.get('user-a')?.status==='worn'&&__ped.stage().worn.size===1)
 await click(b,':figure')
 await a.waitForFunction(()=>!__ped.stage().worn.size)
 await click(b,':figure')
 await a.waitForFunction(()=>__ped.stage().worn.size===1)
 const id=info.id
 await click(a,':stand')
 await Promise.all([clear(a),clear(b)])
 assert.deepEqual(await a.evaluate(()=>calls.deletes),[id])
 assert.deepEqual(await b.evaluate(()=>calls.deletes),[])
 assert.equal(info,null)
 console.log('PASS try on and undo, clear all, delete by original uploader only')
 await a.evaluate(()=>calls.mode='locked')
 await select(a,true)
 await shown(a)
 await click(a,':stand')
 await status(a,'削除できません')
 await clear(a)
 assert.deepEqual(errors,[])
 console.log('PASS locked file warning, no external traffic')
 await a.close()
 await b.close()
 }
 info=null
 if(!process.argv.includes('--slots-only')){
 a=await open('user-a','&museum=fixed&display')
 await a.waitForFunction(()=>!!__ped.stage().shown)
 assert.equal(await a.evaluate(()=>__ped.text(':figure')),null)
 await click(a,':stand')
 assert.equal(await a.evaluate(()=>__ped.stage().worn.size),0)
 await a.close()
 a=await open('user-a','&museum=fixed')
 await shown(a)
 assert.match(await a.evaluate(()=>{
  const {THREE,scene}=__ped
  const hit=__ped.stage().hit
  const point=new THREE.Vector3(...hit.center)
  point.y+=.2
  const ray=new THREE.Raycaster(point.clone().add(new THREE.Vector3(0,0,2)),new THREE.Vector3(0,0,-1),0,4)
  ray.layers.set(11)
  for(const result of ray.intersectObjects(scene.children,true)){
   for(let o=result.object;o;o=o.parent)if(o.userData.onInteract&&o.userData.enabled){
    const {id,onInteract}=o.userData
    onInteract(id)
    return id
   }
  }
  return ''
 }),/:figure$/)
 await a.waitForFunction(()=>__ped.stage().worn.get('user-a')?.status==='worn')
 await a.close()
 console.log('PASS world asset via SDK Item, display and try modes')
 a=await open('user-me','&museum=slot')
 await a.waitForFunction(()=>__ped.text(':stand')?.includes('常設展示'))
 assert.match(await a.evaluate(()=>__ped.text(':stand')),/Artist/)
 await select(a,false,fixture,':stand')
 assert.equal(records.size,0)
 await select(a,true,fixture,':stand')
 await shown(a)
 assert.equal(records.size,1)
 await a.close()
 b=await open('user-a','&museum=slot')
 await shown(b)
 assert.equal(await b.evaluate(()=>__ped.text(':file')),null)
 await click(b,':figure')
 await b.waitForFunction(()=>__ped.stage().worn.size===1)
 assert.equal(records.size,1)
 a=await open('user-me','&museum=slot')
 await shown(a)
 await a.waitForFunction(()=>__ped.stage().worn.size===1)
 a.once('dialog',d=>d.accept())
 await click(a,':stand')
 await b.waitForFunction(()=>!__ped.stage().shown&&!__ped.stage().worn.size)
 assert.equal(records.size,0)
 assert.equal(info,null)
 assert.deepEqual(errors,[])
 console.log('PASS exhibitor consent, persisted after exit, guest try-on, owner withdrawal')
 await a.close()
 await b.close()
 }
 a=await open('user-a','&museum=closed')
 await a.waitForFunction(()=>__ped.text(':stand')?.includes('登録不可'))
 await click(a,':stand')
 assert.equal(await a.evaluate(()=>__ped.text(':file')),null)
 await a.close()
 a=await open('user-a','&museum=open')
 await a.waitForFunction(()=>__ped.text(':stand')?.includes('常設展示'))
 await select(a,true,fixture,':stand')
 await shown(a)
 b=await open('user-me','&museum=open')
 await shown(b)
 assert.match(await b.evaluate(()=>__ped.text(':stand')),/user-a.*試着/)
 assert.equal(await b.evaluate(()=>__ped.click(':stand')),false)
 await click(b,':figure')
 await b.waitForFunction(()=>__ped.stage().worn.get('user-me')?.status==='worn')
 await click(b,':figure')
 assert.equal(records.size,2)
 await a.bringToFront()
 a.once('dialog',d=>d.accept())
 await click(a,':stand')
 await a.waitForFunction(()=>calls.deletes.length===1,null,{timeout:60000})
 await b.bringToFront()
 await b.waitForFunction(()=>!__ped.stage().shown,null,{timeout:60000})
 assert.equal(records.size,0)
 assert.deepEqual(errors,[])
 console.log('PASS closed and open slots, author labels and withdrawal')
} catch(e){
 console.log('active keys',Array.from(records.keys()))
 for(const p of [a,b])if(p)console.log(await p.evaluate(()=>[document.body.innerText,window.calls,window.__ped?.text(':stand')]).catch(()=>null))
 throw e
}finally{await browser.close()}
