// Exercise the actual pedestal with a crowd of local test skeletons, no VRMs or network room.
import {chromium} from 'playwright'
import {existsSync} from 'node:fs'
import {join} from 'node:path'
import assert from 'node:assert/strict'

const exe=join(process.env.LOCALAPPDATA??'','ms-playwright','chromium-1243','chrome-win64','chrome.exe')
const browser=await chromium.launch({executablePath:existsSync(exe)?exe:undefined,args:['--use-angle=d3d11','--ignore-gpu-blocklist','--enable-gpu','--mute-audio']})
try{
 const page=await browser.newPage({viewport:{width:800,height:450}})
 const models=[]
 page.on('request',r=>{if(/\.(?:vrm|glb|gltf)(?:[?#]|$)/i.test(r.url()))models.push(r.url())})
 await page.goto('http://127.0.0.1:5464/?lab&thumb&group')
 await page.waitForFunction(()=>window.__ped?.ready())
 const total=32
 await page.evaluate(n=>{
  const {scene,people,clone,come}=__ped
  const guest=scene.getObjectByName('wooden-guest').parent
  for(let i=0;i<n-2;i++){
   const id='crowd-'+i
   const group=clone(guest)
   group.position.set((i%6-2.5)*1.1,0,-2-Math.floor(i/6)*4)
   group.children[0].userData={id:'remote-player-'+id,onInteract(){}}
   scene.add(group)
   people.push({...people[1],id,at:group.position})
   come(id)
  }
  __ped.click(':stand')
 },total)
 await page.waitForFunction(()=>__ped.stage().shown&&__ped.text(':figure')==='この姿になる')
 await page.evaluate(()=>{
  const {hook,people,click,stage}=__ped
  hook.put(null,people.slice(1).map(p=>p.id))
  click(':figure')
  window.snapshots=[]
  function sample(){
   const worn=stage().worn
   window.snapshots.push([worn.size,worn.has('user-me')])
   if(worn.size<people.length)requestAnimationFrame(sample)
  }
  requestAnimationFrame(sample)
 })
 await page.waitForFunction(n=>__ped.stage().worn.size===n+1&&[...__ped.stage().worn.values()].every(w=>w.status==='worn'),total,{timeout:45000})
 const result=await page.evaluate(()=>{
  const worn=__ped.stage().worn,far=worn.get('crowd-29').puppet.root
  const shadow=root=>{let on=false;root.traverse(o=>{if(o.isMesh&&o.castShadow)on=true});return on}
  return {count:worn.size,localFirst:window.snapshots.some(([size,local])=>local&&size<worn.size),far:shadow(far),near:shadow(worn.get('user-a').puppet.root)}
 })
 assert.deepEqual(result,{count:total+1,localFirst:true,far:false,near:true})
 await page.evaluate(()=>{
  const p=__ped.people.find(p=>p.id==='crowd-29')
  p.at.set(1.5,0,1)
  __ped.click(':figure')
 })
 await page.waitForFunction(n=>{
  const worn=__ped.stage().worn
  let restored=false
  worn.get('crowd-29')?.puppet.root.traverse(o=>{if(o.isMesh&&o.castShadow)restored=true})
  return restored&&worn.size===n&&!worn.has('user-me')
 },total)
 await page.evaluate(()=>__ped.click(':stand'))
 await page.waitForFunction(()=>!__ped.stage().shown&&!__ped.stage().worn.size&&!__ped.hook.state().worn.who.length)
 assert.ok(models.length&&models.every(url=>url.includes('/mannequin.glb')))
 console.log('PASS crowd, local priority, distance shadows, individual exit and cleanup',result)
}finally{await browser.close()}
