import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {grid,loadout,step,update,newWorld,tracks,snapshot,restore,garage,gearTop,hill,ponds,depth,ground,FIRE,MINE,TORNADO,SHOCK,STORM,RAM} from './physics.mjs'
assert.equal(readFileSync(new URL('./physics.mjs',import.meta.url),'utf8'),readFileSync(new URL('../public/race/physics.mjs',import.meta.url),'utf8'),'Browser and server must run the same physics')
assert.deepEqual(loadout([9,9,9]),[2,2,1])
const finite=a=>Object.entries(a).every(([k,v])=>typeof v!=='number'||Number.isFinite(v))
function run(kit,boost,steer=0){
 newWorld(0)
 const cars=grid([{id:'test',kit}]),a=cars[0]
 let jumps=0
 for(let n=0;n<150/step&&!a.done;n++){
  const air=a.air
  update(cars,{test:{steer,boost:boost&&n*step%6<1.2}},n*step)
  if(air>.18&&!a.air)jumps++
  assert(a.wheels.every(s=>s>=-.24&&s<=.22));assert(Math.abs(a.x)<=8.21&&a.fuel>=0&&a.fuel<=1&&finite(a))
 }
 return {time:a.done,jumps}
}
const standard=run([2,2,1],false)
assert.equal(standard.jumps,6);assert(standard.time>0)
assert(run([2,2,1],true).time<standard.time)
assert(run([3,1,1],false).time<run([1,1,1],false).time)
assert(run([2,2,1],false,1).time>standard.time)
// Combat on a clear stretch.
function duel(gap,item){
 const w=newWorld(0);w.hazards=[];w.boxes=[]
 const cars=grid([{id:'a'},{id:'b'}]);cars[0].x=cars[1].x=0
 cars.forEach((c,i)=>{c.z=190+i*gap;c.y=hill(c.z);c.v=44});cars[0].item=item;cars[0].rounds=3
 return {w,cars}
}
{const {w,cars:[a,b]}=duel(22,FIRE);const seen=new Set()
 for(let n=0;n<4/step;n++){update([a,b],{a:{fire:n<4}},n*step,step,w);w.events.forEach(e=>seen.add(e.k));w.events=[];}
 assert(seen.has('fire')&&seen.has('burn'));assert(b.health<.8);assert.equal(b.burn,0);assert(b.v>34,'recovers')}
{const {w,cars:[a,b]}=duel(22,FIRE);b.health=.2;let wrecked=0,peak=0
 for(let n=0;n<6/step;n++){update([a,b],{a:{fire:n<4}},n*step,step,w);if(b.wreck){wrecked+=step;peak=Math.max(peak,Math.abs(b.flip))}w.events=[]}
 assert(wrecked>2.3&&wrecked<2.7);assert(peak>1.2);assert.equal(b.flip,0);assert.equal(a.wrecks,1);assert(b.v>30)}
{const {w,cars:[a,b]}=duel(22,FIRE);b.shield=6
 for(let n=0;n<2/step;n++)update([a,b],{a:{fire:n<4}},n*step,step,w)
 assert.equal(b.health,1);assert(b.shield<3)}
{const {w,cars:[a,b]}=duel(-24,MINE)
 for(let n=0;n<3/step;n++)update([a,b],{a:{fire:n<4}},n*step,step,w)
 assert(b.health<.9);assert.equal(a.health,1)}
// Holding full steer then letting go must settle quickly, with no swing back.
{newWorld(0);const [a]=grid([{id:'a'}]);a.z=795;a.v=52;a.y=hill(795);let peak=0,over=0
 for(let n=0;n<2/step;n++){update([a],{a:{steer:n<.45/step?1:0}},n*step);peak=Math.max(peak,a.yaw);if(n>1.1/step)over=Math.max(over,Math.abs(a.yaw))}
 console.log('steer peak',peak.toFixed(2),'settled',over.toFixed(3));assert(peak>.1&&peak<.32);assert(over<.06)}
// Water puts a burning car out.
{const w=newWorld(0),p=ponds()[0],[a]=grid([{id:'a'}]);w.boxes=[];w.hazards=[];a.x=p.x;a.z=p.z-14;a.y=hill(a.z);a.v=42;a.burn=2;let hit=0
 for(let n=0;n<1/step;n++){update([a],{},n*step,step,w);hit+=w.events.filter(e=>e.k==='splash').length;w.events=[]}
 assert(hit>=1&&a.burn===0);assert(a.v>26)}
