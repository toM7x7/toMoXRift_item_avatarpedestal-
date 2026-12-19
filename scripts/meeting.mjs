// npm run dev in another terminal, then node scripts/meeting.mjs.
// Three real item mounts, one tab per person. BroadcastChannel simulates the host transport.
import assert from 'node:assert/strict'
import {existsSync} from 'node:fs'
import {join} from 'node:path'
import {chromium} from 'playwright'

const room='meeting-'+Date.now()
const ME='user-me',A='user-a',B='user-b'
const installed=join(process.env.LOCALAPPDATA??'','ms-playwright','chromium-1243','chrome-win64','chrome.exe')
const browser=await chromium.launch({
 executablePath:existsSync(installed)?installed:undefined,
 args:['--use-angle=d3d11','--ignore-gpu-blocklist','--enable-gpu','--mute-audio'],
})
const context=await browser.newContext({viewport:{width:640,height:480}})
const errors=[]
const pass=label=>console.log('PASS',label)
async function visit(p,id,name=room){
 const query=new URLSearchParams({lab:'',room:name,as:id})
 await p.goto('http://127.0.0.1:5464/?'+query)
 await p.waitForFunction(id=>window.__ped?.localId===id&&__ped.ready(),id,{timeout:45000})
}
async function open(id){
 const p=await context.newPage()
 p.on('pageerror',error=>errors.push([id,error.message]))
 p.on('console',m=>{if(m.type()==='error')errors.push([id,m.text()])})
 await visit(p,id)
 return p
}
async function click(p,part){
 assert.ok(await p.evaluate(part=>__ped.click(part),part),'expected enabled control '+part)
}
async function present(pages,ids){
 await Promise.all(pages.map(p=>p.waitForFunction(ids=>
  __ped.ready()&&__ped.members().length===ids.length&&ids.every(id=>__ped.members().includes(id)),ids)))
}
async function wearing(pages,ids){
 await Promise.all(pages.map(p=>p.waitForFunction(ids=>{
  const worn=__ped.stage()?.worn
  return worn?.size===ids.length&&ids.every(id=>worn.get(id)?.status==='worn')
 },ids)))
}
async function exhibition(pages){
 await Promise.all(pages.map(p=>p.waitForFunction(()=>
  !!__ped.stage()?.shown&&__ped.hook.state?.().confirmed&&__ped.text(':figure')!==null)))
}
async function rayClick(p,bone='hips'){
 // Cast towards a bone actually drawn on the stand, then walk up from the nearest
 // layer-11 hit. Do not select the hit by name before raycasting, or an obstruction goes unnoticed.
 const result=await p.evaluate(bone=>{
  const {THREE,scene}=__ped
  const target=__ped.shownBone(bone)
  if(!target)return 'no '+bone
  const from=new THREE.Vector3(0,1.45,2)
  const dir=new THREE.Vector3(...target).sub(from).normalize()
  const ray=new THREE.Raycaster(from,dir,0,4)
  ray.layers.set(11)
  const hit=ray.intersectObjects(scene.children,true)[0]
  for(let node=hit?.object;node;node=node.parent){
   const d=node.userData
   if(!d.onInteract)continue
   if(d.enabled===false)return 'disabled '+d.id
   if(d.id?.endsWith(':figure'))d.onInteract(d.id)
   return d.id
  }
  return 'no interactable'
 },bone)
 assert.match(result,/:figure$/)
}

