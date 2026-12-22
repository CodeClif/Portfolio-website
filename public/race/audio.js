// Every sound is synthesised, so the game ships no audio files.
let ctx,out,engine,sub,filter,engineGain,skid,skidGain,wind,windGain,noise,muted=false,duck=1
try{muted=localStorage.getItem('redline.quiet')==='1'}catch{}
export const quiet=()=>muted
export function unlock(){
 if(ctx){if(ctx.state!=='running')ctx.resume().catch(()=>{});return}
 const Context=globalThis.AudioContext||globalThis.webkitAudioContext;if(!Context)return
 ctx=new Context();out=ctx.createGain();out.gain.value=muted?0:.8
 const limit=ctx.createDynamicsCompressor();out.connect(limit);limit.connect(ctx.destination)
 noise=ctx.createBuffer(1,ctx.sampleRate*2,ctx.sampleRate);const d=noise.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1
 filter=ctx.createBiquadFilter();filter.type='lowpass';filter.Q.value=2;engineGain=ctx.createGain();engineGain.gain.value=0
 engine=ctx.createOscillator();engine.type='sawtooth';sub=ctx.createOscillator();sub.type='square'
 const half=ctx.createGain();half.gain.value=.5;engine.connect(filter);sub.connect(half);half.connect(filter);filter.connect(engineGain);engineGain.connect(out);engine.start();sub.start()
 const loop=(type,f,q)=>{const s=ctx.createBufferSource(),b=ctx.createBiquadFilter(),g=ctx.createGain();s.buffer=noise;s.loop=true;b.type=type;b.frequency.value=f;b.Q.value=q;g.gain.value=0;s.connect(b);b.connect(g);g.connect(out);s.start();return [b,g]}
 ;[skid,skidGain]=loop('bandpass',900,.8);[wind,windGain]=loop('lowpass',500,.3)
}
export function toggle(){muted=!muted;try{localStorage.setItem('redline.quiet',muted?'1':'0')}catch{};if(out)out.gain.setTargetAtTime(muted?0:.8*duck,ctx.currentTime,.05);return muted}
// Lower the engine while friends are talking.
export function talking(on){duck=on?.45:1;if(out&&!muted)out.gain.setTargetAtTime(.8*duck,ctx.currentTime,.1)}
export function drive(a,racing,windy){
 if(!ctx||ctx.state!=='running')return
 const t=ctx.currentTime,set=(p,v,k=.05)=>p.setTargetAtTime(v,t,k)
 if(!racing||!a){set(engineGain.gain,0);set(skidGain.gain,0);set(windGain.gain,0);return}
 const gear=Math.min(4,Math.floor(a.v/9.5)),rev=(a.v-gear*9.5)/9.5,f=48+gear*9+rev*46+(a.power?16:0)+(a.grounded===false?14:0)
 set(engine.frequency,f);set(sub.frequency,f/2);set(filter.frequency,260+rev*520+(a.power?700:0));set(engineGain.gain,a.wreck?0:.085+(a.power?.03:0))
 set(skidGain.gain,(a.drift||a.spin?.17:0)+Math.min(.05,a.v*.0011));set(skid.frequency,a.drift||a.spin?1250:480)
 set(windGain.gain,Math.min(.07,a.v*.0013)+(windy?.13:0));set(wind.frequency,windy?620:380)
}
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
 if(e.k==='hit'){hiss(t,.16,3800,500,.45*v);tone(t,.18,150,55,.5*v,'triangle')}
 if(e.k==='skid')hiss(t,.6,1500,900,.25*v,'bandpass')
 if(e.k==='splash'){hiss(t,.75,3600,420,.5*v);hiss(t+.05,.4,1100,180,.35*v)}
 if(e.k==='steam')hiss(t,1.1,5200,2600,.22*v,'bandpass')
 if(e.k==='block')tone(t,.45,900,260,.25*v,'triangle')
 if(!mine)return
 if(e.k==='pick'){tone(t,.1,520,520,.14,'square');tone(t+.08,.16,780,780,.14,'square')}
 if(e.k==='shield')tone(t,.5,240,720,.2,'triangle')
 if(e.k==='nitro')hiss(t,.9,700,4200,.4,'bandpass')
 if(e.k==='drop')tone(t,.12,220,120,.3,'square')
}