// Full races with bots on every track, and a guest that only sees snapshots.
for(let t=0;t<tracks.length;t++){
 const w=newWorld(t),names=['p','q','r','s','u'],cars=grid(names.map((id,i)=>({id,car:i,bot:true,kit:i?[2,1,2]:[2,2,1]})))
 const gw=newWorld(t),guest=grid(names.map(id=>({id}))),count={};let turned=0,bytes=0,frames=0
 for(let n=0;n<150/step&&cars.some(a=>!a.done);n++){
  update(cars,{},n*step,step,w);assert(cars.every(finite));for(const a of cars)if(!a.wreck){assert(Math.abs(a.yaw)<=.51,'never spins round');turned=Math.max(turned,Math.abs(a.yaw))}
  if(n%6===0){w.events.forEach(e=>count[e.k]=(count[e.k]||0)+1);const s=JSON.stringify(snapshot(cars,w,n*step));bytes+=s.length;frames++;restore(JSON.parse(s),guest,gw);gw.events=[]}
 }
 restore(JSON.parse(JSON.stringify(snapshot(cars,w,200))),guest,gw)
 assert(cars.every(a=>a.done),tracks[t].name);assert.deepEqual(guest.map(a=>a.done>0),cars.map(()=>true))
 console.log(tracks[t].name,cars.map(a=>+a.done.toFixed(1)),count,Math.round(bytes/frames)+' B/frame','max yaw '+turned.toFixed(2),'pools',ponds().map(p=>[Math.round(p.z),+depth(p.x,p.z).toFixed(2)].join(':')).join(' '))
 assert(!w.hazards.some(h=>h.kind==='rock'),'no stones on the road');assert(ponds().length>2&&ponds().every(p=>depth(p.x,p.z)>.08));assert(count.splash>0)
}
// The new weapons, one at a time: thrown, felt, and always recovered from.
for(const [item,gap,mark] of [[TORNADO,40,'lift'],[SHOCK,6,'shock'],[STORM,30,'zap'],[RAM,9,'smash']]){
 const {w,cars:[a,b]}=duel(gap,item);if(item===RAM)b.v=30;const seen={};let high=0,slow=99
 for(let n=0;n<8/step;n++){update([a,b],{a:{fire:n<4}},20+n*step,step,w);w.events.forEach(e=>seen[e.k]=1);w.events=[];high=Math.max(high,b.y-hill(b.z));slow=Math.min(slow,b.v);assert(finite(a)&&finite(b)&&Math.abs(b.x)<8.3)}
 console.log(mark,'height',high.toFixed(1),'slowest',Math.round(slow*3.6),'km/h, health',b.health.toFixed(2),Object.keys(seen).join());assert(seen[mark]);assert(!b.lift&&!b.flip&&!b.loop&&b.v>35,'recovers');assert(!a.lift)
 if(item===TORNADO)assert(high>5)
 const d=duel(gap,item);d.cars[1].shield=6;let hurtAny=false;for(let n=0;n<4/step;n++){update(d.cars,{a:{fire:n<4}},20+n*step,step,d.w);if(d.cars[1].lift||d.cars[1].storm)hurtAny=true}assert(!hurtAny,'shield holds')
}
// Drift boost, slipstream, perfect start and stunts.
{newWorld(1);const [a]=grid([{id:'a'}]);a.z=700;a.v=50;a.y=hill(700);const w=newWorld(1);w.boxes=[];w.hazards=[];const got=[]
 for(let n=0;n<3/step;n++){const s=n*step;update([a],{a:{steer:s<1.2?(s%.8<.4?.6:.5):0,brake:s<1.2}},20+s,step,w);got.push(...w.events.map(e=>e.k+(e.n??'')));w.events=[]}console.log('drift',got.join());assert(got.some(g=>/turbo[23]/.test(g)))}
{const go=held=>{const w=newWorld(1);w.boxes=[];const cars=grid([{id:'a'}]);for(let n=-360;n<240;n++)update(cars,{a:{boost:n*step>-held&&n<0}},n*step,step,w);return cars[0].z}
 console.log('start: none',go(0).toFixed(0),'perfect',go(.6).toFixed(0),'too early',go(2.5).toFixed(0));assert(go(.6)>go(0)+8&&go(2.5)<go(.6)-8)}
{const {w,cars:[a,b]}=duel(12,0);const got=[];for(let n=0;n<2/step;n++){a.x=b.x;a.z=Math.min(a.z,b.z-8);update([a,b],{},20+n*step,step,w);got.push(...w.events.map(e=>e.k));w.events=[]}assert(got.includes('draft'))}
for(const steer of [0,1]){newWorld(0);const w=newWorld(0),[a]=grid([{id:'a'}]);w.boxes=[];w.hazards=[];a.z=560;a.v=52;a.y=hill(560);const got=[];let held=0
 for(let n=0;n<5/step;n++){const up=a.air>.1;held=up?held+step:0;update([a],{a:{brake:up&&held<.8,steer:up&&held<.8?steer:-a.x*.2}},20+n*step,step,w);got.push(...w.events.map(e=>e.k+(e.way??'')));w.events=[]}console.log('stunt',got.join());assert(got.includes('stunt'+(steer?0:1)));assert(!a.loop&&!a.flip)}
