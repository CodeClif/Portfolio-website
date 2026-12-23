// Handling checks: how the body, wheels and tyres behave, with limits taken from real off-road cars.
//   node handling.test.mjs [path to physics.mjs]
import assert from 'node:assert/strict'
import {pathToFileURL} from 'node:url'
const P=await import(process.argv[2]?pathToFileURL(process.argv[2]):new URL('./physics.mjs',import.meta.url))
const {grid,update,step,newWorld,hill,ground,angle,garage,suspension}=P,deg=57.3,out=(name,...v)=>console.log(name.padEnd(30),...v)
const loop=(car,ctl,secs,each)=>{for(let n=0;n<secs/step;n++){update([car],{a:ctl(n*step)},30+n*step);each?.(n*step)}}
const hold=(car,x)=>Math.max(-1,Math.min(1,(x-car.x)*.3-car.vx*.05+(angle(car.z+3)-angle(car.z-3))/6*18))
function place(z,v,x=0,car=0,kit=[2,2,1]){newWorld(0);const [a]=grid([{id:'a',car,kit}]);Object.assign(a,{z,x,v,gear:5,y:hill(z)});loop(a,()=>({steer:hold(a,x)}),.7,()=>{a.v=v});return a}
const slope=(a,k)=>{const h=(x,z)=>ground(a.x+x,a.z+z);return k==='roll'?(h(1.21,1.34)+h(1.21,-1.34)-h(-1.21,1.34)-h(-1.21,-1.34))/4.84:(h(1.21,1.34)+h(-1.21,1.34)-h(1.21,-1.34)-h(-1.21,-1.34))/5.36}
const lean=a=>Math.abs(a.roll-slope(a,'roll'))*deg

// 1. Lean. The hardest flicks a thumb can make, at four rhythms, for every car.
for(let c=0;c<5;c++){
 let peak=0,bank=0,two=0,n=0
 for(const beat of [2.5,4,5.2,7]){const a=place(700,45,0,c);loop(a,t=>({steer:Math.sin(t*beat)>0?1:-1}),2.4,()=>{if(!a.grounded)return;n++;if(Math.abs(a.x)<5.5)peak=Math.max(peak,lean(a));else bank=Math.max(bank,lean(a));const p=a.press;if(p[0]+p[1]<.01||p[2]+p[3]<.01)two++})}
 out('lean '+garage[c].name,'road',peak.toFixed(1),'deg','climbing the bank',bank.toFixed(1),'deg','on two wheels',(two/n*100).toFixed(0)+'%');assert(peak>1.5&&peak<8,'body roll out of range');assert(bank<18);assert(two/n<.35,'the car is balancing on two wheels')
}
// 2. Weight moves to the front under braking, to the back under power, to the outside in a bend.
{const share=(a,f)=>{const s=a.press.reduce((x,y)=>x+y)||1;return f(a.press)/s}
 let a=place(740,45),b=[],p=[],o=[];loop(a,t=>({brake:true}),.55,t=>{if(t>.12)b.push(share(a,q=>q[0]+q[2]))})
 a=place(740,12);loop(a,()=>({boost:true,steer:hold(a,0)}),.7,t=>{if(t>.12)p.push(share(a,q=>q[1]+q[3]))})
 a=place(740,45,-3);loop(a,()=>({steer:.7}),.7,t=>{if(t>.15&&t<.5)o.push(share(a,q=>q[0]+q[1]))})
 const m=q=>q.reduce((x,y)=>x+y)/q.length;out('weight','front when braking',m(b).toFixed(2),'rear under power',m(p).toFixed(2),'outside in a right turn',m(o).toFixed(2));assert(m(b)>.56&&m(b)<.92);assert(m(p)>.53);assert(m(o)>.55)}
