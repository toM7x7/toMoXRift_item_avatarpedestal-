// Checks and pictures on the lab page (the dev server must be running on 5464). node scripts/capture.mjs
import {chromium} from 'playwright'
import {mkdirSync} from 'node:fs'
import {join} from 'node:path'
const OUT=join(import.meta.dirname,'..','output','capture');mkdirSync(OUT,{recursive:true})
const exe=join(process.env.LOCALAPPDATA,'ms-playwright','chromium-1243','chrome-win64','chrome.exe')
const browser=await chromium.launch({executablePath:exe,args:['--use-angle=d3d11','--ignore-gpu-blocklist','--enable-gpu','--mute-audio']})
let bad=0;const errors=[]
const check=(n,ok,d)=>{if(!ok)bad++;console.log(ok?'PASS':'FAIL',n,d===undefined?'':JSON.stringify(d))}
const open=async(q='lab',size={width:1000,height:760})=>{
 const page=await browser.newPage({viewport:size})
 page.on('pageerror',e=>errors.push(String(e)))
 page.on('console',m=>{if(/deprecated/i.test(m.text()))return;if(/LookAtDegreeMap/.test(m.text()))return;if(m.type()==='error'||(m.type()==='warning'))errors.push(m.text())})
 await page.goto('http://127.0.0.1:5464/?'+q)
 if(!q.includes('preview'))await page.waitForFunction(()=>window.__ped?.ready(),null,{timeout:40000});else await page.waitForTimeout(2500)
 await page.waitForTimeout(500)
 return page
}
const ev=(p,f,a)=>p.evaluate(f,a),wait=(p,ms=500)=>p.waitForTimeout(ms),shot=(p,n)=>p.screenshot({path:join(OUT,n+'.png')})
const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2])
/** how different a region of the picture is from flat sky: the share of pixels that are not the background */
const ink=async(p,x,y,w,h)=>{const b=await p.screenshot({clip:{x,y,width:w,height:h}});return p.evaluate(async d=>{const i=new Image();i.src='data:image/png;base64,'+d;await i.decode();const c=document.createElement('canvas');c.width=i.width;c.height=i.height;const g=c.getContext('2d');g.drawImage(i,0,0);const a=g.getImageData(0,0,c.width,c.height).data;let n=0;for(let k=0;k<a.length;k+=4)if(Math.abs(a[k]-a[0])+Math.abs(a[k+1]-a[1])+Math.abs(a[k+2]-a[2])>40)n++;return n/(a.length/4)},b.toString('base64'))}
const lowerDir=(a,b)=>{const d=[b[0]-a[0],b[1]-a[1],b[2]-a[2]],l=Math.hypot(...d);return d.map(x=>x/l)}
const angle=(a,b)=>Math.acos(Math.max(-1,Math.min(1,a[0]*b[0]+a[1]*b[1]+a[2]*b[2])))*180/Math.PI

