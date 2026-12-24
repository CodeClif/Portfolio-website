const {sin,cos,abs,min,max,atan,hypot,exp}=Math
export const clamp=(v,a,b)=>min(b,max(a,v)),step=1/120
// Every track shape is written for the original pace, then stretched so faster cars keep the same rhythm.
const long=1.42
// Five cars, five characters. top in m/s before tuning, pull is engine force, red in engine speed.
export const garage=[
 {name:'Dustfang',mass:1,engine:'5.7 V8',note:'All-rounder',top:53,pull:1,grip:.4,tough:1,gears:6,bars:[.76,.78,.72,.7]},
 {name:'Hornet',mass:0.92,engine:'Turbo inline 5',note:'Rally grip',top:51.8,pull:1.1,grip:2.2,tough:.96,gears:6,bars:[.66,.9,.95,.62]},
 {name:'Nomad',mass:1.28,engine:'Turbo inline 6',note:'Heavy and hard to stop',top:52.4,pull:.97,grip:1.3,tough:1.22,gears:6,bars:[.7,.72,.84,.95]},
 {name:'Cobalt',mass:0.87,engine:'5.2 V10',note:'Fastest, thin armour',top:55.6,pull:.98,grip:1,tough:.84,gears:7,bars:[.98,.74,.8,.42]},
 {name:'Skull',mass:1.07,engine:'Supercharged 7.0 V8',note:'Raw power, loose tail',top:53.4,pull:1.14,grip:-.9,tough:1.08,gears:5,bars:[.8,1,.5,.82]}
]
export const carId=n=>Number.isInteger(n)&&garage[n]?n:0
// Road speed at which each gear reaches the red line. Top gear leaves room for a boost.
const ratios=garage.map(c=>Array.from({length:c.gears},(_,g)=>c.top*(g===c.gears-1?1.36:.23+.80*(g/(c.gears-1))**.92)))
export const gearTop=(car,g)=>ratios[car][g]
// Gear, engine speed (1 is the red line) and throttle. Guests run this for every car they watch.
export function gearbox(a,throttle,dt){
 const set=ratios[a.car],last=set.length-1
 a.shift=max(0,a.shift-dt)
 if(a.v<1)a.gear=0
 else if(!a.shift){
  if(a.gear<last&&a.v>set[a.gear]*(throttle>.5?.975:.8)&&a.grounded!==false){a.gear++;a.shift=.17;a.change=1}
  else if(a.gear>0&&a.v<set[a.gear-1]*(a.drift?.9:.74)){a.gear--;a.shift=.12;a.change=-1}
 }
 a.throttle=a.shift>.05&&a.change>0?0:throttle
 // Tyres spin up off the line and in the air; the engine never drops below idle.
 let want=a.v/set[a.gear]
 if(a.gear===0&&throttle)want=max(want,.62)
 if(a.drift)want=min(1.02,want*1.10)
 if(a.grounded===false&&throttle&&a.air>.12)want=1.03
 if(a.shift>0&&a.change<0)want=min(1,want*1.08)
 a.rpm+=(max(.13,want)-a.rpm)*(1-exp(-dt*(a.shift>0?15:a.grounded===false?7:19)))
}
// Every track is a pure function of distance, so solo, host and server agree on it.
export const tracks=[
 {name:'Red Canyon',note:'Tight walls, big jumps',finish:1852,barrels:.5,slicks:0,ponds:11,wind:0,
  road:z=>14*cos((z-28)/72)-9*sin((z+2)/47)+6*sin((z-12)/109)+4.1*sin((z+24)/30),
  base:z=>.83*sin(z/41)+.46*sin(z/21)+.09*sin(z/8),
  jumps:[57,474,709,1017,1434,1669],closed:z=>{z%=960;return z>261&&z<486||z>736&&z<819}},
 {name:'Black Gold',note:'Night run, oil on the road',finish:1980,barrels:.34,slicks:.4,ponds:8,wind:0,
  road:z=>22*sin(z/95)+10*cos(z/61)+5*sin(z/37),
  base:z=>.5*sin(z/60)+.25*sin(z/25),
  jumps:[190,600,1080,1540],closed:()=>false},
 {name:'Dust Devil',note:'Sandstorm, side winds',finish:1650,barrels:.5,slicks:0,ponds:4,wind:3.4,
  road:z=>11*sin(z/52)+7*sin(z/33+1)+3*cos(z/24),
  base:z=>1.4*sin(z/39)+.4*sin(z/18),
  jumps:[260,640,980,1330],closed:z=>z>1050&&z<1210}
]
export const trackId=n=>Number.isInteger(n)&&tracks[n]?n:0
for(const t of tracks){
 const {road,base,closed}=t;t.road=z=>road(z/long);t.base=z=>base(z/long);t.closed=z=>closed(z/long);t.jumps=t.jumps.map(l=>Math.round(l*long));t.finish=Math.round(t.finish*long)
}
export let track=tracks[0],finish=track.finish
export function useTrack(n){track=tracks[trackId(n)];finish=track.finish;if(!track.wells)dig()}
export const road=z=>track.road(z),base=z=>track.base(z),closed=z=>track.closed(z)
export const angle=z=>atan((road(z+1)-road(z-1))*.5)
export function hill(z){
 let y=base(z)
 for(let lip of track.jumps){
  const d=z-lip
  if(d>=-48&&d<=0)y+=.00178117*(48+d)**2
  if(d>0&&d<28)y+=4.1038*(1-d/28)**2
 }
 return y
}
// Pools lie in shallow basins on level stretches beside the racing line. The basin is part
// of the ground, so wheels drop into it, and the water plane is what the scene draws.
function dig(){
 const wells=track.wells=[];track.ponds_=[]
 let seed=409+track.finish
 const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
 const gap=(finish-220)/track.ponds
 for(let i=0;i<track.ponds;i++){
  let best=null
  for(let z=170+i*gap;z<170+(i+.8)*gap;z+=3){
   if(!track.jumps.every(l=>z<l-64||z>l+56)||(z-120)%180<16||(z-120)%180>164)continue
   const tilt=max(abs(hill(z+7)-hill(z)),abs(hill(z-7)-hill(z)))
   if(!best||tilt<best.tilt)best={z,tilt}
  }
  if(!best||best.tilt>.17)continue
  const side=rnd()<.5?-1:1,rx=2.1+rnd()*1.3,rz=5.4+rnd()*3.4,z=best.z,k=rnd()*9,x=side*(closed(z)?4.6:5.2+rnd()*.7)
  const pond={x,z,rx,rz,k,level:min(hill(z),hill(z-rz*.85),hill(z+rz*.85))-.045}
  track.ponds_.push(pond)
  for(let c=Math.floor((z-rz-4)/16);c<=Math.floor((z+rz+4)/16);c++)wells[c]=pond
 }
}
export const ponds=()=>track.ponds_
// Above zero inside a pool's outline, about -.6 where the damp rim ends.
export function soak(x,z){
 const p=track.wells[Math.floor(z/16)];if(!p)return -9
 const u=(x-p.x)/p.rx,v=(z-p.z)/p.rz
 return 1-u*u-v*v+.24*sin(x*1.5+z*.55+p.k)+.17*sin(z*1.15-x*.8+p.k*2)
}
const sink=(x,z)=>{const f=soak(x,z);if(f<=0)return 0;const t=min(1,f/.6);return .31*t*t*(3-2*t)}
export function depth(x,z){
 if(soak(x,z)<=0)return 0
 return max(0,track.wells[Math.floor(z/16)].level-ground(x,z))
}
// The verge rises off the road exactly as the scene draws it.
export function terrain(x,z){
 const e=clamp((abs(x)-8)/3,0,1)
 if(!e)return hill(z)
 return hill(z)*(1-e)+e*(base(z)+.38+.22*sin(z/12+x*.12)+.13*sin(x*2+z*.5)+abs(x)*.023+.32*cos(z*.47+x))
}
// The bank of loose dirt pushed up along the road's edge.
export const berm=(x,z)=>{const d=(abs(x)-9.6)/1.1;return d*d>9?0:.34*exp(-d*d)*(.6+.4*sin(z*.31+x))}
export const ground=(x,z)=>terrain(x,z)-sink(x,z)+berm(x,z)+.035*sin(x*1.5+z*.9)+.028*sin(z*.62-x*.4)+.021*cos(z*1.23+x)
export const gust=(z,t)=>track.wind*max(0,sin(t*.9+z/90))*sin(t*.37+1)
export const FIRE=1,MINE=2,SHIELD=3,NITRO=4,TORNADO=5,SHOCK=6,STORM=7,RAM=8,MYSTERY=9,ammo=[0,3,2,1,1,1,1,1,1]
// A mystery crate looks at who opens it: leaders get defence, the back of the field gets chaos.
const odds=[
 [[SHIELD,3],[MINE,4],[NITRO,2],[SHOCK,3],[FIRE,1]],
 [[FIRE,4],[NITRO,3],[RAM,3],[SHOCK,2],[STORM,2],[SHIELD,1]],
 [[TORNADO,5],[STORM,3],[RAM,3],[NITRO,3],[FIRE,1]]
]
function draw(w,a,cars){
 const ahead=cars.filter(c=>c!==a&&(c.done||c.z>a.z)).length,part=cars.length<2?.5:ahead/(cars.length-1)
 let pool=odds[part<.26?0:part<.7?1:2];if(w.twisters.length)pool=pool.filter(p=>p[0]!==TORNADO)
 let r=((Math.imul(w.serial++*7+a.i*13+Math.round(a.z),1664525)+1013904223>>>0)%997)/997*pool.reduce((s,p)=>s+p[1],0)
 for(const [k,n] of pool)if((r-=n)<=0)return k
 return pool[0][0]
}
function layout(n){
 let seed=771+n*9173
 const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
 const clear=z=>track.jumps.every(l=>z<l-58||z>l+84),boxes=[],hazards=[]
 for(let z=120,k=0;z<finish-90;z+=180){
  let at=z;while(!clear(at))at+=9
  for(const x of [-4.1,0,4.1])boxes.push({x,z:at,kind:x?MYSTERY:[FIRE,NITRO,SHIELD,MINE][k++%4],until:-9})
 }
 // Nothing solid on the racing line: drums and oil keep to the edges, clear of pools.
 for(let z=200;z<finish-80;z+=72+rnd()*62){
  const r=rnd(),kind=r<track.barrels?'barrel':r<track.barrels+track.slicks?'slick':null,x=(rnd()<.5?-1:1)*(kind==='slick'?1.5+rnd()*3:4.9+rnd()*1.2)
  if(!kind||!clear(z)||boxes.some(b=>abs(b.z-z)<13)||ponds().some(p=>abs(p.z-z)<p.rz+7))continue
  hazards.push({x,z,kind,gone:false})
 }
 // Boost strips on open road, clear of everything else.
 for(let z=300,k=0;z<finish-160;z+=310){let at=z;while(at<z+150&&(!clear(at)||boxes.some(b=>abs(b.z-at)<24)||hazards.some(h=>abs(h.z-at)<14)||ponds().some(p=>abs(p.z-at)<p.rz+8)))at+=6;if(at<z+150)hazards.push({x:k++%2?2.6:-2.6,z:at,kind:'pad',gone:false})}
 return {boxes,hazards}
}
export function newWorld(n){
 useTrack(n=trackId(n))
 return {track:n,...layout(n),shots:[],mines:[],twisters:[],events:[],serial:1}
}
export function loadout(v){
 return Array.isArray(v)&&v.length===3&&v.every(x=>Number.isInteger(x)&&x>=0&&x<=3)&&v[0]+v[1]+v[2]<=5?v.slice():[2,2,1]
}
export function grid(players){
 return players.map(({id,name,kit,bot,car,mind,react},i)=>({
  id,name,i,car:carId(car),gear:0,rpm:.13,shift:0,change:0,throttle:0,kit:loadout(kit),bot:!!bot,x:[0,-3.4,3.4,-6.5,6.5][i],z:0,v:0,vx:0,turn:0,y:hill(0),vy:0,pitch:0,roll:0,wp:0,wr:0,
  fuel:1,power:false,air:0,land:0,done:0,bumps:0,grounded:true,wheels:[0,0,0,0],press:[.25,.25,.25,.25],
  yaw:0,yr:0,hang:0,ax:0,ay:0,load:1,dazed:0,flip:0,drift:false,health:1,burn:0,spin:0,spinDir:1,slick:0,shield:0,wreck:0,ghost:0,item:0,rounds:0,reload:0,by:null,wrecks:0,wet:0,
  mind:mind??i,react:react??0,rush:0,charge:0,draft:0,loop:0,spun:0,trick:0,hop:false,held:0,lift:0,storm:0,ram:0
 }))
}
// What the tyres stand on: packed road, loose verge, the mud round a pool, or the pool itself.
export const DROOP=-.24,BUMP=.22,G=13.6
export function surface(x,z){
 const wet=soak(x,z),loose=clamp((abs(x)-5.2)/3,0,1)
 if(wet>0)return .74
 return (1-.17*loose)*(1-.24*clamp((wet+.55)/.55,0,1))
}
// Four independent wheels. Each corner has a spring, a damper that is softer in bump than in
// rebound, and a rubber stop for the last few centimetres. Driving, braking and cornering forces act
// at the road while the mass sits above it, which is what makes the car squat, dive and lean.
// RIDE is the height of the centre of mass above the road. The tyres of this game hold far more than
// real dirt does, so the force that tips the body is eased off above about 1 g: the car corners like
// a game and leans like a truck. SWAY is the anti-roll bar joining the wheels of each axle.
const RIVAL=.955,RIDE=.72,SWAY=60,heft=x=>9.81*1.25*Math.tanh(x/(9.81*1.25)),k0=a=>(128+22*a.kit[2])*.4489
export function suspension(a,dt){
 let fy=-G,Tp=0,Tr=0,contact=0,minY=-Infinity,load=0,tilt=0
 const k=128+22*a.kit[2],damp=12+2.3*a.kit[2],hurt=a.wreck?0:clamp((.55-a.health)/.55,0,1),bad=a.spinDir<0?1:3
 for(let i=0;i<4;i++){
  const x=i<2?-1.21:1.21,z=i%2?-1.34:1.34
  const h=ground(a.x+x,a.z+z)
  const at=a.y+a.pitch*z+a.roll*x
  const stroke=clamp(h-at,DROOP,BUMP)
  a.wheels[i]=stroke;a.press[i]=0;tilt+=h*x/5.8564
  minY=max(minY,h-BUMP-a.pitch*z-a.roll*x)
  if(h<at+DROOP)continue
  const closing=(ground(a.x+x+a.vx*dt,a.z+z+a.v*dt)-h)/dt-a.vy-a.wp*z-a.wr*x
  // A badly damaged car sags and wallows on one corner.
  const weak=i===bad?1-.4*hurt:1,stop=max(0,stroke-.13)
  const force=clamp(G+(k*stroke+damp*closing*(closing>0?.85:1.3))*weak+stop*stop*9000,0,230)*.25
  fy+=force;Tp+=z*force;Tr+=x*force;load+=force;a.press[i]=force/G;contact++
 }
 if(contact===0){
  a.air+=dt
  // In flight the nose settles towards the way the car is falling; whatever spin it left with stays.
  Tp=((Math.atan2(a.vy,max(a.v,12))-.05-a.pitch)*3.2-.5*a.wp)*2.15+1.5*a.wp*2.15;Tr=1.5*a.wr*1.65
 }else{
  if(a.air>.18){a.land=clamp(-a.vy*.075,.18,1);a.fuel=min(1,a.fuel+.16);a.v*=1-.019*(3-a.kit[2])}
  a.air=0;Tp+=heft(a.ax)*RIDE;Tr+=heft(a.ay)*RIDE-SWAY*(a.roll-tilt)*(contact>1?1:.4)
 }
 a.grounded=contact>0;a.load+=(load/G-a.load)*min(1,dt*22)
 a.vy+=fy*dt;a.y+=a.vy*dt
 // Out of travel: the chassis meets the ground and gives a little of the blow back.
 if(a.y<minY){a.y=minY;if(a.vy<0)a.vy*=-.10}
 a.wp+=(Tp/2.15-1.5*a.wp)*dt
 a.wr+=(Tr/1.65-2*a.wr)*dt
 a.pitch=clamp(a.pitch+dt*a.wp,-.36,.31)
 a.roll=clamp(a.roll+dt*a.wr,-.36,.36)
 a.land=max(0,a.land-3*dt)
}
const say=(w,k,a,extra)=>w?.events.push({k,i:a.i,x:a.x,y:a.y,z:a.z,...extra})
// A knock makes the tail step out and catch again. Cars never whirl round.
const SKID=1.05,WRECK=2.5,LIFT=1.9,TAU=Math.PI*2
const burst=(w,a,time,k,extra)=>{a.rush=max(a.rush,time);say(w,k,a,extra)}
// Drift charge: three stages, each worth a longer push when the slide ends.
export const stage=c=>c>1.55?3:c>.9?2:c>.42?1:0
// A shield swallows one trick entirely.
function guarded(w,a){if(a.ghost>0||a.wreck>0||a.done||a.lift>0)return true;if(a.shield>0){a.shield=0;a.ghost=.7;say(w,'block',a);return true}return false}
function skid(a,dir){if(!a.spin&&!a.wreck){a.spin=SKID;a.spinDir=dir<0?-1:1}}
// A blow lands on a corner of a one-and-a-half tonne car: that corner lifts, the body rolls over
// its far wheels and the tail steps out. side and end point from the blow into the car.
function shove(a,side,end,power){a.wr+=side*1.5*power;a.wp+=end*.75*power;a.vy+=1.5*power;a.vx+=side*2.6*power}
// Thrown: which way it rolls depends on where the last blow came from.
function topple(a,side,end,power=1){a.fr=side*(4.6+3*power);a.lr=end*(1.5+2.2*power);a.vy=max(a.vy,6+1.8*power);a.vx+=side*2.4*power;a.crash=0}
// A tumbling wreck: a heavy box in free fall that digs in, bounces a little, loses spin with every
// blow and comes to rest on its wheels, its roof or its side.
const BX=1.22,BY=.72,BZ=2.02
function tumble(w,a,dt){
 a.vy-=18*dt;a.y+=a.vy*dt;a.flip+=a.fr*dt;a.loop+=a.lr*dt
 const cf=cos(a.flip),sf=sin(a.flip),cl=cos(a.loop),sl=sin(a.loop)
 // How far the lowest corner of the shell hangs below its centre.
 const reach=abs(sf*cl)*BX+abs(cf*cl)*BY+abs(sl)*BZ,floor=ground(a.x,a.z)+reach-.95-.03
 a.wheels.fill(-.2);a.grounded=false
 if(a.y<floor){
  const hit=-a.vy;a.y=floor;a.vy=hit>1.4?hit*.26:0
  const drag=exp(-dt*2.2);a.v*=drag;a.vx*=drag
  if(hit>1.4){a.v*=.88;a.fr=a.fr*.8+Math.sign(a.fr)*a.v*.035;a.lr*=.45;a.fr+=clamp(a.vx*.22,-1.2,1.2);if(w)say(w,'crunch',a,{v:Math.round(hit*10)/10})}
  // Gravity pulls the box on to its nearest flat face.
  a.fr+=-sin(a.flip*2)*15*dt;a.lr+=-sin(a.loop*2)*20*dt;a.fr*=exp(-dt*(1+5/(1+abs(a.fr))));a.lr*=exp(-dt*5)
 }
 a.pitch*=exp(-dt*4);a.roll*=exp(-dt*4);a.wp=a.wr=0
}
// Every hit goes through here: shield first, then health, then a wreck.
// `how` is the weapon, so the driver can be told who fired it and with what.
function hurt(w,a,amount,by,how=0){
 if(a.ghost>0||a.wreck>0||a.done)return false
 if(how&&by&&by!==a.id)say(w,'mark',a,{by,n:how})
 if(!a.bot&&w?.bots?.has(by))amount*=.55
 if(a.burn>.6)amount*=.6
 amount/=garage[a.car].tough
 if(a.shield>0){a.shield=max(0,a.shield-2.2);say(w,'block',a);return false}
 a.health-=amount
 if(by&&by!==a.id)a.by=by
 if(a.health<=0){
  a.health=0;a.wreck=WRECK;a.burn=a.spin=a.slick=0;a.spinDir=a.vx<0?-1:1;a.flip=a.loop=a.trick=a.spun=0;topple(a,a.spinDir,-1,a.v/50)
  a.item=a.rounds=0;say(w,'wreck',a,{by:a.by})
  return true
 }
 return true
}
function blast(w,cars,x,z,y,radius,power,by,how=FIRE){
 w.events.push({k:'boom',x,z,y})
 for(const a of cars){
  const dx=a.x-x,dz=a.z-z,d=hypot(dx,dz)
  if(d>radius||abs(a.y-y)>4||a.done)continue
  const f=1-d/radius*.6
  if(hurt(w,a,power*f,by,how)&&!a.wreck){a.burn=max(a.burn,1.2);shove(a,dx<0?-1:1,dz<0?-1:1,1.7*f);a.v*=1-.2*f;skid(a,dx)}
  else if(a.wreck===WRECK)topple(a,dx<0?-1:1,dz<0?-1:1,1.25*f)
 }
 for(const h of w.hazards)if(!h.gone&&h.kind==='barrel'&&hypot(h.x-x,h.z-z)<radius&&(h.x!==x||h.z!==z)){h.gone=true;blast(w,cars,h.x,h.z,hill(h.z),6,.42,by)}
}
// Five drivers. line: how hard they use the inside of a bend. nerve: pace they carry. push: how close
// they run to others and how readily they dive for a gap. guard: how much they cover the inside.
// slip: how often they get it wrong.
export const drivers=[
 {line:.75,nerve:.985,push:.6,guard:.3,slip:.4},
 {line:.80,nerve:1,push:1,guard:.2,slip:.75},
 {line:1,nerve:.965,push:.25,guard:.25,slip:.12},
 {line:.95,nerve:1.02,push:.75,guard:.1,slip:1},
 {line:.70,nerve:.99,push:.45,guard:1,slip:.3}
]
// The same answer for everyone, everywhere: a number from 0 to 1 for a driver and a moment.
const luck=(i,n)=>((Math.imul(n*7919+i*104729+track.finish,1664525)+1013904223>>>0)%9973)/9973
function think(a,cars,w,time,curve){
 const d=drivers[a.mind%5],fast=clamp(a.v/50,.2,1.2)
 // Read the road ahead: turn in from the outside and clip the inside of the bend.
 const look=a.v*.85,bend=(angle(a.z+look+9)-angle(a.z+look-9))/18,now=(angle(a.z+9)-angle(a.z-9))/18
 let aim=clamp(now*230,-3.6,3.6)*d.line-clamp((bend-now)*120,-1.8,1.8)*d.line+sin(a.z/90+a.i*2.1)*1.3+[-2.2,1.5,.1,-1.1,2.6][a.i%5],fire=false,ease=1
 const twist=max(abs(bend),abs(now))*a.v*a.v
 if(twist>9)ease=min(ease,1-(twist-9)*.010*(2.05-d.nerve))
 // Mistakes: now and then a driver turns in late or runs wide for a moment.
 const beat=Math.floor(a.z/150),r=luck(a.i,beat)
 if(a.z>200&&r<.10*d.slip&&!a.air){const u=(a.z%150)/150;if(u>.3&&u<.62){aim+=(r*997%1<.5?-1:1)*3.4;ease=min(ease,.93)}}
 // Shaken by a hit: gather the car up before going again.
 if(a.spin>.2)ease=.8
 if(a.health<.35)ease=min(ease,.96+.04*d.push)
 if(w){
  if(!a.item)for(const b of w.boxes)if(b.z>a.z+4&&b.z<a.z+64&&b.until<time&&abs(b.x-a.x)<3.2+d.push*2.6&&b.x*(a.i%2?1:-1)>=0){aim=b.x;break}
  for(const b of cars)if(b!==a&&!b.done&&!b.wreck){
   const dz=b.z-a.z,dx=abs(b.x-a.x)
   if(a.item===FIRE&&dz>6&&dz<50&&dx<2.4&&sin(time*2.1+a.i*2)>.35)fire=true
   if(a.item===MINE&&dz<-5&&dz>-17&&dx<2.6)fire=true
  }
  if(time<9)fire=false
  if(a.item===SHIELD&&(a.health<.75||a.burn))fire=true
  if(a.item===TORNADO&&time>11&&cars.some(b=>!b.done&&b.z-a.z>18&&b.z-a.z<150))fire=true
  if(a.item===SHOCK&&cars.some(b=>b!==a&&!b.done&&abs(b.z-a.z)<11&&abs(b.x-a.x)<11))fire=true
  if(a.item===STORM&&cars.some(b=>b!==a&&!b.done&&b.z>a.z+6))fire=true
  if(a.item===RAM&&cars.some(b=>b!==a&&!b.done&&b.z-a.z>2&&b.z-a.z<26))fire=true
  if(a.item===NITRO&&abs(curve)<.002)fire=true
 }
 // The car ahead: sit in its tow, then pull out to whichever side has more room.
 let front=null
 for(const b of cars)if(b!==a&&!b.done&&b.z>a.z&&b.z-a.z<8+22*fast&&abs(b.x-aim)<3&&(!front||b.z<front.z))front=b
 if(front){
  const gap=front.z-a.z,gain=a.v-front.v
  const free=side=>{let room=side*(side>0?6.1-front.x:-6.1-front.x);for(const c of cars)if(c!==a&&c!==front&&!c.done&&abs(c.z-front.z)<9&&(c.x-front.x)*side>0)room=min(room,abs(c.x-front.x)-2.4);return room}
  if(gap>13&&gain<3&&a.draft>=0&&front.v>30)aim=front.x
  else{
   const l=free(-1),g=free(1),side=abs(l-g)<1?(a.x<front.x?-1:1):g>l?1:-1,room=max(l,g)
   if(room>2.6+1.2*(1-d.push))aim=front.x+side*(3.2+.7*(1-d.push))
   else if(gap<9)ease=min(ease,front.v>a.v-1?.96:.86+.08*d.push)
  }
 }
 // A rival drawing alongside: guards close the door early, everyone leaves room once it is level.
 for(const b of cars)if(b!==a&&!b.done&&!b.wreck){
  const dz=b.z-a.z
  if(dz<-4.5&&dz>-17&&b.v>a.v-1&&abs(b.x-a.x)<4.6&&!front)aim+=clamp(b.x-aim,-2.4,2.4)*d.guard*.8
  if(abs(dz)<6.5&&abs(b.x-a.x)<4){const away=a.x>b.x?1:-1,berth=3.5-.45*d.push;if((aim-b.x)*away<berth)aim=b.x+away*berth}
 }
 // Water costs speed; careful drivers go round it.
 if(d.push<.7)for(const q of ponds())if(q.z>a.z-q.rz&&q.z-a.z<44&&abs(q.x-aim)<q.rx+1.4){aim=q.x-Math.sign(q.x)*(q.rx+2);break}
 aim=clamp(aim,-6.1,6.1)
 if(w)for(const h of [...w.hazards,...w.mines])if(!h.gone&&h.kind!=='pad'&&h.z>a.z&&h.z-a.z<42&&abs(h.x-aim)<2.7)aim=h.x+(h.x>0||h.x>-1&&a.x<h.x?-3.3:3.3)
 if(w)for(const q of w.twisters)if(q.by!==a.id&&q.age>.6&&abs(q.z-a.z)<34){aim=q.x>a.x?-5.4:5.4;ease=min(ease,q.z>a.z?.88:1)}
 return {steer:clamp((aim-a.x)*.26-a.vx*.035+curve*18,-1,1),ease,boost:a.z>92*a.i*.6&&((time+a.i*2)%11)<1.35&&twist<14,fire,brake:a.air>.25&&a.air<.85&&(Math.round(a.z/200)+a.i)%3===0}
}
export function update(cars,controls,time,dt=step,w=null){
 if(w){useTrack(w.track);if(!w.bots)w.bots=new Set(cars.filter(a=>a.bot).map(a=>a.id))}
 // Before the lights: remember how early each driver went for the boost.
 if(time<0){for(const a of cars)a.held=a.bot?a.react||0:controls[a.id]?.boost?a.held||-time:0;return}
 for(const a of cars){
  if(a.done)continue
  const [engine,tyres]=a.kit,car=garage[a.car],grip=tyres+car.grip*.45
  const curve=(angle(a.z+3)-angle(a.z-3))/6
  if(a.held){const h=a.held;a.held=0;if(h>.12&&h<1.05){a.v=11;burst(w,a,a.bot?1.35:1.5,'start',{n:2})}else if(h>1.8){a.slick=1.1;say(w,'skid',a)}else a.rush=.5}
  for(const k of ['burn','slick','shield','ghost','reload','rush','storm','ram'])a[k]=max(0,a[k]-dt)
  if(!a.wreck)a.health=min(1,a.health+dt*.022)
  if(a.wreck>0){
   a.wreck-=dt;a.power=a.drift=false;a.turn*=.98
   if(a.wreck<=0)Object.assign(a,{wreck:0,flip:0,loop:0,trick:0,spun:0,lift:0,storm:0,yaw:0,yr:0,hang:0,ax:0,ay:0,load:1,fr:0,lr:0,health:1,ghost:2.4,x:0,vx:0,v:34,gear:2,y:hill(a.z)+.4,vy:0,pitch:0,roll:0,wp:0,wr:0,by:null})
  }
  const input=a.wreck?{}:a.bot?think(a,cars,w,time,curve):controls[a.id]||{}
  const lost=a.wreck>0||a.lift>0
  if(a.hop&&!input.brake)a.hop=false
  const brake=!!input.brake&&!a.hop
  const steer=lost?0:clamp((+input.steer||0)*(a.spin?.7:1)+(a.burn?.12*sin(time*9+a.i):0)+.05*(a.wreck?0:clamp((.55-a.health)/.55,0,1))*(a.spinDir||1),-1,1)
  // The wheel turns at a human rate and straightens a little faster than it winds on.
  a.turn+=clamp(steer-a.turn,-1,1)*min(1,dt*9)*.6+clamp((steer-a.turn)*20,-1,1)*min(abs(steer-a.turn),dt*(abs(steer)<abs(a.turn)?3:1.6))
  let prev=a.v,push=0
  const slid=a.drift
  a.drift=!lost&&brake&&abs(a.turn)>.28&&a.v>14&&a.grounded&&!a.spin
  if(a.drift)a.charge=min(2,a.charge+dt*(.55+.6*abs(a.turn)))
  else if(a.charge){const n=stage(a.charge);if(n&&slid&&!lost&&!a.spin)burst(w,a,[0,.55,1,1.6][n],'turbo',{n});if(a.grounded||lost)a.charge=0}
  const pushed=!!input.boost&&(!brake||a.drift)&&a.fuel>.004
  a.power=!lost&&(pushed||a.rush>0)&&a.grounded
  a.fuel=clamp(a.fuel+dt*(a.power&&pushed&&!a.rush?-.30:a.drift?.24:input.boost?0:.049),0,1)
  gearbox(a,lost||brake&&!a.drift||a.spin?0:1,dt)
  if(a.grounded&&!a.wreck){
   const edge=clamp((abs(a.x)-6.5)/1.6,0,1),surf=surface(a.x,a.z)
   // Engine force falls as the gears get taller, the tyres cap it at low speed, and drag sets the top.
   // Rivals drive the same cars by the same rules. They are only as quick as their nerve.
   const top=(car.top+engine*1.7)*(a.bot?drivers[a.mind%5].nerve*input.ease*RIVAL:1),set=ratios[a.car],lug=set[set.length-1]
   const force=g=>{const x=min(1.05,a.v/set[g]);return (1.08-.62*(x-.78)**2)/set[g]}
   const cruise=5.6*car.pull*(1+engine*.035),pull=cruise*force(a.gear)/((1.08-.62*(top/lug-.78)**2)/lug),drag=cruise*(a.v/top)**2
   let accel=min(pull*a.throttle,14.2+grip*.5)*(1-(1-a.health)*.12-(a.burn?.3:0))-drag+(a.power?8.8*(1-(a.v/(top*1.75))**2):0)-edge*a.v*.12-a.wet*a.v*.8
   accel-=abs(a.turn)*a.v*(a.drift?.085:.036)+9.81*sin(a.pitch-heft(a.ax)*RIDE/(4*k0(a)))
   if(a.spin)accel=min(accel,-4)
   if(brake&&!a.drift)accel=-19*(.55+.45*surf)*min(1.1,a.load+.15)
   a.v=clamp(a.v+accel*dt,0,84)
   const loose=(a.slick?.55:1)*(a.storm?.82:1)*(a.spin?.75:1)*(.35+.65*surf)*clamp(a.load,.25,1.25)
   const maxGrip=(21+grip*3.4)*(a.drift?1.22:1)*loose
   const required=curve*a.v*a.v
   // The front wheels swing the nose; the tyres then drag the car's path round to follow it.
   const aim=Math.atan2(a.turn*min(a.v*.36,10.4)*(a.drift?1.3:1),max(a.v,18)),nose=a.yaw-a.hang
   const wish=(max(a.v,18)*Math.tan(aim*.35+nose*.65)-a.vx)*(6.6+grip*.6)*(a.drift?.66:1)*loose
   push=clamp(wish+required*.9,-maxGrip,maxGrip)
   a.vx+=dt*(push-required+gust(a.z,time))
  }
  // Longitudinal and sideways acceleration, as the chassis feels them.
  {const f=1-exp(-dt*26);a.ax+=((a.grounded&&!a.wreck?clamp((a.v-prev)/dt,-26,17):0)-a.ax)*f;a.ay+=(push-a.ay)*f}
  if(a.spin>0)a.spin=max(0,a.spin-dt)
  if(!a.wreck){
   // A drift or a knock hangs the tail out by a set amount on top of the way the car is pointed.
   const hang=(a.drift?a.turn*.36:0)+(a.spin?a.spinDir*.38*sin(TAU*1.25*(1-a.spin/SKID))*(a.spin/SKID)**.8:0)
   a.hang+=(hang-a.hang)*(1-exp(-dt*(a.drift?6:9)))
   const aim=Math.atan2(a.turn*min(a.v*.36,10.4)*(a.drift?1.3:1),max(a.v,18))
   if(a.grounded)a.yr+=((clamp(aim+a.hang,-.5,.5)-a.yaw)*230-a.yr*27)*dt
   else a.yr*=exp(-dt*2.2)
   a.yaw=clamp(a.yaw+a.yr*dt,-.5,.5)
  }
  // Inside the funnel: hauled up, tumbled twice round, dropped.
  if(a.lift>0){
   a.lift=max(0,a.lift-dt);const u=1-a.lift/LIFT,e=u*u*(3-2*u)
   a.v*=exp(-dt*.85);a.vx=(sin(time*5.2+a.i*2)*6-clamp(a.x,-6,6)*.8);a.yaw=a.yr=a.hang=0
   if(a.lift>.45)a.vy+=((hill(a.z)+7.2+a.i*.5-a.y)*7-a.vy*4+G)*dt
   a.flip=e*TAU*2;a.loop=e*TAU
   if(!a.lift){a.flip=a.loop=0;a.ghost=1;a.v=max(a.v,14)}
  }
  a.x+=a.vx*dt
  const wall=closed(a.z)?7:8.2
  if(abs(a.x)>wall){
   const side=Math.sign(a.x),speed=abs(a.vx)
   a.x=side*wall;a.v=max(a.wreck?0:8,a.v-speed*.12-dt*5)
   if(closed(a.z)&&speed>7&&a.v>25){a.v*=.85;hurt(w,a,.03+speed*.01);say(w,'hit',a)}
   a.vx*=-.18
  }
  const ds=dt*a.v/Math.hypot(1,Math.tan(angle(a.z)))
  a.z+=ds
  const aloft=a.air;if(a.wreck)tumble(w,a,dt);else suspension(a,dt)
  // Stunts: hold the drift button in the air. Straight is a backflip, leaning is a barrel roll.
  if(!lost){
   if(!a.grounded&&aloft>.2){
    if(brake&&!a.trick){a.trick=abs(a.turn)>.35?(a.turn<0?-1:1):2;a.spun=0}
    if(a.trick){
     const turns=Math.floor(a.spun/TAU),next=(turns+1)*TAU
     if(brake)a.spun+=dt*8.6
     else if(a.spun>turns*TAU+.25)a.spun=min(next+.001,a.spun+dt*10.5)
    }
   }else if(a.grounded&&a.trick){
    const n=Math.floor((a.spun+.75)/TAU),off=abs(a.spun-Math.round(a.spun/TAU)*TAU)
    if(n&&off<.95){a.fuel=min(1,a.fuel+.22*n);burst(w,a,.5+.65*n,'stunt',{n,way:a.trick===2?1:0})}
    else if(a.spun>.7){a.v*=.72;say(w,'flop',a);skid(a,a.turn||1)}
    a.trick=a.spun=0;a.hop=!!input.brake
   }
   const g=a.spun%TAU;a.loop=a.trick===2?g:0;a.flip=abs(a.trick)===1?g*a.trick:0
  }
  const wet=a.y-hill(a.z)>.5?0:max(depth(a.x-1.21,a.z+1.34),depth(a.x+1.21,a.z+1.34),depth(a.x-1.21,a.z-1.34),depth(a.x+1.21,a.z-1.34))
  if(wet>.03&&a.wet<=.03){say(w,'splash',a,{v:Math.round(a.v)});if(a.burn){a.burn=0;say(w,'steam',a)}}
  a.wet=wet
  if(a.z>=finish){a.done=time+dt-dt*(a.z-finish)/max(.001,ds);continue}
  if(!w||a.wreck)continue
  for(const b of w.boxes)if(b.until<time&&!a.item&&abs(b.z-a.z)<2.4&&abs(b.x-a.x)<2.1&&a.y-hill(b.z)<2){
   b.until=time+6;const mystery=b.kind===MYSTERY;a.item=mystery?draw(w,a,cars):b.kind;a.rounds=ammo[a.item];a.reload=mystery?.75:.25;say(w,'pick',a,{item:a.item,n:+mystery})
  }
  if(a.ghost<=0)for(const h of w.hazards){
   if(h.gone||abs(h.z-a.z)>2.6||abs(h.x-a.x)>(h.kind==='slick'?2.3:1.95)||a.y-hill(h.z)>1.15)continue
   if(h.kind==='pad'){if(a.rush<.7)burst(w,a,1.05,'turbo',{n:0})}
   else if(h.kind==='slick'){if(!a.slick&&!a.spin){say(w,'skid',a);if(abs(a.turn)>.35)skid(a,a.turn)}a.slick=.6}
   else if(h.kind==='barrel'&&a.ram){h.gone=true;w.events.push({k:'burst',x:h.x,z:h.z,y:hill(h.z)+1})}
   else if(h.kind==='barrel'){h.gone=true;blast(w,cars,h.x,h.z,hill(h.z),6,.42,a.by)}
  }
  if(input.fire&&a.item&&!a.reload&&!lost){
   a.reload=.42;a.rounds--
   if(a.item===FIRE){w.shots.push({n:w.serial++,x:a.x,z:a.z+3,y:a.y+.9,v:a.v+44,vx:a.vx*.25,life:1.5,by:a.id});say(w,'fire',a)}
   if(a.item===MINE){w.mines.push({n:w.serial++,x:a.x,z:a.z-3.4,arm:.35,by:a.id});say(w,'drop',a)}
   if(a.item===SHIELD){a.shield=6;a.burn=0;say(w,'shield',a)}
   if(a.item===NITRO){a.fuel=1;a.v=min(a.v+17,80);say(w,'nitro',a)}
   if(a.item===TORNADO){w.twisters.push({n:w.serial++,x:a.x,z:a.z+26,age:0,by:a.id});say(w,'twister',a)}
   if(a.item===RAM){a.ram=7;say(w,'ram',a)}
   if(a.item===SHOCK){
    say(w,'shock',a);w.mines=w.mines.filter(m=>hypot(m.x-a.x,m.z-a.z)>17)
    for(const b of cars){
     const dx=b.x-a.x,dz=b.z-a.z,d=hypot(dx,dz);if(b===a||d>17||guarded(w,b))continue
     const f=1.15-d/17;shove(b,dx<0?-1:1,dz<0?-1:1,1+1.4*f);b.vx+=(dx<0?-1:1)*(3+5*f);b.vy+=2+2*f;b.v*=1-.34*f;hurt(w,b,.1+.1*f,a.id,SHOCK);skid(b,dx)
    }
   }
   if(a.item===STORM){
    const b=cars.filter(c=>c!==a&&!c.done&&!c.wreck).sort((p,q)=>q.z-p.z)[0]
    if(b&&!guarded(w,b)){b.storm=6;b.by=a.id;say(w,'storm',b,{by:a.id})}
   }
   if(a.rounds<=0)a.item=0
  }
 }
 // Tuck in behind a rival for a second and their dead air throws you past.
 for(const a of cars){
  const tow=!a.done&&!a.wreck&&!a.lift&&a.v>30&&cars.some(b=>b!==a&&!b.done&&!b.wreck&&b.z-a.z>4&&b.z-a.z<24&&abs(b.x-a.x)<1.7&&abs(b.y-a.y)<2.5)
  a.draft=tow?a.draft+dt:a.draft<0?min(0,a.draft+dt):max(0,a.draft-dt*2)
  if(a.draft>1.05){a.draft=-2.2;burst(w,a,1.05,'draft')}
  if(a.storm>0&&w&&a.storm<=4.4&&a.storm+dt>4.4){a.v*=.62;hurt(w,a,.12,a.by,STORM);skid(a,1);say(w,'zap',a)}
 }
 for(let i=0;i<cars.length;i++)for(let j=i+1;j<cars.length;j++){
  let a=cars[i],b=cars[j]
  if(a.done||b.done||a.wreck||b.wreck||a.lift||b.lift||a.ghost>1||b.ghost>1||abs(a.y-b.y)>1.65)continue
  const dx=a.x-b.x,dz=a.z-b.z,s=Math.sign(dx)||1
  if(abs(dz)>=4.05||abs(dx)>=2.78)continue
  if(w&&!a.ram!==!b.ram){
   const hero=a.ram?a:b,prey=a.ram?b:a
   if(!guarded(w,prey)){const way=prey.x<hero.x?-1:1;shove(prey,way,prey.z<hero.z?-1:1,2.5);prey.vx+=way*5.5;prey.vy+=3.4;prey.v*=.68;hurt(w,prey,.24,hero.id,RAM);if(prey.wreck)topple(prey,way,1,1.5);else prey.ghost=.5;skid(prey,prey.x-hero.x);say(w,'smash',prey,{by:hero.id});continue}
  }
  if(4.05-abs(dz)<2.78-abs(dx)){
   let front=dz>0?a:b,back=dz>0?b:a
   const impact=max(0,back.v-front.v)
   // Momentum is shared by weight, so a Nomad shoves and a Cobalt gets shoved.
   const mf=garage[front.car].mass,mb=garage[back.car].mass
   front.v+=impact*1.12*mb/(mf+mb);back.v-=impact*1.12*mf/(mf+mb);back.z=front.z-4.05
   if(impact>5){
    // The one in front is lifted by the tail and jolted on; the one behind stands on its nose.
    const p=min(1.6,impact*.06);front.wp-=p*1.25;front.vy+=p*.9;back.wp+=p*1.05;front.wr+=clamp(dx*(dz>0?1:-1),-1,1)*p*.8
    say(w,'hit',front,{v:Math.round(impact)});hurt(w,front,impact*.014,back.id);hurt(w,back,impact*.008,front.id)
    if(impact>9&&!front.shield&&abs(dx)>.9)skid(front,back.x-front.x)
   }
  }else{
   let sep=(2.78-abs(dx))*.5
   a.x=clamp(a.x+s*sep,-8.2,8.2);b.x=clamp(b.x-s*sep,-8.2,8.2)
   const closing=max(0,(b.vx-a.vx)*s),ma=garage[a.car].mass,mb=garage[b.car].mass,share=closing*1.12/(ma+mb)
   a.vx+=s*share*mb;b.vx-=s*share*ma
   if(closing>5){
    say(w,'hit',a,{v:Math.round(closing),of:b.id});{const p=min(1.7,closing*.085);a.wr+=s*p;b.wr-=s*p;a.vy+=p*.5;b.vy+=p*.5}
    const aHit=b.vx*-s<a.vx*s
    hurt(w,aHit?a:b,closing*.012,(aHit?b:a).id)
   }
  }
 }
 if(!w)return
 for(const m of w.shots){
  m.life-=dt;m.z+=m.v*dt
  const prey=cars.filter(a=>a.id!==m.by&&!a.done&&!a.wreck&&a.z>m.z-1&&a.z<m.z+38&&abs(a.x-m.x)<4.5).sort((a,b)=>a.z-b.z)[0]
  if(prey)m.vx+=clamp((prey.x-m.x)*9-m.vx,-26*dt,26*dt)
  m.x+=m.vx*dt;m.y=max(hill(m.z)+.7,m.y-2*dt)
  if(abs(m.x)>(closed(m.z)?7.6:14))m.life=0
  for(const a of cars)if(a.id!==m.by&&!a.done&&!a.wreck&&abs(a.z-m.z)<2.5&&abs(a.x-m.x)<1.75&&abs(a.y+.7-m.y)<2){
   m.life=0;w.events.push({k:'burst',x:m.x,z:m.z,y:m.y})
   if(hurt(w,a,.34,m.by,FIRE)&&!a.wreck){a.burn=2;a.v*=.8;shove(a,a.x<m.x?-.5:.5,-1.5,1.2);skid(a,a.x-m.x);say(w,'burn',a,{by:m.by})}
   break
  }
  if(m.life>0)for(const h of w.hazards)if(!h.gone&&h.kind!=='slick'&&abs(h.z-m.z)<1.6&&abs(h.x-m.x)<1.5&&m.y-hill(h.z)<1.8){
   m.life=0;if(h.kind==='barrel'){h.gone=true;blast(w,cars,h.x,h.z,hill(h.z),6,.42,m.by)}else w.events.push({k:'burst',x:m.x,z:m.z,y:m.y});break
  }
 }
 w.shots=w.shots.filter(m=>m.life>0)
 // The twister tears up the road faster than any car, swinging from side to side.
 for(const s of w.twisters){
  s.age+=dt;s.z+=dt*(s.age<.7?48:92);s.x+=(sin(s.age*2.3+s.n)*5.2-s.x)*dt*2.4
  if(s.age<.5)continue
  // Its wind is felt well before it arrives, so there is time to steer out of the way.
  for(const a of cars)if(a.id!==s.by&&!a.done&&!a.wreck&&!a.lift&&!a.ghost){const dz=s.z-a.z,dx=s.x-a.x,d=hypot(dx,dz);if(d<27&&d>5){const f=(1-d/27)**2;a.vx+=(dx/d*7+sin(s.age*5)*4)*f*dt;a.v=max(12,a.v-7*f*dt)}}
  for(const a of cars)if(a.id!==s.by&&abs(a.z-s.z)<7&&abs(a.x-s.x)<6.2&&!guarded(w,a)){
   a.lift=LIFT;a.trick=a.spun=0;a.drift=false;a.charge=0;a.by=s.by;hurt(w,a,.14,s.by,TORNADO);if(a.wreck)a.lift=0;say(w,'lift',a,{by:s.by})
  }
  for(const h of w.hazards)if(!h.gone&&h.kind==='barrel'&&abs(h.z-s.z)<4&&abs(h.x-s.x)<6)h.gone=true
 }
 w.twisters=w.twisters.filter(s=>s.age<6.5&&s.z<finish+60)
 for(const m of w.mines){
  m.arm-=dt
  if(m.arm<=0&&cars.some(a=>!a.done&&!a.wreck&&!a.ghost&&abs(a.z-m.z)<2.5&&abs(a.x-m.x)<1.9&&a.y-hill(m.z)<1.3)){m.gone=true;blast(w,cars,m.x,m.z,hill(m.z),5.2,.5,m.by,MINE)}
 }
 w.mines=w.mines.filter(m=>!m.gone)
 for(const e of w.events)if(e.k==='wreck'&&!e.paid){e.paid=1;const a=cars.find(c=>c.id===e.by);if(a)a.wrecks++}
}
// Compact wire format shared by the browser host, the race server and every guest.
const moving=['x','z','y','v','vx','pitch','roll','turn','yaw','flip','loop']
const status=['fuel','land','done','health','burn','spin','spinDir','slick','shield','wreck','ghost','item','rounds','wrecks','rush','charge','draft','lift','storm','ram']
const round=x=>Math.round(x*100)/100
export function snapshot(cars,w,t){
 const m={type:'frame',t:round(t),cars:cars.map(a=>[a.i,...moving.map(k=>round(a[k])),...status.map(k=>round(a[k])),+a.power,+a.drift]),
  shots:w.shots.map(s=>[s.n,...[s.x,s.z,s.y,s.v].map(round)]),mines:w.mines.map(s=>[s.n,round(s.x),round(s.z)]),
  winds:w.twisters.map(s=>[s.n,round(s.x),round(s.z),round(s.age)]),
  used:w.boxes.flatMap((b,i)=>b.until>t?[i]:[]),gone:w.hazards.flatMap((h,i)=>h.gone?[i]:[]),events:w.events.map(e=>({...e,x:round(e.x),y:round(e.y),z:round(e.z)}))}
 w.events=[];return m
}
// Wheel travel follows from the ground, so it never needs to cross the network.
export function settle(a){for(let i=0;i<4;i++){const x=i<2?-1.21:1.21,z=i%2?-1.34:1.34;a.wheels[i]=clamp(ground(a.x+x,a.z+z)-a.y-a.pitch*z-a.roll*x,DROOP,BUMP)}}
export function restore(m,cars,w){
 for(const row of m.cars){
  const a=cars.find(c=>c.i===row[0]);if(!a)continue
  a.goal=Object.fromEntries(moving.map((k,i)=>[k,row[i+1]]))
  status.forEach((k,i)=>a[k]=row[i+1+moving.length])
  const n=1+moving.length+status.length
  a.power=!!row[n];a.drift=!!row[n+1]
 }
 w.shots=m.shots.map(([n,x,z,y,v])=>({n,x,z,y,v}));w.mines=m.mines.map(([n,x,z])=>({n,x,z}))
 w.twisters=(m.winds||[]).map(([n,x,z,age])=>({n,x,z,age}))
 w.boxes.forEach((b,i)=>b.until=m.used.includes(i)?1e9:-9);w.hazards.forEach((h,i)=>h.gone=m.gone.includes(i))
 w.events.push(...m.events)
}
// A short code for how this copy of the physics behaves. The same scripted drive always ends in the
// same place, so any change to the handling changes the code. Servers and phones compare it.
let mark
export function fingerprint(){
 if(mark)return mark
 const was=tracks.indexOf(track),w=newWorld(0),cars=grid([{id:'a',car:0,kit:[2,2,1]},{id:'b',car:3,kit:[1,2,2]}]);let h=2166136261
 for(let n=0;n<9/step;n++){
  const t=n*step;update(cars,{a:{steer:Math.sin(t*2.2)*.8,boost:t<2,brake:t>5&&t<5.8},b:{steer:Math.sin(t*3.1)}},t,step,w);w.events=[]
  if(n%60===0)for(const a of cars)for(const k of ['x','y','z','v','roll','pitch'])h=Math.imul(h^Math.round(a[k]*200),16777619)>>>0
 }
 newWorld(max(0,was));return mark=h.toString(36).toUpperCase().padStart(7,'0').slice(-6)
}
