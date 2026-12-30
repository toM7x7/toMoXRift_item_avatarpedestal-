// Guard against accidentally shipping lab assets or hooks. This inspects this item only,
// not the avatar data that XRift itself makes available on each participant's device.
import {readFileSync,readdirSync} from 'node:fs'
import {join,resolve} from 'node:path'

const root=resolve(import.meta.dirname,'..')
const dist=join(root,'dist')
const files=readdirSync(dist,{withFileTypes:true})
const scripts=['remoteEntry.js',/^__federation_expose_Item-[\w-]+\.js$/,/^__federation_fn_import-[\w-]+\.js$/]
const forbidden=[
 ['lab hook',/\b__ped(?:estalDev)?\b/],
 ['local path',/\/@fs\/|[a-z]:[\\/](?!\/)|xrift-avatar-pose-control|dev-assets|file:\/\//i],
 ['model or bundled loader',/[\w/.-]\.(?:vrm|glb|gltf)\b|@pixiv\/three-vrm|VRMLoaderPlugin|class GLTFLoader|^glTF/i],
 ['embedded data or source map',/data:[\w.+-]+\/|;base64,|sourceMappingURL\s*=/i],
 ['unexpected request or storage',/\b(?:fetch\s*\((?!["']https:\/\/assets\.xrift\.net\/["']\s*\+\s*path,)|XMLHttpRequest|WebSocket|sendBeacon|localStorage|sessionStorage|indexedDB|caches\.)/],
]

// Keep the list closed. A new output (including a directory or symlink) needs explicit review.
const names=files.filter(f=>f.isFile()).map(f=>f.name)
const errors=[]
if(files.length!==scripts.length+1)errors.push('unexpected number of files or folders')
for(const pattern of scripts){
 const found=names.filter(name=>typeof pattern==='string'?name===pattern:pattern.test(name))
 if(found.length!==1){errors.push(`expected one ${pattern}`);continue}
 const js=readFileSync(join(dist,found[0]),'utf8')
 for(const [reason,test] of forbidden)if(test.test(js))errors.push(`${found[0]} contains ${reason}`)
}
if(!names.includes('thumbnail.png'))errors.push('missing thumbnail.png')
else{
 const image=readFileSync(join(dist,'thumbnail.png'))
 if(!image.equals(readFileSync(join(root,'public','thumbnail.png'))))errors.push('thumbnail differs from public/thumbnail.png')
 if(image.length<24||image.toString('hex',0,8)!=='89504e470d0a1a0a'||image.readUInt32BE(16)!==512||image.readUInt32BE(20)!==512)
  errors.push('expected a 512 x 512 PNG')
}
if(errors.length){
 console.error('check:dist failed\n'+errors.join('\n'))
 process.exitCode=1
}else console.log('check:dist OK — three federation scripts and matching 512 x 512 thumbnail')
