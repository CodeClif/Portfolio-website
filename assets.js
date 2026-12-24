// Scanned rock, sand, plants and trees (Poly Haven, CC0) and the war cars.
// The game starts on a light pack of about 1 MB. Sharper files follow in the background and
// replace it in place. Everything is kept on the device, so later visits barely use data.
import * as T from './three.js'
import {MeshoptDecoder} from './meshopt.js'
const files={"lo/barrel_d.webp":[3576,"cc1c8913"],"lo/boulderA_d.webp":[7956,"56ec55a8"],"lo/boulderA_n.webp":[3838,"00f98759"],"lo/boulderB_d.webp":[8670,"6dd83696"],"lo/boulderB_n.webp":[4782,"f3f3bb21"],"lo/cliffA_d.webp":[17018,"118e5750"],"lo/cliffA_n.webp":[15486,"a07fd020"],"lo/cliffB_d.webp":[9306,"e773195b"],"lo/cliffB_n.webp":[6952,"b12a2f1c"],"lo/grunge.webp":[18844,"57cf39f7"],"lo/models.bin":[561524,"00818dcc"],"lo/plants.webp":[93678,"1d6025cc"],"lo/road_d.webp":[21414,"c8e727f2"],"lo/road_n.webp":[2338,"95e298aa"],"lo/rock_d.webp":[11724,"b0bd0168"],"lo/rock_n.webp":[20156,"af40e46c"],"lo/trees.webp":[101682,"c87fd7e0"],"lo/verge_d.webp":[40116,"94de0166"],"lo/verge_n.webp":[20240,"12024687"],"barrel_d.webp":[23866,"dc6fb1ee"],"boulderA_d.webp":[36698,"a707f355"],"boulderA_n.webp":[30634,"25819d9d"],"boulderB_d.webp":[40066,"65944883"],"boulderB_n.webp":[36798,"5edaaefb"],"cliffA_d.webp":[90906,"9bd41399"],"cliffA_n.webp":[164510,"bb9717e5"],"cliffB_d.webp":[70004,"53367a24"],"cliffB_n.webp":[124430,"9536aada"],"grunge.webp":[126862,"ceacc2ab"],"models.bin":[2187244,"9eb5e013"],"plants.webp":[330346,"b006cf42"],"road_d.webp":[180990,"0471663b"],"road_n.webp":[92724,"d0beb47c"],"rock_d.webp":[51824,"64ed30e0"],"rock_n.webp":[129950,"a9ec83a3"],"trees.webp":[365452,"791f2a7a"],"verge_d.webp":[299892,"55bcb196"],"verge_n.webp":[286754,"83fad3a2"],"2k/cliffA_d.webp":[289966,"c43bf628"],"2k/cliffA_n.webp":[570986,"8fcf5a09"],"2k/cliffB_d.webp":[249828,"5df77834"],"2k/cliffB_n.webp":[477158,"447ea5f0"],"2k/road_d.webp":[880930,"ff4b28b5"],"2k/road_n.webp":[1081444,"60a95ed2"],"2k/verge_d.webp":[1073802,"570d8a47"],"2k/verge_n.webp":[1048584,"0d84b8d2"]}
const root=new URL('./assets/',import.meta.url),wait=ms=>new Promise(r=>setTimeout(r,ms))
let report=()=>{},store
const shelf=()=>store??=(async()=>{try{return await caches.open('redline-assets')}catch{return null}})()
async function grab(name){
 const [size,hash]=files[name],url=new URL(name+'?v='+hash,root).href,box=await shelf(),saved=await box?.match(url).catch(()=>null)
 if(saved){report(name,size);return saved.blob()}
 for(let turn=0;;turn++)try{
  const res=await fetch(url);if(!res.ok)throw Error(name)
  let blob
  if(res.body?.getReader){
   const reader=res.body.getReader(),parts=[];let n=0
   for(;;){const {done,value}=await Promise.race([reader.read(),wait(20000).then(()=>{throw Error('stalled')})]);if(done)break;parts.push(value);report(name,Math.min(size,n+=value.length))}
   blob=new Blob(parts)
  }else blob=await res.blob()
  if(blob.size!==size)throw Error('short read')
  report(name,size)
  box?.put(url,new Response(blob)).then(async()=>{for(const k of await box.keys())if(k.url.split('?')[0]===url.split('?')[0]&&k.url!==url)box.delete(k)}).catch(()=>{})
  return blob
 }catch(e){if(turn>=5)throw e;await wait(500*2**turn)}
}
async function picture(name){
 const url=URL.createObjectURL(await grab(name)),img=new Image();img.src=url
 try{await img.decode()}finally{URL.revokeObjectURL(url)}
 return img
}
async function image(name,{srgb=true,repeat=true,flip=true}={}){
 const t=new T.Texture(await picture('lo/'+name+'.webp'));t.flipY=flip;t.anisotropy=4;t.needsUpdate=true
 if(srgb)t.colorSpace=T.SRGBColorSpace
 if(repeat)t.wrapS=t.wrapT=T.RepeatWrapping
 return t
}
async function models(name0){
 await MeshoptDecoder.ready
 const buf=await (await grab(name0)).arrayBuffer(),n=new DataView(buf).getUint32(0,true),head=JSON.parse(new TextDecoder().decode(new Uint8Array(buf,4,n))),out={}
 for(const [name,m] of Object.entries(head)){
  const v=new Uint8Array(m.n*m.s),ix=new Uint8Array(m.t*4)
  MeshoptDecoder.decodeVertexBuffer(v,m.n,m.s,new Uint8Array(buf,4+n+m.v[0],m.v[1]));MeshoptDecoder.decodeIndexBuffer(ix,m.t,4,new Uint8Array(buf,4+n+m.i[0],m.i[1]))
  const d=new DataView(v.buffer),pos=new Float32Array(m.n*3),nor=new Int8Array(m.n*4),g=new T.BufferGeometry()
  const a=new Uint8Array(m.n*4),b=new Uint8Array(m.n*4),uv=new Float32Array(m.n*2)
  for(let i=0,o=0;i<m.n;i++,o+=m.s){
   for(let j=0;j<3;j++){pos[i*3+j]=m.lo[j]+d.getUint16(o+j*2,true)/65535*m.ex;nor[i*4+j]=d.getInt8(o+8+j)}
   if(m.s===20)for(let j=0;j<4;j++){a[i*4+j]=v[o+12+j];b[i*4+j]=v[o+16+j]}
   else{uv[i*2]=d.getUint16(o+12,true)/65535;uv[i*2+1]=d.getUint16(o+14,true)/65535}
  }
  g.setAttribute('position',new T.BufferAttribute(pos,3));g.setAttribute('normal',new T.BufferAttribute(nor,4,true))
  if(m.s===20){g.setAttribute('tone',new T.BufferAttribute(a,4,true));g.setAttribute('par',new T.BufferAttribute(b,4,true))}else g.setAttribute('uv',new T.BufferAttribute(uv,2))
  const src=new Uint32Array(ix.buffer);g.setIndex(new T.BufferAttribute(m.n<65536?new Uint16Array(src):src,1));out[name]=g
 }
 return out
}
const names={road:'road_d',roadN:'road_n',verge:'verge_d',vergeN:'verge_n',rock:'rock_d',rockN:'rock_n',grunge:'grunge',plants:'plants',trees:'trees',barrel:'barrel_d'}
for(const k of ['cliffA','cliffB','boulderA','boulderB']){names[k]=k+'_d';names[k+'N']=k+'_n'}
let kit,rank=0
export async function load(onProgress){
 const first=Object.keys(files).filter(f=>f.startsWith('lo/')),total=first.reduce((s,f)=>s+files[f][0],0),got={}
 report=(n,v)=>{if(n.startsWith('lo/')){got[n]=v;onProgress?.(Object.values(got).reduce((a,b)=>a+b,0)/total)}}
 const jobs={models:models('lo/models.bin')}
 for(const [k,n] of Object.entries(names)){
  const scan=/cliff|boulder|barrel/.test(k);jobs[k]=image(n,{srgb:!/N$|grunge/.test(k),repeat:!scan&&!/plants|trees/.test(k),flip:!scan})
 }
 const out={};await Promise.all(Object.entries(jobs).map(async([k,p])=>out[k]=await p))
 return kit=out
}
// 1 = full pack, 2 = also the 2K scans. One file at a time, so a race never stutters or loses its connection.
let queue=Promise.resolve(),goal=0
export function upgrade(level,onStep){
 // The newest call decides. A slow machine that stepped down stops fetching pictures it will not show.
 goal=level;if(!level)return queue
 return queue=queue.then(async()=>{
  for(let r=rank+1;r<=level;r++){
   const dir=r===2?'2k/':''
   if(goal<r)return
   for(const [k,n] of Object.entries(names).sort((a,b)=>/road|cliffA|verge/.test(b[0])-/road|cliffA|verge/.test(a[0]))){
    if(!files[dir+n+'.webp'])continue
    const img=await picture(dir+n+'.webp'),t=kit[k];t.dispose();t.image=img;t.needsUpdate=true;onStep?.(k);await wait(220)
   }
   if(r===1){
    const next=await models('models.bin')
    for(const [k,g] of Object.entries(next)){
     const o=kit.models[k];o.dispose();o.setIndex(g.index);for(const [n,a] of Object.entries(g.attributes))o.setAttribute(n,a);o.boundingSphere=o.boundingBox=null;await wait(60)
    }
   }
   rank=r
  }
 }).catch(()=>{})
}
export const packSize=level=>Object.entries(files).reduce((s,[f,[n]])=>s+(f.startsWith('lo/')?n:f.startsWith('2k/')?(level>1?n:0):level>0?n:0),0)
