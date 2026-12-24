// Every sound is made on the device, so the game ships no recordings beyond five exhaust responses.
import {render,engines,speeds,rate} from './engine.js'
const {min,max,abs,exp,log,sin,random}=Math,clamp=(x,a,b)=>min(b,max(a,x))
let ctx,out,noise,muted=false,duck=1,own=null,rivals=new Map(),bus={},layer={},demo=null
try{muted=localStorage.getItem('redline.quiet')==='1'}catch{}
export const quiet=()=>muted
// Engine loops are built one at a time between frames, so nothing stalls: your car in full, rivals with fewer steps.
const bank=new Map(),queue=[];let building=false
function build(){
 building=true;const job=queue[0];if(!job){building=false;return}
 const made=bank.get(job.key)||[];bank.set(job.key,made);made.push(render(job.kind,job.at[made.length],job.load))
 if(made.length===job.at.length){made.ready=true;queue.splice(queue.indexOf(job),1)}
 setTimeout(build,50)
}
const want=(kind,count,load,first)=>{const key=kind+':'+count+':'+load;if(!bank.get(key)?.ready&&!queue.some(j=>j.key===key))queue[first?'unshift':'push']({key,kind,load,at:speeds(kind,count)});return key}
const parts=(kind,full,first)=>full?[want(kind,6,1,first),want(kind,4,0,first)]:[want(kind,3,1,first)]
export function prepare(kind,others=[]){parts(kind,true,true);for(const k of others)parts(k,false);if(!building)setTimeout(build,60)}
function voice(kind,full,to){
 const keys=parts(kind,full,true);if(!building)build()
 if(!keys.every(k=>bank.get(k)?.ready))return null
 const start=ctx.currentTime+.03,sum=ctx.createGain(),v={kind,full,sum,load:0,sets:[]};sum.gain.value=0;sum.connect(to)
 for(const key of keys)v.sets.push(bank.get(key).map(l=>{
  l.buffer??=(()=>{const b=ctx.createBuffer(1,l.data.length,rate);b.copyToChannel(l.data,0);return b})()
  const src=ctx.createBufferSource(),g=ctx.createGain();src.buffer=l.buffer;src.loop=true;src.playbackRate.value=1000/l.rpm;g.gain.value=0;src.connect(g);g.connect(sum);src.start(start);return {src,g,rpm:l.rpm}
 }))
 return v
}
function hush(v){for(const set of v.sets)for(const l of set){try{l.src.stop()}catch{};l.src.disconnect();l.g.disconnect()}v.sum.disconnect()}
// Neighbouring loops share a crank angle, so a straight cross-fade stays in phase.
function spin(v,rpm,load,volume,k=.03){
 const t=ctx.currentTime,x=log(rpm)
 v.load+=(load-v.load)*.45
 v.sets.forEach((set,n)=>{
  const share=v.sets.length<2?.55+.45*v.load:n?1-v.load:.12+.88*v.load
  set.forEach((l,i)=>{
   const lo=set[i-1],hi=set[i+1],me=log(l.rpm);let g=x<me?lo?(x-log(lo.rpm))/(me-log(lo.rpm)):1:hi?1-(x-me)/(log(hi.rpm)-me):1
   l.src.playbackRate.setTargetAtTime(rpm/l.rpm,t,k);l.g.gain.setTargetAtTime(clamp(g,0,1)*share,t,.025)
  })
 })
 v.sum.gain.setTargetAtTime(volume,t,.04)
}
export function unlock(){
 if(ctx){if(ctx.state!=='running')ctx.resume().catch(()=>{});return}
 const Context=globalThis.AudioContext||globalThis.webkitAudioContext;if(!Context)return
 ctx=new Context({latencyHint:'interactive'});out=ctx.createGain();out.gain.value=muted?0:.9
 const limit=ctx.createDynamicsCompressor();limit.threshold.value=-13;limit.ratio.value=5;limit.attack.value=.004;limit.release.value=.16;const trim=ctx.createGain();trim.gain.value=.78;out.connect(limit);limit.connect(trim)
 // A ceiling for the instant a blast lands beside you. Below 0.85 it passes sound through unchanged; above
 // that it bends the peak over instead of letting the speaker cut it off.
 const down=ctx.createGain(),roof=ctx.createWaveShaper(),bend=new Float32Array(8193);down.gain.value=.25
 for(let i=0;i<8193;i++){const x=(i-4096)/1024,a=Math.abs(x);bend[i]=a<.85?x:Math.sign(x)*(.85+.13*Math.tanh((a-.85)/.13))}
 roof.curve=bend;trim.connect(down);down.connect(roof);roof.connect(ctx.destination)
 const sr=ctx.sampleRate;noise=ctx.createBuffer(1,sr*2,sr);const d=noise.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=random()*2-1
 // Dirt under the tyres: thousands of small stones, not a steady hiss.
 const gravel=ctx.createBuffer(1,sr*2,sr),q=gravel.getChannelData(0);let low=0
 for(let n=0;n<2600;n++){const at=Math.floor(random()*q.length),f=(700+random()**2*4600)*6.283/sr,a=random()**3*.8,len=sr*(.0012+random()*.004);for(let i=0;i<len*4;i++)q[(at+i)%q.length]+=sin(i*f)*a*exp(-i/len)}
 for(let i=0;i<q.length;i++){low+=(d[i]-low)*.02;q[i]=q[i]*.5+low*1.5}
 // Your engine runs through the cabin filter, and through the canyon when walls close in.
 const cab=bus.cab=ctx.createBiquadFilter(),body=bus.body=ctx.createBiquadFilter(),wall=ctx.createConvolver(),echo=bus.echo=ctx.createGain()
 cab.type='lowpass';cab.frequency.value=16000;cab.Q.value=.5;body.type='peaking';body.frequency.value=170;body.Q.value=.8;body.gain.value=2
 body.connect(cab);cab.connect(out);cab.connect(echo);echo.gain.value=0;echo.connect(wall);wall.connect(out)
 const room=ctx.createBuffer(2,Math.floor(sr*1.15),sr);for(let c=0;c<2;c++){const r=room.getChannelData(c);let s=0;for(let i=0;i<r.length;i++){const t=i/sr;s+=((random()*2-1)-s)*(.5*exp(-t*2.4)+.06);r[i]=t<.018?0:s*exp(-t*4.6)*.55}for(const [at,g] of [[.031,.8],[.047,-.6],[.073,.5],[.108,-.36],[.151,.28]])r[Math.floor((at+c*.006)*sr)]+=g}
 wall.buffer=room
 const loop=(buffer,type,f,q,to=out)=>{const s=ctx.createBufferSource(),b=ctx.createBiquadFilter(),g=ctx.createGain();s.buffer=buffer;s.loop=true;b.type=type;b.frequency.value=f;b.Q.value=q;g.gain.value=0;s.connect(b);b.connect(g);g.connect(to);s.start(0,random());return {s,b,g}}
 const hum=(type,to=body)=>{const o=ctx.createOscillator(),g=ctx.createGain();o.type=type;g.gain.value=0;o.connect(g);g.connect(to);o.start();return {o,g}}
 layer={gale:loop(noise,'lowpass',300,.9),howl:loop(noise,'bandpass',420,7),rain:loop(gravel,'highpass',3200,.4),dirt:loop(gravel,'lowpass',3800,.3),slide:loop(gravel,'bandpass',1900,.5),wind:loop(noise,'lowpass',420,.3),intake:loop(noise,'bandpass',900,1.1,body),spool:loop(noise,'bandpass',5200,3,body),turbo:hum('sine'),blower:hum('sawtooth'),blower2:hum('triangle'),cogs:hum('triangle')}
}
export function toggle(){muted=!muted;try{localStorage.setItem('redline.quiet',muted?'1':'0')}catch{};if(out)out.gain.setTargetAtTime(muted?0:.9*duck,ctx.currentTime,.05);return muted}
// Lower the engine while friends are talking.
export function talking(on){duck=on?.4:1;if(out&&!muted)out.gain.setTargetAtTime(.9*duck,ctx.currentTime,.1)}
const strokes=[];let thud=0,boost=0,held=0,landed=0,shifted=0,clock=0,rough=0
function silence(){
 const t=ctx.currentTime;if(own)own.sum.gain.setTargetAtTime(0,t,.06);for(const r of rivals.values())r.v.sum.gain.setTargetAtTime(0,t,.06)
 for(const k in layer)layer[k].g.gain.setTargetAtTime(0,t,.06);bus.echo.gain.setTargetAtTime(0,t,.1);boost=0
}
function cast(kind){
 if(own?.kind===kind)return own
 const v=voice(kind,true,bus.body);if(!v)return own;if(own)hush(own);return own=v
}
// Whine, whistle and gears that belong to one particular engine.
function extras(kind,rpm,load,speed,inside,level){
 const e=engines[kind],x=rpm/e.red,t=ctx.currentTime,set=(p,v,k=.04)=>p.setTargetAtTime(v,t,k),now=t-clock;clock=t
 if(e.turbo){
  const target=load*clamp((x-.32)*1.9,0,1);boost+=(target-boost)*(1-exp(-min(.2,now)*(target>boost?3.1:9)))
  if(held-load>.5&&boost>.42){flutter(t,.13*e.turbo*boost*level);boost*=.35}
 }else boost=0
 held=load
 set(layer.turbo.o.frequency,2600+6100*boost);set(layer.turbo.g.gain,(e.turbo||0)*boost**2*.013*level);set(layer.spool.b.frequency,2400+4200*boost);set(layer.spool.g.gain,(e.turbo||0)*boost**2*.05*level)
 const whine=rpm/60*2.15*6,b=e.blower?x*(.25+.75*load)*level:0
 set(layer.blower.o.frequency,whine);set(layer.blower.g.gain,b*.017);set(layer.blower2.o.frequency,whine*2.01);set(layer.blower2.g.gain,b*.03)
 set(layer.intake.b.frequency,420+1500*x);set(layer.intake.g.gain,load*x*.085*level)
 set(layer.cogs.o.frequency,240+speed*31);set(layer.cogs.g.gain,min(1,speed/40)*(inside?.016:.005)*(.4+.6*load)*level)
}
// Air dumped from a turbo when the throttle snaps shut: a flutter, not a whoosh.
function flutter(t,vol){for(let i=0;i<5;i++)hiss(t+i*.034,.045,3800-i*430,1300,vol*(1-i*.15),'bandpass');hiss(t,.26,5200,1500,vol*.5,'bandpass')}
// Unburnt fuel catching in the hot pipe.
export function pop(vol=1,n=1){if(!ctx||ctx.state!=='running')return;const t=ctx.currentTime;for(let i=0;i<n;i++){const at=t+i*(.05+random()*.06),v=vol*(.5+random()*.5);hiss(at,.05+random()*.04,2600+random()*1500,260,.55*v);tone(at,.07,190+random()*60,62,.42*v,'triangle')}}
// The showroom: idle, then two blips of the throttle.
export function show(kind,t){
 if(!ctx||ctx.state!=='running')return
 if(demo?.kind!==kind)demo={kind,at:t,rpm:0};const v=cast(kind);if(!v||v.kind!==kind){demo.at=t;return}
 const e=engines[kind],s=t-demo.at,gas=s>.25&&s<.62||s>1.15&&s<1.75?1:0,goal=gas?1.02:.02;demo.rpm+=(goal-demo.rpm)*(gas?.24:.10)
 if(demo.gas&&!gas)pop(.3,2);demo.gas=gas
 const rpm=e.idle*(1+.012*sin(t*7))+(e.red-e.idle)*clamp(demo.rpm,0,1);bus.cab.frequency.setTargetAtTime(16000,ctx.currentTime,.05);spin(v,rpm,gas,.42+.3*demo.rpm,.05);extras(kind,rpm,gas,0,false,1)
}
export function drive(a,racing,scene={}){
 if(!ctx||ctx.state!=='running')return
 if(!racing||!a){silence();return}
 demo=null
 const {twisters=[],cars=[a],windy=false,view=0,walls=false,wait=0,t:now=0}=scene,t=ctx.currentTime,set=(p,v,k=.05)=>p.setTargetAtTime(v,t,k),v=cast(a.car),e=engines[a.car],inside=view===3
 if(!v||v.kind!==a.car)return
 // On the grid drivers blip the throttle, then hold the revs as the lights go out.
 let turn=a.rpm,gas=a.throttle
 if(wait>0){const s=wait%1;gas=wait<.55?1:s>.45&&s<.78?1:0;rough+=((wait<.55?.66:gas?.74:.10)-rough)*(gas?.2:.11);turn=rough}else rough=.6
 if(a.wreck){turn=.12;gas=0}
 // The limiter cuts fuel in bursts when the wheels leave the ground.
 if(turn>1){gas=sin(t*110)>-.2?1:0;turn=1-.02*(1-gas)}
 const rpm=max(e.idle,turn*e.red)*(1+.006*sin(t*23)),x=rpm/e.red
 spin(v,rpm,gas,(a.wreck?.12:.46+.36*x+(a.power?.09:0))*(inside?1.1:1))
 extras(a.car,rpm,gas,a.v,inside,inside?1.3:1)
 set(bus.cab.frequency,inside?3000+2600*x:view===1?9500:16000);set(bus.body.gain,inside?6:view===1?3.5:2);set(bus.echo.gain,walls?.34:.05,.25)
 if(a.shift>0&&!shifted){const up=a.change>0;hiss(t,.05,up?1500:900,200,.13);tone(t,.07,up?120:95,48,.26,'triangle');if(up&&x>.8)pop(a.power?.75:.42,a.power?3:1+Math.round(random()))}shifted=a.shift>0
 if(a.land>landed+.15){const f=clamp(a.land,.3,1);tone(t,.26,78,34,.75*f);hiss(t,.22,900,120,.5*f);hiss(t+.03,.3,4200,1400,.13*f,'bandpass')}landed=a.land
 const down=a.grounded!==false&&!a.wreck,s=a.v/70
 // Chassis: a knock when a wheel is driven hard into its stop, stones off the floor, a loose panel
 // that rattles once the car is badly hurt.
 let knock=0;for(let i=0;i<4;i++){const w=a.wheels[i],q=strokes[i]??w;if(w>.10&&w-q>.035)knock=max(knock,(w-q)*7);strokes[i]=w}
 if(down&&knock&&t-thud>.09){thud=t;const f=clamp(knock,.15,1);tone(t,.10,118+random()*30,52,.34*f,'triangle');hiss(t,.05,1500,240,.16*f)}
 const loose=clamp((abs(a.x)-4.6)/2.6,0,1)*(a.wet>.02?0:1)
 if(down&&a.v>12&&random()<s*(.05+.22*loose)){const f=1500+random()*3400;tone(t+random()*.02,.022,f,f*.8,.030+random()*.045,'triangle')}
 if(down&&a.health<.45&&random()<s*.10)hiss(t,.035,3600,1700,.10*(1-a.health),'bandpass')
 set(layer.dirt.g.gain,down?min(.2,s*.25)*(1+.55*loose)*(a.wet>.02?.4:1)*(inside?.7:1):.0);set(layer.dirt.s.playbackRate,.55+s*.95);set(layer.dirt.b.frequency,(1000+s*3400)*(1-.35*loose))
 set(layer.slide.g.gain,down?(a.drift||a.spin?.62:min(.40,max(0,abs(a.ay??a.vx*2)-9)*.024+(a.ax<-12?.16:0))):0,.07);set(layer.slide.s.playbackRate,.8+s*.6)
 set(layer.wind.g.gain,min(.18,s*s*.15)*(inside?.6:1)+(windy?.07:0));set(layer.wind.b.frequency,(windy?520:300)+s*900)
 // The tornado is felt before it is seen: a low roar with a howl on top.
 const reach=twisters.reduce((m,s)=>max(m,1/(1+(abs(s.z-a.z)/34)**1.5)*clamp(s.age*1.4,0,1)*clamp((6.5-s.age)*1.5,0,1)),0)
 set(layer.gale.g.gain,reach*1.5,.2);set(layer.gale.b.frequency,150+420*reach,.2);set(layer.howl.g.gain,reach*.55,.2);set(layer.howl.b.frequency,360+170*sin(now*1.7)+90*sin(now*4.1)+260*reach,.1);set(layer.rain.g.gain,a.storm>0?.3:a.wet>.02&&down?.26*min(1,s*2):0,.12)
 // Rivals come past with their own engines, placed left or right, rising in pitch as they close in.
 const near=cars.filter(c=>c!==a&&!c.done&&!c.wreck&&abs(c.z-a.z)<90).sort((p,q)=>abs(p.z-a.z)-abs(q.z-a.z)).slice(0,4)
 for(const c of near){
  let r=rivals.get(c.id)
  if(!r||r.v.kind!==c.car){
   if(r){hush(r.v);r.pan.disconnect?.();rivals.delete(c.id)}
   const far=ctx.createBiquadFilter(),pan=ctx.createStereoPanner?ctx.createStereoPanner():ctx.createGain();far.type='lowpass';const made=voice(c.car,false,far);if(!made)continue
   far.connect(pan);pan.connect(out);r={v:made,far,pan};rivals.set(c.id,r)
  }
  const dz=c.z-a.z,dx=c.x-a.x,d=Math.hypot(dz,dx),closing=clamp((dz>0?a.v-c.v:c.v-a.v)*1.7,-70,70),f=engines[c.car]
  const waiting=wait>0?.14+.5*max(0,sin(now*5.1+c.i*2))**4:c.rpm
  spin(r.v,max(f.idle,min(1,waiting)*f.red)*343/(343-closing),c.throttle??1,.62/(1+(d/11)**1.7)*(inside?.7:1)*(c.power?1.2:1),.05)
  set(r.far.frequency,clamp(14000/(1+d/16)*(dz<0?.7:1),700,14000));if(r.pan.pan)set(r.pan.pan,clamp(dx/(abs(dz)*.6+4),-.9,.9))
 }
 for(const [id,r] of rivals)if(!near.some(c=>c.id===id)){if(cars.some(c=>c.id===id))set(r.v.sum.gain,0,.12);else{hush(r.v);r.pan.disconnect();rivals.delete(id)}}
}
// Thunder: a crack, then rolling echoes that lose their edge.
function thunder(at,vol){hiss(at,.35,2600,200,.7*vol);for(let i=0;i<5;i++)hiss(at+.12+i*(.22+random()*.16),1.1+random()*.7,420-i*50,45,vol*.75/(1+i*.55))}
function hiss(at,len,from,to,vol,type='lowpass'){
 const s=ctx.createBufferSource(),b=ctx.createBiquadFilter(),g=ctx.createGain();s.buffer=noise;b.type=type
 b.frequency.setValueAtTime(from,at);b.frequency.exponentialRampToValueAtTime(to,at+len);g.gain.setValueAtTime(vol,at);g.gain.exponentialRampToValueAtTime(.001,at+len)
 s.connect(b);b.connect(g);g.connect(out);s.start(at,Math.random());s.stop(at+len)
}
function tone(at,len,from,to,vol,type='sine'){
 const o=ctx.createOscillator(),g=ctx.createGain();o.type=type;o.frequency.setValueAtTime(from,at);o.frequency.exponentialRampToValueAtTime(to,at+len)
 g.gain.setValueAtTime(vol,at);g.gain.exponentialRampToValueAtTime(.001,at+len);o.connect(g);g.connect(out);o.start(at);o.stop(at+len)
}
export function beep(go){if(ctx)tone(ctx.currentTime,go?.55:.16,go?880:440,go?880:440,.2,'square')}
export function hear(e,me){
 if(!ctx||ctx.state!=='running'||muted)return
 const mine=e.i===me.i,v=Math.max(0,1-Math.abs(e.z-me.z)/75)*(mine?1:.75),t=ctx.currentTime
 if(v<.04)return
 if(e.k==='boom'||e.k==='wreck'){hiss(t,1.3,1500,60,.75*v);tone(t,.6,95,28,.7*v)}
 if(e.k==='burst'||e.k==='burn')hiss(t,.6,2600,200,.4*v)
 if(e.k==='fire')hiss(t,.5,500,3200,.34*v,'bandpass')
 if(e.k==='crunch'){const g=v*clamp(e.v/7,.25,1);tone(t,.24,92,34,.95*g);hiss(t,.2,3200,260,.75*g);hiss(t+.05,.5,1800,700,.25*g,'bandpass');for(const f of [236,391,612,1007,1690])tone(t+random()*.03,.16+random()*.2,f*(.9+random()*.2),f*.86,.11*g)}
 if(e.k==='hit'){hiss(t,.14,4200,600,.5*v);tone(t,.2,130,46,.7*v,'triangle');for(const [f,l,g] of [[412,.22,.13],[683,.17,.11],[1130,.13,.08],[1874,.09,.06],[2790,.07,.04]])tone(t,l,f*(.94+random()*.12),f*.93,g*v)}
 if(e.k==='skid')hiss(t,.6,1500,900,.25*v,'bandpass')
 if(e.k==='splash'){hiss(t,.75,3600,420,.5*v);hiss(t+.05,.4,1100,180,.35*v)}
 if(e.k==='steam')hiss(t,1.1,5200,2600,.22*v,'bandpass')
 if(e.k==='twister'){thunder(t,.8);tone(t,1.6,60,34,.5)}
 if(e.k==='shock'){tone(t,.8,150,26,.9*v);hiss(t,.7,900,90,.7*v);hiss(t,.35,7000,900,.25*v,'bandpass')}
 if(e.k==='storm')thunder(t,.45*v)
 if(e.k==='zap'){hiss(t,.09,9000,3000,.8*v,'highpass');thunder(t+.03,.75*v)}
 if(e.k==='smash'){hiss(t,.4,3000,120,.8*v);tone(t,.4,110,30,.9*v);for(const f of [310,547,905,1460])tone(t,.5,f,f*.9,.12*v)}
 if(e.k==='lift')hiss(t,1.5,300,2400,.45*v,'bandpass')
 if(e.k==='block'){tone(t,.5,1240,310,.20*v,'sine');tone(t,.38,620,180,.24*v,'triangle');hiss(t,.4,5200,900,.16*v,'bandpass')}
 if(!mine)return
 if(e.k==='pick'){tone(t,.1,520,520,.14,'square');tone(t+.08,.16,780,780,.14,'square')}
 if(e.k==='ram'){tone(t,.35,70,190,.5,'sawtooth');hiss(t,.3,500,2600,.25,'bandpass')}
 if(e.k==='turbo'||e.k==='draft'||e.k==='start'){const n=e.n??1;hiss(t,.45+.2*n,500,2800+900*n,.24+.07*n,'bandpass');pop(.35+.15*n,1+n)}
 if(e.k==='stunt')for(let i=0;i<=min(3,e.n);i++)tone(t+i*.075,.22,523*[1,1.26,1.5,2][i],523*[1,1.26,1.5,2][i],.13,'triangle')
 if(e.k==='flop'){hiss(t,.3,2400,200,.5);tone(t,.3,90,40,.6)}
 if(e.k==='shield')tone(t,.5,240,720,.2,'triangle')
 if(e.k==='nitro'){hiss(t,1.1,600,4600,.5,'bandpass');pop(.8,2)}
 if(e.k==='drop')tone(t,.12,220,120,.3,'square')
}
