// Optional developer panel. Loaded only when switched on, and it never touches the race.
import {ground,surface,fingerprint,DROOP,BUMP} from './physics.mjs'
const deg=57.2958,N=240
export function open({vitals,car,race,net,errors}){
 const box=document.createElement('div'),c=document.createElement('canvas'),text=document.createElement('pre'),more=document.createElement('pre'),one=document.createElement('div'),two=document.createElement('div'),w=document.createElement('canvas')
 box.id='diagnostics';box.setAttribute('aria-hidden','true')
 box.style.cssText='position:fixed;z-index:9;left:var(--edge);top:calc(var(--top) + 64px);display:flex;flex-wrap:wrap;gap:4px 14px;padding:7px 8px;border-radius:9px;background:#0d0a08c4;color:#f4e6cf;pointer-events:none;user-select:none;-webkit-user-select:none'
 const turned=()=>box.style.width=innerHeight<500?'424px':'212px';addEventListener('resize',turned)
 turned();text.style.cssText=more.style.cssText='margin:4px 0 0;font:500 10px/1.42 ui-monospace,Menlo,Consolas,monospace;white-space:pre;letter-spacing:0'
 for(const [e,h] of [[c,34],[w,40]]){e.width=392;e.height=h*2;e.style.cssText=`position:static;display:block;inset:auto;width:196px;height:${h}px`}
 one.append(c,text);two.append(w,more);box.append(one,two);document.body.append(box)
 const g=c.getContext('2d'),q=w.getContext('2d'),gaps=new Float32Array(N),work=new Float32Array(N),sorted=new Float32Array(N);let at=0,filled=0,due=0,worst=0,line=null,asked=0;const build=document.querySelector('meta[name=build]')?.content||'dev'
 const mark=fingerprint(),pad=(v,n)=>String(v).padStart(n),f=(v,d=1,n=5)=>pad(v.toFixed(d),n)
 function graph(){
  g.clearRect(0,0,392,68)
  for(const [ms,col] of [[16.7,'#8fd18a55'],[33.3,'#ffc25a55']]){g.fillStyle=col;g.fillRect(0,68-ms*1.36,392,1)}
  for(let i=0;i<N;i++){const ms=gaps[(at+i)%N];if(!ms)continue;g.fillStyle=ms<20?'#8fd18a':ms<36?'#ffc25a':'#ff6a4d';const h=Math.min(68,ms*1.36);g.fillRect(i*392/N,68-h,1.4,h)}
 }
 // Four tyres seen from behind and above: the bar is spring travel, the brightness is load.
 function wheels(a){
  q.clearRect(0,0,392,80);q.font='18px ui-monospace,monospace'
  for(let i=0;i<4;i++){const x=[0,196][i<2?0:1],y=i%2?42:2,t=(a.wheels[i]-DROOP)/(BUMP-DROOP),p=a.press?.[i]??.25
   q.fillStyle='#ffffff1f';q.fillRect(x+34,y+8,140,16);q.fillStyle=p>0?`rgba(255,191,78,${Math.min(1,.35+p)})`:'#ff6a4d';q.fillRect(x+34,y+8,140*Math.max(.02,Math.min(1,t)),16)
   q.fillStyle='#f4e6cf';q.fillText(['FL','RL','FR','RR'][i],x+4,y+22)}
 }
 return {
  close(){removeEventListener('resize',turned);box.remove()},
  frame(dt,cpu,now){
   if(!(dt>0&&dt<.2))return
   gaps[at]=dt*1000;work[at]=cpu;at=(at+1)%N;filled=Math.min(N,filled+1);worst=Math.max(worst,dt*1000)
   if(now<due)return;due=now+250
   let sum=0,busy=0;for(let i=0;i<filled;i++){sum+=gaps[i];busy+=work[i]}
   sorted.set(gaps);sorted.sort();const s=sorted.subarray(N-filled),p=k=>s[Math.min(filled-1,Math.floor(filled*k))]
   let tail=0,n=Math.max(1,Math.round(filled*.01));for(let i=1;i<=n;i++)tail+=s[filled-i]
   const v=vitals(),a=car(),r=race(),m=net(),P=[];let L=[]
   L.push(`FPS ${f(1000*filled/sum,0,3)}   1% low ${f(1000*n/tail,0,3)}`)
   L.push(`ms ${f(p(.5),1,4)} p95 ${f(p(.95),1,4)} max ${f(worst,0,3)}`)
   L.push(`script ${f(busy/filled,1,4)} ms`)
   L.push(`${v.level}${v.auto?' auto':''} ${v.w}x${v.h} ${Math.round(v.scale*100)}%${v.locked?' steady30':v.capped?' cap30':''}`)
   L.push(`draws ${v.calls}  tris ${(v.tris/1000).toFixed(0)}k  tex ${v.textures}`)
   text.textContent=L.join('\n');L=P;two.hidden=!a
   if(a){
    const h=(x,z)=>ground(a.x+x,a.z+z),bank=(h(1.21,1.34)+h(1.21,-1.34)-h(-1.21,1.34)-h(-1.21,-1.34))/4.84
    L.push(`${f(a.v*3.6,0,3)} km/h  gear ${a.gear+1}  rpm ${Math.round(a.rpm*100)}%`)
    L.push(`g  fwd ${f((a.ax||0)/9.81,2)} side ${f((a.ay||0)/9.81,2)}`)
    L.push(`roll${f((a.roll-bank)*deg)} shell${f(v.lean*deg)} deg`)
    L.push(`pitch${f(a.pitch*deg)}  slide${f(a.yaw*deg)} deg`)
    L.push(`load ${f(a.load??1,2,4)}  grip ${f(surface(a.x,a.z),2,4)}`)
    L.push(a.grounded===false?`air  ${f(a.air,2,4)} s`:`buzz ${f(v.buzz,2,4)}`);wheels(a)
   }
   L.push(`build ${build}  t ${r.elapsed.toFixed(1)}`,`physics ${mark}`)
   if(m){L.push(`${m.host?'host':'guest'} ${m.players}p  frame ${m.every.toFixed(0)} ms`);if(now>asked){asked=now+2000;m.line?.().then(v=>line=v,()=>{})}if(line)L.push(`${line.state} ${line.way||''} ${line.ping!=null?line.ping.toFixed(0)+' ms':''}`);L.push(m.physics===mark?'physics match':`PHYSICS DIFFER ${m.physics||'?'}`)}
   for(const e of errors().slice(-2))L.push('! '+e.slice(0,30))
   more.textContent=L.join('\n');worst=0;graph()
  }}
}
