// Marketplace thumbnail (512 x 512): the wooden figure on the stand. node scripts/thumbnail.mjs (dev server on 5464)
import {chromium} from 'playwright'
import {join} from 'node:path'
const exe=join(process.env.LOCALAPPDATA,'ms-playwright','chromium-1243','chrome-win64','chrome.exe')
const b=await chromium.launch({executablePath:exe,args:['--use-angle=d3d11','--ignore-gpu-blocklist','--enable-gpu','--mute-audio']})
const p=await b.newPage({viewport:{width:512,height:512}})
await p.goto('http://127.0.0.1:5464/?lab&thumb');await p.waitForFunction(()=>window.__ped?.ready(),null,{timeout:30000});await p.waitForTimeout(500)
await p.evaluate(()=>{__ped.click(':stand');__ped.view([1.5,1.75,4.2],[0.02,0.86,0.15]);__ped.scene.getObjectByName('thumb-figure').scale.setScalar(1)})
await p.waitForTimeout(400)
console.log(await p.evaluate(()=>[!!__ped.stage().shown,__ped.stage().why,__ped.text(':stand')]))
await p.evaluate(()=>{__ped.click(':lock')});await p.waitForTimeout(1500)
await p.evaluate(()=>__ped.scene.traverse(o=>{if(o.name==='thumb-figure')o.position.y=-20}));await p.waitForTimeout(200)
await p.screenshot({path:join(import.meta.dirname,'..','public','thumbnail.png')})
// the face of the copy beside the real one
const q=await b.newPage({viewport:{width:900,height:450}});await q.goto('http://127.0.0.1:5464/?lab');await q.waitForFunction(()=>window.__ped?.ready());await q.evaluate(()=>{__ped.person('user-me',{at:[0.42,0.2,0]});__ped.person('user-a',{at:[-4,0,-3]})});await q.waitForTimeout(500);await q.evaluate(()=>{__ped.click(':stand');__ped.view([0.21,1.75,1.1],[0.21,1.7,0])});await q.waitForTimeout(1500);await q.screenshot({path:join(import.meta.dirname,'..','output','face.png')})
await b.close()
