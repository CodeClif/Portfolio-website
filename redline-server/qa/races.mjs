// 100 complete solo races on the shipped physics file, plus hostile drivers. Nothing is mocked.
//   node qa/races.mjs [races] [physics file]
import assert from 'node:assert/strict'
import {pathToFileURL} from 'node:url'
const P=await import(process.argv[3]?pathToFileURL(process.argv[3]):new URL('../../public/race/physics.mjs',import.meta.url))
const {grid,update,step,newWorld,tracks,garage,angle,finish}=P,N=+(process.argv[2]||100)
const kits=[[2,2,1],[3,2,0],[0,2,3],[3,0,2],[1,3,1],[0,0,0]]
const bend=a=>(angle(a.z+3)-angle(a.z-3))/6
const styles={
 clean:(a,t)=>({steer:cl(-a.x*.26-a.vx*.035+bend(a)*18),boost:a.fuel>.3&&a.grounded}),
 average:(a,t)=>({steer:cl((Math.sin(t*.7)*2.4-a.x)*.2-a.vx*.02+bend(a)*12),boost:t%7<1,fire:!!a.item&&t%3<.02}),
 fighter:(a,t)=>({steer:cl((Math.sin(t*.5)*3.8-a.x)*.26-a.vx*.035+bend(a)*18),boost:a.fuel>.5,fire:!!a.item}),
 idle:()=>({}),
 mash:(a,t)=>{const r=hash(Math.floor(t*6));return {steer:r%3-1,brake:!!(r&8),boost:!!(r&16),fire:!!(r&32)}},
 wall:()=>({steer:1,boost:true}),
 brakeHappy:(a,t)=>({brake:t%2<1.2,steer:Math.sin(t*3)}),
 nan:()=>({steer:NaN,brake:undefined,boost:null,fire:'x'})
}
const cl=x=>Math.max(-1,Math.min(1,x)),hash=n=>Math.imul(n^0x5bd1e995,1664525)>>>7
const names=Object.keys(styles),rows=[],bad=[]
let steps=0;const began=performance.now()
for(let r=0;r<N;r++){
 const t0=r%3,style=names[r<N*.7?r%3:3+r%5],car=r%5,kit=kits[r%kits.length],w=newWorld(t0);w.serial=1+r*37
 const cars=grid([0,1,2,3,4].map(i=>({id:'c'+i,car:i?(car+i)%5:car,bot:i>0,kit:i?[2,1,2]:kit})))
 const s={hits:0,wrecks:0,kinds:{},stuck:0,passes:0,used:{},pick:{}},slow=cars.map(()=>0),last=cars.map(c=>c.z);let order=''
 let t=-3;const F=P.finish
 for(;t<150&&cars.some(c=>!c.done);t+=step){
  const me=cars[0];update(cars,{c0:styles[style](me,Math.max(0,t))},t,step,w);steps++
  for(const e of w.events){s.kinds[e.k]=(s.kinds[e.k]||0)+1;if(e.k==='hit')s.hits++;if(e.k==='wreck')s.wrecks++}
  w.events=[]
  for(const [i,c] of cars.entries()){
   for(const k in c)if(typeof c[k]==='number'&&!Number.isFinite(c[k]))bad.push([r,style,k,t.toFixed(1)])
   if(Math.abs(c.x)>8.3)bad.push([r,style,'outside',c.x]);if(c.y<P.ground(c.x,c.z)-1.3||c.y>P.hill(c.z)+16)bad.push([r,style,'height',i,t.toFixed(1),(c.y-P.hill(c.z)).toFixed(1)])
   if(c.z<last[i]-4.2)bad.push([r,style,'went back',i,last[i]-c.z]);last[i]=c.z
   if(!c.done&&t>1&&c.v<3)slow[i]+=step
  }
  if(w.shots.length+w.mines.length+w.twisters.length>60)bad.push([r,'objects pile up'])
  const o=cars.map(c=>c.i).sort((a,b)=>cars[b].z-cars[a].z).join('');if(t>3&&o!==order){if(order)s.passes++;order=o}
  if(bad.length>20)break
 }
 rows.push({r,track:t0,style,car,kit,done:cars.map(c=>c.done),pos:cars.filter(c=>(c.done||999)<(cars[0].done||999)).length+1,slow,...s})
 if(bad.length>20)break
}
const mean=a=>a.reduce((x,y)=>x+y,0)/(a.length||1),f=x=>x.toFixed(1)
console.log(rows.length,'races',steps,'steps',((performance.now()-began)/steps*1000).toFixed(1),'µs per step of five cars')
for(const st of names){const q=rows.filter(x=>x.style===st);if(!q.length)continue;console.log(st.padEnd(11),'races',q.length,'player finished',q.filter(x=>x.done[0]).length,'mean',f(mean(q.filter(x=>x.done[0]).map(x=>x.done[0]))),'s places',[1,2,3,4,5].map(p=>q.filter(x=>x.pos===p).length).join('/'))}
for(let i=0;i<3;i++){const q=rows.filter(x=>x.track===i),b=q.flatMap(x=>x.done.slice(1));console.log(tracks[i].name.padEnd(11),'rival finishes',b.filter(Boolean).length+'/'+b.length,'mean',f(mean(b.filter(Boolean))),'range',f(Math.min(...b.filter(Boolean))),f(Math.max(...b)),'per race: hits',f(mean(q.map(x=>x.hits))),'wrecks',f(mean(q.map(x=>x.wrecks))),'order changes',f(mean(q.map(x=>x.passes))))}
const win=[1,2,3,4].map(i=>rows.filter(x=>{const d=x.done.slice(1).map(v=>v||999);return d.indexOf(Math.min(...d))===i-1}).length)
console.log('first rival home by driver',win.join('/'),' longest crawl below 3 m/s: rival',f(Math.max(...rows.flatMap(x=>x.slow.slice(1)))),'s')
const all={};for(const x of rows)for(const k in x.kinds)all[k]=(all[k]||0)+x.kinds[k];console.log('events',JSON.stringify(all))
console.log('problems',bad.length,JSON.stringify(bad.slice(0,8)))
assert.equal(bad.length,0);assert(rows.every(x=>x.done.slice(1).every(Boolean)),'every rival finishes');for(const k of ['pick','fire','burn','boom','wreck','shield','block','nitro','twister','lift','shock','storm','zap','ram','smash','turbo','start','splash','hit','draft','crunch'])assert(all[k]>0,'never happened: '+k)
console.log('Races complete and stable')
