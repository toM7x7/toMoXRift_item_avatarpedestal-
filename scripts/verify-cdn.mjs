// After an upload: compare every file of dist/ with the one the platform stored.
// Usage: node scripts/verify-cdn.mjs [content-hash]     (reads the CLI's own login from ~/.xrift/config.json; prints no secrets)
// While the item is still in review (PENDING) the platform gives no address for it; then pass the content hash the
// upload printed, and the files are looked up where the platform stores them (the same path as the served ones).
import {createHash} from 'node:crypto'
import {readFileSync,readdirSync,statSync} from 'node:fs'
import {homedir} from 'node:os'
import {join,relative,resolve} from 'node:path'

const here=resolve(import.meta.dirname,'..'),dist=join(here,'dist')
const id=JSON.parse(readFileSync(join(here,'.xrift','item.json'),'utf8')).id
const config=JSON.parse(readFileSync(join(homedir(),'.xrift','config.json'),'utf8'))
const token=config.token??config.accessToken??config.auth?.token
if(!token){console.log('no CLI login found');process.exit(1)}
const res=await fetch(`https://api.xrift.net/api/public/v1/items/${id}/resolve`,{headers:{authorization:`Bearer ${token}`}})
if(!res.ok){console.log('resolve failed',res.status);process.exit(1)}
const info=await res.json()
let scene=info.sceneUrl??info.item?.sceneUrl
console.log('served:',{name:info.name,version:info.versionNumber,status:info.status,hash:scene?.split('/').at(-2)})
const want=process.argv[2]
// a content hash given: look at that upload (in review, or not yet the one served)
if(want&&scene&&scene.split('/').at(-2)!==want)scene=scene.replace(/\/[0-9a-f]{12}\/remoteEntry\.js$/,`/${want}/remoteEntry.js`)
if(!scene&&want){
 // the user's folder, from any item of theirs that is served (the gorilla-robot next door)
 const other=JSON.parse(readFileSync(join(here,'..','gorilla-robo','.xrift','item.json'),'utf8')).id
 const o=await (await fetch(`https://api.xrift.net/api/public/v1/items/${other}/resolve`,{headers:{authorization:`Bearer ${token}`}})).json()
 const user=o.sceneUrl?.split('/')[4]
 if(user)scene=`https://assets.xrift.net/users/${user}/items/${id}/${want}/remoteEntry.js`
}
if(!scene){console.log('no address yet (in review): pass the content hash');process.exit(1)}
const base=scene.slice(0,scene.lastIndexOf('/')+1)
const files=[]
const walk=d=>{for(const n of readdirSync(d)){const p=join(d,n);if(statSync(p).isDirectory())walk(p);else files.push(p)}}
walk(dist)
const sha=b=>createHash('sha256').update(b).digest('hex')
const skipped=p=>/\.map$|\.d\.ts$|(^|\/)index\.html$/.test(p)
let same=0;const differ=[],missing=[]
for(const f of files){
 const rel=relative(dist,f).replace(/\\/g,'/')
 if(skipped(rel))continue
 const r=await fetch(base+rel)
 if(!r.ok){missing.push(rel+' '+r.status);continue}
 if(sha(Buffer.from(await r.arrayBuffer()))===sha(readFileSync(f)))same++;else differ.push(rel)
}
console.log({same,differ,missing})
process.exit(differ.length||missing.length?1:0)
