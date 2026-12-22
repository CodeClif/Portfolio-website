const {sin,cos,abs,min,max,atan,hypot,exp}=Math
export const clamp=(v,a,b)=>min(b,max(a,v)),step=1/120
// Every track shape is written for the original pace, then stretched so faster cars keep the same rhythm.
const long=1.42
// Five cars, five characters. top in m/s before tuning, pull is engine force, red in engine speed.
export const garage=[
 {name:'Dustfang',engine:'5.7 V8',note:'All-rounder',top:53,pull:1,grip:.4,tough:1,gears:6,bars:[.76,.78,.72,.7]},
 {name:'Hornet',engine:'Turbo inline 5',note:'Rally grip',top:51.8,pull:1.1,grip:2.2,tough:.96,gears:6,bars:[.66,.9,.95,.62]},
 {name:'Nomad',engine:'Turbo inline 6',note:'Heavy and hard to stop',top:52.4,pull:.97,grip:1.3,tough:1.22,gears:6,bars:[.7,.72,.84,.95]},
 {name:'Cobalt',engine:'5.2 V10',note:'Fastest, thin armour',top:55.6,pull:.98,grip:1,tough:.84,gears:7,bars:[.98,.74,.8,.42]},
 {name:'Skull',engine:'Supercharged 7.0 V8',note:'Raw power, loose tail',top:53.4,pull:1.14,grip:-.9,tough:1.08,gears:5,bars:[.8,1,.5,.82]}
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
export const ground=(x,z)=>terrain(x,z)-sink(x,z)+.035*sin(x*1.5+z*.9)+.028*sin(z*.62-x*.4)+.021*cos(z*1.23+x)
export const gust=(z,t)=>track.wind*max(0,sin(t*.9+z/90))*sin(t*.37+1)
export const FIRE=1,MINE=2,SHIELD=3,NITRO=4,ammo=[0,3,2,1,1]
function layout(n){
 let seed=771+n*9173
 const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
 const clear=z=>track.jumps.every(l=>z<l-58||z>l+84),boxes=[],hazards=[]
 for(let z=120,k=0;z<finish-90;z+=180){
  let at=z;while(!clear(at))at+=9
  for(const x of [-4.1,0,4.1])boxes.push({x,z:at,kind:[FIRE,NITRO,SHIELD,FIRE,MINE][k++%5],until:-9})
 }
 // Nothing solid on the racing line: drums and oil keep to the edges, clear of pools.
 for(let z=200;z<finish-80;z+=72+rnd()*62){
  const r=rnd(),kind=r<track.barrels?'barrel':r<track.barrels+track.slicks?'slick':null,x=(rnd()<.5?-1:1)*(kind==='slick'?1.5+rnd()*3:4.9+rnd()*1.2)
  if(!kind||!clear(z)||boxes.some(b=>abs(b.z-z)<13)||ponds().some(p=>abs(p.z-z)<p.rz+7))continue
  hazards.push({x,z,kind,gone:false})
 }
 return {boxes,hazards}
}
export function newWorld(n){
 useTrack(n=trackId(n))
 return {track:n,...layout(n),shots:[],mines:[],events:[],serial:1}
}
export function loadout(v){
 return Array.isArray(v)&&v.length===3&&v.every(x=>Number.isInteger(x)&&x>=0&&x<=3)&&v[0]+v[1]+v[2]<=5?v.slice():[2,2,1]
}
export function grid(players){
 return players.map(({id,name,kit,bot,car},i)=>({
  id,name,i,car:carId(car),gear:0,rpm:.13,shift:0,change:0,throttle:0,kit:loadout(kit),bot:!!bot,x:[0,-3.4,3.4,-6.5,6.5][i],z:0,v:0,vx:0,turn:0,y:hill(0),vy:0,pitch:0,roll:0,wp:0,wr:0,
  fuel:1,power:false,air:0,land:0,done:0,bumps:0,grounded:true,wheels:[0,0,0,0],
  yaw:0,flip:0,drift:false,health:1,burn:0,spin:0,spinDir:1,slick:0,shield:0,wreck:0,ghost:0,item:0,rounds:0,reload:0,by:null,wrecks:0,wet:0
 }))
}
// Four contact patches. Integrate spring, damping, heave and angular velocities
// independently of the display refresh rate. No tyre forces during flight.
export function suspension(a,dt){
 let fy=-9.81,Tp=0,Tr=0,contact=0,minY=-Infinity
 const k=128+22*a.kit[2],damp=12+2.3*a.kit[2]
 for(let i=0;i<4;i++){
  const x=i<2?-1.21:1.21,z=i%2?-1.34:1.34
  const h=ground(a.x+x,a.z+z)
  const at=a.y+a.pitch*z+a.roll*x
  const stroke=clamp(h-at,-.24,.22)
  a.wheels[i]=stroke
  minY=max(minY,h-.22-a.pitch*z-a.roll*x)
  if(h<at-.24)continue
  const roadSpeed=(ground(a.x+x+a.vx*dt,a.z+z+a.v*dt)-h)/dt
  const force=clamp(9.81+k*stroke+damp*(roadSpeed-a.vy-a.wp*z-a.wr*x),0,104)*.25
  fy+=force;Tp+=z*force;Tr+=x*force;contact++
 }
 if(contact===0){a.air+=dt;Tp=-.29}
 else{
  if(a.air>.18){a.land=clamp(-a.vy*.09,.18,1);a.fuel=min(1,a.fuel+.16);a.v*=1-.019*(3-a.kit[2])}
  a.air=0
 }
 a.grounded=contact>0
 a.vy+=fy*dt;a.y+=a.vy*dt
 if(a.y<minY){a.y=minY;a.vy=max(a.vy,-1)}
 a.wp+=(Tp/2.15-1.5*a.wp)*dt
 a.wr+=(Tr/1.65-2*a.wr)*dt
 a.pitch=clamp(a.pitch+dt*a.wp,-.36,.31)
 a.roll=clamp(a.roll+dt*a.wr,-.18,.18)
 a.land=max(0,a.land-3*dt)
}
const say=(w,k,a,extra)=>w?.events.push({k,i:a.i,x:a.x,y:a.y,z:a.z,...extra})
// A knock makes the tail step out and catch again. Cars never whirl round.
const SKID=.6
function skid(a,dir){if(!a.spin&&!a.wreck){a.spin=SKID;a.spinDir=dir<0?-1:1}}
// Every hit goes through here: shield first, then health, then a wreck.
function hurt(w,a,amount,by){
 if(a.ghost>0||a.wreck>0||a.done)return false
 if(!a.bot&&w.bots?.has(by))amount*=.55
 if(a.burn>.6)amount*=.6
 amount/=garage[a.car].tough
 if(a.shield>0){a.shield=max(0,a.shield-2.2);say(w,'block',a);return false}
 a.health-=amount
 if(by&&by!==a.id)a.by=by
 if(a.health<=0){
  a.health=0;a.wreck=1.8;a.burn=a.spin=a.slick=0;a.vy=max(a.vy,0)+7.5;a.spinDir=a.vx<0?-1:1
  a.item=a.rounds=0;say(w,'wreck',a,{by:a.by})
  return true
 }
 return true
}
function blast(w,cars,x,z,y,radius,power,by){
 w.events.push({k:'boom',x,z,y})
 for(const a of cars){
  const dx=a.x-x,dz=a.z-z,d=hypot(dx,dz)
  if(d>radius||abs(a.y-y)>4||a.done)continue
  const f=1-d/radius*.6
  if(hurt(w,a,power*f,by)&&!a.wreck){a.burn=max(a.burn,1.2);a.vx+=(dx<0?-1:1)*4*f;a.vy+=3*f;a.v*=1-.2*f;skid(a,dx)}
 }
 for(const h of w.hazards)if(!h.gone&&h.kind==='barrel'&&hypot(h.x-x,h.z-z)<radius&&(h.x!==x||h.z!==z)){h.gone=true;blast(w,cars,h.x,h.z,hill(h.z),6,.42,by)}
}
function think(a,cars,w,time,curve){
 let aim=sin(a.z/48+a.i*1.13)*3.9,fire=false
 if(w){
  if(!a.item)for(const b of w.boxes)if(b.z>a.z+4&&b.z<a.z+64&&b.until<time&&b.x*(a.i%2?1:-1)>=0){aim=b.x;break}
  for(const b of cars)if(b!==a&&!b.done&&!b.wreck){
   const dz=b.z-a.z,dx=abs(b.x-a.x)
   if(a.item===FIRE&&dz>6&&dz<50&&dx<2.4&&sin(time*2.1+a.i*2)>.35)fire=true
   if(a.item===MINE&&dz<-5&&dz>-17&&dx<2.6)fire=true
  }
  if(time<9)fire=false
  if(a.item===SHIELD&&(a.health<.75||a.burn))fire=true
  if(a.item===NITRO&&abs(curve)<.002)fire=true
 }
 for(const b of cars)if(b!==a&&b.z>a.z&&b.z-a.z<18&&abs(b.x-a.x)<2.85)aim=b.x+(a.x>b.x?3:-3)
 if(w)for(const h of [...w.hazards,...w.mines])if(!h.gone&&h.z>a.z&&h.z-a.z<42&&abs(h.x-aim)<2.7)aim=h.x+(h.x>0||h.x>-1&&a.x<h.x?-3.3:3.3)
 return {steer:clamp((aim-a.x)*.28+curve*18,-1,1),boost:a.z>92*a.i&&((time+a.i*2)%11)<1.35,fire}
}
export function update(cars,controls,time,dt=step,w=null){
 if(w){useTrack(w.track);if(!w.bots)w.bots=new Set(cars.filter(a=>a.bot).map(a=>a.id))}
 const people=cars.filter(a=>!a.bot&&!a.done),pace=people.length?people.reduce((s,a)=>s+a.z,0)/people.length:null
 for(const a of cars){
  if(a.done)continue
  const [engine,tyres]=a.kit,car=garage[a.car],grip=tyres+car.grip*.45
  const curve=(angle(a.z+3)-angle(a.z-3))/6
  for(const k of ['burn','slick','shield','ghost','reload'])a[k]=max(0,a[k]-dt)
  if(!a.wreck)a.health=min(1,a.health+dt*.022)
  if(a.wreck>0){
   a.wreck-=dt;a.v*=exp(-1.5*dt);a.vx*=exp(-2*dt);a.power=a.drift=false;a.turn*=.98
   if(a.wreck>.8)a.flip+=a.spinDir*dt*Math.PI*2/1
   if(a.wreck<=0)Object.assign(a,{wreck:0,flip:0,yaw:0,health:1,ghost:2.4,x:0,vx:0,v:34,gear:2,y:hill(a.z)+.4,vy:0,pitch:0,roll:0,wp:0,wr:0,by:null})
  }
  const input=a.wreck?{}:a.bot?think(a,cars,w,time,curve):controls[a.id]||{}
  const lost=a.wreck>0
  const steer=lost?0:clamp((+input.steer||0)*(a.spin?.7:1)+(a.burn?.12*sin(time*9+a.i):0),-1,1)
  // The wheel turns at a human rate and straightens a little faster than it winds on.
  a.turn+=clamp(steer-a.turn,-1,1)*min(1,dt*9)*.6+clamp((steer-a.turn)*20,-1,1)*min(abs(steer-a.turn),dt*(abs(steer)<abs(a.turn)?3:1.6))
  let prev=a.v,last=a.vx
  a.drift=!lost&&!!input.brake&&abs(a.turn)>.35&&a.v>14&&a.grounded
  a.power=!lost&&!!input.boost&&(!input.brake||a.drift)&&a.fuel>.004&&a.grounded
  a.fuel=clamp(a.fuel+dt*(a.power?-.30:a.drift?.24:input.boost?0:.049),0,1)
  gearbox(a,lost||input.brake&&!a.drift||a.spin?0:1,dt)
  if(a.grounded&&!a.wreck){
   const edge=clamp((abs(a.x)-6.5)/1.6,0,1)
   // Engine force falls as the gears get taller, the tyres cap it at low speed, and drag sets the top.
   const top=a.bot?50.4+a.i*.45+(pace===null?0:clamp((pace-a.z)*.06,-6,5.5)):car.top+engine*1.7,set=ratios[a.car],lug=set[set.length-1]
   const force=g=>{const x=min(1.05,a.v/set[g]);return (1.08-.62*(x-.78)**2)/set[g]}
   const cruise=5.6*car.pull*(1+engine*.035),pull=cruise*force(a.gear)/((1.08-.62*(top/lug-.78)**2)/lug),drag=cruise*(a.v/top)**2
   let accel=min(pull*a.throttle,14.2+grip*.5)*(1-(1-a.health)*.12-(a.burn?.3:0))-drag+(a.power?8.8*(1-(a.v/(top*1.75))**2):0)-edge*a.v*.12-a.wet*a.v*.8
   accel-=abs(a.turn)*a.v*(a.drift?.085:.036)+9.81*sin(a.pitch)
   if(a.spin)accel=min(accel,-4)
   if(input.brake&&!a.drift)accel=-23
   a.v=clamp(a.v+accel*dt,0,84)
   const loose=(a.slick?.55:1)*(a.spin?.75:1)*(a.wet>.03?.85:1)
   const maxGrip=(21+grip*3.4)*(a.drift?1.22:1)*loose
   const required=curve*a.v*a.v
   const yaw=(a.turn*min(a.v*.36,10.4)*(a.drift?1.3:1)-a.vx)*(4.6+grip*.5)*(a.drift?.7:1)*loose
   a.vx+=dt*(clamp(yaw+required*.9,-maxGrip,maxGrip)-required+gust(a.z,time))
   a.wr+=clamp(a.vx-last,-.4,.4)*.15
   a.wp+=clamp(a.v-prev,-.4,.4)*.2
  }
  // The nose follows the direction of travel; a drift or a knock hangs the tail out a set amount.
  if(a.spin>0)a.spin=max(0,a.spin-dt)
  if(!a.wreck){
   const target=clamp(Math.atan2(a.vx,max(a.v,18))*1.0+(a.drift?a.turn*.27:0)+(a.spin?a.spinDir*.36*sin(Math.PI*a.spin/SKID):0),-.5,.5)
   a.yaw+=(target-a.yaw)*(1-exp(-dt*(a.drift?5:8)))
  }
  a.x+=a.vx*dt
  const wall=closed(a.z)?7:8.2
  if(abs(a.x)>wall){
   const side=Math.sign(a.x),speed=abs(a.vx)
   a.x=side*wall;a.v=max(8,a.v-speed*.12-dt*5)
   if(closed(a.z)&&speed>7&&a.v>25){a.v*=.85;hurt(w,a,.03+speed*.01);say(w,'hit',a)}
   a.vx*=-.18
  }
  const ds=dt*a.v/Math.hypot(1,Math.tan(angle(a.z)))
  a.z+=ds
  suspension(a,dt)
  const wet=a.y-hill(a.z)>.5?0:max(depth(a.x-1.21,a.z+1.34),depth(a.x+1.21,a.z+1.34),depth(a.x-1.21,a.z-1.34),depth(a.x+1.21,a.z-1.34))
  if(wet>.03&&a.wet<=.03){say(w,'splash',a,{v:Math.round(a.v)});if(a.burn){a.burn=0;say(w,'steam',a)}}
  a.wet=wet
  if(a.z>=finish){a.done=time+dt-dt*(a.z-finish)/max(.001,ds);continue}
  if(!w||a.wreck)continue
  for(const b of w.boxes)if(b.until<time&&!a.item&&abs(b.z-a.z)<2.4&&abs(b.x-a.x)<2.1&&a.y-hill(b.z)<2){
   b.until=time+6;a.item=b.kind;a.rounds=ammo[b.kind];a.reload=.25;say(w,'pick',a,{item:b.kind})
  }
  if(a.ghost<=0)for(const h of w.hazards){
   if(h.gone||abs(h.z-a.z)>2.6||abs(h.x-a.x)>(h.kind==='slick'?2.3:1.95)||a.y-hill(h.z)>1.15)continue
   if(h.kind==='slick'){if(!a.slick&&!a.spin){say(w,'skid',a);if(abs(a.turn)>.35)skid(a,a.turn)}a.slick=.6}
   else if(h.kind==='barrel'){h.gone=true;blast(w,cars,h.x,h.z,hill(h.z),6,.42,a.by)}
  }
  if(input.fire&&a.item&&!a.reload&&!lost){
   a.reload=.42;a.rounds--
   if(a.item===FIRE){w.shots.push({n:w.serial++,x:a.x,z:a.z+3,y:a.y+.9,v:a.v+44,vx:a.vx*.25,life:1.5,by:a.id});say(w,'fire',a)}
   if(a.item===MINE){w.mines.push({n:w.serial++,x:a.x,z:a.z-3.4,arm:.35,by:a.id});say(w,'drop',a)}
   if(a.item===SHIELD){a.shield=6;a.burn=0;say(w,'shield',a)}
   if(a.item===NITRO){a.fuel=1;a.v=min(a.v+17,80);say(w,'nitro',a)}
   if(a.rounds<=0)a.item=0
  }
 }
 for(let i=0;i<cars.length;i++)for(let j=i+1;j<cars.length;j++){
  let a=cars[i],b=cars[j]
  if(a.done||b.done||a.wreck||b.wreck||a.ghost>1||b.ghost>1||abs(a.y-b.y)>1.65)continue
  const dx=a.x-b.x,dz=a.z-b.z,s=Math.sign(dx)||1
  if(abs(dz)>=4.05||abs(dx)>=2.78)continue
  if(4.05-abs(dz)<2.78-abs(dx)){
   let front=dz>0?a:b,back=dz>0?b:a
   const impact=max(0,back.v-front.v)
   front.v+=impact*.45;back.v-=impact*.6;back.z=front.z-4.05
   if(impact>5){
    say(w,'hit',front);hurt(w,front,impact*.014,back.id);hurt(w,back,impact*.008,front.id)
    if(impact>9&&!front.shield&&abs(dx)>.9)skid(front,back.x-front.x)
   }
  }else{
   let sep=(2.78-abs(dx))*.5
   a.x=clamp(a.x+s*sep,-8.2,8.2);b.x=clamp(b.x-s*sep,-8.2,8.2)
   const closing=max(0,(b.vx-a.vx)*s),push=closing*.55
   a.vx+=s*push;b.vx-=s*push
   if(closing>5){
    say(w,'hit',a);a.wr+=s*.35;b.wr-=s*.35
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
   if(hurt(w,a,.34,m.by)&&!a.wreck){a.burn=2;a.v*=.8;a.wr+=.3;say(w,'burn',a,{by:m.by})}
   break
  }
  if(m.life>0)for(const h of w.hazards)if(!h.gone&&h.kind!=='slick'&&abs(h.z-m.z)<1.6&&abs(h.x-m.x)<1.5&&m.y-hill(h.z)<1.8){
   m.life=0;if(h.kind==='barrel'){h.gone=true;blast(w,cars,h.x,h.z,hill(h.z),6,.42,m.by)}else w.events.push({k:'burst',x:m.x,z:m.z,y:m.y});break
  }
 }
 w.shots=w.shots.filter(m=>m.life>0)
 for(const m of w.mines){
  m.arm-=dt
  if(m.arm<=0&&cars.some(a=>!a.done&&!a.wreck&&!a.ghost&&abs(a.z-m.z)<2.5&&abs(a.x-m.x)<1.9&&a.y-hill(m.z)<1.3)){m.gone=true;blast(w,cars,m.x,m.z,hill(m.z),5.2,.5,m.by)}
 }
 w.mines=w.mines.filter(m=>!m.gone)
 for(const e of w.events)if(e.k==='wreck'&&!e.paid){e.paid=1;const a=cars.find(c=>c.id===e.by);if(a)a.wrecks++}
}
// Compact wire format shared by the browser host, the race server and every guest.
const moving=['x','z','y','v','vx','pitch','roll','turn','yaw','flip']
const status=['fuel','land','done','health','burn','spin','spinDir','slick','shield','wreck','ghost','item','rounds','wrecks']
const round=x=>Math.round(x*100)/100
export function snapshot(cars,w,t){
 const m={type:'frame',t:round(t),cars:cars.map(a=>[a.i,...moving.map(k=>round(a[k])),...status.map(k=>round(a[k])),+a.power,+a.drift]),
  shots:w.shots.map(s=>[s.n,...[s.x,s.z,s.y,s.v].map(round)]),mines:w.mines.map(s=>[s.n,round(s.x),round(s.z)]),
  used:w.boxes.flatMap((b,i)=>b.until>t?[i]:[]),gone:w.hazards.flatMap((h,i)=>h.gone?[i]:[]),events:w.events.map(e=>({...e,x:round(e.x),y:round(e.y),z:round(e.z)}))}
 w.events=[];return m
}
// Wheel travel follows from the ground, so it never needs to cross the network.
export function settle(a){for(let i=0;i<4;i++){const x=i<2?-1.21:1.21,z=i%2?-1.34:1.34;a.wheels[i]=clamp(ground(a.x+x,a.z+z)-a.y-a.pitch*z-a.roll*x,-.24,.22)}}
export function restore(m,cars,w){
 for(const row of m.cars){
  const a=cars.find(c=>c.i===row[0]);if(!a)continue
  a.goal=Object.fromEntries(moving.map((k,i)=>[k,row[i+1]]))
  status.forEach((k,i)=>a[k]=row[i+1+moving.length])
  const n=1+moving.length+status.length
  a.power=!!row[n];a.drift=!!row[n+1]
 }
 w.shots=m.shots.map(([n,x,z,y,v])=>({n,x,z,y,v}));w.mines=m.mines.map(([n,x,z])=>({n,x,z}))
 w.boxes.forEach((b,i)=>b.until=m.used.includes(i)?1e9:-9);w.hazards.forEach((h,i)=>h.gone=m.gone.includes(i))
 w.events.push(...m.events)
}
