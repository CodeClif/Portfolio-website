const serverEndpoint=""
// Raise this with every release that changes physics.mjs or the messages. Phones on different numbers
// cannot share a race, so they are told instead of drifting apart.
export const edition=3
import {grid,step,update,loadout,carId,newWorld,snapshot,trackId,fingerprint} from './physics.mjs'
const alphabet='ABCDEFGHJKLMNPQRSTUVWXYZ23456789',prefix='clif-redline-v2-'
const code=()=>Array.from(crypto.getRandomValues(new Uint8Array(8)),n=>alphabet[n%32]).join('')
export function valid(s){return s.length===8&&[...s].every(c=>alphabet.includes(c))}
const clean=p=>({name:String(p?.name||'Driver').trim().slice(0,16)||'Driver',kit:loadout(p?.kit),car:carId(p?.car)})
// Phones connect directly when their networks allow it. Many mobile networks do not, so there is a second
// road: the free shared relay that comes with PeerJS. It passes on encrypted data and is used only when the
// direct road fails. If it is down, direct connections work as before.
export const iceServers=[{urls:['stun:stun.l.google.com:19302','stun:stun.cloudflare.com:3478']},
 {urls:['turn:eu-0.turn.peerjs.com:3478','turn:us-0.turn.peerjs.com:3478','turn:eu-0.turn.peerjs.com:3478?transport=tcp'],username:'peerjs',credential:'peerjsp'}]
