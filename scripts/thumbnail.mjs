// Render the actual stand. The studio never loads any personal avatars.
import {chromium} from 'playwright'
import {existsSync,mkdirSync} from 'node:fs'
import {join} from 'node:path'
import assert from 'node:assert/strict'

const root=join(import.meta.dirname,'..')
mkdirSync(join(root,'output'),{recursive:true})
const exe=join(process.env.LOCALAPPDATA??'','ms-playwright','chromium-1243','chrome-win64','chrome.exe')
const browser=await chromium.launch({executablePath:existsSync(exe)?exe:undefined,args:['--use-angle=d3d11','--ignore-gpu-blocklist','--enable-gpu','--mute-audio']})
try{
 for(const group of [false,true]){
  const page=await browser.newPage({viewport:group?{width:1280,height:800}:{width:512,height:512}})
  const models=[]
  page.on('request',r=>{if(/\.(?:vrm|gltf|glb)(?:[?#]|$)/i.test(r.url()))models.push(r.url())})
  const url='http://127.0.0.1:5464/?lab&thumb'+(group?'&group':'')
  await page.goto(url)
  await page.waitForFunction(()=>window.__ped?.ready())
  await page.evaluate(group=>{
   __ped.time(1234)
   __ped.view(group?[0,1.68,4.42]:[2.12,1.87,3.72],[0,0.725,0.14])
   __ped.click(':stand')
  },group)
  await page.waitForFunction(()=>__ped.stage().shown&&__ped.text(':lock'))
  await page.evaluate(()=>__ped.click(':lock'))
  await page.waitForFunction(()=>__ped.hook.state().up.open)
  if(group){
   await page.evaluate(()=>__ped.hook.put(null,['user-a','user-b']))
   await page.waitForFunction(()=>__ped.stage().worn.size===2&&[...__ped.stage().worn.values()].every(w=>w.status==='worn'))
   // Pose the two lab visitors. The real item reads and transfers their arms.
   await page.evaluate(()=>{
    const {THREE,stage}=__ped
    function point(bone,child,x,y,z){
     const q=new THREE.Quaternion(),v=new THREE.Vector3()
     const start=bone.getWorldPosition(v)
     const from=child.getWorldPosition(new THREE.Vector3()).sub(start).normalize()
     const turn=q.setFromUnitVectors(from,new THREE.Vector3(x,y,z).normalize())
     const parent=bone.parent.getWorldQuaternion(new THREE.Quaternion())
     bone.quaternion.premultiply(parent.clone().invert().multiply(turn).multiply(parent))
     bone.updateWorldMatrix(true,true)
    }
    for(const [id,worn] of stage().worn){
     const b=worn.reading.selection.rig.bones
     for(const side of ['left','right']){
      const upper=b[side+'UpperArm'],lower=b[side+'LowerArm'],hand=b[side+'Hand']
      const s=upper.getWorldPosition(new THREE.Vector3()).x>b.hips.getWorldPosition(new THREE.Vector3()).x?1:-1
      const wave=id==='user-a'&&s<0,show=id==='user-b'&&s<0
      point(upper,lower,s*(wave?1:show?0.6:0.24),wave?0.15:-1,0.09)
      point(lower,hand,s*(wave?0.15:show?1:0.05),wave?1:show?0.44:-1,0.31)
     }
    }
   })
  }
  await page.waitForTimeout(900)
  assert.ok(models.length&&models.every(url=>url.includes('/mannequin.glb')),'only the mannequin may be in a public capture')
  const path=group?join(root,'output','meeting.png'):join(root,'public','thumbnail.png')
  await page.screenshot({path})
  console.log('PASS',path)
  await page.close()
 }
}finally{await browser.close()}