{ // ---- my avatar up, worn by the others ----
 const p=await open()
 const before=await ev(p,()=>__ped.bodies())
 check('empty: the stand offers to put mine up',await ev(p,()=>__ped.text(':stand'))==='いまの自分の姿を飾る')
 await ev(p,()=>__ped.person('user-me',{blink:1}));await wait(p,200)
 await ev(p,()=>__ped.click(':stand'));await wait(p,100);await ev(p,()=>__ped.person('user-me',{blink:0}));await wait(p,500)
 await shot(p,'up')
 check('up: shown',await ev(p,()=>!!__ped.stage().shown))
 check('up: blink opened again',await ev(p,()=>__ped.stage().look.parts.every(x=>!x.morph||x.morph.every(v=>v<0.01))))
 check('scene: no extra skeleton between renders',await ev(p,()=>__ped.bodies())===before)
 const feet=await ev(p,()=>[__ped.shownBone('leftFoot'),__ped.shownBone('rightFoot'),__ped.stage().shown.info.ankleHeight])
 check('up: stands on the stand',Math.abs(feet[0][1]-0.2-feet[2])<0.02,feet.map(x=>Array.isArray(x)?x[1]:x))
 check('up: a tail hangs behind, at rest',await ev(p,()=>{const b=__ped.stage().shown.root.getObjectByName('Character1_Tail_4');return !b||new __ped.THREE.Vector3().setFromMatrixPosition(b.matrixWorld).z<-0.3}))
 // private at first
 await ev(p,()=>__ped.hook.put(null,['user-a']));await wait(p)
 check('locked: nobody else can take it',await ev(p,()=>__ped.stage().worn.size)===0)
 await ev(p,()=>{__ped.click(':lock');__ped.hook.put(null,['user-a','user-b'])});await wait(p)
 check('open: two wear it',await ev(p,()=>[...__ped.stage().worn.values()].map(w=>w.status).join())==='worn,worn')
 for(const m of ['idle','walk','wave','sit','crouch']){
  await ev(p,m=>{__ped.person('user-b',{motion:m,at:[-1.2,0,1.3]});__ped.person('user-a',{at:[-3.4,0,-1]});__ped.person('user-me',{at:[1.3,0,1.3],motion:m})},m);await wait(p,650)
  await shot(p,'worn-'+m)
  const r=await ev(p,()=>Object.fromEntries(['hips','leftUpperArm','leftLowerArm','leftHand','rightUpperArm','rightLowerArm','rightHand','leftUpperLeg','leftLowerLeg','leftFoot','rightUpperLeg','rightLowerLeg','rightFoot'].map(b=>[b,[__ped.bone('user-b',b),__ped.wornBone('user-b',b)]])))
  let worst=0;for(const [a,b] of [['leftUpperArm','leftLowerArm'],['leftLowerArm','leftHand'],['rightUpperArm','rightLowerArm'],['rightLowerArm','rightHand'],['leftUpperLeg','leftLowerLeg'],['leftLowerLeg','leftFoot'],['rightUpperLeg','rightLowerLeg'],['rightLowerLeg','rightFoot']])worst=Math.max(worst,angle(lowerDir(r[a][0],r[b][0]),lowerDir(r[a][1],r[b][1])))
  check(m+': limbs point the same way (deg)',worst<16,Math.round(worst*10)/10)
  check(m+': feet neither sink nor float',Math.abs(Math.min(r.leftFoot[1][1],r.rightFoot[1][1]))<0.35&&Math.min(r.leftFoot[1][1],r.rightFoot[1][1])>0.02,Math.round(Math.min(r.leftFoot[1][1],r.rightFoot[1][1])*1000)/1000)
 }
 await ev(p,()=>{__ped.person('user-b',{motion:'wave',yaw:1.2});__ped.view([0,1.4,4.6],[-0.6,0.8,0])});await wait(p);await shot(p,'worn-turned')
 // the owner changes clothes: the platform throws the old avatar away
 await ev(p,()=>{__ped.view([0,1.4,4.6],[0,0.9,0]);__ped.person('user-b',{motion:'idle',yaw:Math.PI});__ped.person('user-me',{file:'yoshida.vrm',motion:'idle'})})
 await p.waitForFunction(()=>__ped.ready());await wait(p,800);await shot(p,'owner-changed')
 check('owner changed: the look stays up',await ink(p,470,130,60,200)>0.5,await ink(p,470,130,60,200))
 // the item is built again after the owner has changed: the look must not be taken again from the new avatar
 await ev(p,()=>__ped.rebuild());await wait(p,1500);await shot(p,'owner-changed-rebuilt')
 check('rebuilt after the change: the same look is still up',await ev(p,()=>!!__ped.stage().shown)&&await ink(p,470,130,60,200)>0.5,[await ev(p,()=>__ped.stage().why),await ink(p,470,130,60,200)])
 await ev(p,()=>__ped.click(':step'));await wait(p)
 check('I take it myself: the step',[await ev(p,()=>__ped.text(':step')),await ev(p,()=>__ped.stage().worn.get('user-me')?.status)].join()==='もとの姿に戻る,worn')
 await shot(p,'i-wear')
 check('key strip shown',await ev(p,()=>document.querySelector('[data-testid="pedestal-hint"]')?.textContent.includes('もとの姿に戻る')))
 // through my own eyes, looking ahead and down; then the photo camera while still "first person"
 await ev(p,()=>{__ped.person('user-me',{at:[1.3,0,2]});__ped.view([0,0,0],[1.3,0.5,6],true)});await wait(p);await shot(p,'fp-ahead')
 check('first person: own view',await ev(p,()=>__ped.stage().worn.get('user-me').measured.own)===true)
 await ev(p,()=>__ped.view([0,0,0],[1.3,0,2.35],true));await wait(p);await shot(p,'fp-down')
 const mirror=await ev(p,async()=>{const {scene,gl,THREE}=__ped,rt=new THREE.WebGLRenderTarget(400,500),c=new THREE.PerspectiveCamera(50,0.8,0.1,50);c.layers.enable(10);c.position.set(1.3,1.2,-0.9);c.lookAt(1.3,0.9,2);c.updateMatrixWorld()
  const probe=new THREE.Mesh(new THREE.BoxGeometry(0.1,0.1,0.1),new THREE.MeshBasicMaterial());probe.position.set(1.3,0.9,1.0);probe.frustumCulled=false;let head=null,out=null,done=false
  probe.onBeforeRender=()=>{if(done)return;done=true;const was=gl.getRenderTarget();gl.setRenderTarget(rt);gl.render(scene,c);const w=__ped.stage().worn.get('user-me');head=null;gl.setRenderTarget(was);out=w.puppet.rig.bones.head.scale.x}
  scene.add(probe);await new Promise(r=>setTimeout(r,200));scene.remove(probe)
  const px=new Uint8Array(400*500*4);gl.readRenderTargetPixels(rt,0,0,400,500,px);const cv=document.createElement('canvas');cv.width=400;cv.height=500;const g=cv.getContext('2d'),im=g.createImageData(400,500);for(let y=0;y<500;y++)im.data.set(px.subarray((499-y)*1600,(500-y)*1600),y*1600);for(let i=3;i<im.data.length;i+=4)im.data[i]=255;g.putImageData(im,0,0);return {after:out,url:cv.toDataURL()}})
 const {writeFileSync}=await import('node:fs');writeFileSync(join(OUT,'mirror.png'),Buffer.from(mirror.url.split(',')[1],'base64'))
 check('mirror: the head is folded again after it',mirror.after<0.01,mirror.after)
 await ev(p,()=>__ped.view([1.3,1.2,4.6],[1.3,0.9,2],true,true));await wait(p);await shot(p,'selfie')
 check('selfie: drawn as others see it',await ev(p,()=>__ped.stage().worn.get('user-me').measured.own)===false)
 await ev(p,()=>window.dispatchEvent(new KeyboardEvent('keydown',{code:'KeyB',bubbles:true,cancelable:true})));await wait(p)
 check('B: back to myself',await ev(p,()=>!__ped.stage().worn.has('user-me')))
 // up and down again and again: nothing may pile up
 await ev(p,()=>{__ped.view([0,1.4,4.6],[0,0.9,0]);__ped.click(':stand')});await wait(p)
 check('taken down',await ev(p,()=>!__ped.stage().look&&__ped.stage().worn.size===0&&__ped.hook.state().up.who===null))
 const mem=async()=>ev(p,()=>__ped.memory()),cycle=async()=>{await ev(p,()=>__ped.click(':stand'));await wait(p,250);await ev(p,()=>__ped.click(':stand'));await wait(p,250)}
 await cycle();const m0=await mem();for(let i=0;i<5;i++)await cycle();const m1=await mem()
 check('memory: nothing piles up',m1.geometries<=m0.geometries&&m1.textures<=m0.textures,{m0,m1})
 await p.close()
}
{ // ---- somebody else's look; I arrive, the owner changes or leaves ----
 const p=await open('lab&a=female004_20250310221401.vrm&me=yoshida.vrm&b=toMo001.vrm')
 await ev(p,()=>__ped.hook.put({who:'user-a',name:'Aさん',open:false,sign:null}));await wait(p,900)
 check('remote owner: the look is up',await ev(p,()=>!!__ped.stage().look),await ev(p,()=>__ped.stage().why))
 check('remote owner: texts',[await ev(p,()=>__ped.text(':stand')),await ev(p,()=>__ped.text(':step')),await ev(p,()=>__ped.text(':lock'))].join()==='user-aさんの展示,飾った人だけが変われます,',await ev(p,()=>[__ped.text(':stand'),__ped.text(':step'),__ped.text(':lock')]))
 await ev(p,()=>__ped.click(':step'));await wait(p,300)
 check('remote owner: I cannot take it while locked',await ev(p,()=>__ped.hook.state().worn.who.length)===0)
 await ev(p,()=>__ped.hook.put({open:true}));await wait(p,300);await ev(p,()=>__ped.click(':step'));await wait(p,600);await shot(p,'remote-open')
 check('remote owner: open, I take it',await ev(p,()=>__ped.stage().worn.get('user-me')?.status)==='worn')
 await ev(p,()=>__ped.hook.put({open:false}));await wait(p,300)
 check('remote owner: locked again, I am let go',await ev(p,()=>__ped.stage().worn.size)===0)
 // a late arrival: the state says one body, the owner wears another
 await ev(p,()=>__ped.hook.put({who:'user-a',open:true,sign:[0.2,0.1,0.1,100]},[]));await wait(p,1200);await shot(p,'late-changed')
 check('late: another avatar now, nothing shown',await ev(p,()=>!__ped.stage().look&&__ped.text(':stand').includes('着替えた')),await ev(p,()=>__ped.text(':stand')))
 // the same bones in other clothes: the skin has another number of points
 const sign=await ev(p,async()=>{__ped.hook.put({who:'user-a',name:'Aさん',open:true,sign:null},[]);await new Promise(r=>setTimeout(r,1200));return __ped.stage().look.sign})
 check('sign: bones and points',sign.length===4&&sign[3]>100,sign)
 await ev(p,g=>__ped.hook.put({who:'user-a',name:'Aさん',open:true,sign:[g[0],g[1],g[2],g[3]+7]},[]),sign);await wait(p,1200)
 check('late: same bones, other clothes, nothing shown',await ev(p,()=>!__ped.stage().look&&__ped.text(':stand').includes('着替えた')))
 await ev(p,g=>__ped.hook.put({who:'user-a',name:'Aさん',open:true,sign:g},[]),sign);await wait(p,1200)
 check('late: the very same avatar is shown',await ev(p,()=>!!__ped.stage().look))
 await ev(p,()=>__ped.hook.put({who:'user-a',name:'Aさん',open:true,sign:null},['user-me','user-b']));await wait(p,1200)
 check('a remote event cannot dress me',await ev(p,()=>!__ped.stage().worn.has('user-me')&&__ped.stage().worn.has('user-b')))
 await ev(p,()=>__ped.click(':figure'));await wait(p)
 await ev(p,()=>__ped.leave('user-b'));await p.waitForTimeout(16500)
 check('a wearer left: let go',(await ev(p,()=>__ped.hook.state().worn.who)).join()==='user-me',await ev(p,()=>__ped.hook.state().worn.who))
 // the owner leaves: the look stays up, and I can still take it; anybody may clear the stand
 await ev(p,()=>__ped.leave('user-a'));await p.waitForTimeout(7000);await shot(p,'owner-left')
 check('the owner left: the look stays up, still worn',await ev(p,()=>!!__ped.stage().shown&&__ped.hook.state().up.who==='user-a'&&__ped.stage().worn.get('user-me')?.status==='worn'),await ev(p,()=>__ped.text(':stand')))
 check('the owner left: texts',(await ev(p,()=>__ped.text(':stand'))).includes('退室中')&&await ev(p,()=>__ped.text(':step'))==='もとの姿に戻る')
 await ev(p,()=>__ped.rebuild());await wait(p,1500)
 check('the owner left, rebuilt: still up',await ev(p,()=>!!__ped.stage().shown))
 // (a rebuilt item waits for the room to settle before it calls anybody gone)
 await p.waitForTimeout(16500)
 check('the owner left, rebuilt: still up after the wait',await ev(p,()=>!!__ped.stage().shown&&__ped.text(':stand').includes('退室中')))
 await ev(p,()=>__ped.click(':stand'));await wait(p,400)
 check('the owner left: anybody clears it',await ev(p,()=>__ped.hook.state().up.who===null&&!__ped.stage().shown&&__ped.hook.state().worn.who.length===0))
 // somebody who arrives after the owner has left has nothing to draw
 await ev(p,()=>__ped.hook.put({who:'user-gone',name:'C',open:true,sign:null},[]));await p.waitForTimeout(6500)
 check('arrived after the owner left: said so',await ev(p,()=>!__ped.stage().look&&__ped.text(':stand').includes('退室中のため')&&__ped.text(':step').includes('退室中')),await ev(p,()=>[__ped.text(':stand'),__ped.text(':step')]))
 await p.close()
}
{ // ---- every avatar on this machine can go up; put up in first person ----
 for(const f of ['toMo001.vrm','yoshida.vrm','female004_20250310221401.vrm','4dlavatar_002_20240228231555.vrm']){
  const p=await open('lab&me='+f)
  await ev(p,()=>__ped.view([0,0,0],[0,1,0],true));await wait(p,300)
  await ev(p,()=>__ped.click(':stand'));await wait(p,300)
  await ev(p,()=>__ped.view([0,1.3,3.4],[0,0.75,0]));await wait(p,500);await shot(p,'kind-'+f.split(/[_.]/)[0])
  check('first person put-up, drawn: '+f.slice(0,9),await ev(p,()=>!!__ped.stage().shown)&&await ink(p,440,150,120,300)>0.1,await ink(p,440,150,120,300))
  await p.close()
 }
}
{const p=await open('lab&preview');await shot(p,'preview');await p.close()}
check('no errors or warnings',errors.length===0,[...new Set(errors)].slice(0,5))
await browser.close()
console.log(bad?`${bad} FAILED`:'ALL PASS')
process.exitCode=bad?1:0
