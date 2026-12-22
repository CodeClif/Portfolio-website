// Scanned rock, sand and plants (Poly Haven, CC0) and the war cars, with real download progress.
import * as T from './three.js'
import {MeshoptDecoder} from './meshopt.js'
const sizes={"barrel_d.webp": 23866, "boulderA_d.webp": 36698, "boulderA_n.webp": 30634, "boulderB_d.webp": 40066, "boulderB_n.webp": 36798, "cliffA_d.webp": 90906, "cliffA_n.webp": 164510, "cliffB_d.webp": 70004, "cliffB_n.webp": 124430, "grunge.webp": 126862, "models.bin": 1970128, "plants.webp": 330346, "road_d.webp": 180990, "road_n.webp": 92724, "rock_d.webp": 51824, "rock_n.webp": 129950, "verge_d.webp": 299892, "verge_n.webp": 286754}
const total=Object.values(sizes).reduce((a,b)=>a+b)
const got={},root=new URL('./assets/',import.meta.url)
let report=()=>{}
async function grab(name){
 const res=await fetch(new URL(name,root));if(!res.ok)throw Error(name)
 const tick=n=>{got[name]=Math.min(sizes[name],n);report(Object.values(got).reduce((a,b)=>a+b,0)/total)}
 if(!res.body?.getReader){const b=await res.arrayBuffer();tick(b.byteLength);return new Blob([b])}
 const reader=res.body.getReader(),parts=[];let n=0
 for(;;){const {done,value}=await reader.read();if(done)break;parts.push(value);tick(n+=value.length)}
 return new Blob(parts)
}
async function image(name,{srgb=true,repeat=true,flip=true}={}){
 const url=URL.createObjectURL(await grab(name+'.webp')),t=await new T.TextureLoader().loadAsync(url)
 URL.revokeObjectURL(url);t.flipY=flip;t.anisotropy=8
 if(srgb)t.colorSpace=T.SRGBColorSpace
 if(repeat)t.wrapS=t.wrapT=T.RepeatWrapping
 return t
}
async function models(){
 await MeshoptDecoder.ready
 const buf=await (await grab('models.bin')).arrayBuffer(),n=new DataView(buf).getUint32(0,true),head=JSON.parse(new TextDecoder().decode(new Uint8Array(buf,4,n))),out={}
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
export async function load(onProgress){
 report=onProgress||report
 const flat={srgb:false},scan={repeat:false,flip:false},scanN={...scan,srgb:false}
 const jobs={models:models(),road:image('road_d'),roadN:image('road_n',flat),verge:image('verge_d'),vergeN:image('verge_n',flat),rock:image('rock_d'),rockN:image('rock_n',flat),grunge:image('grunge',flat),plants:image('plants',{repeat:false}),barrel:image('barrel_d',scan)}
 for(const k of ['cliffA','cliffB','boulderA','boulderB']){jobs[k]=image(k+'_d',scan);jobs[k+'N']=image(k+'_n',scanN)}
 const out={};await Promise.all(Object.entries(jobs).map(async([k,p])=>out[k]=await p));return out
}
