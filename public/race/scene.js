import * as T from './three.js'
import {road,angle,base,hill,ground,closed as walled,ponds,soak,depth,track,finish,useTrack} from "./physics.mjs"
import {icons,itemColours} from "./icons.js"
import {load} from "./assets.js"
const $=s=>document.querySelector(s),canvas=$('canvas')
const {sin,cos,PI,abs,min,max,pow,exp}=Math, V=(...v)=>new T.Vector3(...v),clamp=T.MathUtils.clamp
let seed=6093
const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
const bar=$('#boot i')
const kit=await load(f=>{if(bar)bar.style.width=f*100+'%'})
const renderer=new T.WebGLRenderer({canvas,antialias:false,powerPreference:'high-performance',stencil:false})
renderer.toneMapping=T.NoToneMapping
const scene=new T.Scene(),cam=new T.PerspectiveCamera(54,1,.2,420)
scene.fog=new T.FogExp2(0xf4ccae,.008)
renderer.shadowMap.enabled=true
renderer.shadowMap.type=T.PCFSoftShadowMap
const sun=new T.DirectionalLight(0xffe0c9,3.57)
const air=new T.HemisphereLight(0xe9dceb,0xb36d56,.5)
scene.add(sun,sun.target,air)
sun.castShadow=true
Object.assign(sun.shadow.camera,{left:-34,right:34,bottom:-34,top:34,near:1,far:170})
sun.shadow.mapSize.set(2048,2048);sun.shadow.bias=-.0009;sun.shadow.normalBias=.09
function tex(w,h,fn){
 const b=document.createElement('canvas');b.width=w;b.height=h
 fn(b.getContext('2d'),w,h)
 let m=new T.CanvasTexture(b);m.colorSpace=T.SRGBColorSpace;m.wrapS=m.wrapT=T.RepeatWrapping;m.anisotropy=4;return m
}
const basic=o=>new T.MeshBasicMaterial(o),lit=o=>new T.MeshStandardMaterial(o)
const soot=tex(128,128,(c,w)=>{let g=c.createRadialGradient(64,64,0,64,64,64);g.addColorStop(0,'#fff');g.addColorStop(.48,'#ffffffcf');g.addColorStop(1,'#ffffff00');c.fillStyle=g;c.fillRect(0,0,w,w)})
const cloud=tex(256,256,c=>{for(let i=0;i<60;i++){
 let a=random()*PI*2,r=random()*76,x=128+cos(a)*r,y=128+sin(a)*r
 let g=c.createRadialGradient(x,y,0,x,y,random()*26+18)
 g.addColorStop(0,'#ffffffad');g.addColorStop(1,'#ffffff00');c.fillStyle=g;c.fillRect(0,0,256,256)
}})
const group=(p=scene)=>{let g=new T.Group();p.add(g);return g}
function mesh(p,g,m,x=0,y=0,z=0,cast=true){
 const a=new T.Mesh(g,m);a.position.set(x,y,z);a.castShadow=cast;a.receiveShadow=true;p.add(a);return a
}
const cube=new T.BoxGeometry(),cyl=new T.CylinderGeometry(1,1,1,12),unitSphere=new T.SphereGeometry(.068,9,7)
// Batch rigid parts, retaining independent wheel and suspension transforms.
function batch(){
 const vertices=[],normals=[],colors=[],uv=[]
 const rot=new T.Quaternion(),matrix=new T.Matrix4(),normal=new T.Matrix3(),v=V(),color=new T.Color()
 function add(geo,tint,x,y,z,w,h,d,q){
 matrix.compose(V(x,y,z),q||rot,V(w,h,d));normal.getNormalMatrix(matrix)
 color.set(tint)
 const {position:p,normal:n,uv:u}=geo.attributes
 for(let i=0;i<(geo.index?.count||p.count);i++){
 const j=geo.index?geo.index.getX(i):i
 v.fromBufferAttribute(p,j).applyMatrix4(matrix);vertices.push(v.x,v.y,v.z)
 v.fromBufferAttribute(n,j).applyNormalMatrix(normal);normals.push(v.x,v.y,v.z)
 colors.push(color.r,color.g,color.b);uv.push(u.getX(j),u.getY(j))
 }
 }
 function box(color,x,y,z,w,h,d,rx=0,ry=0,rz=0){add(cube,color,x,y,z,w,h,d,new T.Quaternion().setFromEuler(new T.Euler(rx,ry,rz)))}
 function tube(color,r,a,b){
 let p=V(...a),end=V(...b),mid=p.clone().lerp(end,.5)
 add(cyl,color,mid.x,mid.y,mid.z,r,p.distanceTo(end),r,new T.Quaternion().setFromUnitVectors(V(0,1,0),end.sub(p).normalize()))
 }
 function build(p,m=bodyMat,cast=true){
 let g=new T.BufferGeometry()
 for(let [s,a,n] of [['position',vertices,3],['normal',normals,3],['color',colors,3],['uv',uv,2]])g.setAttribute(s,new T.Float32BufferAttribute(a,n))
 return mesh(p,g,m,0,0,0,cast)
 }
 return {box,tube,add,build}
}
function surface(w,h,fn){
 const g=new T.PlaneGeometry(1,1,w,h),a=g.attributes,colors=[]
 for(let j=0;j<=h;j++)for(let i=0;i<=w;i++){
 let [x,y,z,u,v,f]=fn(i,j),id=j*(w+1)+i
 a.position.setXYZ(id,x,y,z);a.uv.setXY(id,u,v);colors.push(f,f,f)
 }
 g.setAttribute('color',new T.Float32BufferAttribute(colors,3));g.computeVertexNormals();return g
}
const black=0x19171a,rubber=0x221f21,iron=0x484346,alloy=0xafa398
const panel=new T.PlaneGeometry(1,1)

