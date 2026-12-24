// The graphics governor against simulated phones. A phone here is how long its graphics chip needs for
// one frame at each level, a screen that only shows whole refreshes, and things that go wrong.
import assert from 'node:assert/strict'
import {governor} from '../public/race/pace.js'
const order=['ultra','high','medium','low','least'],dear={ultra:2.4,high:1,medium:.62,low:.2,least:.06}
let s=7;const rnd=()=>(s=Math.imul(s,1664525)+1013904223>>>0)/2**32
function phone({gpu,hz=60,cap=0,heat=()=>1,hitch=()=>0,start='high',auto=true,secs=90,menu=true}){
 const g=governor();if(menu)for(let i=0;i<40;i++)g.idle(1/(cap||hz))
 const tickMs=1000/hz,log=[];let level=start,t=0,moves=0,debt=0
 while(t<secs){
  const cost=gpu*dear[level]*(.32+.68*g.scale**2)*heat(t)*(1+.06*(rnd()-.5))+hitch(t),least=g.locked?1000/30:cap?1000/cap:tickMs
  // A screen shows whole refreshes; a small overrun is carried in the next buffer.
  debt=Math.max(0,debt+cost-least);let ms=least;if(debt>tickMs*.55){const k=Math.ceil(debt/tickMs-.01);ms+=k*tickMs;debt=Math.max(0,debt-k*tickMs)}
  t+=ms/1000;const c=g.tick(Math.min(.22,ms/1000),auto,level==='least')
  if(c){moves++;if(c.down){level=order[Math.min(order.length-1,order.indexOf(level)+c.down)];g.reset()}}
  log.push({t,ms,level,scale:g.scale,locked:g.locked})
 }
 const end=log.filter(q=>q.t>secs-30),f=end.map(q=>q.ms).sort((a,b)=>a-b),mean=f.reduce((a,b)=>a+b)/f.length
 return {fps:1000/mean,p99:f[Math.floor(f.length*.99)],even:Math.sqrt(f.reduce((a,b)=>a+(b-mean)**2,0)/f.length),level,scale:g.scale,locked:g.locked,moves,log}
}
const show=(n,r)=>console.log(n.padEnd(34),r.fps.toFixed(0).padStart(3)+' fps','uneven '+r.even.toFixed(1)+' ms','slowest 1% '+r.p99.toFixed(0)+' ms',r.level,'at '+Math.round(r.scale*100)+'%',r.locked?'steady 30':'','changes '+r.moves)
let r=phone({gpu:9});show('strong phone',r);assert(r.fps>59&&r.level==='high'&&r.scale===1&&r.moves===0)
r=phone({gpu:9,hz:120});show('strong phone, 120 Hz screen',r);assert(r.level==='high'&&r.scale===1)
r=phone({gpu:20});show('a little short on High',r);assert(r.fps>55&&r.level==='high'&&r.scale>=.7)
r=phone({gpu:30});show('mid phone',r);assert(r.fps>54)
r=phone({gpu:70});show('old phone',r);assert(r.fps>28&&r.even<4)
r=phone({gpu:9,cap:30});show('strong phone, Low Power Mode',r);assert(r.level==='high'&&r.scale===1,'the cap must not cost quality');assert(r.even<1)
r=phone({gpu:9,cap:30,menu:false});show('the same, no menu first',r);assert(r.level==='high'&&r.scale===1)
r=phone({gpu:45});show('looks capped, but is only slow',r);assert(r.fps>54,'must not settle for 30')
r=phone({gpu:9,hitch:t=>Math.floor(t*60)%240===0?180:0});show('hitches every 4 s',r);assert(r.level==='high'&&r.scale===1,'a hitch is not a slow chip')
r=phone({gpu:11,heat:t=>t>20&&t<35?2.1:1});show('busy for 15 s, then fine',r);assert(r.scale>=.95,'quality must come back');assert(r.fps>57)
r=phone({gpu:13,heat:t=>1+Math.min(1,t/60)*.9,secs:150});show('slowly heating up',r);assert(r.fps>54)
r=phone({gpu:26,auto:false,start:'high'});show('High chosen by hand',r);assert.equal(r.level,'high')
// Machines that cannot draw the first guess at all. These used to be ignored, or helped after the race was over.
const soon=(r,fps)=>{const q=r.log.findIndex((_,i)=>i%5===0&&r.log.slice(i,i+10).length===10&&r.log.slice(i,i+10).every(k=>k.ms<1000/fps));return q<0?99:r.log[q].t}
r=phone({gpu:170,start:'medium',menu:false});show('old laptop, 10 fps on Medium',r);assert(r.fps>28);assert(soon(r,28)<8,'help must come early')
r=phone({gpu:600,start:'medium',menu:false});show('no graphics chip, 3 fps on Medium',r);assert(r.level==='least'&&r.fps>24);assert(soon(r,20)<8)
// Once settled it must not hunt up and down.
r=phone({gpu:20,secs:240});const late=r.log.filter(q=>q.t>120),flips=late.filter((q,i)=>i&&q.scale!==late[i-1].scale).length;console.log('changes in two settled minutes',flips);assert(flips<=8)
console.log('Governor holds a steady pace and gives quality back')
