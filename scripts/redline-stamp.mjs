// Gives every REDLINE file an address that changes with its content, so a phone never mixes an old
// saved file with a new one. Run after any change in public/race:  node scripts/redline-stamp.mjs
// `--check` only reports. redline-server/release.test.mjs runs the check.
import {createHash} from 'node:crypto'
import {readFileSync,writeFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
const dir=fileURLToPath(new URL('../public/race/',import.meta.url)),read=f=>readFileSync(dir+f)
const files=['three.js','scene.js','physics.mjs','pace.js','assets.js','meshopt.js','icons.js','audio.js','engine.js','impulse.js','rooms.js','relay.js','diagnostics.js','drive.js','link.js','race.css']
const hash=b=>createHash('sha256').update(b).digest('hex').slice(0,8),v=Object.fromEntries(files.map(f=>[f,hash(read(f))]))
const build=hash(files.map(f=>v[f]).join())
let html=String(read('index.html')),was=html
html=html.replace(/<meta name="build"[^>]*>|(?=<link rel=stylesheet)/,`<meta name="build" content="${build}">`)
const map=JSON.stringify({imports:Object.fromEntries(files.filter(f=>/js$/.test(f)).map(f=>['./'+f,`./${f}?v=${v[f]}`]))})
html=/<script type="importmap">/.test(html)?html.replace(/<script type="importmap">[^<]*<\/script>/,`<script type="importmap">${map}</script>`):html.replace(/(<meta name="build"[^>]*>)/,`$1<script type="importmap">${map}</script>`)
html=html.replace(/(href|src)="?\.\/([\w.-]+\.(?:mjs|js|css))(?:\?v=\w+)?"?/g,(m,a,f)=>v[f]?`${a}="./${f}?v=${v[f]}"`:m)
if(process.argv.includes('--check')){if(html!==was){console.error('REDLINE stamps are out of date. Run: node scripts/redline-stamp.mjs');process.exit(1)}console.log('REDLINE build',build)}
else{writeFileSync(dir+'index.html',html);console.log('REDLINE build',build)}