const stale='Different game versions. Both refresh, or open the same link, then try again.'
let library
export async function connect(invite,profile,emit){
 if(serverEndpoint)return (await import("./relay.js")).connectServer(serverEndpoint,invite,profile,emit)
 if(!library)library=new Promise((resolve,reject)=>{
  const s=document.createElement('script');s.src=new URL('link.js',import.meta.url)
  s.onload=resolve;s.onerror=()=>{library=null;reject(new Error('Cannot load multiplayer. Try again.'))};document.head.append(s)
 })
 await library
 const host=!invite,key=invite||code(),owner=prefix+key,id=host?owner:prefix+code()+code()
 const peer=new Peer(id,{secure:true,config:{iceServers}})
 const links=new Map(),calls=new Map(),incoming=new Map(),audio=new Map()
 let players=[{id,...clean(profile)}],phase='lobby',closed=false,connected=false,stream=null,pending=false,silent=false
 let world,course=0;const hushed=new Set()
 let cars,inputs,elapsed,deadline,started,next
 const physics=fingerprint(),link={physics:host?physics:null}
 const deliver=m=>{if(!closed)emit(m)}
 // Two kinds of message. Pings, steering and positions are replaced by the next one, so a full line skips them.
 // Everything else (who is here, the start, the results, a refusal) is said once and must arrive, so it always
 // joins the queue. The line itself delivers in order.
 const post=(c,m)=>{if(c?.open)c.send(m)}
 const send=(c,m)=>{if((c?.dataChannel?.bufferedAmount||0)<36000)post(c,m)}
 // A phone on a weak signal gets fewer position updates, never a growing queue. Hits and pickups
 // it missed are attached to the next frame it does get.
 function all(m){
  for(const c of links.values()){
   if(m.type!=='frame'){post(c,m);continue}
   c.owed??=[];const busy=c.dataChannel?.bufferedAmount||0
   if(busy>2500||c.skip>0){c.skip=busy>2500?2:c.skip-1;c.owed.push(...m.events);if(c.owed.length>40)c.owed.splice(0,c.owed.length-40);continue}
   send(c,c.owed.length?{...m,events:[...c.owed,...m.events]}:m);c.owed.length=0
  }
  deliver(m)
 }
 let ears;const meters=new Map(),levels={}
 function listenTo(pid,s){
  try{
   ears??=new (globalThis.AudioContext||globalThis.webkitAudioContext)();ears.resume?.().catch(()=>{})
   const node=ears.createAnalyser();node.fftSize=256;ears.createMediaStreamSource(s).connect(node);meters.set(pid,node)
  }catch{}
 }
 const thin=call=>setTimeout(()=>{for(const t of call.peerConnection?.getSenders?.()||[])if(t.track?.kind==='audio')try{const q=t.getParameters();(q.encodings?.length?q.encodings:q.encodings=[{}])[0].maxBitrate=20000;t.setParameters(q).catch(()=>{})}catch{}},1500)
 function drop(pid){
  let call=incoming.get(pid);incoming.delete(pid);call?.close()
  meters.delete(pid);let a=audio.get(pid);if(a){a.pause();a.srcObject=null;a.remove();audio.delete(pid)}
 }
 function stop(){
  if(stream)stream.getTracks().forEach(t=>t.stop())
  stream=null;for(const c of calls.values())c.close();calls.clear();deliver({type:'mic',on:false})
 }
 function close(){
  if(closed)return
  closed=true;clearTimeout(timer);clearInterval(pulse);clearInterval(clock);stop()
  for(const pid of [...incoming.keys()])drop(pid)
  peer.destroy();ears?.close?.().catch(()=>{})
 }
 function fail(message,retry=true){if(!closed){close();emit({type:'error',message,retry})}}
 const far='Could not reach the host. Ask them to keep the game open, then try again or switch network.'
 let met=false,line=null,naps=0,told=false
 const timer=setTimeout(()=>fail(met?far:'Matchmaking did not answer. Check your connection, then try again.'),22000)
 function roster(){
  clearTimeout(timer);connected=true
  const m={type:'roster',players,phase,track:course,...(host&&{physics:link.physics,edition})}
  if(host)all(m);else deliver(m)
  for(const pid of [...incoming.keys()])if(!players.some(p=>p.id===pid))drop(pid)
  if(stream)for(const p of players)if(p.id!==id&&!calls.has(p.id)){
    const call=peer.call(p.id,stream)
    if(call){calls.set(p.id,call);thin(call);call.on('close',()=>{if(calls.get(p.id)===call)calls.delete(p.id)})}
  }
 }
 peer.on('call',c=>{
  if(closed||!players.some(p=>p.id===c.peer)){c.close();return}
  drop(c.peer);incoming.set(c.peer,c)
  c.on('stream',s=>{
   if(closed||incoming.get(c.peer)!==c)return
   let a=document.createElement('audio');a.autoplay=true;a.playsInline=true;a.srcObject=s;a.muted=silent||hushed.has(c.peer)
   document.body.append(a);audio.set(c.peer,a);listenTo(c.peer,s);a.play().catch(()=>deliver({type:'notice',message:'Tap to enable voice playback.'}))
  })
  c.on('close',()=>{if(incoming.get(c.peer)===c)drop(c.peer)})
  c.answer()
 })
 function remove(c){
  if(links.get(c.peer)!==c)return
  links.delete(c.peer)
  if(!host)return fail('Lost connection to the host.')
  players=players.filter(p=>p.id!==c.peer)
  if(cars)cars=cars.filter(a=>a.id!==c.peer)
  calls.get(c.peer)?.close();calls.delete(c.peer);drop(c.peer);roster()
 }
 function control(pid,m){
  if(phase==='race')inputs[pid]={steer:Math.max(-1,Math.min(1,+m.steer||0)),brake:m.brake===true,boost:m.boost===true,fire:m.fire===true||(inputs[pid]?.fire??false),at:elapsed}
 }
 function attach(c,known){
  if(!c)return fail('Connection failed.')
  let joined=false,budget=80
  const expiry=setTimeout(()=>{if(!joined){known?.();c.close()}},17000)
  c.on('open',()=>{
   c.last=performance.now()
   if(!host){links.set(owner,c);post(c,{type:'join',profile,edition,physics})}
  })
  c.on('data',m=>{
   if(!m||closed||typeof m!=='object')return
   let now=performance.now();budget=Math.min(80,budget+(now-(c.last||now))*.05)-1;c.last=now
   // After a dead spot every held-back message lands at once, and that is fine. Only a real flood is cut off.
   if(budget<-1400){c.close();return}
   if(host){
    if(!joined&&m.type==='join'){
     if(m.edition!==edition||m.physics!==physics){post(c,{type:'reject',message:stale,retry:false});setTimeout(()=>c.close(),700);return}
     if(phase!=='lobby'||players.length>=4||links.has(c.peer)){
      post(c,{type:'reject',message:phase!=='lobby'?'Race in progress. Join after the finish.':'All four slots are full.'})
      setTimeout(()=>c.close(),700);return
     }
     joined=true;known?.();links.set(c.peer,c);players.push({id:c.peer,...clean(m.profile)});roster()
    }else if(joined&&m.type==='control')control(c.peer,m)
   }else{
    if(m.type==='reject')return fail(String(m.message).slice(0,90),m.retry!==false)
    if(m.type==='roster'&&(m.edition!==edition||m.physics!==physics))return fail(stale,false)
    if(m.type==='roster'&&Array.isArray(m.players)&&m.players.length<=4&&m.players.some(p=>p.id===id)){
     joined=true;link.physics=String(m.physics||'?').slice(0,8);phase=m.phase;course=trackId(m.track);players=m.players.map(p=>({id:p.id,...clean(p)}));roster()
    }
    if(joined&&['frame','results','start'].includes(m.type)){
     if(m.type==='start')phase='race'
     if(m.type==='results')phase='results'
     deliver(m)
    }
   }
  })
  c.on('close',()=>{clearTimeout(expiry);remove(c)})
  c.on('error',()=>{known?.();remove(c);if(!host&&!connected&&c===line)fail(far)})
 }
 // Callers who never say who they are may only hold a few places at the door.
 const door=new Set()
 peer.on('connection',c=>{if(!host||closed||!c.peer.startsWith(prefix)||door.size>7){c.close();return}door.add(c);c.on('close',()=>door.delete(c));attach(c,()=>door.delete(c))})
 // Matchmaking can drop and return while a guest is still on the way in. The introduction may have been lost
 // with it, so it is made again, unless the two phones are already talking.
 peer.on('open',()=>{
  met=true;naps=0;told=false
  if(connected)return
  if(host)return roster()
  if(line?.open)return
  const old=line;line=peer.connect(owner,{serialization:'json',reliable:true});old?.close();attach(line)
 })
 peer.on('error',e=>{
  const blip=['network','disconnected','server-error','socket-error','socket-closed'].includes(e.type)
  if(!connected){
   if(met&&blip)return
   return fail(e.type==='peer-unavailable'?'Room not found. Check the code, and ask the host to keep the game open.':'Matchmaking unavailable. Check your connection, then try again.')
  }
  if(!closed&&!told){told=true;deliver({type:'notice',message:'Connection interrupted. Check your network.'})}
 })
 // Back to matchmaking after a drop: at once the first time, then less and less often.
 peer.on('disconnected',()=>{if(!closed)setTimeout(()=>{if(!closed&&!peer.destroyed&&peer.disconnected)try{peer.reconnect()}catch{}},naps?Math.min(8000,500*2**naps):0);naps++})
 const pulse=setInterval(()=>{for(const c of links.values()){
   if(performance.now()-c.last>18000){remove(c);c.close()}else send(c,{type:'ping'})
 }},3000)
 function start(){
  if(!host||players.length<2||phase!=='lobby')return
  phase='race';started=performance.now();next=elapsed=-3;deadline=150;inputs={};world=newWorld(course);cars=grid(players)
  all({type:'start',track:course,cars:structuredClone(cars)})
 }
 const clock=setInterval(()=>{
  if(!host||phase!=='race')return
  const t=(performance.now()-started)/1000-3
  for(let a of cars)if(elapsed-inputs[a.id]?.at>.65)delete inputs[a.id]
  for(let i=0;i<72&&elapsed+step<=t;i++){
   update(cars,inputs,elapsed,step,world);if(elapsed>=0){for(const k in inputs)inputs[k].fire=false}
   elapsed+=step
  }
  if(cars.some(a=>a.done))deadline=Math.min(deadline,elapsed+20)
  if(elapsed>=deadline||cars.every(a=>a.done)){
   phase='results';all({type:'results',cars});roster();return
  }
  if(elapsed>=next){
   next=elapsed+.049
   all(snapshot(cars,world,elapsed))
  }
 },1000/60)
 const scratch=new Uint8Array(128)
 Object.assign(link,{id,host,key,close,start,
  // Who is talking right now, 0 to 1.
  levels(){for(const [pid,n] of meters){n.getByteTimeDomainData(scratch);let s=0;for(const v of scratch)s+=(v-128)**2;levels[pid]=silent||hushed.has(pid)?0:Math.min(1,Math.sqrt(s/128)/22)}return levels},
  track(n){if(host&&phase==='lobby'){course=trackId(n);roster()}},
  hushed:pid=>hushed.has(pid),
  hush(pid){hushed.has(pid)?hushed.delete(pid):hushed.add(pid);const a=audio.get(pid);if(a)a.muted=silent||hushed.has(pid);return hushed.has(pid)},
 back(){if(host&&phase==='results'){phase='lobby';roster()}},
  input:v=>host?control(id,v):send(links.get(owner),{type:'control',...v}),
  listen(){silent=!silent;for(let a of audio.values()){a.muted=silent||[...audio].some(([k,v])=>v===a&&hushed.has(k));if(!silent)a.play().catch(()=>{})}return silent},
  // For the diagnostics panel: round trip, and whether the line is direct. No addresses are read.
  async line(){
   const c=[...links.values()][0]?.peerConnection;if(!c?.getStats)return null
   const all=await c.getStats(),find=(t,ok)=>[...all.values()].find(s=>s.type===t&&ok(s)),pair=find('candidate-pair',s=>s.nominated&&s.state==='succeeded')
   if(!pair)return {state:c.connectionState}
   const kind=id=>all.get(id)?.candidateType,a=kind(pair.localCandidateId),b=kind(pair.remoteCandidateId)
   return {state:c.connectionState,ping:pair.currentRoundTripTime*1000,way:[a,b].includes('relay')?'relayed':a==='host'&&b==='host'?'same network':'direct'}
  },
  resume(){ears?.resume?.().catch(()=>{});if(!silent)for(let a of audio.values())if(a.paused)a.play().catch(()=>{})},
  async voice(){
   if(stream)return stop()
   if(pending||closed)return
   pending=true
   try{
    let s=await navigator.mediaDevices.getUserMedia({video:false,audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true}})
    if(closed){s.getTracks().forEach(t=>t.stop());return}
    stream=s;s.getAudioTracks()[0].onended=()=>{if(stream===s)stop()}
    roster();deliver({type:'mic',on:true})
   }catch{stop();deliver({type:'notice',message:'Allow microphone access in your browser to talk.'})}
   finally{pending=false}
  }
 })
 return link
}
