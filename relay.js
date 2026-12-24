// Optional server transport. One shared race clock with the same simulation as solo.
export function connectServer(endpoint,invite,profile,emit){
 const ws=new WebSocket(endpoint)
 ws.binaryType='arraybuffer'
 let ctx,mic,source,worklet,loading=false,quiet=false,closed=false,queue=[],order=[];const levels={};const hushed=new Set()
 const send=m=>{if(ws.readyState===1)ws.send(JSON.stringify(m))}
 function stop(){
  if(mic)mic.getTracks().forEach(t=>t.stop())
  mic=null;source?.disconnect();worklet?.disconnect()
  send({type:'mic',on:false})
  if(!closed)emit({type:'mic',on:false})
 }
 function close(){if(closed)return;closed=true;stop();ctx?.close();ws.close();clearTimeout(timer)}
 function error(message){if(!closed){close();emit({type:'error',message})}}
 const timer=setTimeout(()=>error('Cannot connect to the race server.'),65000)
 const link={
  track:n=>send({type:'track',n}),hushed:pid=>hushed.has(pid),
  hush(pid){hushed.has(pid)?hushed.delete(pid):hushed.add(pid);return hushed.has(pid)},
  levels(){for(const k in levels)levels[k]*=.82;return levels},
  id:null,key:null,host:false,close,
  start:()=>send({type:'start'}),back:()=>send({type:'back'}),input:v=>send({type:'control',...v}),
  listen(){quiet=!quiet;send({type:'sound',silent:quiet});return quiet},
  resume(){if(!ctx&&globalThis.AudioContext)ctx=new AudioContext();if(ctx&&ctx.state!=='running')ctx.resume().catch(()=>{})},
  async voice(){
   if(mic)return stop()
   if(loading||closed)return
   loading=true
   try{
    link.resume()
    if(!ctx.audioWorklet)throw Error()
    if(!worklet)await ctx.audioWorklet.addModule(new URL('capture.js',import.meta.url))
    if(closed)return
    mic=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true},video:false})
    if(closed){stop();return}
    source=ctx.createMediaStreamSource(mic);worklet=new AudioWorkletNode(ctx,'voice-input')
    source.connect(worklet);worklet.connect(ctx.destination)
    worklet.port.onmessage=e=>{if(mic&&ws.readyState===1&&ws.bufferedAmount<16000)ws.send(e.data)}
    mic.getTracks()[0].onended=stop;send({type:'mic',on:true});emit({type:'mic',on:true})
   }catch{stop();emit({type:'notice',message:'Allow microphone access to talk.'})}
   finally{loading=false}
  }}
 ws.onopen=()=>send({type:invite?'join':'create',code:invite,...profile})
 ws.onclose=()=>error('Lost connection to the race server.')
 ws.onmessage=e=>{
  if(closed)return
  if(typeof e.data!=='string'){
   if(!ctx||quiet||ctx.state!=='running'||e.data.byteLength!==321)return
   const bytes=new Uint8Array(e.data),slot=bytes[0]
   if(hushed.has(order[slot]))return
   const when=Math.max(ctx.currentTime+.012,queue[slot]||0)
   if(when>ctx.currentTime+.22)return
   const clip=ctx.createBuffer(1,320,16000),out=clip.getChannelData(0)
   let peak=0;for(let i=0;i<320;i+=8)peak=Math.max(peak,Math.abs(bytes[i+1]-128)/127);levels[order[slot]]=Math.max(levels[order[slot]]||0,Math.max(0,peak-.25)*1.4)
   for(let i=0;i<320;i++){let x=(bytes[i+1]-128)/127;out[i]=Math.sign(x)*(256**Math.abs(x)-1)/255}
   const player=ctx.createBufferSource();player.buffer=clip;player.connect(ctx.destination);player.start(when);queue[slot]=when+.02;return
  }
  const m=JSON.parse(e.data)
  if(m.type==='welcome'){clearTimeout(timer);link.resume();link.key=m.code;link.id=m.id;link.physics=m.physics;return}
  if(m.type==='error')return error(m.message)
  if(m.type==='roster'){order=m.players.map(p=>p.id);link.host=link.id===m.players[0].id}
  emit(m)
 }
 return link
}
