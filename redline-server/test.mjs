// Four real connections against a real server.
//   node test.mjs                 starts its own server from this folder, on its own port
//   node test.mjs wss://host/play tests one that is already running
// It never trusts that a server is up to date: it asks for the physics code and compares race times
// with a race worked out here, from the physics file on disk.
import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {cpSync,mkdtempSync,readFileSync,writeFileSync,symlinkSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join as path} from 'node:path'
import {fileURLToPath} from 'node:url'
import WebSocket from 'ws'
const here=fileURLToPath(new URL('.',import.meta.url)),mine=await import(new URL('../public/race/physics.mjs',import.meta.url))
const wait=ms=>new Promise(res=>setTimeout(res,ms))
function boot(dir){return new Promise((resolve,reject)=>{const p=spawn(process.execPath,['server.mjs'],{cwd:dir,env:{...process.env,PORT:'0'}});p.stdout.on('data',d=>{const m=/on (\d+) physics (\w+)/.exec(d);if(m)resolve({p,url:`ws://127.0.0.1:${m[1]}/play`,physics:m[2]})});p.stderr.on('data',d=>reject(Error(String(d))));p.on('exit',c=>c&&reject(Error('server stopped '+c)))})}
const client=url=>m=>new Promise((resolve,reject)=>{
 const ws=new WebSocket(url,{origin:'https://codeclif.github.io'});ws.frames=[]
 ws.msg=m=>ws.send(JSON.stringify(m));ws.once('open',()=>ws.msg(m));ws.on('error',reject)
 ws.on('message',(d,b)=>{if(b){ws.audio=d.length;return}const msg=JSON.parse(d);ws[msg.type]=msg;if(msg.type==='frame')ws.frames.push(msg);if(msg.type==='roster'||msg.type==='error')resolve(ws)})
})
// The same race, worked out locally: three cars left on the grid slots, the first holding boost.
function expected(P,trackNo,slots){
 const w=P.newWorld(trackNo),cars=P.grid(slots.map(id=>({id}))).filter(a=>a.id!=='gone');let t=-3,deadline=150
 while(t<deadline&&!cars.every(a=>a.done)){P.update(cars,t>=-2.9?{b:{boost:true}}:{},t,P.step,w);w.events=[];t+=P.step;if(cars.some(a=>a.done))deadline=Math.min(deadline,t+20)}
 return cars.map(a=>a.done)
}
async function race(url,full){
 const open=client(url),a=await open({type:'create',name:'Test A'}),join=name=>open({type:'join',name,code:a.welcome.code}),b=await join('Test B'),c=await join('Test C'),d=await join('Test D')
 const e=await join('Test E');assert(e.error)
 a.msg({type:'track',n:1});await wait(200);assert.equal(b.roster.track,1)
 if(full){b.msg({type:'start'});await wait(400);assert(!b.start);a.msg({type:'mic',on:true});a.send(Buffer.alloc(321))}
 const hold=setInterval(()=>b.msg({type:'control',boost:true}),100)
 a.msg({type:'start'});await wait(850);assert.equal(b.start.track,1);if(full){assert.equal(b.audio,321);assert(!a.audio)}
 a.close();await wait(700);assert.equal(b.roster.players[0].id,b.welcome.id)
 for(let i=0;i<150&&!b.results;i++)await wait(1000)
 clearInterval(hold);assert(b.results);assert.deepEqual(b.results,c.results);assert.equal(b.results.cars.length,3)
 const physics=b.welcome.physics;b.msg({type:'back'});await wait(650);assert.equal(c.roster.phase,'lobby');b.close();c.close();d.close()
 return {times:b.results.cars.map(a=>a.done),physics}
}
const near=(a,b)=>a.every((v,i)=>Math.abs(v-b[i])<.25),say=t=>t.map(v=>v?v.toFixed(2):'DNF').join('  ')
const given=process.argv[2],s=given?{url:given}:await boot(here)
// A copy of the server with one physics number changed must be caught, or this test proves nothing.
let odd,dir
if(!given){dir=mkdtempSync(path(tmpdir(),'redline-'));for(const f of ['server.mjs','package.json'])cpSync(path(here,f),path(dir,f));symlinkSync(path(here,'node_modules'),path(dir,'node_modules'))
 const src=readFileSync(path(here,'physics.mjs'),'utf8'),changed=src.replace(',G=13.6',',G=15.5');assert.notEqual(src,changed);writeFileSync(path(dir,'physics.mjs'),changed);odd=await boot(dir)}
try{
 const want=expected(mine,1,['gone','b','c','d']),[real,other]=await Promise.all([race(s.url,true),odd&&race(odd.url,false)])
 console.log('physics on disk',mine.fingerprint(),' server',real.physics);console.log('worked out here ',say(want));console.log('server          ',say(real.times))
 assert.equal(real.physics,mine.fingerprint(),'The server is running different physics');assert(near(real.times,want),'The server race does not match this physics')
 if(other){console.log('altered server  ',say(other.times),other.physics);assert.notEqual(other.physics,mine.fingerprint());assert(!near(other.times,want),'This test cannot see a physics change')}
 console.log('Server runs the physics on disk; four players, voice, host leaving and results verified')
}finally{s.p?.kill();odd?.p.kill();if(dir)rmSync(dir,{recursive:true,force:true})}
