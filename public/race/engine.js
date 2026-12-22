// Engines built cylinder by cylinder. Each exhaust stroke empties a cylinder through its valve into
// a header pipe that rings, the banks meet in the collector, and the result passes through a
// recorded exhaust response. Loops hold whole engine cycles and start at the same crank angle, so
// neighbouring speeds blend without beating.
import packed from './impulse.js'
export const rate=44100
const cross=[0,1,1,0,1,0,0,1],even=(n,banks)=>Array.from({length:n},(_,i)=>[i*720/n,banks?banks[i]:0])
// fire: crank angle and bank. pipe: header length in metres. wild: cycle-to-cycle unevenness.
export const engines=[
 {fire:even(8,cross),idle:850,red:6700,pipe:.78,split:.0021,wild:.10,drive:1.5,ir:[0,3,.30],tilt:2.2,air:.045,steep:.85,bite:0},
 {fire:even(5),idle:950,red:7600,pipe:.62,split:0,wild:.07,drive:1.7,ir:[1,4,.5],tilt:.5,air:.03,steep:.8,bite:1,turbo:1},
 {fire:even(6,[0,1,0,1,0,1]),idle:880,red:7300,pipe:.55,split:.0006,wild:.05,drive:1.4,ir:[4,2,.35],tilt:.6,air:.03,steep:.7,bite:-.5,turbo:.8},
 {fire:even(10,[0,1,0,1,0,1,0,1,0,1]),idle:1050,red:8900,pipe:.42,split:.0004,wild:.035,drive:1.9,ir:[3,0,.6],tilt:.4,air:.022,steep:.75,bite:3},
 {fire:even(8,cross),idle:720,red:6000,pipe:.95,split:.0031,wild:.15,drive:2.1,ir:[4,1,.4],tilt:1.6,air:.055,steep:1,bite:-1,blower:1}
]
let responses
function impulses(){
 if(responses)return responses
 const s=atob(packed),b=new Uint8Array(s.length);for(let i=0;i<b.length;i++)b[i]=s.charCodeAt(i)
 const v=new Int16Array(b.buffer);responses=[0,1,2,3,4].map(k=>Float32Array.from(v.subarray(k*3072,(k+1)*3072),x=>x/32768));return responses
}
// In-place radix-2 transform, enough for circular convolution.
function fft(re,im,back){
 const n=re.length
 for(let i=1,j=0;i<n;i++){let b=n>>1;for(;j&b;b>>=1)j^=b;j^=b;if(i<j){let t=re[i];re[i]=re[j];re[j]=t;t=im[i];im[i]=im[j];im[j]=t}}
 for(let len=2;len<=n;len<<=1){
  const half=len>>1,a=(back?2:-2)*Math.PI/len,co=new Float64Array(half),si=new Float64Array(half);for(let k=0;k<half;k++){co[k]=Math.cos(a*k);si[k]=Math.sin(a*k)}
  for(let i=0;i<n;i+=len)for(let k=0;k<half;k++){
   const p=i+k,q=p+half,xr=re[q]*co[k]-im[q]*si[k],xi=re[q]*si[k]+im[q]*co[k];re[q]=re[p]-xr;im[q]=im[p]-xi;re[p]+=xr;im[p]+=xi
  }
 }
}
const spectra=new Map()
function spectrum([a,b,k],n){
 const key=a+':'+n;if(!spectra.has(key)){const re=new Float64Array(n),im=new Float64Array(n);const A=impulses()[a],B=impulses()[b];for(let i=0;i<A.length;i++)re[i]=A[i]+B[i]*k;fft(re,im);spectra.set(key,[re,im])}
 return spectra.get(key)
}
// One seamless loop. load 1 is full throttle, 0 is a closed throttle on the overrun.
export function render(kind,wanted,load){
 const e=engines[kind],n=wanted<2200?65536:32768,cycles=Math.max(2,Math.round(n/rate*wanted/120)),turn=720*cycles/n,rpm=120*cycles*rate/n
 let seed=(kind*7919+Math.round(wanted)*31+Math.round(load*10))|1;const rnd=()=>((seed=Math.imul(seed,48271)&0x7fffffff)/0x7fffffff)
 const cyl=e.fire.length,wild=e.wild*(load>.5?1:2.6),size=512,mask=size-1
 // The same uneven strokes come round every loop, so the join is silent.
 const charge=Array.from({length:cyl},()=>Float32Array.from({length:cycles},()=>1+(rnd()*2-1)*wild)),bias=Array.from({length:cyl},()=>1+(rnd()*2-1)*.09)
 const P=new Float64Array(cyl).fill(1),last=new Float64Array(cyl).fill(-1),line=Array.from({length:cyl},()=>new Float64Array(size)),soft=new Float64Array(cyl)
 const reach=Array.from({length:cyl},(_,c)=>Math.min(size-2,Math.round(e.pipe*(1+.10*Math.sin(c*2.4))*2/540*rate)))
 const re=new Float64Array(n),im=new Float64Array(n),mix=[0,0],lag=Math.round(e.split*rate),tail=new Float64Array(size)
 const p0=load>.5?4.6:.42,flowK=.30,empty=2900/rate,warm=6144,hiss=e.air*(load>.5?1:.55)
 let dc=0,prev=0,air=0
 for(let i=-warm;i<n;i++){
  const theta=(i+n*2)*turn;mix[0]=mix[1]=0
  for(let c=0;c<cyl;c++){
   const at=theta-e.fire[c][0]+720,cycle=Math.floor(at/720),phi=at-cycle*720
   if(cycle!==last[c]){last[c]=cycle;P[c]=1+(p0-1)*charge[c][cycle%cycles]*bias[c]}
   const buf=line[c],back=buf[(i-reach[c]+size*64)&mask];soft[c]+=(back-soft[c])*.62
   const echo=-.56*soft[c];let q=0
   if(phi>140&&phi<392){
    const lift=Math.sin(Math.PI*(phi-140)/252);q=lift*Math.sqrt(lift)*(P[c]-1-echo*.35)*flowK
    if(phi>200&&phi<372)P[c]+=(load*.9+.35)*Math.sin((phi-200)/172*Math.PI)*turn*.010
    P[c]-=q*empty*4.2
   }
   buf[i+size*64&mask]=q+echo;mix[e.fire[c][1]]+=q-echo*.55
  }
  tail[i+size*64&mask]=mix[1];const x=mix[0]+(lag?.82*tail[(i-lag+size*64)&mask]:mix[1])
  // Turbulence rides on the gas flow, then the mouth of the pipe radiates mostly the change in flow.
  air+=((rnd()*2-1)-air)*.3;const gas=x+air*Math.abs(x)*hiss
  const y=(gas-prev)*2.6+(gas-dc)*.5;prev=gas;dc+=(gas-dc)*.0045
  if(i>=0)re[i]=y
 }
 let peak=0;for(let i=0;i<n;i++)peak+=re[i]*re[i];peak=Math.sqrt(peak/n)||1
 const g=e.drive*(load>.5?1:.6)*.55/peak;for(let i=0;i<n;i++)re[i]=Math.tanh(re[i]*g)
 // Loud pulses travel faster than quiet ones, so every wavefront leans over into a sharp edge.
 // The lean grows with throttle and engine speed: this is the bark of a race exhaust.
 {const lean=e.steep*(load>.5?1:.4)*rate/rpm*120/cyl/3.4*(.35+.65*rpm/e.red);for(let i=0;i<n;i++){const at=i+re[i]*lean+n,j=Math.floor(at),f=at-j;im[i]=re[j%n]*(1-f)+re[(j+1)%n]*f};re.set(im);im.fill(0)}
 const [hr,hi]=spectrum(e.ir,n);fft(re,im)
 // Recorded responses stop short of the rasp of an open pipe: tilt the top back up a little.
 for(let k=0;k<n;k++){const f=Math.min(k,n-k)*rate/n,t=(f<28?f*f/784:1)*(1+Math.min(1.8,f/2100)*e.tilt*(load>.5?1:.5))/(1+(f/9000)**4),a=re[k],b=im[k];re[k]=(a*hr[k]-b*hi[k])*t;im[k]=(a*hi[k]+b*hr[k])*t}
 // Set how much rasp sits above the note, opening up with throttle and engine speed. Phone
 // speakers cannot move air below 300 Hz, so this band is what most players really hear.
 {let lo=0,hi=0;const cut=1500*n/rate;for(let k=1;k<n/2;k++){const p=re[k]**2+im[k]**2;if(k<cut)lo+=p;else hi+=p}
  const part=(rpm-e.idle)/(e.red-e.idle),want=10**((load>.5?-15.5+6*part+e.bite:-25+7*part)/10),lift=Math.min(9,Math.max(1,Math.sqrt(want*lo/(hi||1))))
  for(let k=0;k<n;k++){const f=Math.min(k,n-k)*rate/n,w=f*f/(f*f+1.7e6),g=1+(lift-1)*w;re[k]*=g;im[k]*=g}}
 fft(re,im,true)
 let sum=0;for(let i=0;i<n;i++)sum+=re[i]*re[i];const level=.17/(Math.sqrt(sum/n)||1),out=new Float32Array(n)
 for(let i=0;i<n;i++)out[i]=Math.max(-1,Math.min(1,re[i]*level))
 return {data:out,rpm,load}
}
// Engine speeds that cover the range, spaced evenly to the ear.
export const speeds=(kind,count)=>{const {idle,red}=engines[kind];return Array.from({length:count},(_,i)=>idle*(red*.97/idle)**(i/(count-1)))}
