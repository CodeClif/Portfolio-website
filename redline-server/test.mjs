import assert from 'node:assert/strict'
import WebSocket from 'ws'
const url=process.argv[2]||'ws://127.0.0.1:10000/play'
function open(m){
 return new Promise((resolve,reject)=>{
 let ws=new WebSocket(url,{origin:'https://codeclif.github.io'})
 ws.msg=m=>ws.send(JSON.stringify(m))
 ws.once('open',()=>ws.msg(m))
 ws.on('error',reject)
 ws.on('message',(d,b)=>{
 if(b){ws.audio=d.length;return}
 const msg=JSON.parse(d);ws[msg.type]=msg
 if(msg.type==='roster'||msg.type==='error')resolve(ws)
 })
 })
}
const wait=ms=>new Promise(res=>setTimeout(res,ms))
const a=await open({type:'create',name:'Test A'})
const join=name=>open({type:'join',name,code:a.welcome.code})
const b=await join('Test B'),c=await join('Test C'),d=await join('Test D')
const e=await join('Test E');assert(e.error)
a.msg({type:'track',n:1});await wait(200);assert.equal(b.roster.track,1)
b.msg({type:'start'});await wait(400);assert(!b.start)
a.msg({type:'mic',on:true});a.send(Buffer.alloc(321));a.msg({type:'start'});await wait(850)
assert.equal(b.audio,321);assert.equal(b.start.track,1);assert(!a.audio)
a.close();await wait(700);assert.equal(b.roster.players[0].id,b.welcome.id)
const controls=setInterval(()=>b.msg({type:'control',boost:true}),100)
for(let i=0;i<150&&!b.results;i++)await wait(1000)
clearInterval(controls)
assert(b.results);assert.deepEqual(b.results,c.results);assert.equal(b.results.cars.length,3)
console.log('Three identical finish records after host left',b.results.cars.map(a=>a.done))
b.msg({type:'back'});await wait(650);assert.equal(c.roster.phase,'lobby')
b.close();c.close();d.close()
