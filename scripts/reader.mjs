// Exercise separately bundled readers and scene-scoped cache with the wooden fixture.
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {existsSync} from 'node:fs'
import {join} from 'node:path'

const installed=join(process.env.LOCALAPPDATA??'','ms-playwright','chromium-1243','chrome-win64','chrome.exe')
const browser=await chromium.launch({executablePath:existsSync(installed)?installed:undefined,args:['--use-angle=d3d11','--mute-audio']})
try{
 const p=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true})
 const errors=[]
 p.on('pageerror',e=>errors.push(e.message))
 await p.goto('http://127.0.0.1:5464/?lab&thumb')
 await p.waitForFunction(()=>window.__ped?.ready())
 const report=await p.evaluate(async()=>{
  const {scene,THREE}=__ped
  const {keep,kept,clearLook,unmounted}=await import('/src/keep.ts')
  let disposed=0
  const marker={dispose:()=>disposed++},other=new THREE.Scene()
  keep(scene,'test','one',marker)
  const separate=!kept(other,'test','one')&&!kept(scene,'other','one')
  unmounted(scene,'test')
  const reused=kept(scene,'test','one')===marker
  const replaced=kept(scene,'test','two')===null&&disposed===1
  clearLook(scene,'test')
  const readers=await Promise.all(['a','b'].map(s=>import('/src/henshin/reader.ts?copy='+s)))
  const poses=[0,0],hidden=[0,0],done=[0,0],after=[0,0]
  const original=scene.getObjectByName('thumb-figure')
  const meshes=[]
  original.traverse(o=>{if(o.isMesh)meshes.push([o,o.visible])})
  const restored=()=>meshes.length>0&&meshes.every(([o,visible])=>o.visible===visible)
  const frame=()=>new Promise(resolve=>requestAnimationFrame(resolve))
  const pair=readers.map(({AvatarReader},i)=>{
   const reader=new AvatarReader(scene,{
    pose(){poses[i]++},nested(){},hide(){hidden[i]++},after(){after[i]++},done(){done[i]++}
   },'reader-test')
   reader.set({userId:'user-me',feet:new THREE.Vector3(0,0,-7),eyeHeight:1.4,t:1,isLocal:true,firstPerson:false,thirdPerson:true})
   return reader
  })
  await frame();await frame()
  const firstOnly=poses[0]>0&&poses[1]===0&&hidden[1]>0&&restored()&&pair[0].hiddenCount>0
  pair[0].dispose()
  await frame();await frame()
  const resumed=poses[1]>0&&restored()
  pair[1].dispose()
  return {separate,reused,replaced,firstOnly,resumed,restored:restored(),cleanup:done.every(n=>n>0)&&after.every(n=>n>0)}
 })
 for(const [name,ok] of Object.entries(report)){assert.ok(ok,name);console.log('PASS',name)}
 await p.evaluate(()=>__ped.click(':stand'))
 await p.waitForFunction(()=>__ped.text(':figure')==='この姿になる')
 await p.evaluate(()=>__ped.click(':figure'))
 await p.waitForFunction(()=>__ped.stage().worn.get('user-me')?.status==='worn')
 const hint=p.getByTestId('pedestal-hint')
 await hint.waitFor()
 assert.ok(await hint.locator('.touch').isVisible())
 assert.ok(!await hint.locator('kbd').isVisible())
 await p.evaluate(()=>__ped.click(':figure'))
 await p.waitForFunction(()=>__ped.stage().worn.size===0)
 assert.deepEqual(errors,[])
 console.log('PASS touch viewport hint and return via display')
}finally{await browser.close()}