const noiseGLSL=`
float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+1.),f.x),f.y);}
float fbm(vec2 p){return vn(p)*.55+vn(p*2.13+7.)*.28+vn(p*4.7+3.)*.17;}`
const land={value:new T.Color(1,1,1)}
// Every rock, scanned or sculpted, shares the same sandstone strata in world space.
function stoneMaterial(map,normalMap,scale=1,o={}){
 const m=new T.MeshStandardMaterial({map,normalMap,roughness:.94,metalness:0,...o});m.normalScale.set(scale,scale)
 m.onBeforeCompile=s=>{
  s.uniforms.land=land
  s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 wp;varying vec3 wn;').replace('#include <project_vertex>',`#include <project_vertex>
  vec4 w4=vec4(transformed,1.);mat3 nm=mat3(modelMatrix);
  #ifdef USE_INSTANCING
  w4=instanceMatrix*w4;nm=nm*mat3(instanceMatrix);
  #endif
  wp=(modelMatrix*w4).xyz;wn=normalize(nm*objectNormal);`)
  s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 wp;varying vec3 wn;uniform vec3 land;'+noiseGLSL).replace('#include <map_fragment>',`#include <map_fragment>
  float lum=dot(diffuseColor.rgb,vec3(.35,.5,.15));
  float warp=fbm(wp.xz*.055)*3.4+fbm(wp.xz*.4)*.5,y=wp.y+warp;
  float b1=vn(vec2(y*.42,3.)),b2=vn(vec2(y*1.6,9.)),b3=vn(vec2(y*5.5,1.));
  vec3 band=mix(vec3(.34,.135,.075),vec3(.62,.315,.18),smoothstep(.25,.75,b1));
  band=mix(band,vec3(.70,.47,.31),smoothstep(.62,.86,b2)*.55);
  band=mix(band,vec3(.20,.065,.035),smoothstep(.70,.9,1.-b2)*.5);
  band*=.82+.32*b3;
  diffuseColor.rgb=mix(diffuseColor.rgb*vec3(1.5,.92,.68),band*(.18+lum*4.3),.78);
  float stain=fbm(vec2((wp.x+wp.z)*.7,wp.y*.09));
  diffuseColor.rgb*=1.-.5*smoothstep(.48,.8,stain)*(1.-abs(wn.y));
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.56,.35,.215),smoothstep(.6,.98,wn.y)*.5);
  diffuseColor.rgb*=land;`)
 }
 return m
}
const cliffs={}
for(const k of ['cliffA','cliffB','boulderA','boulderB'])cliffs[k]=stoneMaterial(kit[k],kit[k+'N'],1.15)
cliffs.stone=cliffs.boulderB
const sandstone=stoneMaterial(kit.rock,kit.rockN,1.5,{side:T.DoubleSide})
// Road and verge: two scanned sands blended across the track, with worn wheel ruts.
const earth=new T.MeshStandardMaterial({map:kit.road,normalMap:kit.roadN,vertexColors:true,roughness:.96})
earth.normalScale.set(.9,.9)
earth.onBeforeCompile=s=>{
 Object.assign(s.uniforms,{verge:{value:kit.verge},vergeN:{value:kit.vergeN},land})
 s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nattribute float damp;varying float vDamp;').replace('#include <begin_vertex>','#include <begin_vertex>\nvDamp=damp;')
 s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nuniform sampler2D verge,vergeN;uniform vec3 land;varying float vDamp;float edgeMix,rutMix,pool;'+noiseGLSL)
 .replace('#include <map_fragment>',`
  vec2 u=vMapUv;float big=fbm(u*.07),mid=fbm(u*.45+11.);
  edgeMix=smoothstep(4.6,8.4,abs(u.x)+(mid-.5)*4.2);
  float wob=sin(u.y*.043)*1.1+sin(u.y*.017+2.)*1.3;
  rutMix=0.;for(int i=0;i<3;i++){float c=wob*(i==0?1.:-.7)+float(i-1)*3.1;for(int k=-1;k<2;k+=2){float q=(u.x-c-float(k)*1.16)/.30;rutMix=max(rutMix,exp(-q*q)*(.55+.45*vn(vec2(float(i*3+k),u.y*.11))));}}
  rutMix*=1.-edgeMix;
  vec3 r=texture2D(map,u/4.6).rgb;r=mix(r,texture2D(map,u/13.7+.37).rgb,.4);
  vec3 g=texture2D(verge,u/6.3).rgb;g=mix(g,texture2D(verge,u/17.+.2).rgb,.35);
  r*=vec3(1.42,1.12,.88);g*=vec3(1.42,.96,.72);
  float tread=.5+.5*sin(u.y*17.+u.x*9.);
  r*=1.-rutMix*(.36+.12*tread*vn(u*vec2(3.,.8)));
  r*=.80+.42*big;g*=.66+.6*big;
  vec3 col=mix(r,g,edgeMix);
  col=mix(col,col*vec3(.70,.55,.48),smoothstep(.55,.8,mid)*.4);
  pool=smoothstep(.0,.8,vDamp+(mid-.5)*.5);
  col=mix(col,col*vec3(.36,.31,.29),pool);
  diffuseColor.rgb*=col*land;`)
 .replace('#include <normal_fragment_maps>',`
  vec3 nA=texture2D(normalMap,vMapUv/4.6).xyz*2.-1.,nB=texture2D(vergeN,vMapUv/6.3).xyz*2.-1.;
  vec3 mN=mix(nA*vec3(1.1,1.1,1.),nB*vec3(1.5,1.5,1.),edgeMix);mN.xy*=1.-pool*.45;mN.xy*=normalScale;
  normal=normalize(tbn*normalize(mN));`)
 .replace('#include <roughnessmap_fragment>','float roughnessFactor=mix(roughness-rutMix*.12,.42,pool);')
}
// Painted, bare and rusted metal in one draw call. Paint, wear and baked shading travel per vertex.
const lamps={value:0},sandTint={value:new T.Color(.46,.30,.19)}
function carMaterial(){
 const m=new T.MeshStandardMaterial({roughness:1,metalness:1,envMapIntensity:1.75});m.userData.hurt={value:0}
 m.onBeforeCompile=s=>{
  Object.assign(s.uniforms,{grunge:{value:kit.grunge},lamps,sandTint,hurt:m.userData.hurt})
  s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nattribute vec4 tone,par;varying vec4 vTone,vPar;varying vec3 op,on;').replace('#include <begin_vertex>','#include <begin_vertex>\nvTone=tone;vPar=par;op=position;on=normal;')
  s.fragmentShader=s.fragmentShader.replace('#include <common>',`#include <common>
  uniform sampler2D grunge;uniform float lamps,hurt;uniform vec3 sandTint;varying vec4 vTone,vPar;varying vec3 op,on;float aoV,rustV,dustV;vec3 gr;`)
  .replace('#include <map_fragment>',`
  vec3 w=pow(abs(normalize(on)),vec3(4.));w/=w.x+w.y+w.z;vec3 q=op*.46;
  gr=texture2D(grunge,q.zy).rgb*w.x+texture2D(grunge,q.xz).rgb*w.y+texture2D(grunge,q.xy).rgb*w.z;
  aoV=vTone.a;float wear=vPar.z;
  vec3 paint=pow(vTone.rgb,vec3(2.2));
  float edge=clamp(length(fwidth(normalize(vNormal)))*1.6,0.,1.);
  rustV=smoothstep(.60,.80,gr.b*.40+(1.-aoV)*.42+gr.r*.20+edge*.16+hurt*.25)*wear*.88;
  float chip=smoothstep(.72,.80,gr.g)*wear*.55*(1.-rustV);
  paint*=.80+.36*gr.r*wear+.1*(1.-wear);
  paint=mix(paint,vec3(.42,.40,.37),chip);
  paint=mix(paint,mix(vec3(.10,.032,.014),vec3(.34,.12,.045),gr.g),rustV);
  dustV=clamp(smoothstep(1.05,.30,op.y)*.72+smoothstep(.4,1.,on.y)*.26+gr.r*.18-.12,0.,.8)*(1.-vPar.w);
  paint=mix(paint,sandTint,dustV*.62);
  paint*=1.-hurt*.55;
  diffuseColor.rgb=paint;`)
  .replace('#include <roughnessmap_fragment>','float roughnessFactor=clamp(mix(mix(vPar.y+gr.g*.16*vPar.z,.92,rustV),.95,dustV*.75),.05,1.);')
  .replace('#include <metalnessmap_fragment>','float metalnessFactor=vPar.x*(1.-rustV)*(1.-dustV*.7);')
  .replace('#include <emissivemap_fragment>','totalEmissiveRadiance+=pow(vTone.rgb,vec3(2.2))*(vPar.w>.9?3.2:vPar.w>.6?lamps:0.);')
  .replace('#include <aomap_fragment>','float occ=mix(.3,1.,aoV*aoV);reflectedLight.indirectDiffuse*=occ;reflectedLight.indirectSpecular*=occ;reflectedLight.directDiffuse*=.55+.45*aoV;reflectedLight.directSpecular*=aoV;')
 }
 return m
}
const steel=lit({vertexColors:true,roughness:.62,metalness:.55}),bodyMat=steel,grit=steel

const lens=unitSphere,tailLamp=basic({color:0xff2438})
const blob=basic({map:soot,color:0x1a0a05,transparent:true,opacity:.8,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1})
const headGlow=basic({map:soot,color:0xff2a14,transparent:true,opacity:.22,blending:T.AdditiveBlending,depthWrite:false})
const tailSpots=[[[.72,.93],[.5,.93]],[[.74,.93],[.6,.93],[.46,.93]],[[.8,1],[.62,1]],[[.78,.92],[.6,.92]],[[.7,.95]]]
function buggy(i){
 const root=group(),body=group(root),wheels=[],skin=carMaterial()
 const contact=mesh(root,panel,blob.clone(),0,.04,0,false);contact.rotation.x=-PI/2;contact.scale.set(3.7,5.3,1);contact.receiveShadow=false
 const shell=mesh(body,kit.models['car'+i],skin)
 for(const s of [-1,1])for(const f of [-1,1]){
  const w=group(root);w.position.set(s*1.21,.56,f*1.34);const t=mesh(w,kit.models[i?'wheelL':'wheel'],skin);if(s<0)t.rotation.y=PI;wheels.push(w)
 }
 for(const [x,y] of tailSpots[i])for(const s of [-1,1]){const g=mesh(body,panel,headGlow,s*x,y,2.36,false);g.scale.set(.34,.34,1);g.receiveShadow=false}
 return {root,body,wheels,contact,skin,shell,lean:0,dive:0,lv:0,dv:0,pv:0,pvx:0}
}
const racers=[0,1,2,3,4].map(buggy)
const dust=Array.from({length:180},()=>({position:V(),visible:false}))
// Render the entire dust trail in one instanced draw call.
const smokeGeo=new T.InstancedBufferGeometry().copy(panel)
const centers=new T.InstancedBufferAttribute(new Float32Array(dust.length*4),4)
const spin=new T.InstancedBufferAttribute(new Float32Array(dust.length*2),2)
smokeGeo.setAttribute('centerSize',centers);smokeGeo.setAttribute('spinAlpha',spin)
const smoke=new T.Mesh(smokeGeo,new T.ShaderMaterial({
 transparent:true,depthWrite:false,uniforms:{light:{value:1},cloud:{value:cloud},tint:{value:new T.Color(.89,.666,.46)}},
 vertexShader:`attribute vec4 centerSize;attribute vec2 spinAlpha; varying vec2 st;varying float opacity,low;
 void main(){float c=cos(spinAlpha.x),s=sin(spinAlpha.x);
 vec4 p=viewMatrix*vec4(centerSize.xyz,1.);
 vec2 o=mat2(c,-s,s,c)*position.xy;low=o.y;p.xy+=o*centerSize.w;
 st=uv;opacity=spinAlpha.y;gl_Position=projectionMatrix*p;}`,
 fragmentShader:`uniform sampler2D cloud;uniform float light;uniform vec3 tint;varying vec2 st;varying float opacity,low;
 void main(){gl_FragColor=vec4(pow(tint,vec3(2.2))*light*1.25,opacity*texture2D(cloud,st).a*smoothstep(-.05,.30,low)*smoothstep(.5,.24,length(st-.5)));}`
}))
smoke.frustumCulled=false;scene.add(smoke)
const sky=new T.Mesh(new T.SphereGeometry(340,30,18),new T.ShaderMaterial({
 side:T.BackSide,depthWrite:false,
 uniforms:{low:{value:new T.Color()},high:{value:new T.Color()},puffs:{value:new T.Color()},halo:{value:new T.Color()},stars:{value:0},sunAt:{value:V(-.55,.36,-1)}},
 vertexShader:'varying vec3 v;void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
 fragmentShader:`varying vec3 v;uniform vec3 low,high,puffs,halo;uniform float stars;uniform vec3 sunAt;
 float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
 float n(vec2 p){vec2 f=fract(p),i=floor(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);}
 void main(){
 vec3 d=normalize(v);
 vec2 q=d.xz/max(.02,d.y)*.88;
 float vapour=.55*n(q)+.27*n(q*2.1)+.13*n(q*4.3)+.08*n(q*9.);
 vec3 col=mix(low,high,pow(smoothstep(-.02,.62,d.y),.72));
 col=mix(col,puffs,smoothstep(.45,.80,vapour)*(1.-stars*.55)*smoothstep(.015,.16,d.y)*.9);
 vec3 sp=normalize(d)*170.;vec2 cell=floor(sp.xy+floor(sp.z)*7.);float dotStar=smoothstep(.42,.1,length(fract(sp.xy+floor(sp.z)*7.)-.5));
 col+=dotStar*stars*step(.991,hash(cell+floor(d.z*9.)))*smoothstep(.12,.4,d.y)*hash(cell+3.);
 float a=length(d-normalize(sunAt));
 col+=halo*exp(-a*3.2)+stars*vec3(.95,.95,.86)*smoothstep(.045,.040,a);
 col=mix(col,low*.55,smoothstep(0.,-.12,d.y));gl_FragColor=vec4(pow(max(col,0.),vec3(2.2))*1.12,1.);}`
}))
scene.add(sky)
scene.add(sky)
// Distant mesas in three layers of haze, drawn as eroded plateaus.
const skyline=tex(2048,256,(c,w,h)=>{
 const wave=(x,k,p)=>sin(x/w*2*PI*k+p)
 for(let j=0;j<3;j++){
  const p=random()*9,shade=['#e2b994','#d3a07a','#bf8661'][j]
  c.fillStyle=shade;c.beginPath();c.moveTo(0,h)
  for(let x=0;x<=w;x+=3){
   const n=.5+.5*(wave(x,3+j*2,p)*.5+wave(x,7+j*3,p*2)*.33+wave(x,13+j,p*3)*.17),plate=n>.62?1:n>.55?(n-.55)/.07:n>.42?.34:n>.36?.34*(n-.36)/.06:0
   c.lineTo(x,h-24-j*4-plate*(118-j*30)-5*wave(x,41,p)-3*wave(x,97,p)-n*13)
  }
  c.lineTo(w,h);c.fill()
  c.globalCompositeOperation='source-atop';for(let y=90;y<h;y+=9+random()*8){c.fillStyle=random()<.5?'#a8623a16':'#ffe6c81c';c.fillRect(0,y,w,2+random()*4)}
  c.globalCompositeOperation='source-over'
 }
 c.globalCompositeOperation='source-atop';const haze=c.createLinearGradient(0,60,0,h);haze.addColorStop(0,'#fff0dc33');haze.addColorStop(.75,'#f6d3b0cc');haze.addColorStop(1,'#f6d3b0ff');c.fillStyle=haze;c.fillRect(0,0,w,h)
 c.globalCompositeOperation='source-over'
})
skyline.wrapT=T.ClampToEdgeWrapping
const horizon=mesh(scene,new T.CylinderGeometry(300,300,78,64,1,true),basic({map:skyline,transparent:true,side:T.BackSide,fog:false,depthWrite:false}),0,25,0,false)
horizon.renderOrder=-2;horizon.receiveShadow=false
skyline.repeat.x=2
// Still pools: last frame mirrored about the surface, sky where the mirror leaves the screen,
// brown shallows, and rings that spread from every wheel that touches them.
const mirror=new T.WebGLRenderTarget(4,4,{type:T.HalfFloatType,depthBuffer:false}),mirrorVP=new T.Matrix4(),rings=Array.from({length:10},()=>new T.Vector4(0,0,-1,0))
const skyU=sky.material.uniforms
const water=new T.ShaderMaterial({transparent:true,depthWrite:false,
 uniforms:{prev:{value:mirror.texture},vp:{value:mirrorVP},time:{value:0},rings:{value:rings},low:skyU.low,high:skyU.high,puffs:skyU.puffs,sunAt:skyU.sunAt,haze:{value:new T.Color()},thick:{value:0},glint:{value:new T.Color()},mud:{value:new T.Color()}},
 vertexShader:'attribute float deep;varying float d;varying vec3 wp;void main(){d=deep;vec4 w=modelMatrix*vec4(position,1.);wp=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}',
 fragmentShader:`varying float d;varying vec3 wp;uniform sampler2D prev;uniform mat4 vp;uniform float time,thick;uniform vec4 rings[10];uniform vec3 low,high,puffs,sunAt,haze,glint,mud;${noiseGLSL}
 vec3 heaven(vec3 q){vec3 c=mix(low,high,pow(smoothstep(-.02,.62,q.y),.72));float k=fbm(q.xz/max(q.y,.08)*.9+3.);c=mix(c,puffs,smoothstep(.45,.75,k)*smoothstep(.02,.2,q.y)*.9);return pow(max(c,0.),vec3(2.2))*1.12;}
 vec2 wave(vec2 p){float e=.07;vec2 q=p*1.5+vec2(time*.24,time*.16),o=p*4.1-vec2(time*.33,time*.21);
  float a=vn(q)+.35*vn(o);return vec2(vn(q+vec2(e,0))+.35*vn(o+vec2(e*2.7,0))-a,vn(q+vec2(0,e))+.35*vn(o+vec2(0,e*2.7))-a)/e;}
 void main(){
  if(d<.002)discard;
  float away=length(cameraPosition-wp);vec2 n=wave(wp.xz)*.013*smoothstep(95.,18.,away);
  for(int i=0;i<10;i++){vec4 g=rings[i];if(g.z<0.)continue;vec2 t=wp.xz-g.xy;float l=length(t)+.001,f=l-g.z*4.2,s=cos(f*8.)*exp(-f*f*1.3)*exp(-g.z*1.7)*g.w;n+=t/l*s*.34;}
  vec3 V=normalize(cameraPosition-wp),N=normalize(vec3(n.x,1.,n.y)),R=reflect(-V,N);R.y=abs(R.y)+.004;
  vec3 far=wp+R*60.;vec4 c=vp*vec4(far,1.);vec2 u=c.xy/c.w*.5+.5;
  float on=step(0.,c.w)*smoothstep(0.,.07,u.x)*smoothstep(1.,.93,u.x)*smoothstep(1.,.90,u.y)*smoothstep(.02,.12,u.y);
  vec3 refl=mix(heaven(R),min(texture2D(prev,clamp(u,.002,.998)).rgb,vec3(3.)),on);
  refl=mix(vec3(dot(refl,vec3(.3,.55,.15))),refl,.62);
  float F=.10+.90*pow(1.-max(dot(N,V),0.),3.2);
  vec3 body=mud*mix(1.9,.95,smoothstep(0.,.16,d));
  vec3 col=mix(body,refl*.94,F);
  float shine=max(dot(R,normalize(sunAt)),0.);col+=glint*(pow(shine,900.)*14.+pow(shine,60.)*.12);
  float chop=clamp(length(n)*4.-.4,0.,1.);col=mix(col,puffs*.55,chop*.35);
  float dist=length(cameraPosition-wp),fogA=1.-exp(-thick*thick*dist*dist);col=mix(col,haze,fogA);
  float a=smoothstep(.002,.045,d)*mix(.80,.98,max(F,smoothstep(0.,.12,d)));
  gl_FragColor=vec4(col,a);
 }`})
let ringAt=0
const ripple=(x,z,force)=>rings[ringAt++%10].set(x,z,0,force)
// One atlas of scanned desert plants on crossed cards, swaying with the wind.
const breeze={value:0},brush=new T.MeshLambertMaterial({map:kit.plants,alphaTest:.42,side:T.DoubleSide,vertexColors:true})
brush.onBeforeCompile=s=>{s.uniforms.breeze=breeze;s.fragmentShader=s.fragmentShader.replace('#include <normal_fragment_maps>','normal=normalize((viewMatrix*vec4(-.25,1.,.2,0.)).xyz);').replace('#include <map_fragment>','#include <map_fragment>\ndiffuseColor.rgb*=1.9;');s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nuniform float breeze;').replace('#include <begin_vertex>','#include <begin_vertex>\nfloat sway=fract(uv.y*2.);transformed.x+=sway*sway*.09*sin(breeze*2.3+position.x*.7+position.z*.5);')}
const cards=Array.from({length:8},(_,k)=>{const g=new T.PlaneGeometry(1,1),u=g.attributes.uv,n=g.attributes.normal;for(let i=0;i<4;i++){u.setXY(i,(k%4+.004+u.getX(i)*.992)/4,1-(Math.floor(k/4)+1-(.004+u.getY(i)*.992))/2);n.setXYZ(i,0,1,0)};return g})
const chunks=new Map(),windmills=[],beams=[],flags=[]
const flagMap=tex(256,128,(c,w,h)=>{
 c.fillStyle='#b81723';c.fillRect(0,0,w,h)
 for(let j=0;j<2100;j++){c.fillStyle=random()>.5?'#50151b75':'#ffc09c44';c.fillRect(random()*w,random()*h,random()*9,random()*3)}
 c.fillStyle='#c6372a';c.beginPath();c.moveTo(35,26);c.lineTo(104,54);c.lineTo(197,16);c.lineTo(123,92);c.lineTo(110,119);c.lineTo(98,92);c.fill()
})
const redFlag=lit({map:flagMap,side:T.DoubleSide})
function flag(p,x,y,z,w,h){
 let geo=surface(10,4,(i,j)=>[i*w/10,-j*h/4,0,i/10,1-j/4,1])
 let obj=mesh(p,geo,redFlag,x,y,z);flags.push({obj,w,h})
}
flag(racers[0].body,.95,2.18,1.8,.6,.32)
function flutter(t){
 for(let {obj,w,h} of flags){
 if(!obj.parent.visible)continue
 let a=obj.geometry.attributes.position
 for(let i=0;i<a.count;i++){
 let u=i%11/10,v=Math.floor(i/11)/4,wave=sin(u*7-t*14+obj.position.z+v*.92)
 a.setZ(i,w*u*(.21+.21*wave))
 a.setY(i,-v*h*(1-u*.37)-u*h*(.32+.26*wave))
 }
 a.needsUpdate=true
 }
}
// Sculpted buttes: terraces, vertical joints and rubble skirts, finished with the scanned rock.
function mesa(p,x,z,r,h,far){
 const sides=far?26:44,rows=far?20:38,k=random()*9,ph=random()*6,y0=base(z)-3.5
 const joints=Array.from({length:5},()=>[random()*2*PI,.05+random()*.1,.05+random()*.09]),steps=[0,.16+random()*.07,.42+random()*.1,.7+random()*.09,1.01]
 const g=surface(sides,rows,(i,j)=>{
  const u=j/rows,a=2*PI*i/sides
  let t=0;while(u>=steps[t+1])t++
  const f=(u-steps[t])/(steps[t+1]-steps[t]),inset=[1.16,1,.88,.77][t]-.05*f+.045*pow(1-min(1,f*7),2)*(t?1:0)
  let crack=0;for(const [at,w,d] of joints){const q=Math.atan2(sin(a-at),cos(a-at))/w;crack+=d*exp(-q*q)*(t?1:.35)}
  const lump=.075*sin(a*3+ph)+.05*sin(a*7+k+t)+.032*sin(a*13+k*2+t*2)+.022*sin(a*5+u*19)+.02*sin(u*46+k)*(t?1:.3)
  const rad=r*(inset*(1+lump)-crack+(t===0?.42*(1-f)*(1-f):0))
  let x1=cos(a)*rad*(1+.18*sin(k)),z1=sin(a)*rad,y=y0+h*u+.35*sin(a*3+ph)*u+.16*sin(a*11+k)*u
  if(j===rows){x1*=.02;z1*=.02;y+=.2}
  return [x+x1,y,-z+z1,i/sides*Math.round(max(3,r*.62)),y*.115,1]
 })
 mesh(p,g,sandstone,0,0,0,!far)
}
function derrick(p,b,x,z,sign){
 let y=base(z)+.46
 for(let s of [-1,1]){
 b.box(black,x,y+.2,-z+s*1.14,10,.38,.32)
 b.tube(iron,.16,[x+s*1.8,y,-z],[x,y+5.76,-z])
 b.tube(iron,.1,[x+s*1.8,y,-z+1.28],[x,y+5.76,-z])
 }
 b.box(iron,x-3.1*sign,y+1.2,-z,2.4,2,2.4)
 const beam=group(p),m=batch()
 beam.position.set(x,y+5.72,-z)
 m.box(iron,0,0,0,10.4,.5,.74)
 m.box(0x572d21,sign*5.15,-.3,0,.98,2.45,1.05,0,0,.2*sign)
 m.box(black,-4*sign,.03,0,1.25,1.14,1.32)
 m.build(beam,grit)
 beams.push({beam,sign})
 b.tube(iron,.065,[x+5*sign,y,-z],[x+5*sign,y+5.17,-z])
 b.tube(iron,.14,[x-3.5*sign,y+1,-z],[x-3.5*sign,y+5.4,-z])
}
function mill(p,b,x,z){
 let y=base(z)+.6
 for(let s of [-1,1]){
 b.tube(iron,.079,[x+1.9*s,y,-z],[x+s*.15,y+12,-z])
 for(let j=0;j<5;j++)b.tube(iron,.036,[x+s*(1.9-j*.31),y+j*2,-z],[x-s*(1.59-j*.31),y+(j+1)*2,-z])
 }
 let rotor=group(p),r=batch();rotor.position.set(x,y+11.7,-z+.38)
 for(let i=0;i<16;i++){
 let a=PI*i/8
 r.tube(iron,.035,[0,0,0],[cos(a)*3.6,sin(a)*3.6,0])
 r.box(i%3?0x876453:0x5d4540,cos(a)*2.8,sin(a)*2.8,0,1.86,.78,.075,.27,0,a)
 }
 r.build(rotor,grit);windmills.push(rotor)
}
function tower(b,x,z,last){
 if(track.open)x+=road(z)
 let y=base(z)+.5
 b.box(0x492d20,x,y+5,-z,.24,10,.24)
 b.box(iron,x,y+9.55,-z,4,.18,.24)
 b.box(iron,x+.53,y+8.3,-z,.74,1.24,.68)
 for(let i=-1;i<=1;i++){
 b.box(iron,x+i*1.6,y+9.8,-z,.15,.48,.19)
 let prev=[x+i*1.6,y+10,-z]
 if(!last&&!track.open)for(let j=1;j<=9;j++){
 let q=j/9,to=[x+i*1.6,10+y-1.2*sin(PI*q),-z-q*32]
 b.tube(black,.026,prev,to);prev=to
 }
 }
}
const chevron=lit({map:tex(256,128,c=>{
 c.fillStyle='#311c13';c.fillRect(0,0,256,128);c.strokeStyle='#efad56';c.lineWidth=35
 for(let x of [24,146]){c.beginPath();c.moveTo(x,0);c.lineTo(x+67,64);c.lineTo(x,128);c.stroke()}
}),side:T.DoubleSide})
// Scenery lists repeat every 960 m so longer tracks stay furnished.
function near(n,start){for(let z=n;z<start+64;z+=960)if(z>=start)return z;return -1}
const flares=[]
function stack(p,b,x,z){
 const y=base(z)
 b.tube(iron,.34,[x,y,-z],[x,y+11,-z]);b.tube(black,.5,[x,y+10.6,-z],[x,y+11.3,-z])
 for(let s of [-1,1])b.tube(iron,.05,[x+s*3,y,-z+s],[x,y+8,-z])
 b.box(iron,x+2.6,y+1.3,-z,3.2,2.4,2.4)
 const halo=mesh(p,panel,basic({map:soot,transparent:true,color:0xff7a22,opacity:.5,blending:T.AdditiveBlending,depthWrite:false,fog:false}),x,y+13,-z,false)
 halo.scale.set(13,13,1);flares.push({at:V(x,y+11.5,-z),z,p,halo})
}
const shared=new Set([panel,cube,lens,...Object.values(kit.models)])
function scrap(id){
 const {p}=chunks.get(id);chunks.delete(id);scene.remove(p)
 p.traverse(o=>{if(o.isInstancedMesh)o.dispose();if(o.geometry&&!shared.has(o.geometry))o.geometry.dispose()})
 const inside=o=>{while(o){if(o===p)return true;o=o.parent}return false}
 for(const [list,get] of [[windmills,o=>o],[beams,o=>o.beam],[flags,o=>o.obj],[flares,o=>o.halo]])
  for(let i=list.length;i--;)if(inside(get(list[i])))list.splice(i,1)
}
// Build ahead and scrap behind, at most one of each per frame while driving.
function stream(z,all){
 const first=Math.floor((z-105)/64),end=Math.floor(min(z+338,finish+250)/64)
 for(let id=max(-1,first);id<=end;id++)if(!chunks.has(id)){section(id);if(!all)break}
 for(const id of chunks.keys())if(id<first-1||id>end+2){scrap(id);if(!all)break}
}
function scatter(p,name,list,cast=true){
 if(!list.length)return
 const m=new T.InstancedMesh(kit.models[name],cliffs[name],list.length),q=new T.Quaternion(),e=new T.Euler(),M=new T.Matrix4()
 list.forEach(([x,y,z,sx,sy,sz,ry,rx=0],i)=>m.setMatrixAt(i,M.compose(V(x,y,z),q.setFromEuler(e.set(rx,ry,0,'YXZ')),V(sx,sy,sz))))
 m.castShadow=cast;m.receiveShadow=true;m.frustumCulled=false;p.add(m)
}
const verge=(x,z)=>ground(x,z)-.05
function section(id){
 seed=(id+79)*921+(track.open?77:0)+(track.wind?313:0)
 let start=id*64,p=group(),b=batch(),bush=batch(),set={cliffA:[],cliffB:[],boulderA:[],boulderB:[],stone:[]}
 chunks.set(id,{start,p})
 const floor=surface(64,64,(i,j)=>{
  const z=start+64-j,q=i-32,x=q*(abs(q)<=11?1:1+(abs(q)-11)*.105)
  const berm=.34*exp(-pow((abs(x)-9.6)/1.1,2))*(.6+.4*sin(z*.31+x))
  const light=1-.10*clamp((abs(x)-7)/3,0,1)+.03*sin(z*.63+x)
  return [road(z)+x,ground(x,z)+berm-.036+(abs(x)>12?.25*sin(x*.31+z*.17)+.2*sin(z*.23-x*.4):0),-z,x,z,light]
 })
 {const at=floor.attributes.uv,d=new Float32Array(at.count);for(let i=0;i<d.length;i++)d[i]=clamp((soak(at.getX(i),at.getY(i))+.75)/.75,0,1);floor.setAttribute('damp',new T.BufferAttribute(d,1))}
 mesh(p,floor,earth,0,0,0,false)
 for(const q of ponds())if(q.z>=start&&q.z<start+64){
  const nx=26,nz=44,w=q.rx*1.35,l=q.rz*1.35,deep=new Float32Array((nx+1)*(nz+1))
  const g=surface(nx,nz,(i,j)=>{const x=q.x+(i/nx*2-1)*w,z=q.z+l-(j/nz)*2*l;deep[j*(nx+1)+i]=depth(x,z);return [road(z)+x,q.level,-z,x,z,1]})
  g.setAttribute('deep',new T.BufferAttribute(deep,1));const m=mesh(p,g,water,0,0,0,false);m.receiveShadow=false;m.renderOrder=1
 }
 for(let s of [-1,1]){
  for(let k=0;k<4;k++){
   const z=start+16*k+random()*6,shut=walled(z),face=s<0?PI/2:-PI/2,dir=-angle(z)
   if(shut){
    // Scanned cliff faces shoulder to shoulder, a second tier behind, buttes above.
    const a=1.05+random()*.5,tall=1.15+random()*.75
    if(k%2===0)set.cliffA.push([road(z+6)+s*(10.6+random()*1.6),base(z)-.9,-z-6,a*1.05,tall*1.05,a*1.15,face+dir+(random()-.5)*.24])
    else set.cliffB.push([road(z)+s*(10.4+random()*1.4),base(z)-.5,-z,1.5+random()*.7,1.35+random()*.8,1.5+random()*.5,face+dir+(random()-.5)*.6])
    set.cliffA.push([road(z)+s*(17+random()*3),base(z)+4.5+random()*3,-z,1.2+random()*.5,1.4+random()*.8,1.3,face+dir+(random()-.5)*.4])
    const r=7+random()*6;mesa(p,road(z)+s*(r+17+random()*4),z,r,18+random()*14,false)
   }else{
    const r=7+random()*11,gap=(id<2?40:27)+random()*42+(track.open?26:0)
    if(k!==1)mesa(p,road(z)+s*(r+gap),z,r,8+random()*20,gap>46)
    if(random()<.42&&!track.open)set.cliffB.push([road(z)+s*(15+random()*13),base(z)-.4,-z,1+random()*.9,.7+random()*.8,1+random()*.8,random()*6.3])
    if(random()<.3)set.cliffA.push([road(z)+s*(22+random()*14),base(z)-1.2,-z,.8+random()*.5,.8+random()*.7,1,face+(random()-.5)*1.6])
   }
   for(let n=0;n<(shut?3:2);n++){
    const d=(shut?8.9:10.4)+random()**1.6*(shut?3:22),zz=z+random()*15,big=(shut?.4:.35)+random()**2.4*1.25;if(d-big*1.5<10.2)continue
    set[random()<.5?'boulderA':'boulderB'].push([road(zz)+s*d,verge(s*d,zz)-.12*big,-zz,big*(.9+random()*.4),big*(.8+random()*.4),big,random()*6.3,(random()-.5)*.4])
   }
  }
  for(let j=0;j<46;j++){
   const z=start+64*random(),d=9.6+random()**1.5*26,r=.05+random()**4*.42;if(d<11&&r>.16)continue
   set.stone.push([road(z)+s*d,verge(s*d,z)+.02,-z,r*1.2,r,r,random()*6.3,random()])
  }
  for(let j=0;j<(walled(start+32)?14:30);j++){
   const z=start+64*random(),d=9.3+random()**1.4*28,t=random(),k=t<.40?3+Math.floor(random()*2):t<.68?5:t<.95?Math.floor(random()*3):6+Math.floor(random()*2)
   if(k>5&&(d<13||walled(z)))continue
   const size=k===5?.55+random()*.5:k>5?(k===6?5.2:2.9)*(.8+random()*.5):k>2?.9+random()*.9:1.5+random()*1.6,y=verge(s*d,z),x=road(z)+s*d,turn=random()*3,tone=[0xffffff,0xefe0c8,0xffe9c4][j%3]
   for(const a of [0,1.57])bush.add(cards[k],tone,x,y+size*.485,-z,size,size,1,new T.Quaternion().setFromAxisAngle(V(0,1,0),turn+a))
  }
  for(let z of [...track.jumps.flatMap(l=>[l-41,l-22,l-1]),...[62,43,22,11].map(d=>finish-d),finish+22,finish+53]){
   if(z<start||z>=start+64)continue
   let x=road(z)+s*9,y=hill(z)
   b.box(black,x,y+2,-z,.082,5,.082)
   flag(p,x,y+4.35,-z,2.45,.91)
  }
 }
 for(let n of track.open?[40,98,140,221,268,330,398,460,521,590,652,718,790,851,920]:track.wind?[]:[98,140,178,221]){
 const z=near(n,start);if(z<0)continue
 let s=n===98||n===178||track.open&&n%4<2?-1:1
 derrick(p,b,road(z)+s*20,z,-s)
 }
 for(let n=64;n<(track.open?640:256);n+=32){const z=near(n,start);if(z>=0)tower(b,n<160?-27:24,z,n===128||n===224&&!track.open||n===608)}
 for(let n of track.wind?[70,210,330,557,644,800]:[557,607,644,742]){const z=near(n,start);if(z>=0&&!walled(z))mill(p,b,road(z)+(n===557||n===210?17:-18),z)}
 if(track.open)for(let n of [75,190,360,480,610,760,880]){const z=near(n,start);if(z>=0)stack(p,b,road(z)+(n%20?-15:16),z)}
 for(let n of [211,247,352,395,564,619,791,836]){
 const z=near(n,start);if(z<0||z>finish-70)continue
 let s=angle(z+22)>angle(z)?-1:1,x=road(z)+s*10,y=hill(z)
 for(let i of [-1,1])b.box(iron,x+i*1.35,y+1,-z,.11,2.8,.11)
 let sign=mesh(p,panel,chevron,x,y+2.25,-z)
 sign.scale.set(4.5,1.77,1);sign.rotation.y=s>0?PI-.22:.22
 }
 for(const [name,list] of Object.entries(set))scatter(p,name,list,name!=='stone')
 b.build(p,grit)
 const plants=bush.build(p,brush,true);plants.customDepthMaterial=plantDepth
}
const plantDepth=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking,map:kit.plants,alphaTest:.42,side:T.DoubleSide})
function gantry(){
 let p=group(),b=batch()
 for(let s of [-1,1]){
 for(let k of [8.4,10.4]){
 b.box(iron,k*s,4,0,.16,9.2,.2)
 b.box(iron,k*s,4,-1,.16,9.2,.2)
 }
 for(let i=0;i<5;i++)for(let k of [-1,1])b.box(iron,9.4*s,.8+1.75*i,.06,.11,2.66,.17,0,0,k*.86)
 b.tube(black,.041,[s*9.4,8,0],[s*15,0,2])
 }
 for(let x of [-8,-3,3,8]){
 b.box(iron,x,8.25,0,2.1,1,.4)
 for(let i=-2;i<=2;i++)for(let j of [-1,1])mesh(p,cube,basic({color:0xfff4c9}),x+i*.355,8.25+j*.19,.22).scale.set(.25,.27,.08)
 }
 b.box(iron,0,7.7,0,20,.27,.27);b.build(p,grit)
 let checks=(c,x,y,size,n,m)=>{for(let i=0;i<n;i++)for(let j=0;j<m;j++){c.fillStyle=(i+j)%2?'#241b1b':'#ffe8c8';c.fillRect(x+i*size,y+j*size,size,size)}}
 let map=tex(1024,192,c=>{
 c.fillStyle='#401e16';c.fillRect(0,0,1024,192);c.fillStyle='#ffe5c1';c.textAlign='center';c.font='italic 1000 164px Arial';c.fillText('FINISH',512,154,553)
 for(let x of [15,815])checks(c,x,0,48,4,4)
 })
 mesh(p,surface(28,3,(i,j)=>[(i-14)*.61,7.86-j-.36*sin(i/28*PI),.26*sin(i*.85),i/28,1-j/3,1]),lit({map,vertexColors:true}))
 let line=mesh(p,panel,lit({map:tex(1024,128,c=>checks(c,0,0,32,32,4))}),0,.045,-2,false)
 line.scale.set(17,2.125,1);line.rotation.x=-PI/2
 return p
}
const arch=gantry()
// Coloured billboards: one additive pool for fire, one plain pool for black smoke.
function pool(n,blending,o={}){
 const {pull=0,near=[5.5,13],solid=false,map=cloud,stretch=0}=o,c3=stretch?new T.InstancedBufferAttribute(new Float32Array(n*3),3):null
 const g=new T.InstancedBufferGeometry().copy(panel),items=Array.from({length:n},()=>({age:9,life:1,p:V(),v:V(),c:new T.Color()}))
 const a=new T.InstancedBufferAttribute(new Float32Array(n*4),4),b=new T.InstancedBufferAttribute(new Float32Array(n*4),4)
 g.setAttribute('at',a);g.setAttribute('tone',b);if(c3)g.setAttribute('vel',c3)
 const m=new T.Mesh(g,new T.ShaderMaterial({transparent:true,depthWrite:false,blending,uniforms:{cloud:{value:map},glow:{value:blending===T.AdditiveBlending?3.2:1}},
  vertexShader:`attribute vec4 at,tone;varying vec2 st;varying vec4 k;${stretch?'attribute vec3 vel;':''}void main(){vec4 p=viewMatrix*vec4(at.xyz,1.);float c=cos(at.w*3.),s=sin(at.w*3.);${stretch?`vec2 q=(viewMatrix*vec4(vel,0.)).xy;float l=length(q)+.001;q/=l;p.xy+=(q*position.y*(1.+l*${stretch.toFixed(2)})+vec2(q.y,-q.x)*position.x)*at.w;`:'p.xy+=mat2(c,-s,s,c)*position.xy*at.w;'}st=uv;k=tone;k.a*=smoothstep(${near[0].toFixed(1)},${near[1].toFixed(1)},-p.z);gl_Position=projectionMatrix*p;}`,
  fragmentShader:'uniform sampler2D cloud;uniform float glow;varying vec2 st;varying vec4 k;void main(){gl_FragColor=vec4(k.rgb*glow,k.a*texture2D(cloud,st).a*smoothstep(.5,.26,length(st-.5)));}'}))
 m.frustumCulled=false;m.renderOrder=3;scene.add(m)
 let cursor=0
 return {
  emit(x,y,z,vx,vy,vz,size,grow,life,color,alpha=1){
   const o=items[cursor++%n];o.p.set(x,y,z);o.v.set(vx,vy,vz);Object.assign(o,{size,grow,life,alpha,age:0});o.c.set(color)
  },
  step(dt){
   let i=0
   for(const o of items)if((o.age+=dt)<o.life){
    o.v.y-=pull*dt;o.p.addScaledVector(o.v,dt);const u=o.age/o.life
    a.setXYZW(i,o.p.x,o.p.y,o.p.z,o.size+o.grow*o.age);if(c3)c3.setXYZ(i,o.v.x,o.v.y,o.v.z);b.setXYZW(i++,o.c.r,solid?o.c.g:o.c.g*(1-u*.72),solid?o.c.b:o.c.b*(1-u),o.alpha*(1-u)*min(1,u*9+.3))
   }
   g.instanceCount=i;a.needsUpdate=b.needsUpdate=true;if(c3)c3.needsUpdate=true
  },
  clear(){items.forEach(o=>o.age=9)}
 }
}
// Fine beads and threads of water, so a splash reads as liquid instead of smoke.
const beads=tex(256,256,c=>{
 c.fillStyle='#fff';c.strokeStyle='#fff';c.lineCap='round'
 for(let i=0;i<330;i++){
  const a=Math.random()*6.283,d=Math.random()**.75*108,x=128+cos(a)*d*.72,y=128+sin(a)*d,k=1-d/118
  c.globalAlpha=(.25+Math.random()*.75)*k;const w=.6+Math.random()**3*5.2;c.lineWidth=w
  c.beginPath();c.moveTo(x,y);c.lineTo(x+(Math.random()-.5)*2,y+Math.random()*(6+16*k));c.stroke()
 }
 const g=c.createRadialGradient(128,128,4,128,128,96);g.addColorStop(0,'#ffffff66');g.addColorStop(.5,'#ffffff24');g.addColorStop(1,'#fff0');c.globalAlpha=1;c.fillStyle=g;c.fillRect(0,0,256,256)
}),bead=tex(32,32,c=>{const g=c.createRadialGradient(16,16,1,16,16,14);g.addColorStop(0,'#fff');g.addColorStop(.55,'#fffc');g.addColorStop(1,'#fff0');c.fillStyle=g;c.fillRect(0,0,32,32)})
const fire=pool(260,T.AdditiveBlending),soots=pool(110,T.NormalBlending),spray=pool(260,T.NormalBlending,{pull:12,near:[2.6,6],solid:true,map:beads,stretch:.10}),drip=pool(260,T.NormalBlending,{pull:14,near:[2.2,5],solid:true,map:bead,stretch:.32}),sprayTone=new T.Color(.86,.72,.58),rnd=(a=1)=>(Math.random()-.5)*2*a
const flash=new T.PointLight(0xff8a35,0,34,1.4);scene.add(flash)
const beamLight=new T.SpotLight(0xffe2b0,0,95,.5,.75,.9);scene.add(beamLight,beamLight.target)
function explode(x,y,z,big){
 for(let i=0;i<(big?26:11);i++)fire.emit(x+rnd(.7),y+.6+rnd(.4),z+rnd(.7),rnd(big?7:4),2+Math.random()*(big?7:3),rnd(big?7:4),big?1.6:.8,big?5:3,.45+Math.random()*.4,i%3?0xff7a24:0xffc27a,.62)
 for(let i=0;i<(big?8:2);i++)soots.emit(x+rnd(),y+1+rnd(.5),z+rnd(),rnd(2.6),2.4+Math.random()*3,rnd(2.6),1.8,3.6,1+Math.random()*.9,0x2a201b,.42)
 flash.position.set(x,y+2,z);flash.intensity=big?48:24
}
const sparks=(x,y,z,n)=>{for(let i=0;i<n;i++)fire.emit(x+rnd(.8),y+.5+Math.random()*.6,z+rnd(),rnd(6),1+Math.random()*5,rnd(6),.17,0,.25+Math.random()*.3,0xffc66a)}
// A curtain of water thrown sideways off each wheel, with loose drops above it.
function drench(x,y,z,side,v,n){
 const f=clamp(v/34,.25,1.25)
 for(let i=0;i<n;i++){
  const m=Math.random(),out=side*(2.2+m*5.4)*f+rnd(.8),up=(2.0+Math.random()*4.4)*f
  spray.emit(x+rnd(.25),y+.08,z+rnd(.5),out,up,-v*(.40+Math.random()*.36),.55+Math.random()*.4,2.3*f,.40+Math.random()*.34,sprayTone,.80)
  drip.emit(x+rnd(.3),y+.12,z+rnd(.6),out*1.25,up*1.35,-v*(.35+Math.random()*.45),.035+Math.random()**2*.075,0,.5+Math.random()*.45,sprayTone,.9)
 }
}
let splat=0
// Road props, laid out by the same seeded list the physics uses.
let props=group(),boxes=[],hazards=[],mines=[],shake=0
const mark=k=>tex(128,128,c=>{
 const g=c.createRadialGradient(64,64,30,64,64,64);g.addColorStop(0,'#120b08e6');g.addColorStop(.84,'#120b08d0');g.addColorStop(.87,itemColours[k]);g.addColorStop(.96,itemColours[k]);g.addColorStop(1,itemColours[k]+'00')
 c.fillStyle=g;c.fillRect(0,0,128,128);c.translate(30,30);c.scale(68/24,68/24);c.fillStyle=itemColours[k];c.fill(new Path2D(icons[k]),'evenodd')
})
const shaft=tex(32,128,c=>{const g=c.createLinearGradient(0,0,0,128);g.addColorStop(0,'#fff0');g.addColorStop(1,'#fff');c.fillStyle=g;c.fillRect(0,0,32,128);c.globalCompositeOperation='destination-in';const h=c.createLinearGradient(0,0,32,0);h.addColorStop(0,'#0000');h.addColorStop(.5,'#000');h.addColorStop(1,'#0000');c.fillStyle=h;c.fillRect(0,0,32,128)})
const badges=[1,2,3,4].reduce((o,k)=>(o[k]=new T.SpriteMaterial({map:mark(k),color:new T.Color(1.6,1.6,1.6),fog:false}),o),[])
const shafts=itemColours.map(c=>c&&basic({map:shaft,color:new T.Color(c).multiplyScalar(1.7),transparent:true,opacity:.5,blending:T.AdditiveBlending,depthWrite:false,side:T.DoubleSide}))
const halos=itemColours.map(c=>c&&basic({map:soot,color:new T.Color(c).multiplyScalar(1.4),transparent:true,opacity:.5,blending:T.AdditiveBlending,depthWrite:false}))
const drum=lit({map:kit.barrel,roughness:.55,metalness:.35})
const oily=lit({color:0x07070b,roughness:.06,metalness:.85,transparent:true,alphaMap:tex(128,128,c=>{c.fillStyle='#000';c.fillRect(0,0,128,128);c.fillStyle='#fff';c.filter='blur(3px)';for(let i=0;i<15;i++){c.beginPath();c.ellipse(64+rnd(26),64+rnd(26),12+Math.random()*18,9+Math.random()*15,0,0,7);c.fill()}}),polygonOffset:true,polygonOffsetFactor:-2,depthWrite:false})
const mineGeo=(()=>{const b=batch();b.tube(iron,.62,[0,0,0],[0,.2,0]);b.tube(black,.42,[0,.2,0],[0,.31,0]);for(let i=0;i<6;i++)b.box(alloy,cos(i*PI/3)*.62,.13,sin(i*PI/3)*.62,.17,.17,.17,0,-i*PI/3);return b.build(new T.Group()).geometry})()
const redEye=basic({color:0xff3020}),shots=Array.from({length:10},()=>{const m=mesh(scene,new T.SphereGeometry(.36,10,8),basic({color:0xfff0b0,fog:false}),0,0,0,false);m.visible=false;return m})
function furnish(w){
 scene.remove(props);props.traverse(o=>{if(o.userData.own)o.geometry.dispose()});props=group();boxes=[];hazards=[]
 for(const b of w.boxes){
  const g=group(props);g.position.set(road(b.z)+b.x,hill(b.z)+1.15,-b.z)
  const box=new T.Sprite(badges[b.kind]);box.scale.setScalar(1.55);g.add(box)
  const pad=mesh(g,panel,halos[b.kind],0,-1.05,0,false);pad.rotation.x=-PI/2;pad.scale.set(3.4,3.4,1)
  for(const r of [0,PI/2]){const m=mesh(g,panel,shafts[b.kind],0,.55,0,false);m.scale.set(1.5,3.2,1);m.rotation.y=r}
  boxes.push({g,box})
 }
 for(const h of w.hazards){
  const y=hill(h.z),x=road(h.z)+h.x;let m
  if(h.kind==='slick'){
   const g=surface(8,8,(i,j)=>{const z=h.z+2.7-j*.675,dx=(i-4)*.72;return [road(h.z)+h.x+dx,ground(h.x+dx,z)-.005,-z,i/8,1-j/8,1]})
   m=mesh(props,g,oily,0,0,0,false);m.userData.own=true;m.renderOrder=1
  }else if(h.kind==='rock'){m=mesh(props,kit.models.boulderA,cliffs.boulderA,x,y-.1,-h.z);m.scale.set(1.12,1.05,1.05);m.rotation.y=h.z}
  else{m=group(props);m.position.set(x,y-.02,-h.z);for(const [dx,dz,r] of [[-.62,.3,1],[.62,.35,3],[.02,-.62,5]]){const d=mesh(m,kit.models.barrel,drum,dx,0,dz);d.scale.setScalar(1.62);d.rotation.y=r+h.z}}
  hazards.push(m)
 }
 mines.forEach(m=>m.visible=false)
}
const bubble=new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,uniforms:{t:{value:0}},
 vertexShader:'varying vec3 n,e,q;void main(){q=position;n=normalize(normalMatrix*normal);vec4 p=modelViewMatrix*vec4(position,1.);e=normalize(-p.xyz);gl_Position=projectionMatrix*p;}',
 fragmentShader:'varying vec3 n,e,q;uniform float t;void main(){float f=pow(1.-abs(dot(n,e)),2.2);float w=.5+.5*sin(q.y*9.-t*7.);gl_FragColor=vec4(vec3(.25,.72,1.)*(f*.8+.04*w),1.);}'})
const domes=racers.map(r=>{const m=mesh(r.root,new T.SphereGeometry(2.5,28,18),bubble,0,.95,0,false);m.scale.set(.86,.72,1.12);m.renderOrder=4;return m})
const guns=racers.map(r=>{
 const g=group(r.body),b=batch()
 b.box(black,0,2.02,.12,.9,.12,1);for(const s of [-1,1]){b.tube(iron,.13,[s*.27,2.2,.75],[s*.27,2.2,-1.05]);b.tube(0xc7601c,.17,[s*.27,2.2,-1.05],[s*.27,2.2,-1.3])}
 b.build(g);g.visible=false;return g
})
const plates=new Map()
function nameplate(r,a,show){
 if(!show){if(r.tag)r.tag.visible=false;return}
 if(!plates.has(a.name))plates.set(a.name,new T.SpriteMaterial({map:tex(256,64,c=>{c.font='italic 900 38px Arial';c.textAlign='center';c.lineWidth=8;c.strokeStyle='#1b100cc0';c.strokeText(a.name,128,45,240);c.fillStyle='#fff4de';c.fillText(a.name,128,45,240)}),depthWrite:false,fog:false}))
 if(!r.tag){r.tag=new T.Sprite();r.root.add(r.tag);r.tag.position.y=3.35;r.tag.scale.set(3.6,.9,1)}
 r.tag.material=plates.get(a.name);r.tag.visible=true
}
const themes=[
 {fog:0xe9b98f,thick:.0068,sun:0xffdcb4,power:3.9,sky:.85,low:[.98,.80,.62],high:[.22,.50,.86],puffs:[1.2,1.14,1.06],halo:[.50,.34,.18],stars:0,skyline:0xffffff,dust:[.82,.60,.41],land:[1,1,1],beam:0,lamps:.3,wet:1,exposure:1.0,at:[-46,44,14],air:.55},
 {fog:0x33456b,thick:.0062,sun:0xb9ceff,power:3.6,sky:2.7,low:[.36,.42,.60],high:[.07,.11,.25],puffs:[.30,.36,.52],halo:[.22,.27,.40],stars:1,skyline:0x5b6c96,dust:[.55,.56,.66],land:[.95,.98,1.06],beam:1500,lamps:9,wet:1,exposure:1.3,at:[-34,46,4],air:1.1},
 {fog:0xc79868,thick:.0155,sun:0xffd9ae,power:2.7,sky:1.05,low:[.80,.61,.43],high:[.56,.44,.33],puffs:[.90,.72,.53],halo:[.34,.24,.13],stars:0,skyline:0xe6bd94,dust:[.80,.62,.44],land:[.98,1.0,.98],beam:120,lamps:5,wet:0,exposure:1.05,at:[-44,36,10],air:.6}
]
let look=themes[0],scenic=-1,sunFrom=V(...look.at)
const pmrem=new T.PMREMGenerator(renderer),dome=new T.Scene(),domeSky=new T.Mesh(new T.SphereGeometry(50,24,16),sky.material);dome.add(domeSky)
export function setTrack(n){
 useTrack(n);if(scenic===n)return
 scenic=n;look=themes[n];track.open=n===1
 for(const id of [...chunks.keys()])scrap(id)
 scene.fog.color.set(look.fog);scene.fog.density=look.thick;renderer.setClearColor(look.fog)
 sunFrom.set(...look.at);sun.color.set(look.sun);sun.intensity=look.power;air.intensity=look.air;air.color.set(look.fog);air.groundColor.setRGB(.40,.17,.08)
 const u=sky.material.uniforms;for(const k of ['low','high','puffs','halo'])u[k].value.setRGB(...look[k],T.LinearSRGBColorSpace);u.stars.value=look.stars;u.sunAt.value.set(sunFrom.x,sunFrom.y,scenic===1?-46:sunFrom.z)
 horizon.material.color.set(look.skyline);smoke.material.uniforms.tint.value.setRGB(...look.dust,T.LinearSRGBColorSpace)
 water.uniforms.haze.value.set(look.fog);water.uniforms.thick.value=look.thick;water.uniforms.glint.value.set(look.sun).multiplyScalar(look.stars?.35:1);water.uniforms.mud.value.setRGB(...(look.stars?[.030,.034,.05]:[.15,.078,.042]),T.LinearSRGBColorSpace)
 sprayTone.setRGB(...(look.stars?[.42,.5,.68]:[.86,.72,.58]),T.LinearSRGBColorSpace)
 land.value.setRGB(...look.land,T.LinearSRGBColorSpace);beamLight.intensity=look.beam;lamps.value=look.lamps
 scene.environment?.dispose();scene.environment=pmrem.fromScene(dome,.02,1,100).texture;scene.environmentIntensity=look.sky
 const z=finish-2;arch.position.set(road(z),hill(z),-z);arch.rotation.y=-angle(z)
 stream(0,true)
}
let flick=0
function battle(t,dt,w){
 const z=me.z
 flick+=dt;const tick=flick>.026;if(tick)flick=0
 bubble.uniforms.t.value=t
 for(const a of cars){
  const r=racers[a.i],on=r.root.visible,x=road(a.z)+a.x
  domes[a.i].visible=on&&a.shield>0&&(a.shield>1.2||t*9%1>.4);guns[a.i].visible=a.item===1
  nameplate(r,a,on&&a!==me&&!a.bot&&!!a.name&&a.id!=='a'&&a.id!=='b')
  if(!on||!tick)continue
  if(a.v>4&&!a.wreck)for(const s of [-1,1])for(const f of [1.34,-1.34]){
   const wx=a.x+s*1.21,wz=a.z+f,d=depth(wx,wz);if(d<.025||a.y-hill(a.z)>.4)continue
   drench(road(wz)+wx+s*.25,hill(wz)-.05,-wz,s,a.v,f>0?(a===me?3:2):1)
   if(Math.random()<.4)ripple(road(wz)+wx,-wz,.55)
  }
  if(a.burn>0||a.wreck>0)for(let i=0;i<2;i++)fire.emit(x+rnd(.7),a.y+1+rnd(.35),-a.z+rnd(1.3),rnd(.6),2.6+Math.random()*2,-a.v*.72,.8,1.6,.34,Math.random()>.4?0xff7a1e:0xffc04d,.8)
  if((a.health<.5||a.burn>0||a.wreck>0)&&Math.random()<.42)soots.emit(x+rnd(.4),a.y+1.7,-a.z-.4,rnd(.5),2.3,-a.v*.45,.6,2.4,.9,0x2a201c,.38)
 }
 if(!w)return
 for(const [i,b] of w.boxes.entries()){
  const {g,box}=boxes[i]||{};if(!g)continue
  g.visible=b.until<w.now&&b.z>z-6&&b.z<z+150;if(g.visible)box.position.y=.35+.12*sin(t*2.6+i)
 }
 w.hazards.forEach((h,i)=>{if(hazards[i])hazards[i].visible=!h.gone&&h.z>z-8&&h.z<z+185})
 while(mines.length<w.mines.length){const g=group();mesh(g,mineGeo,bodyMat);g.eye=mesh(g,lens,redEye,0,.36,0,false);g.eye.scale.setScalar(2);mines.push(g)}
 mines.forEach((g,i)=>{const m=w.mines[i];g.visible=!!m;if(m){g.position.set(road(m.z)+m.x,hill(m.z)+.03,-m.z);g.eye.visible=t*4%1>.4}})
 shots.forEach((o,i)=>{const m=w.shots[i];o.visible=!!m;if(!m)return
  const x=road(m.z)+m.x;o.position.set(x,m.y,-m.z);flash.position.set(x,m.y+1,-m.z);flash.intensity=max(flash.intensity,24)
  if(tick)for(let k=0;k<4;k++)fire.emit(x+rnd(.25),m.y+rnd(.25),-m.z+k*.55,rnd(.8),rnd(.8)+.6,-m.v*.5,1.25,.5,.3,k%2?0xff6a18:0xffb83c,.85)
 })
 if(tick)for(const f of flares)if(abs(f.z-z)<190){
  f.halo.material.opacity=.42+.13*sin(t*17+f.z)+.05*sin(t*31);f.halo.quaternion.copy(cam.quaternion)
  if(Math.random()<.5)fire.emit(f.at.x+rnd(.3),f.at.y,f.at.z+rnd(.3),1.4+rnd(.8),5+Math.random()*3,0,1.6,1.4,.6,0xff8a2a,.8)
 }
 for(const e of w.events){
  const x=road(e.z)+e.x,far=abs(e.z-z)
  if(far>170)continue
  const mine=e.i===me.i,jolt=k=>shake=max(shake,k*clamp(1.2-far/40,0,1))
  if(e.k==='boom'||e.k==='wreck'){explode(x,e.y,-e.z,true);jolt(1)}
  if(e.k==='burst'||e.k==='burn'){explode(x,e.y,-e.z,false);jolt(mine?.6:.3)}
  if(e.k==='hit'){sparks(x,e.y,-e.z,14);jolt(mine?.7:.2)}
  if(e.k==='splash'){
   const f=clamp(e.v/34,.3,1.2);for(const s of [-1,1])drench(x+s*1.2,e.y+.05,-e.z-1.3,s,e.v,mine?11:7);ripple(x,-e.z-1.3,1.3)
   if(mine&&e.v>14){splat=1;jolt(.22*f)}
  }
  if(e.k==='steam')for(let i=0;i<12;i++)soots.emit(x+rnd(),e.y+.8,-e.z+rnd(),rnd(1.4),2+Math.random()*2,rnd(1.4),1,3,.9+Math.random()*.5,0xb9b2aa,.4)
  if(e.k==='block')jolt(mine?.4:0)
  if(e.k==='pick'&&mine)sparks(x,e.y+.6,-e.z,8)
 }
}
function effects(dt){
 breeze.value+=dt*(track.wind?2.4:1)
 fire.step(dt);soots.step(dt);spray.step(dt);drip.step(dt);splat=max(0,splat-dt*.75);water.uniforms.time.value+=dt;for(const g of rings)if(g.z>=0&&(g.z+=dt)>2.6)g.z=-1
 flash.intensity*=exp(-9*dt)
 if(track.wind&&Math.random()<.8){
  const p=dust[cursor++%dust.length],g=sin(performance.now()*.0009)*.5+1
  p.visible=true;p.age=0;p.v=-9*g;p.position.set(cam.position.x+16+Math.random()*10,cam.position.y-3+Math.random()*4,cam.position.z-9-Math.random()*36)
  p.size=2;p.rotation=Math.random()*6.28;p.opacity=p.alpha=.3
 }
 for(let p of dust)if(p.visible){
 let age=p.age+=dt;p.position.y+=dt*.59;p.position.x+=p.v*dt
 p.size=1.65+age*5.35;p.opacity=(1-age)*p.alpha
 if(age>=1)p.visible=false
 }
 puff+=dt
 while(puff>.043){
 puff-=.043
 for(let a of cars)if(a.z>=me.z-3&&a.y-ground(a.x,a.z)<.2&&a.v>2)for(let s of [-1,1]){
 let p=dust[cursor++%dust.length]
 p.visible=true;p.age=0;p.v=s*(.7+Math.random()*1.65)
 p.position.set(road(a.z-1.9)+a.x+s*1.2,hill(a.z)+.29,-a.z+1.9)
 p.size=1.44;p.rotation=Math.random()*6.28
 p.opacity=p.alpha=(a===me?.26:.42)*min(1,a.v/28)*(a.drift||a.spin?1.7:1)*(soak(a.x,a.z)>-.3?0:1)
 }
 }
 let count=0
 for(let p of dust)if(p.visible){
 centers.setXYZW(count,p.position.x,p.position.y,p.position.z,p.size)
 spin.setXY(count++,p.rotation,p.opacity)
 }
 smokeGeo.instanceCount=count;centers.needsUpdate=spin.needsUpdate=true
}

let cursor=0,puff=0,cars=[],me,camY=null,camX=null,camHeading=null,camFov=60,camYaw=0,camRoll=0,blur=0,redness=0
const exhaust=[]
for(const racer of racers){
 const jets=[]
 for(const side of [-1,1]){
  const flame=mesh(racer.body,new T.ConeGeometry(.13,1.15,14,1,true),basic({color:new T.Color(.9,2.2,4.6),transparent:true,opacity:.6,blending:T.AdditiveBlending,depthWrite:false}),side*.47,.52,2.95,false)
  flame.rotation.x=PI/2;flame.receiveShadow=false;jets.push(flame)
 }
 exhaust.push(jets)
}
let world=null
export function resetView(){
 fire.clear();soots.clear();spray.clear();drip.clear();splat=0;rings.forEach(g=>g.z=-1);shake=0;stream(0,true);shots.forEach(m=>m.visible=false);mines.forEach(m=>m.visible=false)
 camX=camY=camHeading=null;camYaw=camRoll=blur=redness=0
 dust.forEach(p=>p.visible=false)
 racers.forEach(r=>{r.root.visible=false;r.lean=r.dive=r.lv=r.dv=0;r.pv=r.pvx=0})
}
const follow=(from,to,k,dt)=>from==null?to:from+(to-from)*(1-exp(-k*dt))
export function draw(t,dt,states,id,menu=false,w=null){
 cars=states;me=cars.find(a=>a.id===id)||cars[0]
 if(!me)return
 const z=me.z,heading=angle(z),cx=road(z)+me.x,step=max(dt,.008)
 stream(z)
 for(const c of chunks.values()){
  c.p.visible=c.start>=z-76&&c.start<z+230
  // Only the stretch around the cars needs to cast shadows.
  const near=c.start<z+42;if(c.near!==near){c.near=near;c.casters??=c.p.children.filter(o=>o.castShadow);for(const o of c.casters)o.castShadow=near}
 }
 racers.forEach(r=>r.root.visible=false)
 for(let a of cars){
  const r=racers[a.i],{root,body,wheels}=r,d=a.z,rise=max(0,a.y-ground(a.x,d))
  root.visible=d>z-6.5&&d<z+150
  // Weight shift: the shell rolls away from corners, squats on power and dives on impact.
  const side=clamp((a.vx-r.pvx)/step,-40,40),push=clamp((a.v-r.pv)/step,-40,30);r.pvx=a.vx;r.pv=a.v
  r.lv+=((side*.0052+a.turn*.035-r.lean)*95-r.lv*9)*step;r.lean=clamp(r.lean+r.lv*step,-.17,.17)
  r.dv+=((push*.0034-a.land*.05-r.dive)*110-r.dv*9)*step;r.dive=clamp(r.dive+r.dv*step,-.10,.11)
  if(!root.visible)continue
  if(a.ghost>.4&&t*11%1>.55){root.visible=false;continue}
  root.position.set(road(d)+a.x,a.y+.018+.95*(1-cos(a.flip)),-d)
  root.rotation.order='YXZ'
  root.rotation.set(a.pitch,-angle(d)-a.yaw,a.roll+a.flip)
  body.rotation.z=r.lean;body.rotation.x=r.dive+.004*sin(t*41+a.i)*min(1,a.v/20)
  body.position.y=-a.land*.09+.012*sin(d*1.9)*min(1,a.v/15)
  wheels.forEach((g,i)=>{
   g.rotation.order='YXZ';g.rotation.x=-d/.55
   g.rotation.y=i%2?0:clamp(-a.turn*.42+a.yaw*.7,-.6,.6)
   g.position.y=.56+a.wheels[i]
  })
  r.contact.position.y=.05-rise;r.contact.material.opacity=.8/(1+rise*1.4)
  r.skin.userData.hurt.value=follow(r.skin.userData.hurt.value,a.wreck?1:(1-a.health)*.6,6,step)
  for(let jet of exhaust[a.i]){jet.visible=!!a.power;jet.scale.set(1,.75+.4*Math.random(),1)}
 }
 for(let m of windmills)m.rotation.z=t*.59
 for(let {beam,sign} of beams)beam.rotation.z=sign*sin(t*1.5)*.21
 if(w!==world){world=w;if(w)furnish(w);props.visible=!!w}
 flutter(t);battle(t,dt,w);effects(dt)
 const portrait=cam.aspect<1,quick=clamp(me.v/44,0,1.15)
 camX=follow(camX,me.x,7,dt);camY=follow(camY,me.y,me.grounded===false?5:11,dt);camHeading=follow(camHeading,heading,7,dt)
 camYaw=follow(camYaw,clamp(me.wreck||me.spin?0:me.yaw,-.4,.4)*.5,3.5,dt);camRoll=follow(camRoll,-me.vx*.0040-me.turn*.006,5,dt)
 const slope=clamp((hill(z+9)-hill(z-9))/18,-.12,.16),dist=(portrait?8.6:7.2)+quick*.9+(me.power?.7:0),lift=(portrait?4.5:3.05)-.25*quick+.12*me.land
 const h=camHeading+camYaw,bx=sin(h),bz=cos(h),x0=road(z)+camX*.93+me.x*.07
 const high=max(hill(z-dist)+1.15,camY+lift-slope*dist*.9)
 cam.position.set(x0-bx*dist-me.turn*.35,high,-z+bz*dist)
 const far=portrait?13:14
 cam.lookAt(cx+bx*far,camY+(portrait?-.9:.75)+far*slope*.75,-z-bz*far)
 cam.rotateZ(camRoll)
 camFov=follow(camFov,(portrait?63:52)+quick*8+(me.power?9:0),me.power?7:4,dt)
 blur=follow(blur,menu?0:clamp((me.v-24)/30,0,1)*.55+(me.power?.5:0),5,dt)
 redness=follow(redness,menu?0:me.burn>0||me.health<.3?1:0,6,dt)
 if(menu){
  const a=.55+sin(t*.16)*.22
  cam.position.set(cx+sin(a)*(portrait?9.4:6.6)*(portrait?-1:1),me.y+(portrait?2.5:1.75),-z+cos(a)*(portrait?9.4:6.6))
  cam.lookAt(cx+(portrait?.35:-2.3),me.y+(portrait?.55:.95),-z-.3)
  camFov=portrait?56:45
 }
 if(look.beam){const g=heading+me.yaw;beamLight.position.set(cx,me.y+2,-z-1.5);beamLight.target.position.set(cx+Math.tan(clamp(g,-1.2,1.2))*20,me.y+.4,-z-21)}
 const rumble=menu?0:quick*quick*.011*(me.grounded===false?.2:1)
 if(rumble){cam.position.x+=rumble*sin(t*37);cam.position.y+=rumble*sin(t*53+1)}
 if(shake>.01){shake*=exp(-6*dt);cam.position.x+=rnd(.3)*shake;cam.position.y+=rnd(.22)*shake;cam.rotateZ(rnd(.022)*shake)}
 cam.fov=camFov;cam.updateProjectionMatrix()
 sky.position.copy(cam.position);horizon.position.copy(cam.position);horizon.position.y+=30
 sun.target.position.set(Math.round(cx),Math.round(camY),-Math.round(z)-(menu?0:19))
 sun.position.copy(sun.target.position).add(sunFrom)
 present(t,dt)
}
// Half-float scene, quarter-size bloom, then filmic grade with speed blur in a single pass.
const quad=new T.Mesh(new T.PlaneGeometry(2,2)),flatCam=new T.OrthographicCamera(-1,1,1,-1,0,1);quad.frustumCulled=false
const flatScene=new T.Scene();flatScene.add(quad)
const pass=(uniforms,fragment)=>new T.ShaderMaterial({uniforms,depthTest:false,depthWrite:false,vertexShader:'varying vec2 v,vOrig;void main(){v=vOrig=uv;gl_Position=vec4(position.xy,0.,1.);}',fragmentShader:(fragment.includes('vOrig')?'varying vec2 vOrig;':'varying vec2 v;')+fragment})
const half={type:T.HalfFloatType,depthBuffer:false},full=new T.WebGLRenderTarget(4,4,{type:T.HalfFloatType,samples:4}),ping=new T.WebGLRenderTarget(4,4,half),pong=new T.WebGLRenderTarget(4,4,half)
const pick=pass({m:{value:full.texture},px:{value:new T.Vector2()}},'uniform sampler2D m;uniform vec2 px;void main(){vec3 c=vec3(0.);for(int i=0;i<4;i++){vec2 o=vec2(i%2==0?-1.:1.,i<2?-1.:1.);c+=min(texture2D(m,v+o*px).rgb,vec3(12.));}c*=.25;float l=max(c.r,max(c.g,c.b));gl_FragColor=vec4(c*smoothstep(.95,2.1,l),1.);}')
const smear=pass({m:{value:null},px:{value:new T.Vector2()}},'uniform sampler2D m;uniform vec2 px;void main(){vec3 c=texture2D(m,v).rgb*.20;for(int i=1;i<5;i++){float k=float(i),w=.20*exp(-k*k*.11);c+=(texture2D(m,v+px*k*1.6).rgb+texture2D(m,v-px*k*1.6).rgb)*w;}gl_FragColor=vec4(c*.72,1.);}')
const copy=pass({m:{value:full.texture}},'uniform sampler2D m;void main(){gl_FragColor=texture2D(m,v);}')
const grade=pass({lens:{value:0},m:{value:full.texture},g:{value:ping.texture},speed:{value:0},red:{value:0},ev:{value:1},t:{value:0},wide:{value:1},mid:{value:new T.Vector2(.5,.55)}},`uniform sampler2D m,g;
#define v0 vOrig
uniform float speed,red,ev,t,wide,lens;uniform vec2 mid;
vec3 film(vec3 x){x*=.66;return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}
float hh(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*45758.5);}
vec2 drops(vec2 p,float n){vec2 g=vec2(p.x*wide,p.y)*n,o=vec2(0.);vec2 c=floor(g);float h=hh(c+n);if(h<.72)return o;vec2 f=fract(g)-.5-vec2(hh(c+1.7)-.5,hh(c+9.1)-.5)*.5;f.y+=(1.-lens)*.45*h;float r=.10+.16*hh(c+4.4),l=length(f*vec2(1.,.82));return -f*smoothstep(r,r*.35,l)*.75/n;}
void main(){vec2 v=v0;if(lens>.01){float k=smoothstep(0.,.45,lens);v+=(drops(v,7.)+drops(v+.31,13.))*k;}vec2 d=v-mid;float e=smoothstep(.24,.80,length(d*vec2(wide,1.)));vec3 c=texture2D(m,v).rgb;
if(speed>.02){float a=speed*e*.026;for(int i=1;i<6;i++)c+=texture2D(m,v-d*a*float(i)).rgb;c/=6.;}
c+=texture2D(g,v).rgb*.42;c=film(c*ev);
float l=dot(c,vec3(.3,.59,.11));c=mix(vec3(l),c,1.10);c=mix(c,c*c*(3.-2.*c),.55);c*=mix(vec3(.97,.985,1.04),vec3(1.035,1.,.95),l);
float vg=smoothstep(1.18,.38,length((v-.5)*vec2(1.15,1.05)));c*=mix(.66,1.,vg);
c=mix(c,vec3(.75,.06,.02)*(.3+l),red*(1.-vg)*(.75+.25*sin(t*9.)));
c=pow(max(c,0.),vec3(1./2.2));c+=(fract(sin(dot(gl_FragCoord.xy+t,vec2(12.9898,78.233)))*43758.5453)-.5)*.012;
gl_FragColor=vec4(c,1.);}`)
let scale=1,slow=0,frames=0,W=1,H=1
function blit(m,to){quad.material=m;renderer.setRenderTarget(to);renderer.render(flatScene,flatCam)}
function present(t,dt){
 // Drop resolution, never smoothness, when a phone cannot keep up.
 if(dt>0&&dt<.2){slow+=dt;if(++frames===50){const ms=slow*20;if(ms>21&&scale>.62){scale-=.1;resize()}else if(ms<14&&scale<1){scale+=.05;resize()}slow=frames=0}}
 renderer.setRenderTarget(full);renderer.render(scene,cam)
 if(ponds().some(p=>p.z>me.z-20&&p.z<me.z+170)){blit(copy,mirror);mirrorVP.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse)}
 pick.uniforms.px.value.set(1/W,1/H);blit(pick,ping)
 smear.uniforms.m.value=ping.texture;smear.uniforms.px.value.set(4/W,0);blit(smear,pong)
 smear.uniforms.m.value=pong.texture;smear.uniforms.px.value.set(0,4/H);blit(smear,ping)
 const u=grade.uniforms;u.speed.value=blur;u.red.value=redness;u.lens.value=splat;u.ev.value=look.exposure;u.t.value=t%60;u.wide.value=min(1.6,cam.aspect);blit(grade,null)
}
function resize(){
 cam.aspect=innerWidth/innerHeight
 const ratio=min(devicePixelRatio,2,Math.sqrt(1500000/(innerWidth*innerHeight)))*scale
 renderer.setSize(innerWidth*ratio,innerHeight*ratio,false);W=canvas.width;H=canvas.height
 full.setSize(W,H);mirror.setSize(max(1,W>>1),max(1,H>>1));ping.setSize(max(1,W>>2),max(1,H>>2));pong.setSize(max(1,W>>2),max(1,H>>2))
 cam.updateProjectionMatrix()
}
resize();addEventListener('resize',()=>{scale=1;resize()})
setTrack(0)
