import http from 'node:http'
import {randomBytes,randomUUID} from 'node:crypto'
import {WebSocketServer} from 'ws'
import {grid,update,step,loadout,carId,newWorld,snapshot,trackId,fingerprint} from './physics.mjs'
const physics=fingerprint()
const rooms=new Map(),allowed=new Set(['https://clifcode.eth.limo','https://codeclif.github.io','https://clifcode.eth.link','https://clifcode.eth','https://clifcode.com'])
if(process.env.LOCAL_TEST==='1')allowed.add('http://127.0.0.1:8888')
const server=http.createServer((req,res)=>{
 res.writeHead(req.url==='/health'?200:404,{'Content-Type':'text/plain','Cache-Control':'no-store'})
 res.end(req.url==='/health'?'Redline 1 '+physics:'Not found')
})
const wss=new WebSocketServer({server,path:'/play',maxPayload:1024,perMessageDeflate:false,verifyClient:({origin})=>allowed.has(origin)})
function token(){
 let key
 do key=Array.from(randomBytes(8),n=>'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[n%32]).join('')
 while(rooms.has(key))
 return key
}
function send(c,m){if(c.readyState===1)c.send(JSON.stringify(m))}
function all(r,m){for(const c of r.sockets)send(c,m)}
function roster(r){all(r,{type:'roster',players:r.sockets.map(c=>c.player),phase:r.phase,track:r.track})}
function fail(c,message){send(c,{type:'error',message});c.close(1008)}
function start(r){
 r.phase='race';r.elapsed=-3;r.deadline=150;r.world=newWorld(r.track);r.cars=grid(r.sockets.map(c=>c.player));r.inputs={};r.next=0
 r.started=performance.now()
 all(r,{type:'start',track:r.track,cars:r.cars})
}
function remove(c){
 let r=c.room;if(!r)return
 c.room=null;r.sockets=r.sockets.filter(s=>s!==c)
 if(!r.sockets.length){rooms.delete(r.key);return}
 if(r.phase==='race')r.cars=r.cars.filter(a=>a.id!==c.player.id)
 roster(r)
}
wss.on('connection',c=>{
 if(wss.clients.size>240)return fail(c,'Server full. Try again soon.')
 c.alive=true;c.on('pong',()=>c.alive=true)
 c.on('error',()=>c.terminate());c.on('close',()=>remove(c))
 let last=Date.now(),budget=100
 const expiry=setTimeout(()=>{if(!c.room)c.terminate()},12000)
 c.once('close',()=>clearTimeout(expiry))
 c.on('message',(data,binary)=>{
  const now=Date.now();budget=Math.min(100,budget+(now-last)*.095)-1;last=now
  // After a dead spot every held-back message lands at once. Steering is always taken; the rest waits; only a real flood is cut off.
  if(budget<-1400)return c.terminate()
  let r=c.room
  if(binary){
   if(budget<0)return
   if(!r||!c.player.talking||data.length!==321)return
   data[0]=r.sockets.indexOf(c)
   for(let s of r.sockets)if(s!==c&&!s.silent&&s.readyState===1&&s.bufferedAmount<16000)s.send(data,{binary:true})
   return
  }
  let m
  try{m=JSON.parse(data)}catch{return c.terminate()}
  if(!m||typeof m!=='object'||budget<0&&m.type!=='control')return
  if(!r){
   if(m.type==='create'){
    if(rooms.size>=100)return fail(c,'No rooms available. Try later.')
    const key=token();r={key,sockets:[],phase:'lobby',track:0,activity:now};rooms.set(key,r)
   }else if(m.type==='join'){
    r=rooms.get(m.code)
    if(!r)return fail(c,'Room not found. Check the code.')
    if(r.phase!=='lobby')return fail(c,'Race underway. Try again after the finish.')
    if(r.sockets.length>=4)return fail(c,'All four places are taken.')
   }else return c.terminate()
   c.room=r;c.player={id:randomUUID(),name:typeof m.name==='string'&&m.name.trim()?m.name.trim().slice(0,16):'Driver '+(r.sockets.length+1),kit:loadout(m.kit),car:carId(m.car),talking:false}
   r.sockets.push(c);r.activity=now;send(c,{type:'welcome',id:c.player.id,code:r.key,physics});roster(r);return
  }
  if(m.type==='start'&&c===r.sockets[0]&&r.phase==='lobby'&&r.sockets.length>=2)start(r)
  if(m.type==='back'&&c===r.sockets[0]&&r.phase==='results'){r.phase='lobby';roster(r)}
  if(m.type==='track'&&c===r.sockets[0]&&r.phase==='lobby'){r.track=trackId(m.n);roster(r)}
  if(m.type==='mic'){c.player.talking=m.on===true;roster(r)}
  if(m.type==='sound')c.silent=!!m.silent
  if(m.type==='control'&&r.phase==='race'){
    r.inputs[c.player.id]={steer:Math.max(-1,Math.min(1,+m.steer||0)),brake:m.brake===true,boost:m.boost===true,fire:m.fire===true||(r.inputs[c.player.id]?.fire??false),at:r.elapsed}
  }
  r.activity=now
 })
})
setInterval(()=>{
 for(let r of rooms.values()){
  if(r.phase!=='race')continue
  let target=(performance.now()-r.started)/1000-3
  for(let a of r.cars)if(r.elapsed-r.inputs[a.id]?.at>.65)delete r.inputs[a.id]
  for(let n=0;r.elapsed+step<=target&&n<60;n++){
   update(r.cars,r.inputs,r.elapsed,step,r.world);if(r.elapsed>=0){for(const k in r.inputs)r.inputs[k].fire=false}
   r.elapsed+=step
  }
  if(r.cars.some(a=>a.done))r.deadline=Math.min(r.deadline,r.elapsed+20)
  if(r.elapsed>=r.deadline||r.cars.every(a=>a.done)){
   r.phase='results';all(r,{type:'results',cars:r.cars});roster(r);continue
  }
  if(target>=r.next-3){
   r.next=target+3+.05
   const frame=JSON.stringify(snapshot(r.cars,r.world,r.elapsed))
   for(let c of r.sockets)if(c.readyState===1&&c.bufferedAmount<32000)c.send(frame)
  }
 }
},1000/60)
setInterval(()=>{
 for(let c of wss.clients){
  if(!c.alive||c.room&&Date.now()-c.room.activity>900000){c.terminate();continue}
  c.alive=false;c.ping()
 }
},15000)
server.listen(Number(process.env.PORT??10000),'0.0.0.0',()=>console.log('Redline on',server.address().port,'physics',physics))
