// node --experimental-strip-types --test scripts/meeting.test.mjs
import assert from 'node:assert/strict'
import test from 'node:test'
import {CLOSED,isDisplay,LIMIT,Meeting} from '../src/meeting.ts'

const d={owner:'host',token:'exhibit1',source:{kind:'scene',sign:[1,0.8,0.6,1234]},round:'open1'}
const offer={token:d.token,round:d.round,kind:'offer',live:true}
const wear=joined=>({token:d.token,round:d.round,kind:'wear',joined})
function guest(){
 const m=new Meeting()
 m.begin(d,'visitor')
 return m
}
test('only a valid scene reference is accepted',()=>{
 assert.ok(isDisplay(d))
 for(const v of [null,{},42,{...d,source:{kind:'catalog',avatarId:'test'}},{...d,source:{kind:'scene',sign:[null,0,0,123]}},{...d,round:''}])
  assert.equal(isDisplay(v),false)
})
test('only an owner offer authorizes copying and only local input dresses the local user',()=>{
 const m=guest()
 m.receive('somebody',offer,1,1)
 m.receive('host',{...offer,token:'other'},1,1)
 assert.equal(m.confirmed,false)
 assert.equal(m.toggle(1),false)
 m.receive('host',offer,1,1)
 assert.equal(m.confirmed,true)
 m.receive('visitor',wear(2),2,2)
 assert.deepEqual(m.who,[])
 assert.equal(m.toggle(3),true)
 assert.deepEqual(m.who,['visitor'])
 m.left('host')
 assert.equal(m.liveUntil,0)
 assert.equal(m.joined,3)
})
test('relock, reopen, new display and delayed leave never restore old guests',()=>{
 const m=guest()
 m.receive('host',offer,1,1)
 m.toggle(1)
 m.receive('a',wear(2),2,2)
 m.receive('a',wear(null),3,3)
 m.receive('a',wear(2),2,4)
 assert.deepEqual(m.who,['visitor'])
 m.begin({...d,round:CLOSED},'visitor')
 assert.equal(m.joined,null)
 m.begin({...d,round:'open2'},'visitor')
 m.receive('host',offer,4,4)
 m.receive('a',wear(2),5,5)
 assert.equal(m.allowed,false)
 assert.deepEqual(m.who,[])
 m.begin({...d,token:'another'},'visitor')
 m.receive('host',offer,6,6)
 assert.equal(m.confirmed,false)
})
test('simultaneous joins converge in either delivery order, cap at eight, expire abandoned entries',()=>{
 const ids=['i','j','b','a','f','e','h','d','g','c']
 for(const order of [ids,[...ids].reverse()]){
  const m=guest()
  m.receive('host',offer,0,0)
  for(const id of order)m.receive(id,wear(10),20,20)
  assert.deepEqual(m.who,[...ids].sort().slice(0,LIMIT))
  assert.equal(m.toggle(21),false)
  m.left('a')
  assert.equal(m.toggle(22),true)
  m.expire(46000)
  assert.deepEqual(m.who,['visitor'])
 }
})
test('a matching state alone cannot grant the owner permission to answer a query',()=>{
 const m=new Meeting()
 m.begin(d,'host')
 assert.equal(m.localOwner,false)
 assert.equal(m.confirmed,false)
 m.begin({...d,token:'justplaced',round:CLOSED},'host',true)
 assert.equal(m.toggle(20),true)
 m.begin({...d,token:'justplaced'},'host',true)
 assert.equal(m.joined,20)
 m.begin({...d,token:'justplaced',round:'different'},'host')
 assert.equal(m.confirmed,false)
})
