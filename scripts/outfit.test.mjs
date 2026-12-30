import test from 'node:test'
import assert from 'node:assert/strict'
import {build} from 'esbuild'
import {Scene} from 'three'

// Independent bundles reproduce federation. Use the real Exhibit, Meeting and Stage.
async function loadItem(n){
 const out=await build({entryPoints:['src/exhibit.ts'],bundle:true,platform:'node',format:'esm',write:false})
 return (await import('data:text/javascript;base64,'+Buffer.from(out.outputFiles[0].contents).toString('base64')+'#'+n)).Exhibit
}
const classes=await Promise.all([loadItem(1),loadItem(2)])
function pair(scene,user,emit=()=>{}){
 return classes.map((Exhibit,i)=>{
  const room={users:{localUser:{id:user},remoteUsers:[{id:'other'}]},now:()=>123,files:{},emit:s=>emit(i,s)}
  const e=new Exhibit(scene,'museum:B0'+(i+1),()=>null,room)
  e.install('fixed-4',{sign:[1,2,3,4],puppet:()=>({dispose(){}})})
  return e
 })
}
test('01 → 02 → 02 clears 01 immediately and reports the switch to a viewer',()=>{
 const viewer=pair(new Scene(),'viewer'),events=[]
 const [a,b]=pair(new Scene(),'other',(i,s)=>{
  events.push([i,s.joined])
  viewer[i].receive('other',s,123)
 })
 let disposed=0
 a.toggle()
 a.stage.worn.set('other',{dispose(){disposed++}})
 b.toggle()
 assert.equal(disposed,1)
 assert.equal(a.stage.worn.size,0)
 assert.deepEqual([a,b].map(e=>e.meeting.joined),[null,123])
 assert.deepEqual(viewer.map(e=>e.meeting.has('other')),[false,true])
 a.leave()
 b.toggle()
 assert.deepEqual(events,[[0,123],[0,null],[1,123],[1,null]])
 assert.deepEqual(viewer.map(e=>e.meeting.count),[0,0])
 for(const e of [a,b,...viewer])e.dispose()
})
test('invalid target, rapid switches, previous unmount, B and separate scenes',()=>{
 const room=new Scene()
 const [a,b]=pair(room,'me'),[c,d]=pair(new Scene(),'me')
 a.toggle();c.toggle()
 b.meeting.confirmed=false;b.toggle()
 assert.equal(a.meeting.joined,123)
 b.meeting.confirmed=true
 for(let i=0;i<100;i++){b.toggle();a.toggle()}
 b.toggle();a.dispose()
 assert.equal(b.meeting.joined,123)
 b.leave()
 assert.equal(b.meeting.joined,null)
 assert.equal(c.meeting.joined,123)
 for(const e of [b,c,d])e.dispose()
 assert.equal(room[Symbol.for('avatar-pedestal.active.v1')],undefined)
})