// 3. Articulation: how often every wheel is on the ground, and how far opposite wheels differ.
for(const [name,x] of [['road',0],['verge',7]]){const a=place(745,35,x);let touch=0,n=0,cross=0,gap=0;loop(a,()=>({steer:hold(a,x)}),3.2,()=>{a.v=35;const w=a.wheels;for(let i=0;i<4;i++){n++;if(a.press[i]>0)touch++;const wx=i<2?-1.21:1.21,wz=i%2?-1.34:1.34;if(a.press[i])gap=Math.max(gap,Math.abs(a.y+a.pitch*wz+a.roll*wx+w[i]-ground(a.x+wx,a.z+wz)))}cross=Math.max(cross,Math.abs(w[0]+w[3]-w[1]-w[2])/2)})
 out('wheels on '+name,'touching',(touch/n*100).toFixed(0)+'%','diagonal travel',(cross*100).toFixed(1),'cm','worst gap',(gap*100).toFixed(1),'cm');assert(touch/n>.6);assert(gap<.06)}
// 4. Landings: squat, then settle. The yardstick is a twin set down already settled at the touchdown
// point, so bumps in the road itself do not count as bouncing.
{newWorld(0);const [a]=grid([{id:'a',kit:[2,2,1]}]);let twin,flew=0,since=0,deep=0,calm=0,hops=0;const rows=[],done=()=>{if(twin)rows.push([flew,deep,calm,hops]);twin=0}
 for(let n=0;n<80/step&&!a.done;n++){const was=a.air;update([a],{a:{steer:hold(a,0)}},30+n*step)
  if(was>.4&&!a.air){done();flew=was;since=deep=calm=hops=0;twin=structuredClone(a);Object.assign(twin,{y:hill(a.z)-.0,vy:(hill(a.z+1)-hill(a.z-1))/2*a.v,pitch:slope(a),roll:slope(a,'roll'),wp:0,wr:0})}
  else if(twin){since+=step;update([twin],{a:{steer:hold(twin,0)}},30+n*step);if(since<.5)deep=Math.max(deep,...a.wheels);if(was>.06&&!a.air&&twin.air<.03)hops++
   if(Math.abs((a.y-hill(a.z))-(twin.y-hill(twin.z)))>.03||Math.abs(a.pitch-twin.pitch)*deg>1.5)calm=since
   if(since>1.6)done()}}
 done();for(const q of rows)out('landing','airborne',q[0].toFixed(2),'s','compressed',(q[1]*100).toFixed(0),'cm','settled in',q[2].toFixed(2),'s','bounces',q[3])
 assert.equal(rows.length,6);for(const q of rows){assert(q[1]>.16,'landings must compress the springs');assert(q[2]<1.1,'settles too slowly');assert(q[3]<=1,'bounces')}}
// 5. Traction: the same stop and the same bend on packed road, loose verge and in a pool.
{const p=P.ponds().find(q=>q.rz>7)||P.ponds()[0],stop={}
 for(const [name,z,x] of [['road',740,0],['verge',740,7.6]]){const a=place(z,30,x),z0=a.z;let t=0;while(a.v>1&&t<6){update([a],{a:{brake:true}},30+t);t+=step}stop[name]=a.z-z0}
 out('stop from 108 km/h','road',stop.road.toFixed(1),'m','verge',stop.verge.toFixed(1),'m');assert(stop.verge>stop.road*1.02)
 out('surface grip','road',P.surface(0,740).toFixed(2),'verge',P.surface(7.6,740).toFixed(2),'mud rim',P.surface(p.x+p.rx*1.05,p.z).toFixed(2),'pool',P.surface(p.x,p.z).toFixed(2))
 const crest=place(P.track.jumps[1]-20,48);let light=1;loop(crest,()=>({steer:hold(crest,0)}),.6,()=>light=Math.min(light,crest.load));out('grip load over a crest','falls to',light.toFixed(2))}
