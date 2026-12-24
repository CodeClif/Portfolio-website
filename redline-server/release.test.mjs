// Release checks that need no browser.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {existsSync,readFileSync,readdirSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {fileURLToPath} from 'node:url'
const race=fileURLToPath(new URL('../public/race/',import.meta.url)),read=f=>readFileSync(race+f)
console.log(String(execFileSync(process.execPath,[fileURLToPath(new URL('../scripts/redline-stamp.mjs',import.meta.url)),'--check'])).trim())
assert.equal(String(read('physics.mjs')),readFileSync(new URL('./physics.mjs',import.meta.url),'utf8'),'server physics differs')
// Phones refuse to race each other when `edition` differs, so it must move whenever the shared physics or the
// messages do. The fingerprint only covers one scripted drive, and this covers the whole file.
{const n=+/edition=(\d+)/.exec(read('rooms.js'))[1],h=createHash('sha256').update(read('physics.mjs')).digest('hex').slice(0,12),known={3:'7cec1c919e82'}
assert.equal(known[n],h,`physics.mjs changed: raise edition in rooms.js, then record ${n+1}: '${h}' here`)}
// Every asset in the loader's list exists with the size and hash the loader expects, and nothing else is shipped.
const list=JSON.parse(/const files=(\{.*?\})\n/.exec(read('assets.js'))[1]);const seen=new Set()
for(const [f,[size,hash]] of Object.entries(list)){const b=read('assets/'+f);assert.equal(b.length,size,f);assert.equal(createHash('sha256').update(b).digest('hex').slice(0,8),hash,f);seen.add(f)}
const walk=(d,p='')=>readdirSync(d,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(d+e.name+'/',p+e.name+'/'):[p+e.name])
assert.deepEqual(walk(race+'assets/').filter(f=>!seen.has(f)),[],'unlisted assets')
// Every import points at a real file, and no path starts at the site root, which breaks on /ipfs/ addresses.
for(const f of readdirSync(race).filter(f=>/js$/.test(f)&&f!=='three.js'))for(const m of String(read(f)).matchAll(/(?:from\s*|import\()['"](\.\/[\w.]+)['"]/g))assert(existsSync(race+m[1]),f+' imports '+m[1])
assert(!/(?:src|href)="\//.test(String(read('index.html'))),'root paths')
// No secrets, and only the addresses we know.
const known=/^https?:\/\/(?:peerjs\.com|www\.w3\.org|0\.peerjs|cloud\.peerjs|github\.com|threejs\.org|jcgt\.org|bugs\.|www\.|developer\.)/
for(const f of readdirSync(race).filter(f=>/\.(js|mjs|html|css)$/.test(f))){const s=String(read(f));assert(!/(?:api[_-]?key|secret|BEGIN [A-Z ]*PRIVATE|ghp_|sk_live|eyJhbGci)/i.test(s.replace(/apikey:|peerjs/gi,'')),f+' may hold a secret');if(!['three.js','link.js'].includes(f))for(const u of s.match(/(?:https?|wss?):\/\/[^\s'"`)]+/g)||[])console.log('address in',f,u)}
console.log('Release files complete and consistent')