try{
 const me=await open(ME),a=await open(A)
 const pair=[me,a]
 await present(pair,[ME,A])
 await click(me,':stand')
 await exhibition(pair)
 for(const p of pair){
  assert.deepEqual(await p.evaluate(()=>[__ped.text(':figure'),__ped.text(':lock'),__ped.text(':step')]),['この姿になる',null,null])
 }
 await click(a,':stand')
 await wearing(pair,[])
 pass('immediate guest access, no lock or mat, base cannot dress a visitor')
 await Promise.all([rayClick(me,'head'),rayClick(a)])
 await wearing(pair,[ME,A])
 pass('two concurrent layer-11 figure hits produce both wearers on both screens')

 const b=await open(B),all=[me,a,b]
 await present(all,[ME,A,B])
 await exhibition(all)
 await wearing(all,[ME,A])
 pass('late arrival sees the exhibition and both wearers, remains unchanged')
 await rayClick(me)
 await wearing(all,[A])
 await rayClick(a,'head')
 await wearing(all,[])
 pass('each wearer clicks the displayed avatar again to return')
 await rayClick(a)
 await wearing(all,[A])
 await click(me,':stand')
 await wearing(all,[])
 await Promise.all(all.map(p=>p.waitForFunction(()=>!__ped.stage().shown&&!__ped.text(':figure'))))
 await click(me,':stand')
 await exhibition(all)
 await wearing(all,[])
 pass('clearing the display releases everyone, a new display starts empty')
 await Promise.all([rayClick(a),rayClick(b,'head')])
 await wearing(all,[A,B])
 pass('two guests wear the same look on all three screens')
 await b.evaluate(()=>__ped.disconnect())
 await visit(b,B,room+'-other')
 await present(pair,[ME,A])
 await wearing(pair,[A])
 await present([b],[B])
 await wearing([b],[])
 assert.equal(await b.evaluate(()=>!!__ped.stage().shown),false)
 pass('a wearer leaves, original room retains the other wearer, new room is empty')

 // Deliberately leave the old, matching source on the new screen. Only the owner's
 // screen knows about the outfit change. The geometry signature alone must not grant access.
 await me.evaluate(()=>__ped.person('user-me',{file:__ped.people.find(p=>p.id==='user-b').file.split('/').pop()}))
 await me.waitForFunction(()=>__ped.ready()&&!__ped.stage().look.sourcePresent(__ped.scene))
 await b.evaluate(()=>__ped.disconnect())
 await visit(b,B)
 await present(all,[ME,A,B])
 await b.waitForFunction(()=>__ped.text(':stand')?.includes('着替えた'))
 assert.equal(await b.evaluate(()=>!!__ped.stage().shown),false)
 await wearing(pair,[A])
 await b.evaluate(()=>__ped.disconnect())
 await present(pair,[ME,A])
 pass('a matching rig cannot override the owner changing outfits, existing wearers stay dressed')

 await me.evaluate(()=>__ped.disconnect())
 await me.close()
 await present([a],[A])
 await a.waitForFunction(()=>__ped.text(':stand')?.includes('退室中'))
 await exhibition([a])
 await wearing([a],[A])
 pass('after owner departure the existing guest retains the display and outfit')
 await b.evaluate(()=>__ped.disconnect())
 await visit(b,B)
 await present([a,b],[A,B])
 await b.waitForFunction(()=>__ped.hook.state?.().up.who==='user-me')
 assert.equal(await b.evaluate(()=>!!__ped.stage().shown),false)
 await wearing([b],[])
 await click(a,':stand')
 await Promise.all([a,b].map(p=>p.waitForFunction(()=>
  !__ped.stage().shown&&__ped.hook.state?.().up.who===null)))
 await wearing([a,b],[])
 pass('no avatar on a late screen after owner departure, remaining guest can clear the stand')
 assert.deepEqual(errors,[])
 console.log('ALL PASS (local meeting simulation)')
}catch(error){
 for(const p of context.pages())console.error(await p.evaluate(()=>({
  local:window.__ped?.localId,members:window.__ped?.members(),stand:window.__ped?.text(':stand'),
  figure:window.__ped?.text(':figure'),why:window.__ped?.stage()?.why,
  worn:[...(window.__ped?.stage()?.worn??[])].map(([id,w])=>[id,w.status]),
 })).catch(()=>null))
 if(errors.length)console.error(errors)
 throw error
}finally{
 await browser.close()
}