// 6. Centre of mass: a sideways push of 1 g must lean the car, never tip it over.
{const a=place(740,0);a.v=0;let most=0;for(let n=0;n<2/step;n++){a.ay=9.81;suspension(a,step);most=Math.max(most,lean(a))}out('held at 1 g sideways',most.toFixed(1),'deg peak',lean(a).toFixed(1),'deg settled','lightest wheel',Math.min(...a.press).toFixed(2));assert(lean(a)<9)}
// 7. Steering answers at every speed, and quicker input never means a spin.
for(const v of [12,25,40,55,68]){const a=place(740,v);let t63=0;const x0=a.vx;loop(a,()=>({steer:1}),.7,t=>{a.v=v;if(!t63&&a.vx-x0>.63*Math.min(v*.36,10.4)*.9)t63=t});let back=0,most=0;loop(a,()=>({}),1.2,t=>{most=Math.max(most,Math.abs(a.yaw));if(Math.abs(a.yaw)>.04)back=t});out('steer at '+Math.round(v*3.6)+' km/h','responds in',t63?t63.toFixed(2)+' s':'-','straight again in',back.toFixed(2),'s','nose',(most*deg).toFixed(0),'deg');assert(t63>0&&t63<.6);assert(back<.9);assert(most<.51)}
// 8. Drift: starts with the button and steering, stays controlled, and ends straight.
{const a=place(740,45,-4,0);a.fuel=0;let start=0,peak=0,slow=0;loop(a,()=>({steer:.8,brake:true}),1,t=>{if(a.drift&&!start)start=t+1e-6;peak=Math.max(peak,Math.abs(a.yaw))});slow=a.v;let end=0;loop(a,()=>({steer:hold(a,a.x)}),1.4,t=>{if(Math.abs(a.yaw)>.06)end=t});out('drift','starts after',start.toFixed(2),'s','angle',(peak*deg).toFixed(0),'deg','speed kept',(slow/45*100).toFixed(0)+'%','straight in',end.toFixed(2),'s');assert(start>0&&start<.4);assert(peak>.2&&peak<.51);assert(slow>30);assert(end<1.1)}
// 9. In the air the car keeps its forward speed and falls under gravity alone.
{const a=place(P.track.jumps[1]-6,50);let v0=0,v1=0,g=[],was=0;loop(a,()=>({}),1.6,()=>{if(!a.grounded&&a.air>.05){v0||=a.v;v1=a.v;if(was)g.push((a.vy-was)/step);was=a.vy}else was=0});const m=g.reduce((x,y)=>x+y)/g.length;out('in flight','forward speed kept',(v1/v0*100).toFixed(1)+'%','falls at',(-m).toFixed(2),'m/s²');assert(v1/v0>.97);assert(Math.abs(m+P.G)<.3)}
// 10. A shunt passes momentum on and never adds energy.
{newWorld(0);const [a,b]=grid([{id:'a',car:2},{id:'b',car:3}]);for(const [c,z,v] of [[a,740,60],[b,748,35]])Object.assign(c,{z,v,x:0,y:hill(z),gear:4});const E=()=>1.28*a.v**2+.87*b.v**2,M=()=>1.28*a.v+.87*b.v;let e0,m0,hit=0;for(let n=0;n<1/step&&!hit;n++){e0=E();m0=M();const vb=b.v;update([a,b],{},20+n*step);if(b.v-vb>3)hit=1}out('shunt','momentum change',((M()/m0-1)*100).toFixed(1)+'%','energy change',((E()/e0-1)*100).toFixed(1)+'%');assert(hit);assert(Math.abs(M()/m0-1)<.02);assert(E()<=e0)}
// 11. An online guest drives its own car without the host's world. Nothing it can touch may need that world.
for(let n=0;n<3;n++)for(const steer of [1,-1])for(const brake of [false,true]){newWorld(n);const [a]=grid([{id:'g'}]);loop(a,t=>({steer:Math.sin(t)>.3?-steer:steer,brake:brake&&t%2>1,boost:true}),70)}
out('guest prediction','12 whole tracks along the walls without the host world');
console.log('Handling within limits')