// A wreck is heavy: it stays low, never sinks, loses its spin and is still before it returns.
for(let k=0;k<12;k++){const w=newWorld(k%3),[a]=grid([{id:'a',car:k%5}]);w.boxes=[];w.hazards=[];a.z=420+k*37;a.v=20+k*3;a.y=hill(a.z);a.x=(k%5-2)*2;a.health=.01
 const {x,z}=a;w.mines.push({n:1,x:x+(k%2?1:-1),z:z+a.v*.02,arm:0,by:'q'});let top=0,low=9,start=0,still=9,peak=0
 for(let n=0;n<4/step;n++){update([a],{},20+n*step,step,w);w.events=[];if(a.wreck){start||=a.z;top=Math.max(top,a.y-hill(a.z));low=Math.min(low,a.y-hill(a.z));peak=Math.max(peak,Math.abs(a.fr)+Math.abs(a.lr));if(a.wreck<.4)still=Math.abs(a.fr)+Math.abs(a.lr)}assert(finite(a))}
 assert(start,'was wrecked');assert(!a.wreck&&!a.flip&&!a.loop);if(k<4)console.log('wreck height',top.toFixed(1),'spin',peak.toFixed(1),'to',still.toFixed(2));assert(top<4.2&&low>-1.2&&still<1.6)}
// Every car reaches its own speed on the level, works up through its gears and gains from boost.
garage.forEach((c,car)=>{newWorld(1);const [a]=grid([{id:'a',car,kit:[2,2,1]}]);let hundred=0,cruise=0,peak=0,shifts=0,gear=0
 for(let n=0;n<26/step;n++){a.x=0;a.vx=0;const boost=n*step>20;update([a],{a:{boost}},n*step);a.fuel=1;if(a.gear!==gear){shifts++;gear=a.gear};if(!hundred&&a.v>27.78)hundred=n*step;if(!boost)cruise=Math.max(cruise,a.v);peak=Math.max(peak,a.v);assert(a.rpm>0&&a.rpm<1.06)}
 console.log(c.name,'0-100',hundred.toFixed(1)+'s cruise',Math.round(cruise*3.6),'boost',Math.round(peak*3.6),'km/h, gear',a.gear+1+'/'+c.gears,'changes',shifts)
 assert(hundred>1.5&&hundred<4&&cruise*3.6>180&&peak*3.6>225);assert(shifts<30,'gearbox does not hunt')})
// The car choice stays close: no car wins by much on a clean lap.
{const laps=garage.map((c,car)=>{newWorld(0);const cars=grid([{id:'t',car,kit:[2,2,1]}]),a=cars[0];for(let n=0;n<150/step&&!a.done;n++)update(cars,{t:{steer:Math.max(-1,Math.min(1,-a.x*.3-a.vx*.05))}},n*step);return a.done})
 console.log('clean laps',laps.map(x=>x.toFixed(1)).join(' '));assert(Math.max(...laps)-Math.min(...laps)<3)}
console.log('Jumps, upgrades, fire, wreck, shield, mines and three tracks verified')
