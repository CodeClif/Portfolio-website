import * as T from './three.js'
import {road,angle,base,hill,ground,surface as footing,gearTop,DROOP,closed as walled,ponds,soak,depth,stage,track,finish,useTrack} from "./physics.mjs"
import {governor} from './pace.js'
import {icons,itemColours} from "./icons.js"
import {load,upgrade} from "./assets.js"
const $=s=>document.querySelector(s),canvas=$('canvas')
const {sin,cos,PI,abs,min,max,pow,exp}=Math, V=(...v)=>new T.Vector3(...v),clamp=T.MathUtils.clamp
// Headlamps: a bright middle inside a wide soft spill, no hard rim, dark just ahead of the bumper and fading with
// distance. The road takes a glancing beam and a car ahead takes it square on, so upright faces get a share of it.
{const C=T.ShaderChunk,a=C.lights_pars_begin,i=a.indexOf('void getSpotLightInfo'),j=a.indexOf('#endif',i)
C.lights_pars_begin=a.slice(0,i)+`void getSpotLightInfo(const in SpotLight spotLight,const in vec3 geometryPosition,out IncidentLight light){
 vec3 r=geometryPosition-spotLight.position,f=-spotLight.direction,up=(viewMatrix*vec4(0.,1.,0.,0.)).xyz,s=normalize(cross(f,up)),u=cross(s,f);
 light.direction=normalize(-r);light.color=vec3(0.);light.visible=false;
 float z=dot(r,f);if(z<1.||z>spotLight.distance)return;
 float x=dot(r,s)/z,y=dot(r,u)/z,lo=min(y,0.),hi=max(y,0.);
 float core=exp(-x*x*22.-lo*lo*120.-hi*hi*60.),wide=exp(-x*x*3.4-lo*lo*20.-hi*hi*22.)*.27,k=(core+wide)*smoothstep(1.5,11.,z)*(1.-smoothstep(.62,1.,z/spotLight.distance))/(1.+z*z*.0011);
 light.color=spotLight.color*k;light.visible=k>.0005;
}
`+a.slice(j)
C.lights_fragment_begin=C.lights_fragment_begin.replace('getSpotLightInfo( spotLight, geometryPosition, directLight );','getSpotLightInfo( spotLight, geometryPosition, directLight );directLight.color*=mix(.22,1.,smoothstep(.3,.9,dot(geometryNormal,(viewMatrix*vec4(0.,1.,0.,0.)).xyz)));')}
// Low and Least light the world the cheap way: plain diffuse light and one small highlight in place of full
// physically based shading, four shadow samples in place of about sixteen, and noise read from a picture.
{const C=T.ShaderChunk,swap=(k,a,b)=>{if(!C[k].includes(a))throw Error('three.js changed: '+k);C[k]=C[k].replace(a,b)}
swap('lights_physical_pars_fragment','	reflectedLight.directSpecular += irradiance * BRDF_GGX( directLight.direction, geometryViewDir, geometryNormal, material );',`	#ifdef LITE
	if(material.roughness<.75)reflectedLight.directSpecular+=irradiance*material.specularColor*pow(saturate(dot(geometryNormal,normalize(directLight.direction+geometryViewDir))),mix(90.,10.,material.roughness))*.9;
	#else
	reflectedLight.directSpecular += irradiance * BRDF_GGX( directLight.direction, geometryViewDir, geometryNormal, material );
	#endif`)
swap('lights_physical_pars_fragment','	vec3 singleScattering = vec3( 0.0 );\n	vec3 multiScattering','	#ifdef LITE\n	return;\n	#endif\n	vec3 singleScattering = vec3( 0.0 );\n	vec3 multiScattering')
swap('normal_fragment_maps','#elif defined( USE_NORMALMAP_TANGENTSPACE )','#elif defined( USE_NORMALMAP_TANGENTSPACE ) && !defined( LITE )')
swap('normal_fragment_begin','#if defined( USE_NORMALMAP_TANGENTSPACE )','#if defined( USE_NORMALMAP_TANGENTSPACE ) && !defined( LITE )')
swap('shadowmap_pars_fragment','		#if defined( SHADOWMAP_TYPE_PCF )',`		#if defined( LITE )
			vec2 q=shadowCoord.xy*shadowMapSize-.5,fq=fract(q),e=1./shadowMapSize,b=(floor(q)+.5)*e;
			shadow=mix(mix(texture2DCompare(shadowMap,b,shadowCoord.z),texture2DCompare(shadowMap,b+vec2(e.x,0.),shadowCoord.z),fq.x),mix(texture2DCompare(shadowMap,b+vec2(0.,e.y),shadowCoord.z),texture2DCompare(shadowMap,b+e,shadowCoord.z),fq.x),fq.y);
		#elif defined( SHADOWMAP_TYPE_PCF )`)}
// Graphics levels. px caps the pixels drawn, not the screen size; Ultra follows the display itself.
const levels={
 // Never offered by name: where Auto and Low go when even Low is too much.
 least:{lite:true,rock:.5,march:4,px:2.5e5,dpr:1,samples:0,shadow:0,every:1,far:110,bloom:false,grass:0,plants:.3,leaves:6,spray:.25,rear:false,mirror:false,aniso:1,pack:0},
 low:{lite:true,rock:.75,march:7,px:5.2e5,dpr:1.25,samples:0,shadow:1024,every:1,far:150,bloom:false,grass:.22,plants:.5,leaves:22,spray:.5,rear:false,mirror:false,aniso:1,pack:0},
 medium:{rock:1,march:11,px:9.5e5,dpr:2,samples:2,shadow:1024,every:1,far:200,bloom:true,grass:.55,plants:.8,leaves:50,spray:.8,rear:false,mirror:true,aniso:4,pack:1},
 high:{rock:1,march:15,px:1.7e6,dpr:2.5,samples:4,shadow:2048,every:1,far:240,bloom:true,grass:1,plants:1,leaves:90,spray:1,rear:true,mirror:true,deep:true,aniso:8,pack:1},
 ultra:{rock:1,march:28,px:3.4e7,dpr:3,samples:4,shadow:4096,every:1,far:330,bloom:true,grass:1.8,plants:1.35,leaves:150,spray:1.35,rear:true,mirror:true,deep:true,aniso:16,pack:2}
}
let Q=levels.medium,level='medium',auto=true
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
sun.shadow.mapSize.set(1024,1024);sun.shadow.bias=-.0006;sun.shadow.normalBias=.035
function tex(w,h,fn){
 const b=document.createElement('canvas');b.width=w;b.height=h
 fn(b.getContext('2d'),w,h)
 let m=new T.CanvasTexture(b);m.colorSpace=T.SRGBColorSpace;m.wrapS=m.wrapT=T.RepeatWrapping;m.anisotropy=4;return m
}
const basic=o=>new T.MeshBasicMaterial(o),lit=o=>new T.MeshStandardMaterial(o)
const soot=tex(128,128,(c,w)=>{let g=c.createRadialGradient(64,64,0,64,64,64);g.addColorStop(0,'#fff');g.addColorStop(.48,'#ffffffcf');g.addColorStop(1,'#ffffff00');c.fillStyle=g;c.fillRect(0,0,w,w)})
const softGlow=tex(64,64,c=>{const g=c.createRadialGradient(32,32,0,32,32,32);g.addColorStop(0,'#fff');g.addColorStop(.2,'#ffffff70');g.addColorStop(.5,'#ffffff1c');g.addColorStop(1,'#fff0');c.fillStyle=g;c.fillRect(0,0,64,64)})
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
#ifdef LITE
uniform sampler2D speckle;
float vn(vec2 p){return texture2D(speckle,p/64.).r;}
float fbm(vec2 p){return texture2D(speckle,p/64.).g;}
#else
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+1.),f.x),f.y);}
float fbm(vec2 p){return vn(p)*.55+vn(p*2.13+7.)*.28+vn(p*4.7+3.)*.17;}
#endif
`
// The same noise baked once into a small repeating picture: plain in red, three layers in green.
const speckle={value:(()=>{
 const N=256,P=64,d=new Uint8Array(N*N*4),h=(x,y)=>{x=(x%P+P)%P;y=(y%P+P)%P;let a=x*123.34%1,b=y*456.21%1;const k=a*(a+45.32)+b*(b+45.32);a+=k;b+=k;return a*b%1}
 const vn=(x,y)=>{const i=Math.floor(x),j=Math.floor(y);let f=x-i,g=y-j;f=f*f*(3-2*f);g=g*g*(3-2*g);return (h(i,j)*(1-f)+h(i+1,j)*f)*(1-g)+(h(i,j+1)*(1-f)+h(i+1,j+1)*f)*g}
 for(let y=0,k=0;y<N;y++)for(let x=0;x<N;x++,k+=4){const u=x/N*P,v=y/N*P;d[k]=vn(u,v)*255;d[k+1]=(vn(u,v)*.55+vn(u*2+7,v*2+7)*.28+vn(u*5+3,v*5+3)*.17)*255;d[k+3]=255}
 const m=new T.DataTexture(d,N,N);m.wrapS=m.wrapT=T.RepeatWrapping;m.magFilter=T.LinearFilter;m.minFilter=T.LinearMipmapLinearFilter;m.generateMipmaps=true;m.needsUpdate=true;return m
})()}
// Materials that change with the level.
const priced=new Set(),price=m=>{m.defines??={};if(Q.lite)m.defines.LITE='';else delete m.defines.LITE;priced.add(m);return m}
const land={value:new T.Color(1,1,1)},fine={value:1}
// Every rock, scanned or sculpted, shares the same sandstone strata in world space.
function stoneMaterial(map,normalMap,scale=1,o={}){
 const m=new T.MeshStandardMaterial({map,normalMap,roughness:.94,metalness:0,...o});m.normalScale.set(scale,scale)
 m.onBeforeCompile=s=>{
  s.uniforms.land=land;s.uniforms.fine=fine;s.uniforms.speckle=speckle
  s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 wp;varying vec3 wn;').replace('#include <project_vertex>',`#include <project_vertex>
  vec4 w4=vec4(transformed,1.);mat3 nm=mat3(modelMatrix);
  #ifdef USE_INSTANCING
  w4=instanceMatrix*w4;nm=nm*mat3(instanceMatrix);
  #endif
  wp=(modelMatrix*w4).xyz;wn=normalize(nm*objectNormal);`)
  s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 wp;varying vec3 wn;uniform vec3 land;uniform float fine;'+noiseGLSL).replace('#include <map_fragment>',`#include <map_fragment>
  float lum=dot(diffuseColor.rgb,vec3(.35,.5,.15));
  #ifdef LITE
  float warp=fbm(wp.xz*.055)*3.4+.25,y=wp.y+warp;
  float b1=vn(vec2(y*.42,3.)),b2=vn(vec2(y*1.6,9.)),b3=.5;
  #else
  float warp=fbm(wp.xz*.055)*3.4+fbm(wp.xz*.4)*.5,y=wp.y+warp;
  float b1=vn(vec2(y*.42,3.)),b2=vn(vec2(y*1.6,9.)),b3=vn(vec2(y*5.5,1.));
  #endif
  vec3 band=mix(vec3(.34,.135,.075),vec3(.62,.315,.18),smoothstep(.25,.75,b1));
  band=mix(band,vec3(.70,.47,.31),smoothstep(.62,.86,b2)*.55);
  band=mix(band,vec3(.20,.065,.035),smoothstep(.70,.9,1.-b2)*.5);
  band*=.82+.32*b3;
  diffuseColor.rgb=mix(diffuseColor.rgb*vec3(1.5,.92,.68),band*(.18+lum*4.3),.78);
  #ifndef LITE
  float stain=fbm(vec2((wp.x+wp.z)*.7,wp.y*.09));
  diffuseColor.rgb*=1.-.5*smoothstep(.48,.8,stain)*(1.-abs(wn.y));
  #endif
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.56,.35,.215),smoothstep(.6,.98,wn.y)*.5);
  // Whole districts of rock lean paler, redder or darker, so no two walls are the same stone.
  #ifdef LITE
  float zone=b1;
  #else
  float zone=vn(wp.xz*.011+4.);
  #endif
  diffuseColor.rgb*=mix(vec3(.80,.72,.70),vec3(1.16,1.10,1.02),smoothstep(.2,.8,zone));
  #ifndef LITE
  if(fine>.5){diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(1.12,.80,.66),smoothstep(.55,.85,vn(wp.xz*.017+21.))*.55);
  float joint=vn(vec2((wp.x*.8+wp.z*.6)*1.25+warp*.5,wp.y*.10+7.));
  diffuseColor.rgb*=1.-.42*smoothstep(.76,.93,joint)*(1.-abs(wn.y));}
  #endif
  diffuseColor.rgb*=land;`)
 }
 return price(m)
}
const cliffs={}
for(const k of ['cliffA','cliffB','boulderA','boulderB'])cliffs[k]=stoneMaterial(kit[k],kit[k+'N'],1.15)
cliffs.stone=cliffs.boulderB
const sandstone=stoneMaterial(kit.rock,kit.rockN,1.5,{side:T.DoubleSide})
// Road and verge: two scanned sands blended across the track, with worn wheel ruts.
const soaked={value:0}
const earth=price(new T.MeshStandardMaterial({map:kit.road,normalMap:kit.roadN,vertexColors:true,roughness:.96}))
earth.normalScale.set(.9,.9)
earth.onBeforeCompile=s=>{
 Object.assign(s.uniforms,{verge:{value:kit.verge},vergeN:{value:kit.vergeN},land,soaked,fine,speckle})
 s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nattribute float damp;varying float vDamp;').replace('#include <begin_vertex>','#include <begin_vertex>\nvDamp=damp;')
 s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nuniform sampler2D verge,vergeN;uniform vec3 land;uniform float soaked,fine;varying float vDamp;float edgeMix,rutMix,pool,relief,near_;'+noiseGLSL)
 .replace('#include <map_fragment>',`
  vec2 u=vMapUv;
  #ifdef LITE
  float big=fbm(u*.07),mid=vn(u*.62+11.);
  #else
  float big=fbm(u*.07),mid=fbm(u*.45+11.);
  #endif
  edgeMix=smoothstep(4.6,8.4,abs(u.x)+(mid-.5)*4.2);
  float wob=sin(u.y*.043)*1.1+sin(u.y*.017+2.)*1.3;
  rutMix=0.;for(int i=0;i<3;i++){float c=wob*(i==0?1.:-.7)+float(i-1)*3.1;for(int k=-1;k<2;k+=2){float q=(u.x-c-float(k)*1.16)/.30;
  #ifdef LITE
  rutMix=max(rutMix,exp(-q*q)*(.62+.28*sin(u.y*.13+float(i*3+k)*2.1)));
  #else
  rutMix=max(rutMix,exp(-q*q)*(.55+.45*vn(vec2(float(i*3+k),u.y*.11))));
  #endif
  }}
  rutMix*=1.-edgeMix;
  near_=smoothstep(46.,10.,length(vViewPosition));
  // Potholes, rain channels running off the crown, and stones thrown to the outside of the ruts.
  float pit=0.,gully=0.,stone=0.,sr=0.;
  #ifndef LITE
  if(fine>.5){
  pit=smoothstep(.70,.86,vn(u*vec2(.42,.23)+31.))*(1.-edgeMix)*(1.-rutMix);
  gully=smoothstep(.16,.02,abs(fbm(vec2(u.x*.5+u.y*.10,u.y*.16)+5.)-.5))*smoothstep(3.6,6.5,abs(u.x));
  vec2 sg=u*3.1,sc=floor(sg);sr=h21(sc+7.);vec2 so=fract(sg)-.5-(vec2(h21(sc),h21(sc+3.))-.5)*.5;
  stone=near_*step(.72-.30*edgeMix,sr)*smoothstep(.27,.10,length(so*vec2(1.,1.35))/(.35+sr*.75))*(1.-rutMix*.9)*smoothstep(1.2,4.4,abs(u.x)+(mid-.5)*3.);}
  #endif
  relief=-rutMix*.075-pit*.085-gully*.07+stone*.035+(mid-.5)*.05*edgeMix;
  #ifdef LITE
  vec3 r=texture2D(map,u/6.1).rgb,g=texture2D(verge,u/8.4).rgb;
  #else
  vec3 r=texture2D(map,u/4.6).rgb;r=mix(r,texture2D(map,u/13.7+.37).rgb,.4);
  vec3 g=texture2D(verge,u/6.3).rgb;g=mix(g,texture2D(verge,u/17.+.2).rgb,.35);
  #endif
  r*=vec3(1.42,1.12,.88);g*=vec3(1.42,.96,.72);
  float tread=.5+.5*sin(u.y*17.+u.x*9.);
  
  #ifdef LITE
  r*=1.-rutMix*(.36+.06*tread);
  #else
  r*=1.-rutMix*(.36+.12*tread*vn(u*vec2(3.,.8)));
  #endif
  r*=.80+.42*big;g*=.66+.6*big;
  vec3 col=mix(r,g,edgeMix);
  col=mix(col,col*vec3(.70,.55,.48),smoothstep(.55,.8,mid)*.4);
  pool=smoothstep(.25,1.,vDamp+(mid-.5)*.35);
  col*=1.-.30*pit-.26*gully;col=mix(col,col*mix(vec3(.72,.66,.62),vec3(1.5,1.4,1.32),fract(sr*7.3)),stone*.75);
  col=mix(col,col*vec3(.70,.63,.57),pool);col*=1.-.42*soaked;
  diffuseColor.rgb*=col*land;`)
 .replace('#include <normal_fragment_maps>',`
  #ifndef LITE
  vec3 nA=texture2D(normalMap,vMapUv/4.6).xyz*2.-1.,nB=texture2D(vergeN,vMapUv/6.3).xyz*2.-1.;
  vec3 mN=mix(nA*vec3(1.1,1.1,1.),nB*vec3(1.5,1.5,1.),edgeMix);mN.xy*=1.-pool*.45;mN.xy*=normalScale;
  normal=normalize(tbn*normalize(mN));
  #endif
  // Turn the relief into a slope, so low sun catches the lip of every rut and stone.
  {vec3 px=dFdx(vViewPosition),py=dFdy(vViewPosition);vec3 q1=cross(py,normal),q2=cross(normal,px);float dt_=dot(px,q1);vec3 gr=sign(dt_)*(dFdx(relief)*q1+dFdy(relief)*q2);normal=normalize(abs(dt_)*normal+gr*(.35+.65*near_));}`)
 .replace('#include <roughnessmap_fragment>','float roughnessFactor=mix(mix(roughness-rutMix*.12,.62,pool),.34,soaked*.8);')
}
// Painted, bare and rusted metal in one draw call. Paint, wear and baked shading travel per vertex.
const lamps={value:0},sandTint={value:new T.Color(.46,.30,.19)}
function carMaterial(){
 const m=new T.MeshStandardMaterial({roughness:1,metalness:1,envMapIntensity:1.75});m.userData.hurt={value:0};m.userData.grime={value:new T.Vector2()};m.userData.cut={value:new T.Vector2(9,9)};m.userData.cab={value:1};m.userData.coat={value:new T.Color(1,0,0)}
 m.onBeforeCompile=s=>{
  Object.assign(s.uniforms,{grunge:{value:kit.grunge},lamps,sandTint,hurt:m.userData.hurt,grime:m.userData.grime,cut:m.userData.cut,cab:m.userData.cab,coat:m.userData.coat})
  s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nattribute vec4 tone,par;varying vec4 vTone,vPar;varying vec3 op,on;').replace('#include <begin_vertex>','#include <begin_vertex>\nvTone=tone;vPar=par;op=position;on=normal;')
  s.fragmentShader=s.fragmentShader.replace('#include <common>',`#include <common>
  uniform sampler2D grunge;uniform float lamps,hurt,cab;uniform vec2 cut,grime;uniform vec3 sandTint,coat;varying vec4 vTone,vPar;varying vec3 op,on;float aoV,rustV,dustV;vec3 gr;`)
  .replace('#include <map_fragment>',`
  if(op.z>cut.x||op.y>cut.y)discard;
  vec3 w=pow(abs(normalize(on)),vec3(4.));w/=w.x+w.y+w.z;vec3 q=op*.46;
  gr=texture2D(grunge,q.zy).rgb*w.x+texture2D(grunge,q.xz).rgb*w.y+texture2D(grunge,q.xy).rgb*w.z;
  aoV=vTone.a;float wear=vPar.z*(cut.x<8.?.45:1.);
  vec3 paint=pow(vTone.rgb,vec3(2.2));
  if(cab<.5&&vTone.r>.3&&vTone.g<vTone.r*.38&&abs(vTone.g-vTone.b)<.14)paint=coat*(.35+vTone.r);
  float edge=clamp(length(fwidth(normalize(vNormal)))*1.6,0.,1.);
  rustV=smoothstep(.60,.80,gr.b*.40+(1.-aoV)*.42+gr.r*.20+edge*.16+hurt*.25)*wear*.88;
  float chip=smoothstep(.72,.80,gr.g)*wear*.55*(1.-rustV);
  paint*=.80+.36*gr.r*wear+.1*(1.-wear);
  paint=mix(paint,vec3(.42,.40,.37),chip);
  paint=mix(paint,mix(vec3(.10,.032,.014),vec3(.34,.12,.045),gr.g),rustV);
  dustV=cab*clamp(smoothstep(1.05,.30,op.y)*.72+smoothstep(.4,1.,on.y)*.26+gr.r*.18-.12,0.,.8)*(1.-vPar.w);
  // Fresh scratches cut to bare metal; a hard race leaves them there.
  float cutLine=smoothstep(.93,.985,1.-abs(fract(gr.r*3.1+op.y*2.3+op.z*.7)-.5)*2.)*smoothstep(.38,.62,gr.b)*hurt*(1.-rustV)*vPar.z;
  paint=mix(paint,vec3(.50,.47,.43),cutLine);
  // Dust settles on everything that faces up. Mud is thrown up from below and dries in clumps.
  dustV=clamp(dustV+cab*grime.x*(.16+.34*smoothstep(.2,1.,on.y)+.22*gr.g)*(1.-vPar.w),0.,.9);
  float mudV=cab*smoothstep(.50,.62,gr.g*.55+gr.r*.25+smoothstep(1.25,.15,op.y)*.42-(1.-grime.y)*.62)*grime.y*(1.-vPar.w*.8);
  paint=mix(paint,sandTint,dustV*.62);paint=mix(paint,vec3(.105,.052,.028),mudV*.92);dustV=max(dustV,mudV);
  paint*=1.-hurt*.38*(1.-cutLine);
  diffuseColor.rgb=paint;`)
  .replace('#include <lights_fragment_end>','#include <lights_fragment_end>\n#ifdef USE_ENVMAP\n{float fz=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),4.);reflectedLight.indirectSpecular+=getIBLRadiance(normalize(vViewPosition),normal,.06)*(.035+.5*fz)*vPar.z*(1.-rustV)*(1.-dustV*.8)*aoV;}\n#endif')
  .replace('#include <roughnessmap_fragment>','float roughnessFactor=clamp(mix(mix(vPar.y+gr.g*.16*vPar.z,.92,rustV),.95,dustV*.75),.05,1.);')
  .replace('#include <metalnessmap_fragment>','float metalnessFactor=vPar.x*(1.-rustV)*(1.-dustV*.7);\n#ifdef LITE\nmetalnessFactor*=.35;\n#endif')
  .replace('#include <emissivemap_fragment>','totalEmissiveRadiance+=pow(vTone.rgb,vec3(2.2))*(vPar.w>.9?3.2:vPar.w>.6?lamps:0.)*(1.-step(.52,hurt)*step(.12,op.x))*(1.-step(.80,hurt)*step(op.x,-.30));')
  .replace('#include <aomap_fragment>','float occ=mix(cab<.5?.55:.3,1.,aoV*aoV);if(cab<.5)reflectedLight.indirectDiffuse+=diffuseColor.rgb*.22;reflectedLight.indirectDiffuse*=occ;reflectedLight.indirectSpecular*=occ;reflectedLight.directDiffuse*=.55+.45*aoV;reflectedLight.directSpecular*=aoV;')
  .replace('#include <dithering_fragment>','#include <dithering_fragment>\ngl_FragColor.a=cab;')
 }
 return price(m)
}
const steel=lit({vertexColors:true,roughness:.62,metalness:.55}),bodyMat=steel,grit=steel

const lens=unitSphere,tailLamp=basic({color:0xff2438})
// Shade under a car: a soft pool below the floor and a dark, tight patch at each tyre. It lies on the
// ground, not on the car, so it opens up and fades as soon as a wheel leaves the dirt.
const blob=new T.ShaderMaterial({transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1,uniforms:{gap:{value:new T.Vector4()},lift:{value:0},dark:{value:.8}},
 vertexShader:'varying vec2 q;void main(){q=position.xy*vec2(4.4,6.2);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
 fragmentShader:`varying vec2 q;uniform vec4 gap;uniform float lift,dark;
 float tyre(vec2 c,float g){vec2 d=(q-c)/vec2(.27+g*.5,.42+g*.5);return exp(-dot(d,d)*1.15)*max(0.,1.-g*2.2);}
 void main(){vec2 b=abs(q)-vec2(.80,1.75);float soft=.55+lift*.8,body=smoothstep(soft,-.35,length(max(b,0.))+min(max(b.x,b.y),0.))*.72/(1.+lift*1.3);
  float t=max(max(tyre(vec2(-1.21,1.34),gap.x),tyre(vec2(-1.21,-1.34),gap.y)),max(tyre(vec2(1.21,1.34),gap.z),tyre(vec2(1.21,-1.34),gap.w)));
  gl_FragColor=vec4(.028,.013,.007,(1.-(1.-body)*(1.-t*.92))*dark);}`})
const headGlow=basic({map:soot,color:0xff2a14,transparent:true,opacity:.22,blending:T.AdditiveBlending,depthWrite:false})
const tailSpots=[[[.72,.93],[.5,.93]],[[.74,.93],[.6,.93],[.46,.93]],[[.8,1],[.62,1]],[[.78,.92],[.6,.92]],[[.7,.95]]]
const paints=[[163,18,28],[217,150,15],[15,127,119],[31,63,158],[122,62,34]].map(c=>new T.Color().setRGB(...c.map(v=>v/255),T.SRGBColorSpace))
function buggy(i){
 const root=group(),body=group(root),wheels=[],spots=[],skin=carMaterial()
 const contact=mesh(scene,panel,blob.clone(),0,.04,0,false);contact.scale.set(4.4,6.2,1);contact.receiveShadow=false;contact.renderOrder=1;contact.visible=false
 const shell=mesh(body,kit.models['car'+i],skin)
 for(const s of [-1,1])for(const f of [-1,1]){
  const w=group(root);w.position.set(s*1.21,.56,f*1.34);const t=mesh(w,kit.models[i?'wheelL':'wheel'],skin);if(s<0)t.rotation.y=PI;wheels.push(w)
 }
 for(const [x,y] of tailSpots[i])for(const s of [-1,1]){const g=mesh(body,panel,headGlow,s*x,y,2.36,false);g.scale.set(.34,.34,1);g.receiveShadow=false;spots.push(g)}
 return {spots,scar:0,model:i,slot:-1,root,body,wheels,contact,skin,shell,lean:0,dive:0,lv:0,dv:0,pv:0,pvx:0,turned:[0,0,0,0]}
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
 uniforms:{baked:{value:null},ready:{value:0},low:{value:new T.Color()},high:{value:new T.Color()},puffs:{value:new T.Color()},halo:{value:new T.Color()},stars:{value:0},sunAt:{value:V(-.55,.36,-1)}},
 vertexShader:'varying vec3 v;void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
 fragmentShader:`varying vec3 v;uniform vec3 low,high,puffs,halo;uniform float stars,ready;uniform vec3 sunAt;uniform sampler2D baked;
 float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
 float n(vec2 p){vec2 f=fract(p),i=floor(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);}
 // One star at a random place in some of the cells, never smaller than a pixel so it does not flicker.
 float field(vec2 p,float px,float share){vec2 i=mod(floor(p),251.),f=fract(p)-.5;float h=hash(i);if(h<share)return 0.;vec2 o=vec2(hash(i+7.),hash(i+19.))*.6-.3;float r=max(.045,px*.9),b=hash(i+31.);return smoothstep(r*1.5,r*.35,length(f-o))*(.12+b*b*b*1.7)*min(1.,.045/r+.3);}
 vec3 night(vec3 d,float a,float vapour){
  float up=clamp(d.y,0.,1.),lift=smoothstep(.03,.22,up);
  vec3 c=pow(mix(low,high,pow(smoothstep(-.02,.55,d.y),.62)),vec3(2.2))*1.12;
  c+=halo*(exp(-a*3.4)*.055+exp(-a*13.)*.22);
  vec2 g=vec2(atan(d.x,-d.z),asin(clamp(d.y,-1.,1.)));float px=length(fwidth(g))*.75;
  float band=dot(d,normalize(vec3(.66,-.52,-.30)))+.05,way=exp(-band*band*24.)*(.35+.65*n(g*5.+3.))*(.45+.75*n(g*13.)),rift=smoothstep(.42,.72,n(g*vec2(7.,9.)+20.))*exp(-band*band*160.);
  way*=1.-.75*rift;c+=way*vec3(.020,.024,.040)*lift;
  float veil=smoothstep(.46,.78,vapour)*smoothstep(.02,.16,up)*.8;
  float s=field(g*44.,px*44.,.90)*1.15+field(g*105.+9.,px*105.,.86-way*.45)*.5;
  c+=s*lift*(1.-veil)*smoothstep(.05,.13,a)*mix(vec3(.72,.84,1.15),vec3(1.12,1.,.80),hash(floor(g*44.)+3.))*1.25;
  c=mix(c,pow(puffs,vec3(2.2))*(.45+3.2*exp(-a*4.)),veil*.42);
  vec3 m=normalize(sunAt),e=normalize(cross(vec3(0.,1.,0.),m));vec2 q=vec2(dot(d,e),dot(d,cross(m,e)))/.031;float disc=smoothstep(1.,.95,length(q))*step(0.,dot(d,m));
  if(disc>0.)c=mix(c,vec3(1.75,1.70,1.52)*(1.-.42*smoothstep(.42,.72,n(q*1.7+4.)*.7+n(q*4.+1.)*.3))*(1.-.28*dot(q,q)),disc*(1.-veil*.6));
  return mix(c,pow(low,vec3(2.2))*.62,smoothstep(0.,-.12,d.y));
 }
 void main(){
 vec3 d=normalize(v);
 vec2 q=d.xz/max(.02,d.y)*.88;
 float vapour=ready>.5&&stars<.5?0.:.55*n(q)+.27*n(q*2.1)+.13*n(q*4.3)+.08*n(q*9.);
 vec3 col=mix(low,high,pow(smoothstep(-.02,.62,d.y),.72));
 float old=smoothstep(.45,.80,vapour)*(1.-stars*.55)*smoothstep(.015,.16,d.y)*.9*(1.-ready);
 col=mix(col,puffs,old);
 float a=length(d-normalize(sunAt));
 // Baked clouds: how much sky they cover, and how much sun gets through to the side we see.
 if(ready>0.&&stars<.5&&d.y>.004){
  float az=atan(d.x,-d.z)/3.14159265;az=az>.5?1.-az:az<-.5?-1.-az:az;
  vec4 k=texture2D(baked,vec2(az+.5,sqrt(asin(clamp(d.y,0.,1.))/1.5707963)));
  vec3 shade=mix(mix(low,high,.42)*.80,low*.92,smoothstep(.30,.0,d.y)),lit=puffs*1.03+halo*.25*exp(-a*1.6);
  vec3 c=mix(shade,lit,k.g)+halo*k.b*(.18+.9*exp(-a*2.2));
  c=mix(c,mix(low,puffs,.35),exp(-d.y*13.)*.75);
  col=mix(col,c,k.r*ready);
 }
 vec3 sp=normalize(d)*170.;vec2 cell=floor(sp.xy+floor(sp.z)*7.);float dotStar=smoothstep(.42,.1,length(fract(sp.xy+floor(sp.z)*7.)-.5));
 col+=dotStar*stars*step(.991,hash(cell+floor(d.z*9.)))*smoothstep(.12,.4,d.y)*hash(cell+3.);
 col+=halo*exp(-a*3.2)+stars*vec3(.95,.95,.86)*smoothstep(.045,.040,a);
 col=mix(col,low*.55,smoothstep(0.,-.12,d.y));col=pow(max(col,0.),vec3(2.2))*1.12;
 if(stars>.5)col=night(d,a,vapour);
 gl_FragColor=vec4(col,1.);}`
}))
// Drawn after the solid world, so the clouds are only worked out where sky really shows.
sky.renderOrder=6;scene.add(sky)
// Distant mesas in three layers of haze, drawn as eroded plateaus.
const skyline=tex(2048,256,(c,w,h)=>{
 const wave=(x,k,p)=>sin(x/w*2*PI*k+p)
 for(let j=0;j<4;j++){
  const p=random()*9,rock=[[232,196,160],[219,172,132],[205,150,110],[190,130,90]][j],tops=[]
  for(let x=0;x<=w+4;x+=2){
   const n=.5+.5*(wave(x,3+j*2,p)*.5+wave(x,7+j*3,p*2)*.33+wave(x,13+j,p*3)*.17),plate=n>.62?1:n>.55?(n-.55)/.07:n>.42?.34:n>.36?.34*(n-.36)/.06:0
   tops.push(h-20-j*3-plate*(128-j*27)-5*wave(x,41,p)*plate-2.5*wave(x,97,p)-n*13)
  }
  // Column by column: faces turned to the sun are bright, the far sides fall into shade, and scree
  // spreads out at the foot.
  for(let i=0;i<tops.length-1;i++){
   const x=i*2,y=tops[i],turn=clamp((tops[i+1]-tops[max(0,i-3)])*.05+wave(x,31+j*7,p)*.42+wave(x,19,p*2)*.3,-1,1),k=1+turn*.13
   const g=c.createLinearGradient(0,y,0,h);g.addColorStop(0,`rgb(${rock.map(v=>v*min(1.16,k*1.06)|0)})`);g.addColorStop(.42,`rgb(${rock.map(v=>v*k|0)})`);g.addColorStop(1,`rgb(${rock.map(v=>v*1.05|0)})`)
   c.fillStyle=g;c.fillRect(x,y,2.6,h-y)
  }
  c.globalCompositeOperation='source-atop'
  // Each range nearer the eye loses less to the dust in between.
  c.fillStyle=`rgba(247,218,186,${.34-j*.085})`;c.fillRect(0,0,w,h);c.globalCompositeOperation='source-over'
 }
 c.globalCompositeOperation='source-atop';const haze=c.createLinearGradient(0,70,0,h);haze.addColorStop(0,'#fff0dc22');haze.addColorStop(.72,'#f6d3b0b0');haze.addColorStop(1,'#f6d3b0ff');c.fillStyle=haze;c.fillRect(0,0,w,h)
 c.globalCompositeOperation='source-over'
})
skyline.wrapT=T.ClampToEdgeWrapping
// Clouds and far cliffs worked out in three dimensions, a few strips per frame behind the menu, then kept as
// two pictures. In a race they cost one lookup each. Low keeps the simpler ones above.
const bakeNoise=`uniform sampler2D speckle;
 float flat_(vec2 p){return textureLod(speckle,p/64.,0.).r;}
 float n3(vec3 p){float i=floor(p.z),f=p.z-i;f=f*f*(3.-2.*f);return mix(flat_(p.xy+i*vec2(17.,37.)),flat_(p.xy+(i+1.)*vec2(17.,37.)),f);}`
const bakes={
 clouds:{size:[2048,768],strips:48,uniforms:{sun:{value:V()},cover:{value:.535}},shader:`uniform vec3 sun;uniform float cover;${bakeNoise}
  const float FLOOR=1.35,ROOF=2.55;
  float body(vec3 p,bool fine_){
   float h=(p.y-FLOOR)/(ROOF-FLOOR);if(h<0.||h>1.)return 0.;
   float wide=n3(vec3(p.xz*.55+7.,3.))*.62+n3(vec3(p.xz*1.27+3.,11.))*.38;
   vec3 w=p+vec3(n3(p*2.3)-.5,n3(p*2.3+31.)-.5,n3(p*2.3+57.)-.5)*.45;float shape=n3(w*1.7+vec3(0.,0.,5.))*.52+n3(w*3.6+9.)*.29+n3(w*7.7)*.19;
   // Flat at the bottom, heaped at the top.
   wide-=.10*smoothstep(2.6,.4,length(p.xz));float d=smoothstep(cover,cover+.30,wide)*1.05-h*h*.72-(1.-smoothstep(0.,.10,h))*.45+(shape-.52)*1.75-.10;
   if(fine_&&d>-.25)d+=(n3(p*15.+shape*3.)-.5)*.34+(n3(p*31.)-.5)*.20+(n3(p*63.)-.5)*.10;
   return clamp(d*3.2,0.,1.);
  }
  void main(){
   float az=(v.x-.5)*3.14159265,el=v.y*v.y*1.5707963;vec3 d=vec3(sin(az)*cos(el),sin(el),-cos(az)*cos(el));
   if(d.y<.012){gl_FragColor=vec4(0.);return;}
   float t0=FLOOR/d.y,t1=ROOF/d.y,far=min(t1,60.);if(t0>58.){gl_FragColor=vec4(0.);return;}
   float n=60.,st=(far-t0)/n,T=1.,L=0.,E=0.,t=t0+st*.4*fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
   for(int i=0;i<60;i++){
    vec3 p=d*t;float k=body(p,true);
    if(k>.01){
     float s=0.,q=.07;for(int j=0;j<5;j++){s+=body(p+sun*q,false)*q;q*=1.7;}
     float light=exp(-s*3.4)*.80+exp(-s*.75)*.20,h=(p.y-FLOOR)/(ROOF-FLOOR);light*=.72+.28*h;light=mix(light,light*(1.-exp(-k*4.)),.35);
     float a=1.-exp(-k*min(st,.35)*9.);L+=T*a*light;E+=T*a*(1.-k)*light;T*=1.-a;if(T<.015)break;
    }
    t+=st;
   }
   float c=1.-T;gl_FragColor=vec4(c*smoothstep(58.,26.,t0),c>.001?clamp(L/c*1.25,0.,1.):0.,c>.001?E/c:0.,1.);
  }`},
 cliffs:{size:[4096,320],strips:64,uniforms:{sun:{value:V()}},shader:`uniform vec3 sun;${bakeNoise}
  float n2(vec2 p){return n3(vec3(p,1.));}
  float land_(vec2 p){
   float a=n2(p*.0105+3.)*.62+n2(p*.024+9.)*.38,wob=(n2(p*.07)-.5)*.105+(n2(p*.19)-.5)*.055+(n2(p*.47)-.5)*.014;a+=wob;
   float m=smoothstep(.585,.600,a)*17.+smoothstep(.625,.640,a)*15.+smoothstep(.668,.682,a)*16.;
   float foot=smoothstep(.44,.57,a);return m*(.72+.5*n2(p*.006+20.))+foot*foot*11.+n2(p*.05)*2.2+n2(p*.33)*.55;
  }
  void main(){
   float az=(v.x-.5)*3.14159265,y=mix(-14.,64.,v.y)/300.;vec3 d=normalize(vec3(sin(az),y,-cos(az)));
   float t=330.,hit=0.,last=t;vec3 p;
   for(int i=0;i<170;i++){p=vec3(0.,9.,0.)+d*t;float g=p.y-land_(p.xz+vec2(410.,130.));if(g<.02*t*.05){hit=1.;break;}last=t;t+=clamp(g*.42,.35+t*.0016,14.);if(t>2200.||(d.y>0.&&p.y>85.))break;}
   if(hit<.5){gl_FragColor=vec4(.922,.651,.434,smoothstep(.30,.17,v.y));return;}
   for(int i=0;i<6;i++){float m=(last+t)*.5;p=vec3(0.,9.,0.)+d*m;if(p.y<land_(p.xz+vec2(410.,130.)))t=m;else last=m;}
   p=vec3(0.,9.,0.)+d*t;vec2 q=p.xz+vec2(410.,130.);float e=.35+t*.0011;
   vec3 N=normalize(vec3(land_(q-vec2(e,0.))-land_(q+vec2(e,0.)),2.*e,land_(q-vec2(0.,e))-land_(q+vec2(0.,e))));
   float sh=1.;for(int i=1;i<14;i++){float s=float(i)*float(i)*.55+1.2;vec3 o=p+N*.8+sun*s;sh=min(sh,clamp((o.y-land_(o.xz+vec2(410.,130.)))/(s*.05)+.5,0.,1.));}
   float lay=n3(vec3(p.y*.33+n2(q*.03)*2.,2.,0.))*.6+n3(vec3(p.y*1.1+n2(q*.05)*2.,8.,0.))*.4,streak=n2(vec2(dot(q,vec2(.8,.6))*.55,p.y*.05));
   vec3 rock=mix(vec3(.46,.215,.115),vec3(.74,.45,.27),smoothstep(.30,.70,lay));rock=mix(rock,vec3(.66,.42,.25),smoothstep(.75,.95,N.y));rock*=1.-.28*smoothstep(.55,.85,streak)*(1.-N.y);
   float sunny=max(dot(N,sun),0.)*sh;vec3 c=rock*(vec3(1.62,1.30,.98)*sunny+vec3(.30,.36,.50)*(.55+.45*N.y)+vec3(.20,.10,.05)*(1.-N.y)*.6);
   float haze=1.-exp(-(t-120.)*.00125),low_=exp(-max(p.y,0.)*.07);vec3 dust=vec3(.922,.651,.434);
   c=mix(c,dust*mix(1.,.93,clamp(p.y/70.,0.,1.)),clamp(haze+low_*.55*(1.-haze),0.,1.));c=mix(c,dust,smoothstep(.20,.03,v.y));
   gl_FragColor=vec4(clamp(c,0.,1.),1.);
  }`}
}
let oven=null
function preheat(){
 if(Q===levels.least||oven)return
 oven=Object.entries(bakes).map(([name,b])=>{
  const rt=new T.WebGLRenderTarget(...b.size,{depthBuffer:false,generateMipmaps:name==='cliffs',minFilter:name==='cliffs'?T.LinearMipmapLinearFilter:T.LinearFilter,anisotropy:4})
  // The pictures cover the half circle ahead; behind the car they are mirrored.
  if(name==='cliffs'){rt.texture.colorSpace=T.SRGBColorSpace;rt.texture.wrapS=T.MirroredRepeatWrapping;rt.texture.repeat.x=-2;rt.texture.offset.x=1.5}
  return {name,rt,at:0,strips:b.strips,w:b.size[0],h:b.size[1],m:pass({...b.uniforms,speckle},b.shader)}
 })
 const s=V(...themes[0].at).normalize();oven[0].m.uniforms.sun.value.copy(s);oven[1].m.uniforms.sun.value.copy(s)
}
// One strip of whichever picture is unfinished. Returns true while there is more to do.
export function bake(all){
 if(!oven)return false
 const b=oven.find(b=>b.at<b.strips);if(!b)return false
 const auto0=renderer.autoClear;renderer.autoClear=false
 do{const x=Math.floor(b.w*b.at/b.strips),x1=Math.floor(b.w*(b.at+1)/b.strips);b.rt.scissorTest=true;b.rt.scissor.set(x,0,x1-x,b.h);b.rt.texture.generateMipmaps=b.name==='cliffs'&&b.at===b.strips-1;blit(b.m,b.rt);b.at++}while(all&&b.at<b.strips)
 renderer.autoClear=auto0;renderer.setRenderTarget(null)
 if(b.at===b.strips){b.rt.scissorTest=false;served();return all?bake(true):oven.some(b=>b.at<b.strips)}
 return true
}
function served(){
 const done=n=>Q!==levels.least&&oven?.find(b=>b.name===n&&b.at===b.strips)?.rt.texture
 const c=done('clouds'),m=done('cliffs')
 if(c)sky.material.uniforms.baked.value=c;sky.material.uniforms.ready.value=c?1:0
 const map=m||skyline;if(horizon.material.map!==map){horizon.material.map=map;horizon.material.needsUpdate=true}
}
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
 vec3 heaven(vec3 q){vec3 c=mix(low,high,pow(smoothstep(-.02,.62,q.y),.72));float k=fbm(q.xz/max(q.y,.08)*.9+3.);c=mix(c,puffs,smoothstep(.45,.75,k)*smoothstep(.02,.2,q.y)*.45);return pow(max(c,0.),vec3(2.2))*1.12;}
 vec2 wave(vec2 p){float e=.07;vec2 q=p*1.5+vec2(time*.24,time*.16),o=p*4.1-vec2(time*.33,time*.21);
  float a=vn(q)+.35*vn(o);return vec2(vn(q+vec2(e,0))+.35*vn(o+vec2(e*2.7,0))-a,vn(q+vec2(0,e))+.35*vn(o+vec2(0,e*2.7))-a)/e;}
 void main(){
  if(d<.002)discard;
  float away=length(cameraPosition-wp);vec2 n=wave(wp.xz)*.030*smoothstep(110.,14.,away);
  for(int i=0;i<10;i++){vec4 g=rings[i];if(g.z<0.)continue;vec2 t=wp.xz-g.xy;float l=length(t)+.001,f=l-g.z*4.2,s=cos(f*8.)*exp(-f*f*1.3)*exp(-g.z*1.7)*g.w;n+=t/l*s*.17;}
  vec3 V=normalize(cameraPosition-wp),N=normalize(vec3(n.x,1.,n.y)),R=reflect(-V,N);R.y=abs(R.y)+.004;
  vec3 far=wp+R*60.;vec4 c=vp*vec4(far,1.);vec2 u=c.xy/c.w*.5+.5;
  float on=step(0.,c.w)*smoothstep(0.,.07,u.x)*smoothstep(1.,.93,u.x)*smoothstep(1.,.90,u.y)*smoothstep(.02,.12,u.y);
  vec3 refl=mix(heaven(R),min(texture2D(prev,clamp(u,.002,.998)).rgb,vec3(3.)),on);
  
  float F=.13+.87*pow(1.-max(dot(N,V),0.),2.6);
  // Silty, sunlit water: the red bed shows at the edge and turns to a soft clay green further in.
  vec3 body=mix(mud*2.5,mud*vec3(1.25,1.75,1.95),smoothstep(0.,.20,d));
  vec3 col=mix(body,refl*.94,F);
  float shine=max(dot(R,normalize(sunAt)),0.);col+=glint*(pow(shine,900.)*14.+pow(shine,60.)*.12);
  float chop=clamp(length(n)*5.-.35,0.,1.);col=mix(col,puffs*.62,chop*.42);
  col+=glint*pow(max(vn(wp.xz*9.+n*40.+time*.7)*vn(wp.zx*7.-time*.5),0.),7.)*2.2*F;
  float dist=length(cameraPosition-wp),fogA=1.-exp(-thick*thick*dist*dist);col=mix(col,haze,fogA);
  float a=smoothstep(.002,.10,d)*mix(.55,.93,max(F,smoothstep(0.,.18,d)));
  gl_FragColor=vec4(col,a);
 }`})
let ringAt=0
const ripple=(x,z,force)=>rings[ringAt++%10].set(x,z,0,force)
// One atlas of scanned desert plants on crossed cards, swaying with the wind.
const breeze={value:0},brush=price(new T.MeshLambertMaterial({map:kit.plants,alphaTest:.42,side:T.DoubleSide,vertexColors:true}))
brush.onBeforeCompile=s=>{s.uniforms.breeze=breeze;s.fragmentShader=s.fragmentShader.replace('#include <normal_fragment_maps>','normal=normalize((viewMatrix*vec4(-.25,1.,.2,0.)).xyz);').replace('#include <map_fragment>','#include <map_fragment>\ndiffuseColor.rgb*=1.9;');s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nuniform float breeze;').replace('#include <begin_vertex>','#include <begin_vertex>\nfloat sway=fract(uv.y*2.);transformed.x+=sway*sway*.09*sin(breeze*2.3+position.x*.7+position.z*.5);')}
const treeCards=[0,1,2,3].map(k=>{const g=new T.PlaneGeometry(1,1),u=g.attributes.uv,n=g.attributes.normal;for(let i=0;i<4;i++){u.setXY(i,(k%2+.004+u.getX(i)*.992)/2,1-(Math.floor(k/2)+1-(.004+u.getY(i)*.992))/2);n.setXYZ(i,0,1,0)};return g})
const canopy=price(new T.MeshLambertMaterial({map:kit.trees,alphaTest:.45,side:T.DoubleSide,vertexColors:true}))
canopy.onBeforeCompile=s=>{s.uniforms.breeze=breeze;s.fragmentShader=s.fragmentShader.replace('#include <normal_fragment_maps>','normal=normalize((viewMatrix*vec4(-.35,1.,.35,0.)).xyz);').replace('#include <map_fragment>','#include <map_fragment>\ndiffuseColor.rgb*=1.55;');s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nuniform float breeze;').replace('#include <begin_vertex>','#include <begin_vertex>\nfloat sway=fract(uv.y*2.-.001);transformed.x+=sway*sway*.22*sin(breeze*1.15+position.x*.3+position.z*.2);transformed.z+=sway*.10*sin(breeze*1.7+position.x);')}
const canopyDepth=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking,map:kit.trees,alphaTest:.45,side:T.DoubleSide})
// Grass is real geometry: tufts of tapered blades that lean with the wind and part around the cars.
const tuft=(()=>{const p=[],n=[],h=[],ix=[];let sd=5;const rn=()=>(sd=(sd*16807)%2147483647)/2147483647
 for(let b=0;b<7;b++){
  const a=b/7*6.283+rn(),lean=.10+rn()*.26,ht=.55+rn()*.45,w=.013+rn()*.010,ox=cos(a)*.05*rn(),oz=sin(a)*.05*rn(),i=p.length/3
  for(const [t,ww] of [[0,1],[.5,.8]])for(const s of [-1,1]){p.push(ox+cos(a)*lean*t*t-sin(a)*w*ww*s,ht*t,oz+sin(a)*lean*t*t+cos(a)*w*ww*s);n.push(0,1,0);h.push(t)}
  p.push(ox+cos(a)*lean,ht,oz+sin(a)*lean);n.push(0,1,0);h.push(1);ix.push(i,i+1,i+2,i+1,i+3,i+2,i+2,i+3,i+4)
 }
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('normal',new T.Float32BufferAttribute(n,3));g.setAttribute('tip',new T.Float32BufferAttribute(h,1));g.setIndex(ix);return g})()
const pushers=Array.from({length:5},()=>new T.Vector3(0,1e6,0)),turf=price(new T.MeshLambertMaterial({side:T.DoubleSide}))
turf.onBeforeCompile=s=>{Object.assign(s.uniforms,{breeze,pushers:{value:pushers}})
 s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nattribute float tip;uniform float breeze;uniform vec3 pushers[5];varying float vTip;').replace('#include <project_vertex>',`
 vTip=tip;vec4 gw=modelMatrix*instanceMatrix*vec4(transformed,1.);float bend=tip*tip;
 float gustA=sin(breeze*1.5+gw.x*.22+gw.z*.17),gustB=sin(breeze*4.3+gw.x*1.7+gw.z*1.1);
 gw.x+=bend*(.13+.11*gustA+.035*gustB);gw.z+=bend*.06*gustA;
 for(int i=0;i<5;i++){vec2 d=gw.xz-pushers[i].xy;float l=length(d)+.01,f=pushers[i].z*exp(-l*l*.16)*bend;gw.xz+=d/l*f*.55;gw.y-=f*.22;}
 vec4 mvPosition=viewMatrix*gw;gl_Position=projectionMatrix*mvPosition;`)
 s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nvarying float vTip;').replace('#include <color_fragment>','#include <color_fragment>\ndiffuseColor.rgb*=mix(.34,1.25,vTip);').replace('#include <normal_fragment_begin>','vec3 normal=normalize((viewMatrix*vec4(-.25,1.,.25,0.)).xyz),nonPerturbedNormal=normal;')
}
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
 const sides=Math.round((far?26:44)*Q.rock),rows=Math.round((far?20:38)*Q.rock),k=random()*9,ph=random()*6,y0=base(z)-3.5,kind=(k*7.7)%1,slim=kind<.22?.62:1,taper=kind<.22?.30:kind>.72?.02:.12,skew=(ph/6-.5)*.5
 const joints=Array.from({length:5},()=>[random()*2*PI,.05+random()*.1,.05+random()*.09]),steps=[0,.16+random()*.07,.42+random()*.1,.7+random()*.09,1.01]
 const g=surface(sides,rows,(i,j)=>{
  const u=j/rows,a=2*PI*i/sides
  let t=0;while(u>=steps[t+1])t++
  const f=(u-steps[t])/(steps[t+1]-steps[t]),inset=[1.16,1,.88,.77][t]-.05*f+.045*pow(1-min(1,f*7),2)*(t?1:0)
  let crack=0;for(const [at,w,d] of joints){const q=Math.atan2(sin(a-at),cos(a-at))/w;crack+=d*exp(-q*q)*(t?1:.35)}
  const lump=.075*sin(a*3+ph)+.05*sin(a*7+k+t)+.032*sin(a*13+k*2+t*2)+.022*sin(a*5+u*19)+.02*sin(u*46+k)*(t?1:.3)
  const rad=r*slim*(inset*(1-taper*u*u)*(1+lump)-crack+(t===0?(.42+.35*(1-slim))*(1-f)*(1-f)*(1+.35*sin(a*2+k)):0))
  let x1=cos(a)*rad*(1+.18*sin(k)),z1=sin(a)*rad,y=y0+h*u+.35*sin(a*3+ph)*u+.16*sin(a*11+k)*u+h*skew*.16*cos(a+ph)*u*u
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
 const halo=mesh(p,panel,basic({map:softGlow,transparent:true,color:0xff7a22,opacity:.5,blending:T.AdditiveBlending,depthWrite:false,fog:false}),x,y+13,-z,false)
 halo.scale.set(13,13,1);flares.push({at:V(x,y+11.5,-z),z,p,halo})
}
const shared=new Set([panel,cube,lens,tuft,...Object.values(kit.models)])
function scrap(id){
 if(job?.id===id)job=null
 const {p}=chunks.get(id);chunks.delete(id);scene.remove(p)
 p.traverse(o=>{if(o.isInstancedMesh)o.dispose();if(o.geometry&&!shared.has(o.geometry))o.geometry.dispose()})
 const inside=o=>{while(o){if(o===p)return true;o=o.parent}return false}
 for(const [list,get] of [[windmills,o=>o],[beams,o=>o.beam],[flags,o=>o.obj],[flares,o=>o.halo]])
  for(let i=list.length;i--;)if(inside(get(list[i])))list.splice(i,1)
}
// Build ahead and scrap behind, at most one of each per frame while driving.
let job=null
function stream(z,all,dt=.016){
 const first=Math.floor((z-105)/64),end=Math.floor(min(z+Q.far+108,finish+250)/64)
 // Jumped somewhere with no ground yet, such as back to the menu after a race: build it now, not bit by bit.
 if(!all&&!chunks.has(Math.floor(min(z,finish+180)/64)))all=true
 if(all&&job){const id=job.id;job=null;if(chunks.has(id))scrap(id)}
 if(!job)for(let id=max(-1,first);id<=end;id++)if(!chunks.has(id)){job={id,run:section(id),seed:0};if(!all)break;while(!job.run.next().done);job=null}
 // While driving, spend about a quarter of a frame on it and carry on in the next one.
 if(job){const until=performance.now()+clamp(dt*250,3,40);if(job.seed)seed=job.seed;for(;;){if(job.run.next().done){job=null;break}if(performance.now()>until){job.seed=seed;break}}}
 for(const id of chunks.keys())if(id<first-1||id>end+2){scrap(id);if(!all)break}
}
// For Least: merge nearby corners of a scanned rock, which leaves about a fifth of its triangles.
const merged={}
function coarse(name,cells=13){
 const g=kit.models[name];if(merged[name]?.from===g.index)return merged[name].g
 g.computeBoundingBox();const b=g.boundingBox,s=b.getSize(V()),cell=Math.max(s.x,s.y,s.z)/cells,a=g.attributes.position,seen=new Map(),to=[],index=[]
 for(let i=0;i<a.count;i++){const k=Math.round((a.getX(i)-b.min.x)/cell)+','+Math.round((a.getY(i)-b.min.y)/cell)+','+Math.round((a.getZ(i)-b.min.z)/cell);if(!seen.has(k))seen.set(k,i);to.push(seen.get(k))}
 for(let i=0;i<g.index.count;i+=3){const x=to[g.index.getX(i)],y=to[g.index.getX(i+1)],z=to[g.index.getX(i+2)];if(x!==y&&y!==z&&x!==z)index.push(x,y,z)}
 const o=new T.BufferGeometry();for(const [n,q] of Object.entries(g.attributes))o.setAttribute(n,q);o.setIndex(index);shared.add(o);merged[name]={g:o,from:g.index};return o
}
function scatter(p,name,list,cast=true){
 if(!list.length)return
 const m=new T.InstancedMesh(Q.shadow?kit.models[name]:coarse(name),cliffs[name],list.length),q=new T.Quaternion(),e=new T.Euler(),M=new T.Matrix4()
 list.forEach(([x,y,z,sx,sy,sz,ry,rx=0],i)=>m.setMatrixAt(i,M.compose(V(x,y,z),q.setFromEuler(e.set(rx,ry,0,'YXZ')),V(sx,sy,sz))))
 m.castShadow=cast;m.receiveShadow=true;m.frustumCulled=false;p.add(m)
}
const verge=(x,z)=>ground(x,z)-.05
function* section(id){
 seed=(id+79)*921+(track.open?77:0)+(track.wind?313:0)
 let start=id*64,p=group(),b=batch(),bush=batch(),wood=batch(),set={cliffA:[],cliffB:[],boulderA:[],boulderB:[],stone:[]}
 chunks.set(id,{start,p})
 const wide=Q.shadow?64:40,floor=surface(wide,64,(i,j)=>{
  const z=start+64-j,q=i/wide*64-32,x=q*(abs(q)<=11?1:1+(abs(q)-11)*.105)
  const light=(1-.10*clamp((abs(x)-7)/3,0,1)+.03*sin(z*.63+x))*(walled(z)?1-.34*clamp((abs(x)-7.6)/2.6,0,1):1)
  return [road(z)+x,ground(x,z)-.036+(abs(x)>12?.25*sin(x*.31+z*.17)+.2*sin(z*.23-x*.4):0),-z,x,z,light]
 })
 {const at=floor.attributes.uv,d=new Float32Array(at.count);for(let i=0;i<d.length;i++)d[i]=clamp((soak(at.getX(i),at.getY(i))+.75)/.75,0,1);floor.setAttribute('damp',new T.BufferAttribute(d,1))}
 mesh(p,floor,earth,0,0,0,false);yield
 for(const q of ponds())if(q.z>=start&&q.z<start+64){
  const nx=26,nz=44,w=q.rx*1.35,l=q.rz*1.35,deep=new Float32Array((nx+1)*(nz+1))
  const g=surface(nx,nz,(i,j)=>{const x=q.x+(i/nx*2-1)*w,z=q.z+l-(j/nz)*2*l;deep[j*(nx+1)+i]=depth(x,z);return [road(z)+x,q.level,-z,x,z,1]})
  g.setAttribute('deep',new T.BufferAttribute(deep,1));const m=mesh(p,g,water,0,0,0,false);m.receiveShadow=false;m.renderOrder=1
 }
 for(let s of [-1,1]){
  for(let k=0;k<4;k++){
   yield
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
  yield
  for(let j=0;j<46*Q.plants;j++){
   const z=start+64*random(),d=9.6+random()**1.5*26,r=.05+random()**4*.42;if(d<11&&r>.16)continue
   set.stone.push([road(z)+s*d,verge(s*d,z)+.02,-z,r*1.2,r,r,random()*6.3,random()])
  }
  yield
  for(let j=0;j<(walled(start+32)?14:30)*Q.plants;j++){
   const z=start+64*random(),d=9.3+random()**1.4*28,t=random(),k=t<.40?3+Math.floor(random()*2):t<.68?5:t<.95?Math.floor(random()*3):6+Math.floor(random()*2)
   if(k>5&&(d<13||walled(z)))continue
   const size=k===5?.55+random()*.5:k>5?(k===6?5.2:2.9)*(.8+random()*.5):k>2?.9+random()*.9:1.5+random()*1.6,y=verge(s*d,z),x=road(z)+s*d,turn=random()*3,tone=[0xffffff,0xefe0c8,0xffe9c4][j%3]
   for(const a of [0,1.57])bush.add(cards[k],tone,x,y+size*.485,-z,size,size,1,new T.Quaternion().setFromAxisAngle(V(0,1,0),turn+a))
  }
  for(let z of [...track.jumps.flatMap(l=>[l-56,l-30,l-1]),...[62,43,22,11].map(d=>finish-d),finish+22,finish+53]){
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
 yield
  // Trees gather where there is water and thin out in the open.
 const wetHere=ponds().find(q=>q.z>start-20&&q.z<start+84)
 if(id>=0)for(let j=0;j<(track.wind?3:track.open?5:wetHere?13:8);j++){
  const z=start+64*random(),s=random()<.5?-1:1,d=(j<2&&wetHere?12.5:15)+random()**1.3*24,k=Math.floor(random()*4);if(walled(z-6)||walled(z+6)||walled(z))continue
  const size=(k<2?6.4:5.4)*(.85+random()*.65),turn=random()*3,x=road(z)+s*d,y=verge(s*d,z)-.12,tone=[0xffffff,0xfff0d2,0xf3e6c4][j%3]
  for(const a of [0,1.05,2.1])wood.add(treeCards[k],tone,x,y+size*.49,-z,size,size,1,new T.Quaternion().setFromAxisAngle(V(0,1,0),turn+a))
 }
 {
  const n=Math.round((track.wind?700:walled(start+32)?650:1500)*Q.grass),m=new T.InstancedMesh(tuft,turf,n),M=new T.Matrix4(),q=new T.Quaternion(),up=V(0,1,0),c=new T.Color();let k=0
  yield
  for(let tries=0;k<n&&tries<n*5;tries++){
   if(tries%250===249)yield
   const z=start+64*random(),s=random()<.5?-1:1,shut=walled(z),d=8.5+random()**1.7*(shut?2.6:17),x=s*d
   const patch=.5+.28*sin(x*.33+z*.21)+.26*sin(z*.47-x*.6)+.2*sin(x*1.3+z*.9),damp=clamp((soak(x,z)+2.6)/2.6,0,1)
   if(random()>patch*patch*1.5+damp*.8||soak(x,z)>-.05)continue
   const h=(.42+random()*.62)*(d<9.6?.62:1)*(1+damp*.35)
   m.setMatrixAt(k,M.compose(V(road(z)+x,verge(x,z)-.02,-z),q.setFromAxisAngle(up,random()*6.3),V(h*1.5,h,h*1.5)))
   c.setHSL(.105+damp*.07+random()*.022,.50+random()*.16,.40+random()*.15);m.setColorAt(k++,c)
  }
  m.count=k;m.castShadow=false;m.receiveShadow=true;m.frustumCulled=false;p.add(m);chunks.get(id).turf=m
 }
 for(const [name,list] of Object.entries(set)){yield;scatter(p,name,list,name!=='stone')}
 yield;b.build(p,grit);yield
 const plants=bush.build(p,brush,true);plants.customDepthMaterial=plantDepth
 yield
 const trees=wood.build(p,canopy,true);if(trees)trees.customDepthMaterial=canopyDepth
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
// Billowing noise for flame and smoke: red is density, green is light falling from above.
const puffMap=(()=>{
 const n=128,d=new Uint8Array(n*n*4),h=Array.from({length:1024},()=>random()),at=(x,y)=>h[((x&31)+(y&31)*32)],nz=(x,y)=>{const i=Math.floor(x),j=Math.floor(y);let f=x-i,g=y-j;f=f*f*(3-2*f);g=g*g*(3-2*g);return (at(i,j)*(1-f)+at(i+1,j)*f)*(1-g)+(at(i,j+1)*(1-f)+at(i+1,j+1)*f)*g}
 const den=(x,y)=>{let v=0,a=.5,k=5.2;for(let o=0;o<4;o++){v+=a*abs(nz(x*k+o*7.3,y*k+o*3.1)*2-1);a*=.52;k*=2.03}const l=Math.hypot(x-.5,y-.5)*2;return clamp((1-v*1.55)*1.25-l*l*1.12,0,1)}
 for(let j=0;j<n;j++)for(let i=0;i<n;i++){const x=i/n,y=j/n,v=den(x,y),k=(j*n+i)*4;d[k]=v*255;d[k+1]=clamp(.5+(v-den(x+.02,y+.045))*2.6+(y-.5)*.5,0,1)*255;d[k+3]=255}
 const t=new T.DataTexture(d,n,n);t.magFilter=T.LinearFilter;t.minFilter=T.LinearMipmapLinearFilter;t.generateMipmaps=true;t.needsUpdate=true;return t
})()
// Flames cool from white through orange to a dark red rim as the sprite is eaten away; smoke is lit from above.
function billows(m,flame){
 m.uniforms.cloud.value=puffMap
 m.vertexShader=m.vertexShader.replace('attribute vec4 at,tone;','attribute vec4 at,tone;attribute vec2 own;varying vec2 st2;').replace('at.w*3.','own.x*6.283+own.y*.9').replace('at.w*3.','own.x*6.283+own.y*.9').replace('st=uv;','st=uv;st2=own;')
 m.uniforms.nightfall=nightfall;m.fragmentShader='uniform sampler2D cloud;uniform float nightfall;varying vec2 st,st2;varying vec4 k;void main(){vec4 q=texture2D(cloud,st);float u=st2.y;'+(flame?
  'float e=q.r-u*.62+.10,a=smoothstep(.0,.26,e)*k.a;float hot=clamp(e*1.9+.25-u*.5,0.,1.);vec3 c=mix(vec3(.50,.045,.004),vec3(2.1,.52,.05),smoothstep(.1,.6,hot));c=mix(c,vec3(3.4,2.2,.85),smoothstep(.62,1.,hot));if(k.r<k.b*2.4)c=k.rgb*3.2;gl_FragColor=vec4(c*a,a*(k.r<k.b*2.4?.0:.62));}':
  'float a=smoothstep(-.14*u,.42+.26*u,q.r-u*.28)*k.a;gl_FragColor=vec4(k.rgb*nightfall*mix(.42,1.75,q.g),a);}')
 if(flame){m.blending=T.CustomBlending;m.blendSrc=T.OneFactor;m.blendDst=T.OneMinusSrcAlphaFactor;m.blendEquation=T.AddEquation}
}
let airX=0
// Light from the whole sky. The cheap levels use two flat colours, one from above and one off the ground.
function ambient(dim){
 const on=!Q.lite;if(!on)scene.environment=null;else if(!scene.environment&&skies[scenic])scene.environment=skies[scenic].texture
 scene.environmentIntensity=look.sky*(1-dim);air.intensity=on?look.air:look.air+look.fill*(1-dim);air.color.set(look.fog);if(!on)air.color.setRGB(...look.shade)
 flash.visible=on;beamLight.visible=on||!!look.beam
}
// Smoke and dust have no light of their own, so they darken with the track.
const nightfall={value:1}
function pool(n,blending,o={}){
 const {pull=0,near=[5.5,13],puffy=false,solid=false,map=cloud,stretch=0}=o,c3=stretch?new T.InstancedBufferAttribute(new Float32Array(n*3),3):null
 const g=new T.InstancedBufferGeometry().copy(panel),items=Array.from({length:n},()=>({age:9,life:1,p:V(),v:V(),c:new T.Color()}))
 const a=new T.InstancedBufferAttribute(new Float32Array(n*4),4),b=new T.InstancedBufferAttribute(new Float32Array(n*4),4)
 g.setAttribute('at',a);g.setAttribute('tone',b);if(c3)g.setAttribute('vel',c3)
 const own=puffy?new T.InstancedBufferAttribute(new Float32Array(n*2),2):null;if(own)g.setAttribute('own',own)
 const m=new T.Mesh(g,new T.ShaderMaterial({transparent:true,depthWrite:false,blending,uniforms:{cloud:{value:map},glow:{value:blending===T.AdditiveBlending?3.2:1}},
  vertexShader:`attribute vec4 at,tone;varying vec2 st;varying vec4 k;${stretch?'attribute vec3 vel;':''}void main(){vec4 p=viewMatrix*vec4(at.xyz,1.);float c=cos(at.w*3.),s=sin(at.w*3.);${stretch?`vec2 q=(viewMatrix*vec4(vel,0.)).xy;float l=length(q)+.001;q/=l;p.xy+=(q*position.y*(1.+l*${stretch.toFixed(2)})+vec2(q.y,-q.x)*position.x)*at.w;`:'p.xy+=mat2(c,-s,s,c)*position.xy*at.w;'}st=uv;k=tone;k.a*=smoothstep(${near[0].toFixed(1)},${near[1].toFixed(1)},-p.z);gl_Position=projectionMatrix*p;}`,
  fragmentShader:'uniform sampler2D cloud;uniform float glow;varying vec2 st;varying vec4 k;void main(){gl_FragColor=vec4(k.rgb*glow,k.a*texture2D(cloud,st).a*smoothstep(.5,.26,length(st-.5)));}'}))
 m.frustumCulled=false;m.renderOrder=3;scene.add(m);if(puffy)billows(m.material,blending===T.AdditiveBlending)
 let cursor=0
 return {
  emit(x,y,z,vx,vy,vz,size,grow,life,color,alpha=1){
   const o=items[cursor++%n];o.p.set(x,y,z);o.v.set(vx,vy,vz);Object.assign(o,{size,grow,life,alpha,age:0,seed:Math.random()});o.c.set(color)
  },
  step(dt){
   let i=0
   for(const o of items)if((o.age+=dt)<o.life){
    o.v.y-=pull*dt;if(puffy&&o.life>.8){o.v.x+=(airX-o.v.x)*dt*.9;o.v.z-=o.v.z*dt*1.3;o.v.y*=1-dt*.5}o.p.addScaledVector(o.v,dt);const u=o.age/o.life
    a.setXYZW(i,o.p.x,o.p.y,o.p.z,o.size+o.grow*o.age);if(c3)c3.setXYZ(i,o.v.x,o.v.y,o.v.z);if(own)own.setXY(i,o.seed,u);const keep=solid||puffy;b.setXYZW(i++,o.c.r,keep?o.c.g:o.c.g*(1-u*.72),keep?o.c.b:o.c.b*(1-u),o.alpha*(1-u)*min(1,u*9+.3))
   }
   g.instanceCount=i;a.needsUpdate=b.needsUpdate=true;if(c3)c3.needsUpdate=true;if(own)own.needsUpdate=true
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
const hot=pool(240,T.AdditiveBlending,{pull:15,near:[1.6,3.6],solid:true,map:bead,stretch:.55}),fire=pool(280,T.AdditiveBlending,{puffy:true,near:[3.5,10]}),soots=pool(190,T.NormalBlending,{puffy:true,near:[3,8.5]}),spray=pool(260,T.NormalBlending,{pull:12,near:[2.6,6],solid:true,map:beads,stretch:.10}),drip=pool(260,T.NormalBlending,{pull:14,near:[2.2,5],solid:true,map:bead,stretch:.32}),mist=pool(90,T.NormalBlending,{pull:1.2,near:[4,9],solid:true}),sprayTone=new T.Color(.86,.72,.58),rnd=(a=1)=>(Math.random()-.5)*2*a
const flash=new T.PointLight(0xff8a35,0,34,1.4);scene.add(flash)
const beamLight=new T.SpotLight(0xffecd2,0,120,.5,.75,.9);scene.add(beamLight,beamLight.target)
// Flying metal and clods: they arc, bounce and roll to a stop.
const chunks_=(()=>{
 const n=110,m=new T.InstancedMesh(cube,new T.MeshStandardMaterial({roughness:.7,metalness:.25}),n),items=Array.from({length:n},()=>({age:9,life:1,p:V(),v:V(),s:V(),r:new T.Euler(),w:V()})),o=new T.Object3D();let cursor=0
 m.frustumCulled=false;m.castShadow=false;m.setColorAt(0,new T.Color(1,1,1));m.count=0;scene.add(m)
 return {mesh:m,emit(x,y,z,vx,vy,vz,size,color,life=1.6){const c=items[cursor++%n];c.p.set(x,y,z);c.v.set(vx,vy,vz);c.s.set(size*(.3+Math.random()*.7),size*(.08+Math.random()*.22),size*(.4+Math.random()*.9));c.w.set(rnd(16),rnd(16),rnd(16));c.r.set(rnd(3),rnd(3),0);c.age=0;c.life=life;c.c=new T.Color(color)},
  step(dt){let k=0;for(const c of items)if((c.age+=dt)<c.life){
   c.v.y-=17*dt;c.p.addScaledVector(c.v,dt);c.r.x+=c.w.x*dt;c.r.y+=c.w.y*dt;c.r.z+=c.w.z*dt;const f=ground(clamp(c.p.x-road(-c.p.z),-13,13),-c.p.z)+.05
   if(c.p.y<f){c.p.y=f;c.v.y=abs(c.v.y)*.34;c.v.x*=.6;c.v.z*=.6;c.w.multiplyScalar(.55)}
   o.position.copy(c.p);o.rotation.copy(c.r);o.scale.copy(c.s).multiplyScalar(min(1,(c.life-c.age)*3));o.updateMatrix();m.setMatrixAt(k,o.matrix);m.setColorAt(k++,c.c)
  }m.count=k;m.instanceMatrix.needsUpdate=m.instanceColor.needsUpdate=true},
  clear(){items.forEach(c=>c.age=9);m.count=0}}
})()
// Wheels torn off in a wreck roll away on their own.
const loose=[]
function shedWheel(a,i){
 const r=racerOf(a),src=r.wheels[i],g=src.clone();src.getWorldPosition(g.position);g.rotation.set(0,0,0);scene.add(g);(r.lost??=[]).push(i)
 loose.push({g,v:V((i<2?-1:1)*(3+Math.random()*4),3+Math.random()*3,-a.v*(.85+Math.random()*.3)),roll:0,age:0})
}
function rollWheels(dt){
 for(let i=loose.length;i--;){const l=loose[i],p=l.g.position;l.age+=dt;l.v.y-=17*dt;p.addScaledVector(l.v,dt);const f=ground(clamp(p.x-road(-p.z),-13,13),-p.z)+.55
  if(p.y<f){p.y=f;l.v.y=l.v.y<-1.5?-l.v.y*.52:0;l.v.x*=exp(-dt*1.2)}l.roll+=l.v.z/.55*dt;l.v.z*=exp(-dt*.5);l.g.rotation.set(l.roll,Math.atan2(l.v.x,l.v.z||-1)*.5,l.v.x*.05,'YXZ')
  if(l.age>3.5||-p.z<me.z-12){scene.remove(l.g);loose.splice(i,1)}}
}
const clod=[0x7c3f22,0x5d2f1a,0x8f4f2d]
function explode(x,y,z,big,drift=0){
 const n=big?16:7,k=big?1:.55
 for(let i=0;i<n;i++)fire.emit(x+rnd(.9*k),y+.5+rnd(.4),z+rnd(.9*k),rnd(6.5*k),1.5+Math.random()*6*k,rnd(6.5*k)-drift,1.5*k,5.4*k,.32+Math.random()*.36,0xff7a24,1)
 for(let i=0;i<(big?14:4);i++)soots.emit(x+rnd(1.1*k),y+1+Math.random()*k,z+rnd(1.1*k),rnd(2.6*k),2.2+Math.random()*3.4*k,rnd(2.6*k)-drift*.5,1.7*k,2.9*k,1.1+Math.random()*1.3,i%3?0x3b302a:0x241c18,.72)
 for(let i=0;i<(big?12:4);i++){const a=Math.random()*6.283;soots.emit(x+cos(a),y+.2,z+sin(a),cos(a)*9*k,.8+Math.random(),sin(a)*9*k-drift*.6,1.1,3.6*k,.7+Math.random()*.4,0xa8714b,.5)}
 for(let i=0;i<(big?14:5);i++)chunks_.emit(x+rnd(.6),y+.3,z+rnd(.6),rnd(8*k),4+Math.random()*8*k,rnd(8*k)-drift*.7,.10+Math.random()*.16,clod[i%3],1.3)
 flash.position.set(x,y+2,z);flash.color.setHex(0xff8a35);flash.intensity=big?85:32;flash.distance=big?46:30
}
const sparks=(x,y,z,n)=>{for(let i=0;i<n;i++)hot.emit(x+rnd(.8),y+.5+Math.random()*.6,z+rnd(),rnd(8),1+Math.random()*6,rnd(8),.045,0,.3+Math.random()*.35,0xffb14a)}
// A curtain of water thrown sideways off each wheel, with loose drops above it.
const embers=(x,y,z,n,drift)=>{for(let i=0;i<n;i++)hot.emit(x+rnd(.5),y+Math.random()*.4,z+rnd(.8),rnd(7),1+Math.random()*4.5,rnd(5)-drift*.6,.045,0,.25+Math.random()*.4,0xffa23c)}
function drench(x,y,z,side,v,n){
 const f=clamp(v/34,.25,1.25);n=max(1,Math.round(n*Q.spray))
 for(let i=0;i<n;i++){
  const m=Math.random(),out=side*(2.2+m*5.4)*f+rnd(.8),up=(2.4+Math.random()**.8*5.6)*f
  spray.emit(x+rnd(.25),y+.08,z+rnd(.5),out,up,-v*(.40+Math.random()*.36),.62+Math.random()*.5,2.9*f,.44+Math.random()*.42,sprayTone,.82)
  if(i%2===0)mist.emit(x+out*.12,y+.5,z,out*.42,up*.42,-v*.55,1.1,3.4*f,.8+Math.random()*.6,sprayTone,.17)
  drip.emit(x+rnd(.3),y+.12,z+rnd(.6),out*1.25,up*1.35,-v*(.35+Math.random()*.45),.035+Math.random()**2*.075,0,.5+Math.random()*.45,sprayTone,.9)
 }
}
// Fallen leaves: they rest on the road, then lift and tumble when a car goes by.
const LEAVES=150,leafAt=new T.InstancedBufferAttribute(new Float32Array(LEAVES*4),4),leafTone=new T.InstancedBufferAttribute(new Float32Array(LEAVES*4),4)
const leaves=Array.from({length:LEAVES},(_,i)=>({p:V(0,0,1e6),v:V(),spin:0,rate:0,seed:Math.random()*9}))
const leafMesh=(()=>{
 const g=new T.InstancedBufferGeometry().copy(panel);g.setAttribute('at',leafAt);g.setAttribute('tone',leafTone);g.instanceCount=0
 const map=tex(64,64,c=>{c.translate(32,32);c.fillStyle='#fff';c.beginPath();c.moveTo(0,-29);c.bezierCurveTo(21,-14,17,14,0,25);c.bezierCurveTo(-17,14,-21,-14,0,-29);c.fill();c.strokeStyle='#0006';c.lineWidth=2;c.beginPath();c.moveTo(0,-24);c.lineTo(0,31);for(let y=-14;y<16;y+=8){c.moveTo(0,y+6);c.lineTo(10,y-2);c.moveTo(0,y+6);c.lineTo(-10,y-2)}c.stroke()})
 const m=new T.Mesh(g,new T.ShaderMaterial({side:T.DoubleSide,uniforms:{map:{value:map},lit:{value:new T.Color()},haze:{value:new T.Color()},thick:{value:0}},
  vertexShader:'attribute vec4 at,tone;varying vec2 st;varying vec4 k;varying float far,face;mat3 rx(float a){float c=cos(a),s=sin(a);return mat3(1,0,0,0,c,s,0,-s,c);}mat3 ry(float a){float c=cos(a),s=sin(a);return mat3(c,0,-s,0,1,0,s,0,c);}void main(){mat3 m=ry(at.w*.7+tone.w)*rx(1.5708+tone.w*.12+at.w);vec3 n=m*vec3(0.,0.,1.);face=.55+.45*abs(n.y);vec4 p=viewMatrix*vec4(at.xyz+m*(position*.17),1.);far=-p.z;st=uv;k=tone;gl_Position=projectionMatrix*p;}',
  fragmentShader:'uniform sampler2D map;uniform vec3 lit,haze;uniform float thick;varying vec2 st;varying vec4 k;varying float far,face;void main(){vec4 t=texture2D(map,st);if(t.a<.5)discard;vec3 c=k.rgb*t.rgb*lit*face;gl_FragColor=vec4(mix(c,haze,1.-exp(-thick*thick*far*far)),1.);}'}))
 m.frustumCulled=false;scene.add(m);return m
})()
const leafHues=[0xb8792c,0x9c5a22,0xc79a3c,0x7d7a2e,0x8a4a20].map(c=>new T.Color(c))
function blow(dt){
 const n=min(LEAVES,Math.round(Q.leaves*(track.wind?.8:1)));leafMesh.geometry.instanceCount=n
 for(let i=0;i<n;i++){
  const l=leaves[i],lz=-l.p.z
  if(lz<me.z-7||lz>me.z+95){const z=me.z+(lz>me.z+95?Math.random()*70:45+Math.random()*48),x=rnd(12);l.p.set(road(z)+x,ground(x,z)+(Math.random()<.4?.6+Math.random()*3.5:.03),-z);l.v.set(0,0,0);l.rate=0;const h=leafHues[i%5];leafTone.setXYZW(i,h.r,h.g,h.b,l.seed);leafTone.needsUpdate=true;continue}
  const x=l.p.x-road(lz),floor=ground(clamp(x,-14,14),lz)+.03,up=l.p.y-floor
  for(const a of cars){const dz=lz-a.z,dx=x-a.x;if(a.v>8&&dz<1.5&&dz>-5.5&&abs(dx)<2.6&&l.p.y-a.y<2.6){const f=(1-abs(dx)/2.6)*a.v*dt;l.v.x+=(dx<0?-1:1)*f*1.5+rnd(1.2)*f;l.v.y+=f*(1.1+Math.random()*1.5);l.v.z-=f*1.5;l.rate=6+Math.random()*8}}
  const wind=(track.wind?-5.5:-1.1)*(.6+.4*sin(breeze.value*1.3+l.seed))
  if(up>.02){l.v.x+=(wind+sin(breeze.value*3+l.seed)*1.3-l.v.x)*dt*1.4;l.v.z+=(-.2-l.v.z)*dt*1.4;l.v.y+=(-1.05+.7*sin(breeze.value*4+l.seed*3)-l.v.y)*dt*2.2;l.rate+=(3.2-l.rate)*dt}
  else{l.v.multiplyScalar(exp(-dt*6));l.rate*=exp(-dt*7);if(track.wind)l.v.x+=wind*dt*2}
  l.p.addScaledVector(l.v,dt);if(l.p.y<floor){l.p.y=floor;l.v.y=max(0,l.v.y)}
  l.spin+=l.rate*dt;const flat=up<.05?Math.round(l.spin/PI)*PI:l.spin;leafAt.setXYZW(i,l.p.x,l.p.y,l.p.z,flat)
 }
 leafAt.needsUpdate=true
}
// Water on the glass. Drops land, cling, then slide away from the direction of travel,
// shedding smaller beads. They are drawn as normals and the final pass bends the picture through them.
const DROPS=150,wetAt=new T.InstancedBufferAttribute(new Float32Array(DROPS*4),4),wetInfo=new T.InstancedBufferAttribute(new Float32Array(DROPS*4),4),drops=[]
const glass=new T.WebGLRenderTarget(4,4,{depthBuffer:false}),glassScene=new T.Scene(),glassMesh=(()=>{
 const g=new T.InstancedBufferGeometry().copy(panel);g.setAttribute('at',wetAt);g.setAttribute('info',wetInfo);g.instanceCount=0
 const m=new T.Mesh(g,new T.ShaderMaterial({transparent:true,depthTest:false,depthWrite:false,uniforms:{wide:{value:1}},
  vertexShader:'attribute vec4 at,info;uniform float wide;varying vec2 st;varying vec4 k;void main(){vec2 q=position.xy*2.;float s=sin(info.x),c=cos(info.x);st=q;k=info;vec2 o=vec2(q.x,q.y*at.w);o=mat2(c,s,-s,c)*o*at.z;gl_Position=vec4((at.x+o.x)/max(wide,1.),(at.y+o.y)*min(wide,1.),0.,1.);}',
  fragmentShader:'varying vec2 st;varying vec4 k;void main(){vec2 q=st;q.x*=1.+.35*smoothstep(0.,1.,-q.y)*k.w;q+=.055*vec2(sin(q.y*3.+k.y*40.),cos(q.x*2.6+k.y*23.));float l=length(q);if(l>1.)discard;float a=smoothstep(1.,.74,l)*k.z;gl_FragColor=vec4(normalize(vec3(q,.0001+sqrt(1.-l*l))).xy*.5+.5,fract(k.y*7.),a);}'}))
 m.frustumCulled=false;glassScene.add(m);return m})()
let film=0,wipe=0
function wetDrop(x,y,rad,vx=0,vy=0,life=2+Math.random()*3){if(drops.length>=DROPS)drops.shift();drops.push({x,y,r:rad,vx,vy,life,age:0,hold:.35+Math.random(),shed:0,seed:Math.random()})}
function douse(f){
 const w=max(cam.aspect,1),h=max(1/cam.aspect,1);film=max(film,min(1,f))
 for(let i=0;i<44*f*(.6+.4*Q.spray);i++){const x=rnd(w),y=rnd(h)*.95-h*.1;wetDrop(x,y,.009+Math.random()**2.8*.066,x*(.5+Math.random())*1.4,(y+.45)*(.4+Math.random())*1.5,1.4+Math.random()*3.6)}
}
function runDrops(dt){
 film=max(0,film-dt*1.65)
 const w=max(cam.aspect,1),h=max(1/cam.aspect,1),blow=clamp((me?.v||0)/52,0,1.3)
 for(let i=drops.length;i--;){
  const d=drops[i];d.age+=dt
  if(d.age>d.life||abs(d.x)>w+.2||abs(d.y)>h+.2||d.r<.004){drops.splice(i,1);continue}
  // Air pushes outward and up from the point ahead, gravity pulls down, and small drops cling.
  const pull=d.r/.03,ax=d.x*1.5*blow*blow,ay=(d.y+.25)*1.5*blow*blow-.34
  const go=pull*Math.hypot(ax,ay)>d.hold*.42,k=go?1:.0
  d.vx+=(ax*pull*k-d.vx*(go?1.5:9))*dt;d.vy+=(ay*pull*k-d.vy*(go?1.5:9))*dt
  d.x+=(d.vx+(go?rnd(.05):0))*dt;d.y+=d.vy*dt
  const v=Math.hypot(d.vx,d.vy);d.shed+=v*dt
  if(d.shed>.05+d.r&&d.r>.012){d.shed=0;d.r*=.975;if(drops.length<DROPS-10)wetDrop(d.x-d.vx*.03+rnd(.006),d.y-d.vy*.03,d.r*(.16+Math.random()*.22),0,0,.7+Math.random()*1.3)}
 }
 let i=0
 for(const d of drops){const v=Math.hypot(d.vx,d.vy);wetAt.setXYZW(i,d.x,d.y,d.r*(1-.25*min(1,v)),1+min(.55,v*.6));wetInfo.setXYZW(i++,v>.05?Math.atan2(d.vx,-d.vy)+PI:0,d.seed,min(1,(d.life-d.age)*2.2)*min(1,d.age*14),min(1,v*3))}
 glassMesh.geometry.instanceCount=i;wetAt.needsUpdate=wetInfo.needsUpdate=true;glassMesh.material.uniforms.wide.value=cam.aspect
}
// Road props, laid out by the same seeded list the physics uses.
let props=group(),boxes=[],hazards=[],mines=[],shake=0
const mark=k=>tex(128,128,c=>{
 const g=c.createRadialGradient(64,64,30,64,64,64);g.addColorStop(0,'#120b08e6');g.addColorStop(.84,'#120b08d0');g.addColorStop(.87,itemColours[k]);g.addColorStop(.96,itemColours[k]);g.addColorStop(1,itemColours[k]+'00')
 c.fillStyle=g;c.fillRect(0,0,128,128);c.translate(30,30);c.scale(68/24,68/24);c.fillStyle=itemColours[k];c.fill(new Path2D(icons[k]),'evenodd')
})
const shaft=tex(32,128,c=>{const g=c.createLinearGradient(0,0,0,128);g.addColorStop(0,'#fff0');g.addColorStop(1,'#fff');c.fillStyle=g;c.fillRect(0,0,32,128);c.globalCompositeOperation='destination-in';const h=c.createLinearGradient(0,0,32,0);h.addColorStop(0,'#0000');h.addColorStop(.5,'#000');h.addColorStop(1,'#0000');c.fillStyle=h;c.fillRect(0,0,32,128)})
const badges=[1,2,3,4,5,6,7,8,9].reduce((o,k)=>(o[k]=new T.SpriteMaterial({map:mark(k),color:new T.Color(1.6,1.6,1.6),fog:false}),o),[])
const shaftTint=c=>c==='#ffffff'?'#ffb347':c
const shafts=itemColours.map(shaftTint).map(c=>c&&basic({map:shaft,color:new T.Color(c).multiplyScalar(1.7),transparent:true,opacity:.5,blending:T.AdditiveBlending,depthWrite:false,side:T.DoubleSide}))
const halos=itemColours.map(shaftTint).map(c=>c&&basic({map:soot,color:new T.Color(c).multiplyScalar(1.4),transparent:true,opacity:.5,blending:T.AdditiveBlending,depthWrite:false}))
const drum=lit({map:kit.barrel,roughness:.55,metalness:.35})
const oily=lit({color:0x07070b,roughness:.06,metalness:.85,transparent:true,alphaMap:tex(128,128,c=>{c.fillStyle='#000';c.fillRect(0,0,128,128);c.fillStyle='#fff';c.filter='blur(3px)';for(let i=0;i<15;i++){c.beginPath();c.ellipse(64+rnd(26),64+rnd(26),12+Math.random()*18,9+Math.random()*15,0,0,7);c.fill()}}),polygonOffset:true,polygonOffsetFactor:-2,depthWrite:false})
const padGlow=new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,polygonOffset:true,polygonOffsetFactor:-3,uniforms:{t:{value:0}},vertexShader:'varying vec2 q;void main(){q=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
 fragmentShader:'varying vec2 q;uniform float t;void main(){float y=(1.-q.y)*3.-abs(q.x-.5)*1.1,f=fract(y+t*2.4),a=smoothstep(.0,.08,f)*smoothstep(.52,.44,f);float e=smoothstep(0.,.1,q.x)*smoothstep(1.,.9,q.x)*smoothstep(0.,.08,q.y)*smoothstep(1.,.92,q.y);gl_FragColor=vec4(vec3(2.6,1.25,.22)*(a*.95+.10)*e,1.);}'})
const blueFlame=new T.Color(.7,1.9,4.8),jetTime={value:0}
// A tornado, marched through as real volume. Three-dimensional noise turns with the funnel, dust
// shades itself against the sun, a skirt of torn-up earth boils round its foot and the top is lost in cloud.
const grain=(()=>{const n=256,b=new Uint8Array(n*n).map(()=>random()*256),d=new Uint8Array(n*n*4);for(let y=0;y<n;y++)for(let x=0;x<n;x++){const k=(y*n+x)*4;d[k+1]=b[y*n+x];d[k]=b[((y+239)%n)*n+(x+37)%n];d[k+3]=255}const t=new T.DataTexture(d,n,n);t.wrapS=t.wrapT=T.RepeatWrapping;t.magFilter=t.minFilter=T.LinearFilter;t.needsUpdate=true;return t})()
const spinGLSL=`uniform sampler2D grain;float n3(vec3 x){vec3 p=floor(x),f=fract(x);f=f*f*(3.-2.*f);vec2 r=texture2D(grain,(p.xy+vec2(37.,239.)*p.z+f.xy+.5)/256.).rg;return mix(r.g,r.r,f.z);}
 const float TH=66.;float girth(float h){return 4.1+2.2*h+15.*pow(h,3.2)+11.*exp(-h*13.);}
 vec2 lean(float h,float t){return vec2(sin(h*3.4-t*1.25)*3.4+sin(h*8.-t*2.2)*.7,cos(h*2.9-t*.95)*2.7)*h*(1.2-.3*h);}`
const storm={t:{value:0},age:{value:0},grow:{value:0},steps:{value:16},grain:{value:grain},sunAt:{value:V(0,1,0)},lit:{value:new T.Color()},shade:{value:new T.Color()},haze:{value:new T.Color()},thick:{value:.006},eye:{value:V()},vp:{value:new T.Matrix4()}}
const funnel=new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneMinusSrcAlphaFactor,uniforms:storm,
 vertexShader:'varying vec3 at;void main(){at=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
 fragmentShader:`varying vec3 at;uniform float t,age,grow,thick;uniform int steps;uniform vec3 sunAt,lit,shade,haze,eye;uniform mat4 vp;${spinGLSL}
 void main(){
  vec3 rd=normalize(at-eye);float a=max(dot(rd.xz,rd.xz),1e-4),tc=dot(-eye.xz,rd.xz)/a;
  for(int i=0;i<2;i++){float h=clamp((eye.y+rd.y*tc)/TH,0.,1.);tc=dot(lean(h,t)-eye.xz,rd.xz)/a;}
  float hc=clamp((eye.y+rd.y*tc)/TH,0.,1.),R=girth(hc)*1.42;vec2 m=eye.xz+rd.xz*tc-lean(hc,t);float miss=dot(m,m);
  if(miss>R*R)discard;
  float half_=sqrt((R*R-miss)/a),t0=max(tc-half_,.4),t1=tc+half_;if(t1<t0)discard;
  float ds=(t1-t0)/float(steps),jit=fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453),d=t0+ds*jit,T_=1.,front=t1;vec3 sum=vec3(0.);
  vec2 sx=normalize(sunAt.xz);
  for(int i=0;i<40;i++){if(i>=steps||T_<.03)break;
   vec3 p=eye+rd*d;float h=p.y/TH;
   if(h>-.01&&h<1.){h=max(h,0.);vec2 q=p.xz-lean(h,t);float g=girth(h),r=length(q),x=r/g;
    if(x<1.42){
     // Air climbs and turns faster near the core, which draws the noise out into rising streaks.
     float w=age*(3.1-1.5*h)+h*7.;vec2 k=mat2(cos(w),-sin(w),sin(w),cos(w))*q;float fine=mix(.50,.17,smoothstep(0.,1.,h));
     vec3 np=vec3(k.x*fine,p.y*.20-age*2.1,k.y*fine);
     float n=n3(np)*.58+n3(np*2.6+9.)*.30+n3(np*vec3(6.1,4.,6.1)+4.)*.15;
     float body=1.10-x-(1.-n)*1.02+.30*(1.-smoothstep(0.,.75,x)),low=exp(-h*13.);
     float den=clamp(body*3.4,0.,1.)*(1.-.45*low)*smoothstep(1.,.80,h)*smoothstep((1.-grow)*1.05-.12,(1.-grow)*1.05,h+.02*n);
     if(den>.004){
      vec2 ks=mat2(cos(w),-sin(w),sin(w),cos(w))*(q+sx*g*.34);float n2=n3(vec3(ks.x*fine,np.y+.35,ks.y*fine))*.62+.19;
      float sun=clamp(.50+.62*dot(q/max(g,.1),sx),0.,1.)*clamp(.55+(n-n2)*2.6,.12,1.5);
      vec3 c=mix(shade*mix(1.25,.72,h),lit*mix(1.12,.62,h),sun);c=mix(c,vec3(dot(c,vec3(.4,.4,.2)))*vec3(1.,.97,.96),smoothstep(.25,.95,h)*.65);
      float al=1.-exp(-den*ds*2.7/(g*.55));sum+=T_*al*c;if(T_>.6)front=d;T_*=1.-al;}
    }}
   d+=ds;}
  float o=1.-T_;if(o<.004)discard;
  float f=1.-exp(-thick*thick*front*front*.55);sum=mix(sum,haze*o,f);
  vec4 cp=vp*vec4(eye+rd*front,1.);gl_FragDepth=clamp(cp.z/cp.w*.5+.5,0.,1.);
  gl_FragColor=vec4(sum,o);}`})
const hull=new T.CylinderGeometry(35,24,66,20,1);hull.translate(0,33,0)
const lidMat=new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,uniforms:storm,vertexShader:'varying vec2 q;void main(){q=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
 fragmentShader:`varying vec2 q;uniform float t,age,grow;uniform vec3 lit,shade;${spinGLSL} void main(){float l=length(q)/170.,w=age*.35+1.5*exp(-l*3.5);vec2 k=mat2(cos(w),-sin(w),sin(w),cos(w))*q;
  vec2 wr=vec2(n3(vec3(k*.018,t*.06)),n3(vec3(k*.018+40.,t*.06)))*26.;float n=n3(vec3((k+wr)*.030,t*.10))*.55+n3(vec3((k+wr)*.075,t*.16+5.))*.29+n3(vec3((k-wr)*.19,9.))*.16;
  vec3 c=mix(shade*.42,mix(shade*1.5,lit*.42,.5),smoothstep(.28,.78,n))*mix(.62,1.12,smoothstep(.0,.45,l));gl_FragColor=vec4(c,smoothstep(1.,.35,l+.5*(n-.5))*grow*.985);}`})
// Fence posts, sheet metal and brush carried round the funnel.
const flotsam=new T.InstancedMesh(cube,new T.MeshLambertMaterial({color:0xffffff}),44);flotsam.frustumCulled=false;flotsam.castShadow=false;for(let i=0;i<44;i++)flotsam.setColorAt(i,new T.Color([0x2b1c14,0x4a3322,0x1c1a19,0x5b4634][i%4]));flotsam.visible=false;scene.add(flotsam)
const twisters=[0,1].map(()=>{const g=group();g.visible=false;const m=new T.Mesh(hull,funnel.clone());m.material.uniforms=T.UniformsUtils.merge([]);m.material.uniforms={...storm,age:{value:0},grow:{value:0},eye:{value:V()},vp:{value:new T.Matrix4()}};m.frustumCulled=false;m.renderOrder=4;g.add(m)
 const lid=new T.Mesh(new T.PlaneGeometry(380,380),lidMat.clone());lid.material.uniforms={...storm,age:m.material.uniforms.age,grow:m.material.uniforms.grow};lid.rotation.x=PI/2;lid.position.y=61;lid.renderOrder=2;lid.frustumCulled=false;g.add(lid);g.core=m;return g})
const carry=new T.Object3D()
let gloom=0,shown=0,strike=0
// Lightning: a fresh jagged path every strike.
const bolt=(()=>{const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(new Float32Array(14*2*3),3));const ix=[];for(let i=0;i<13;i++)ix.push(i*2,i*2+1,i*2+2,i*2+1,i*2+3,i*2+2);g.setIndex(ix);const m=new T.Mesh(g,basic({color:new T.Color(7,8,13),transparent:true,blending:T.AdditiveBlending,depthWrite:false,side:T.DoubleSide,fog:false}));m.frustumCulled=false;m.visible=false;scene.add(m);return m})()
function lightning(x,y,z,k=1){
 const p=bolt.geometry.attributes.position;let ox=rnd(3)
 for(let i=0;i<14;i++){const u=i/13,w=.05+.16*u;ox+=rnd(1.9)*(1-abs(u-.5));const px=x+ox*(1-u),py=y+(1-u)*46;p.setXYZ(i*2,px-w,py,z);p.setXYZ(i*2+1,px+w,py,z)}
 p.needsUpdate=true;bolt.visible=true;strike=k
}
// Shockwave: a bubble of air and a ring of dirt racing outwards.
const waves=[0,1].map(()=>{const m=new T.Mesh(new T.SphereGeometry(1,32,16,0,PI*2,0,PI/2),new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide,uniforms:{k:{value:0}},vertexShader:'varying float f,h;void main(){h=position.y;vec4 p=modelViewMatrix*vec4(position,1.);f=1.-abs(dot(normalize(normalMatrix*normal),normalize(-p.xyz)));gl_Position=projectionMatrix*p;}',fragmentShader:'varying float f,h;uniform float k;void main(){gl_FragColor=vec4(vec3(.72,.5,1.25)*(pow(f,4.)*.9+pow(smoothstep(.26,0.,h),2.)*.62)*(1.-k)*(1.-k),1.);}'}));m.visible=false;m.age=9;m.frustumCulled=false;m.renderOrder=5;scene.add(m);return m})
// Sky, sun and haze all sink together when the weather turns.
function weather(t,dt,w){
 const z=me.z,near=w?w.twisters.filter(s=>s.z>z-60&&s.z<z+300):[]
 gloom+=((near.length||me.storm>0?1:0)-gloom)*(1-exp(-dt*(near.length||me.storm>0?1.7:.55)));strike*=exp(-dt*7);if(strike<.25)bolt.visible=false
 if(abs(gloom-shown)>.004||gloom<.004&&shown){
  if(gloom<.004)gloom=0;shown=gloom;const u=sky.material.uniforms,g=gloom,mix3=(k,c)=>u[k].value.setRGB(...look[k].map((v,i)=>v*(1-g)+c[i]*g*(look.stars?[.20,.27,.42][i]:1)),T.LinearSRGBColorSpace)
  mix3('low',[.40,.33,.27]);mix3('high',[.12,.12,.14]);mix3('puffs',[.24,.21,.20]);mix3('halo',[.05,.04,.03]);sun.intensity=look.power*(1-(look.stars?.35:.74)*g);ambient((look.stars?.12:.42)*g)
  scene.fog.color.set(look.fog).lerp(look.stars?nightHaze:stormHaze,g*.8);water.uniforms.haze.value.copy(scene.fog.color);horizon.material.color.set(look.skyline).multiplyScalar(1-(look.stars?.45:.80)*g)
 }
 if(!near.length)flotsam.visible=false
 twisters.forEach((g,i)=>{
  const s=near[i];g.visible=!!s;if(!s)return
  const x=road(s.z)+s.x,y=hill(s.z)-.2,u=g.core.material.uniforms;g.position.set(x,y,-s.z);g.updateMatrixWorld()
  u.age.value=s.age+(s.n||0)*3;u.grow.value=clamp(s.age*1.15,0,1)*clamp((6.5-s.age)*1.4,0,1)
  storm.t.value=t;storm.steps.value=Q.march;storm.sunAt.value.copy(sunFrom).normalize();storm.haze.value.copy(scene.fog.color);storm.thick.value=look.thick
  storm.lit.value.set(look.sun).multiply(dustLit).multiplyScalar(look.stars?.30:1);storm.shade.value.copy(dustShade).multiplyScalar(look.stars?.35:1)
  if(!i){flotsam.visible=true;for(let k=0;k<44;k++){const a=k*2.399+t*(5.2-(k%7)*.42),up=((k*.137+s.age*(.16+(k%5)*.05))%1),r=4.2+(k%6)*.95+up*4.5,h=.6+up*25;carry.position.set(x+cos(a)*r,y+h,-s.z+sin(a)*r);carry.rotation.set(t*4+k,t*3.1+k*2,t*5.3);const c=u.grow.value*min(1,(1-up)*4);carry.scale.set((.12+k%4*.10)*c,(.10+k%3*.07)*c,(.5+k%5*.32)*c);carry.updateMatrix();flotsam.setMatrixAt(k,carry.matrix)}flotsam.instanceMatrix.needsUpdate=true}
  for(let n=0;n<2;n++)if(Math.random()<dt*34){const a=Math.random()*6.28,r=5+Math.random()*7;soots.emit(x+cos(a)*r,hill(s.z)+.5,-s.z+sin(a)*r,-sin(a)*15-cos(a)*4,1.2+Math.random()*3.5,cos(a)*15-sin(a)*4-26,2.2,3.6,.6+Math.random()*.5,0x8a5c3c,.5)}
  if(Math.random()<dt*20){const a=Math.random()*6.28;chunks_.emit(x+cos(a)*4,hill(s.z)+.6,-s.z+sin(a)*4,-sin(a)*13,8+Math.random()*8,cos(a)*13-26,.12+Math.random()*.2,clod[Math.floor(Math.random()*3)],1.4)}
  if(Math.random()<dt*.55)lightning(x+rnd(30),hill(s.z)+14,-s.z-26-Math.random()*50,.8)
  const d=abs(s.z-z);if(d<46)shake=max(shake,.42*(1-d/46))
 })
 for(const m of waves){m.age+=dt;const k=m.age/.62;m.visible=k<1;if(k<1){const r=17*(1-(1-k)**2.4);m.scale.set(r,r*.42,r);m.material.uniforms.k.value=k}}
 padGlow.uniforms.t.value=t;jetTime.value=t%50;soaked.value+=((me.storm>0?1:0)-soaked.value)*(1-exp(-dt*(me.storm>0?1.6:.35)))
}
const stormGrey=new T.Color(.075,.078,.09),stormHaze=new T.Color(0x5d4c3f),nightHaze=new T.Color(0x161c29),dustLit=new T.Color().setRGB(.50,.335,.215,T.LinearSRGBColorSpace),dustShade=new T.Color().setRGB(.088,.060,.043,T.LinearSRGBColorSpace),debris=new T.Color(.25,.15,.09),sparkTones=[null,0xffd98a,0xff7b2e,0xff3d7f]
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
  if(h.kind==='pad'){
   const g=surface(4,10,(i,j)=>{const z=h.z+3.6-j*.72,dx=(i-2)*.95;return [road(z)+h.x+dx,ground(h.x+dx,z)+.02,-z,i/4,1-j/10,1]})
   m=mesh(props,g,padGlow,0,0,0,false);m.userData.own=true;m.renderOrder=1
  }else if(h.kind==='slick'){
   const g=surface(8,8,(i,j)=>{const z=h.z+2.7-j*.675,dx=(i-4)*.72;return [road(h.z)+h.x+dx,ground(h.x+dx,z)-.005,-z,i/8,1-j/8,1]})
   m=mesh(props,g,oily,0,0,0,false);m.userData.own=true;m.renderOrder=1
  }else if(h.kind==='rock'){m=mesh(props,kit.models.boulderA,cliffs.boulderA,x,y-.1,-h.z);m.scale.set(1.12,1.05,1.05);m.rotation.y=h.z}
  else{m=group(props);m.position.set(x,y-.02,-h.z);for(const [dx,dz,r] of [[-.62,.3,1],[.62,.35,3],[.02,-.62,5]]){const d=mesh(m,kit.models.barrel,drum,dx,0,dz);d.scale.setScalar(1.62);d.rotation.y=r+h.z}}
  hazards.push(m)
 }
 mines.forEach(m=>m.visible=false)
}
// Shield: almost clear face-on, bright at the rim. A cell pattern drifts over it, and a blow sends a
// ripple out from the point where it landed.
const bubble=new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,uniforms:{t:{value:0},hit:{value:new T.Vector4(0,0,1,9)},life:{value:1}},
 vertexShader:`varying vec3 n,e,q;uniform float t;uniform vec4 hit;void main(){q=normalize(position);float d=acos(clamp(dot(q,normalize(hit.xyz)),-1.,1.)),w=sin((d-hit.w*4.6)*9.)*exp(-abs(d-hit.w*4.6)*4.)*exp(-hit.w*3.4);
  n=normalize(normalMatrix*normal);vec4 p=modelViewMatrix*vec4(position*(1.+w*.055+.006*sin(q.y*11.+t*3.)),1.);e=normalize(-p.xyz);gl_Position=projectionMatrix*p;}`,
 fragmentShader:`varying vec3 n,e,q;uniform float t,life;uniform vec4 hit;
  float cell(vec2 p){const vec2 s=vec2(1.,1.732);vec2 a=mod(p,s)-s*.5,b=mod(p-s*.5,s)-s*.5;vec2 g=dot(a,a)<dot(b,b)?a:b;g=abs(g);return max(dot(g,s*.5),g.x);}
  void main(){float f=pow(1.-abs(dot(normalize(n),e)),3.);
   vec2 uv=vec2(atan(q.x,q.z)*3.4,q.y*5.2);float c=cell(uv*1.15),edge=smoothstep(.40,.49,c),glow=.5+.5*sin(q.y*5.-t*3.1+sin(q.x*4.+t));
   float d=acos(clamp(dot(q,normalize(hit.xyz)),-1.,1.)),ring=exp(-pow((d-hit.w*4.6)*5.,2.))*exp(-hit.w*2.8);
   vec3 col=mix(vec3(.10,.42,1.),vec3(.62,.92,1.),f);
   float a=f*.95+edge*(.045+.10*glow*f+ring*1.1)+ring*.55;
   a*=smoothstep(-.62,-.30,q.y)*mix(.35+.65*step(.45,fract(t*7.)),1.,smoothstep(0.,.25,life));
   gl_FragColor=vec4(col*a*1.15,1.);}`})
// Boost flame: a hot white root fading into a blue body that flickers and thins out.
// Seen from the chase camera the flame points almost at the lens, so it is drawn as a card that
// runs from the pipe to the tip and always faces the eye.
const jetGeo=new T.PlaneGeometry(1,1)
const jetMat=()=>new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending,uniforms:{color:{value:blueFlame.clone()},t:jetTime},
 vertexShader:`varying vec2 q;uniform float t;void main(){q=vec2(position.x*2.,position.y+.5);vec4 a=modelViewMatrix*vec4(0.,0.,0.,1.),b=modelViewMatrix*vec4(sin(t*31.)*.05,cos(t*27.)*.05,1.9,1.);
  vec2 d=b.xy-a.xy;d=length(d)<.02?vec2(0.,-1.):normalize(d);float u=q.y*1.12-.12;vec4 p=mix(a,b,u);p.xy+=vec2(-d.y,d.x)*position.x*.62-d*(q.y<.5?.10:0.);gl_Position=projectionMatrix*p;}`,
 fragmentShader:`varying vec2 q;uniform vec3 color;uniform float t;${noiseGLSL}void main(){float u=q.y,x=abs(q.x);float wide=mix(.62,.12,smoothstep(.12,1.,u))*smoothstep(-.02,.16,u)*(.85+.3*vn(vec2(u*5.-t*16.,3.)));
  float body=exp(-pow(x/max(wide,.02),2.)*2.2)*(1.-smoothstep(.55,1.,u)),core=exp(-pow(x/max(wide*.42,.02),2.)*2.)*(1.-smoothstep(.10,.62,u));
  gl_FragColor=vec4(color*body*.62+vec3(1.7,1.9,2.2)*core*smoothstep(0.,.12,u),1.);}`})
const dress=r=>{r.dome=(()=>{const m=mesh(r.root,new T.SphereGeometry(2.5,40,26),bubble.clone(),0,.95,0,false);m.scale.set(.86,.72,1.12);m.renderOrder=4;return m})()
 r.gun=(()=>{
 const g=group(r.body),b=batch()
 b.box(black,0,2.02,.12,.9,.12,1);for(const s of [-1,1]){b.tube(iron,.13,[s*.27,2.2,.75],[s*.27,2.2,-1.05]);b.tube(0xc7601c,.17,[s*.27,2.2,-1.05],[s*.27,2.2,-1.3])}
 b.build(g);g.visible=false;return g
 })()
 r.plow=(()=>{const g=group(r.body),b=batch();for(const s of [-1,1])b.box(iron,s*.62,.62,-2.62,1.35,.62,.12,-.25,s*.42,0);b.box(alloy,0,.62,-2.98,.16,.86,.2,-.2);b.build(g);const hot=basic({color:new T.Color(5,.9,.35),transparent:true,opacity:.9,fog:false});g.hot=[-1,1].map(s=>{const m=mesh(g,cube,hot,s*.62,.42,-2.74,false);m.scale.set(1.3,.10,.08);m.rotation.y=s*.42;return m});g.visible=false;return g})()
 r.glow=[-1,1].map(s=>{const m=mesh(r.root,panel,basic({map:softGlow,color:0xffffff,transparent:true,opacity:.6,blending:T.AdditiveBlending,depthWrite:false,fog:false}),s*1.25,.22,2.0,false);m.scale.set(1.5,1.1,1);m.visible=false;return m})
 r.jets=[-1,1].map(side=>{
  const flame=mesh(r.body,jetGeo,jetMat(),side*.47,.52,2.42,false);flame.material.color=flame.material.uniforms.color.value
  flame.receiveShadow=false;return flame
 })
}
const popFlame=new T.Color(5.2,2.1,.5)
racers.forEach(dress)
// A car keeps its slot in the race; the body it wears is whichever the driver picked.
let cast=''
function assign(cars){
 const key=cars.map(a=>a.i+':'+(a.car??a.i)).join();if(key===cast)return;cast=key
 for(const r of racers){r.slot=-1;r.root.visible=false}
 for(const a of cars){const m=a.car??a.i;let r=racers.find(r=>r.slot<0&&r.model===m);if(!r){r=buggy(m);dress(r);racers.push(r)}r.slot=a.i;r.pv=a.v;r.pvx=a.vx;if(r.tag)r.tag.visible=false}
}
const racerOf=a=>racers.find(r=>r.slot===a.i)
const plates=new Map()
// A red mark over whoever hit you last. It keeps its size on screen, so it can be followed from far back.
let prey=null
const target=new T.Sprite(new T.SpriteMaterial({map:tex(128,128,c=>{c.lineJoin='round';c.beginPath();c.moveTo(22,34);c.lineTo(64,56);c.lineTo(106,34);c.lineTo(64,108);c.closePath();c.lineWidth=16;c.strokeStyle='#1b100ce0';c.stroke();c.fillStyle='#ff4032';c.fill()}),depthTest:false,depthWrite:false,fog:false}))
target.visible=false;target.renderOrder=9;scene.add(target)
export const hunt=id=>{prey=id;target.visible=false}
function nameplate(r,a,show){
 if(!show){if(r.tag)r.tag.visible=false;return}
 if(!plates.has(a.name))plates.set(a.name,new T.SpriteMaterial({map:tex(256,64,c=>{c.font='italic 900 38px Arial';c.textAlign='center';c.lineWidth=8;c.strokeStyle='#1b100cc0';c.strokeText(a.name,128,45,240);c.fillStyle='#fff4de';c.fillText(a.name,128,45,240)}),depthWrite:false,fog:false}))
 if(!r.tag){r.tag=new T.Sprite();r.root.add(r.tag);r.tag.position.y=3.35;r.tag.scale.set(3.6,.9,1)}
 r.tag.material=plates.get(a.name);r.tag.visible=true
}
const themes=[
 {fog:0xe9b98f,fill:2.5,shade:[.62,.80,1.10],thick:.0068,sun:0xffdcb4,power:3.9,sky:.85,low:[.98,.80,.62],high:[.22,.50,.86],puffs:[1.2,1.14,1.06],halo:[.50,.34,.18],stars:0,skyline:0xffffff,dust:[.82,.60,.41],land:[1,1,1],beam:0,lamps:.3,wet:1,exposure:1.0,at:[-46,44,14],air:.55},
 {fog:0x24334f,fill:1.6,shade:[.10,.15,.30],thick:.0066,sun:0xa8c2ff,power:2.5,sky:4.2,low:[.155,.205,.300],high:[.030,.045,.105],puffs:[.20,.25,.36],halo:[.62,.74,1.0],stars:1,skyline:0x253e74,dust:[.30,.33,.42],land:[.62,.80,1.10],beam:80,lamps:9,wet:1,exposure:1.4,at:[-36,42,-10],moon:[-13,20,-66],air:1.25},
 {fog:0xc79868,fill:2.6,shade:[.95,.66,.40],thick:.0155,sun:0xffd9ae,power:2.7,sky:1.05,low:[.80,.61,.43],high:[.56,.44,.33],puffs:[.90,.72,.53],halo:[.34,.24,.13],stars:0,skyline:0xe6bd94,dust:[.80,.62,.44],land:[.98,1.0,.98],beam:28,lamps:5,wet:0,exposure:1.05,at:[-44,36,10],air:.6}
]
// Light on the road from the other cars' lamps and everyone's tail lights: one strip per car, laid on the ground.
const LONG=11,pools_=(()=>{
 const g=new T.BufferGeometry(),n=5*LONG*3,at=new T.BufferAttribute(new Float32Array(n*3),3),q=new T.BufferAttribute(new Float32Array(n*4),4),index=[]
 for(let c=0;c<5;c++)for(let j=0;j<LONG-1;j++)for(let i=0;i<2;i++){const k=c*LONG*3+j*3+i;index.push(k,k+1,k+3,k+1,k+4,k+3)}
 g.setAttribute('position',at);g.setAttribute('q',q);g.setIndex(index);at.usage=q.usage=T.DynamicDrawUsage
 const m=new T.Mesh(g,new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-3,polygonOffsetUnits:-3,
  vertexShader:'attribute vec4 q;varying vec4 k;varying float far;void main(){k=q;vec4 p=modelViewMatrix*vec4(position,1.);far=-p.z;gl_Position=projectionMatrix*p;}',
  fragmentShader:'varying vec4 k;varying float far;void main(){float w=k.x,l=k.y,s=2.4+max(l,0.)*.30,f=exp(-w*w/(s*s)*2.2)*smoothstep(2.,8.,l)*smoothstep(31.,11.,l),b=exp(-w*w*.42)*exp(-(l+3.3)*(l+3.3)*.34);gl_FragColor=vec4((vec3(.40,.24,.11)*f*k.z+vec3(.065,.004,.002)*b*k.w)*exp(-far*far*.00006),1.);}'}))
 m.frustumCulled=false;m.renderOrder=1;m.visible=false;scene.add(m);return {m,at,q}
})()
function shine(){
 const {m,at,q}=pools_;m.visible=!!look.stars;if(!m.visible)return
 for(let c=0;c<5;c++){
  const a=cars[c],on=a&&!a.wreck&&!a.lift&&racerOf(a)?.root.visible?1:0,high=on?clamp(1-(a.y-hill(a.z)-.3)*.4,0,1):0
  for(let j=0;j<LONG;j++){const l=-6.5+38*(j/(LONG-1))**1.5;for(let i=0;i<3;i++){
   const k=c*LONG*3+j*3+i,w=(i-1)*(3.2+max(0,l)*.32);if(!on){at.setXYZ(k,0,-99,0);continue}
   const z=a.z+l,x=clamp(a.x+w+l*sin(a.yaw),-13,13);at.setXYZ(k,road(z)+x,ground(x,z)+.06,-z);q.setXYZW(k,w,l,a===me?0:high,high)
  }}
 }
 at.needsUpdate=q.needsUpdate=true
}
// The nearest gas flare really lights the ground. It borrows the explosion light while nothing is exploding.
let torch=false,posing=false
function torches(t){
 if(!look.stars||flash.intensity>2)return
 let best=null,far=52;for(const f of flares){const d=abs(f.z-me.z-24);if(d<far){far=d;best=f}}
 if(!best)return
 torch=true;flash.position.copy(best.at);flash.position.y-=2.5;flash.color.setHex(0xff7a2a);flash.distance=44;flash.intensity=62*(1-far/52)*(.86+.09*sin(t*17+best.z)+.05*sin(t*31))
}
let look=themes[0],scenic=-1,sunFrom=V(...look.at)
const skies=[],pmrem=new T.PMREMGenerator(renderer),dome=new T.Scene(),domeSky=new T.Mesh(new T.SphereGeometry(50,24,16),sky.material);dome.add(domeSky)
export function setTrack(n){
 useTrack(n);if(scenic===n)return
 scenic=n;look=themes[n];track.open=n===1
 for(const id of [...chunks.keys()])scrap(id)
 scene.fog.color.set(look.fog);scene.fog.density=look.thick;renderer.setClearColor(look.fog)
 sunFrom.set(...look.at);sun.color.set(look.sun);sun.intensity=look.power;air.intensity=look.air;air.color.set(look.fog);air.groundColor.setRGB(...(look.stars?[.035,.045,.08]:[.40,.17,.08]))
 const u=sky.material.uniforms;for(const k of ['low','high','puffs','halo'])u[k].value.setRGB(...look[k],T.LinearSRGBColorSpace);u.stars.value=look.stars;u.sunAt.value.set(...(look.moon||look.at))
 // At night the colour is chosen so the foot of the far cliffs melts into the haze.
 horizon.material.color.set(look.skyline)
 nightfall.value=look.stars?.26:1;stormGrey.setRGB(...(look.stars?[.018,.022,.034]:[.075,.078,.09]),T.LinearSRGBColorSpace);smoke.material.uniforms.tint.value.setRGB(...look.dust,T.LinearSRGBColorSpace)
 water.uniforms.haze.value.set(look.fog);water.uniforms.thick.value=look.thick;water.uniforms.glint.value.set(look.sun).multiplyScalar(look.stars?.35:1);water.uniforms.mud.value.setRGB(...(look.stars?[.030,.034,.05]:[.15,.078,.042]),T.LinearSRGBColorSpace)
 sprayTone.setRGB(...(look.stars?[.42,.5,.68]:[.86,.72,.58]),T.LinearSRGBColorSpace)
 {const u=leafMesh.material.uniforms;u.lit.value.set(look.sun).multiplyScalar(look.stars?.55:1.35);u.haze.value.set(look.fog);u.thick.value=look.thick}
 land.value.setRGB(...look.land,T.LinearSRGBColorSpace);beamLight.intensity=look.beam;lamps.value=look.lamps
 scene.environment=(skies[n]??=pmrem.fromScene(dome,.02,1,100)).texture;ambient(0)
 const z=finish-2;arch.position.set(road(z),hill(z),-z);arch.rotation.y=-angle(z)
 stream(0,true)
}
let flick=0
function battle(t,dt,w){
 const z=me.z
 flick+=dt;const tick=flick>.026;if(tick)flick=0
 for(const a of cars){
  const r=racerOf(a),on=r.root.visible,x=road(a.z)+a.x
  r.dome.visible=on&&a.shield>0;if(r.dome.visible){const u=r.dome.material.uniforms;u.t.value=t%100;u.life.value=min(1,a.shield/1.4);u.hit.value.w+=dt}r.gun.visible=a.item===1;{const n=a.drift?stage(a.charge):0;for(const m of r.glow){m.visible=n>0;if(n){m.material.color.set(sparkTones[n]).multiplyScalar(1.1);const k=1+.35*Math.random()+.2*n;m.scale.set(1.15*k,.8*k,1)}}}r.plow.visible=a.ram>0&&(a.ram>1.2||t*9%1>.4)
  nameplate(r,a,on&&a!==me&&(!a.bot||a.id===prey)&&!!a.name&&a.id!=='a'&&a.id!=='b')
  if(a.id===prey){target.visible=on;const far=Math.hypot(a.x-me.x,a.z-me.z);target.position.set(road(a.z)+a.x,a.y+4.7+far*.012+sin(t*5)*.14,-a.z);target.scale.setScalar(max(1.25,far*.036))}
  if(on&&a.land>(r.landed||0)+.12&&a.air===0){const f=a.land;for(const s of [-1,1])for(let i=0;i<5*f+1;i++)billow(x+s*(1.1+Math.random()*.5),a.y+.25,-a.z+rnd(1.7),s*(2.5+Math.random()*4)*f,a.v*.30+rnd(2),3.5+4*f,.55);for(let i=0;i<6*f;i++)chunks_.emit(x+rnd(1.4),a.y+.1,-a.z+rnd(1.8),rnd(5),1.5+Math.random()*4*f,-a.v*.5+rnd(4),.04+Math.random()*.07,clod[i%3],.9);if(a===me)shake=max(shake,.34*f)}
  r.landed=a.land
  if(!on||!tick)continue
  // Loose surface: the rear tyres throw stones, more when they are working hard.
  if(a.v>10&&a.grounded!==false&&!a.wreck){
   const verge=abs(a.x)>5,hard=a.drift||a.spin?1:a.ax<-13?.8:abs(a.yaw)>.12?.5:0
   for(let i=0;i<4;i++){
    const back=i%2===1,bite=bearing(a,i);if(bite<.04||!back&&a.ax>-13)continue
    if(Math.random()>(verge?.40:.13)*(1+1.5*hard)*min(1,.4+a.v/40)*Q.spray*(a===me?1:.7))continue
    const s=i<2?-1:1,c=cos(a.yaw),n=sin(a.yaw),f=back?-1.5:1.2,lx=a.x+s*1.2*c+f*n,lz=a.z+f*c-s*1.2*n
    if(soak(lx,lz)>0)continue
    // Mostly pea gravel, now and then a proper stone.
    const big=Math.random()<.14,up=1.2+Math.random()*(verge?3.4:2.4)+hard
    chunks_.emit(road(lz)+lx,ground(lx,lz)+.07,-lz,s*(.2+Math.random()*1.5)-n*a.v*.18,up,-a.v*(.42+Math.random()*.26),big?.07+Math.random()*.05:.022+Math.random()*.04,clod[Math.floor(Math.random()*3)],.75)
   }
  }
  if(a.v>4&&!a.wreck)for(const s of [-1,1])for(const f of [1.34,-1.34]){
   const wx=a.x+s*1.21,wz=a.z+f,d=depth(wx,wz);if(d<.025||a.y-hill(a.z)>.4)continue
   drench(road(wz)+wx+s*.25,hill(wz)-.05,-wz,s,a.v,f>0?(a===me?3:2):1)
   if(Math.random()<.4)ripple(road(wz)+wx,-wz,.55)
  }
  // Drift sparks step from gold to orange to pink as the boost builds.
  if(a.drift&&stage(a.charge))for(const s of [-1,1])for(let i=0;i<5;i++)hot.emit(x+s*1.2+rnd(.15),a.y+.10,-a.z+1.6+rnd(.3),s*(.6+Math.random()*4.6),1.2+Math.random()*4.2,-a.v*(.50+Math.random()*.25),.036+.010*stage(a.charge),0,.18+Math.random()*.26,sparkTones[stage(a.charge)],1)
  if(a.storm>0){for(let i=0;i<2;i++)mist.emit(x+rnd(3),a.y+6.6+rnd(.5),-a.z+rnd(2.6),rnd(.6),.5,-a.v,4.2,1.6,.7,stormGrey,.62);drip.emit(x+rnd(2),a.y+5,-a.z+rnd(2)-1,0,-9,-a.v*.96,.07,0,.45,sprayTone,.8)}
  if(a.lift>0&&Math.random()<.6)soots.emit(x+rnd(1.6),a.y+rnd(1),-a.z+rnd(1.6),rnd(8),3,rnd(8),1,3,.7,0x8a6547,.45)
  if(a===me&&a.storm>0){if(Math.random()<.75)wetDrop(rnd(max(cam.aspect,1)),rnd(max(1/cam.aspect,1)),.008+Math.random()**3*.045,rnd(.3),-.2,.6+Math.random()*1.4);wipe=max(wipe,.6);film=max(film,.10)}
  if(a.burn>0||a.wreck>0)for(let i=0;i<2;i++)fire.emit(x+rnd(.7),a.y+1+rnd(.35),-a.z+rnd(1.3),rnd(.6),2.6+Math.random()*2,-a.v*.72,.85,1.9,.42,0xff7a1e,.9)
  if((a.health<.5||a.burn>0||a.wreck>0)&&Math.random()<.42)soots.emit(x+rnd(.4),a.y+1.7,-a.z-.4,rnd(.7),2.6,-a.v*.45,.8,2.5,1.3,0x2c2320,.6)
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
  const x=road(m.z)+m.x;o.position.set(x,m.y,-m.z);flash.position.set(x,m.y+1,-m.z);flash.color.setHex(0xff8a35);flash.intensity=max(flash.intensity,24)
  if(tick)for(let k=0;k<4;k++)fire.emit(x+rnd(.2),m.y+rnd(.2),-m.z+k*.55,rnd(.8),rnd(.8)+.6,-m.v*.6,1.15,1.6,.34,0xff6a18,1)
 })
 if(tick)for(const f of flares)if(abs(f.z-z)<190){
  f.halo.material.opacity=.42+.13*sin(t*17+f.z)+.05*sin(t*31);f.halo.quaternion.copy(cam.quaternion)
  if(Math.random()<.5)fire.emit(f.at.x+rnd(.3),f.at.y,f.at.z+rnd(.3),1.4+rnd(.8),5+Math.random()*3,0,1.6,1.4,.6,0xff8a2a,.8)
 }
 for(const e of w.events){
  const x=road(e.z)+e.x,far=abs(e.z-z)
  if(far>170)continue
  const mine=e.i===me.i,jolt=k=>shake=max(shake,k*clamp(1.2-far/40,0,1))
  const who=cars.find(c=>c.i===e.i)
  if(e.k==='boom')explode(x,e.y,-e.z,true)
  if(e.k==='wreck'){explode(x,e.y,-e.z,true,(who?.v||0)*.6);if(who){const r=racerOf(who);if(!r.lost&&r.root.visible){shedWheel(who,1);shedWheel(who,2)}for(let i=0;i<14;i++)chunks_.emit(x+rnd(1),e.y+.8,-e.z+rnd(1.6),rnd(8),3+Math.random()*7,rnd(5)-who.v*.75,.16+Math.random()*.26,i%3?paints[who.car]:0x26282b,2.2)}}
  if(e.k==='boom'||e.k==='wreck')jolt(1)
  if(e.k==='crunch'){const v=who?.v||0,f=clamp(e.v/7,.25,1);embers(x,e.y+.25,-e.z,Math.round(12*f),v);for(let i=0;i<7*f+2;i++)billow(x+rnd(1.4),e.y+.35,-e.z+rnd(1.8),rnd(4),v*.4+rnd(3),4.5,.6);for(let i=0;i<4*f;i++)chunks_.emit(x+rnd(1),e.y+.4,-e.z+rnd(1),rnd(6),2+Math.random()*4,rnd(3)-v*.7,.10+Math.random()*.14,i%2?paints[who?.car||0]:0x26282b,1.6);jolt(.75*f)}
  if(e.k==='burst'||e.k==='burn'){explode(x,e.y,-e.z,false,(who?.v||0)*.7);jolt(mine?.6:.3)}
  if(e.k==='hit'){const f=clamp((e.v||8)/16,.35,1.2);embers(x,e.y+.5,-e.z-1.4,Math.round(20*f),who?.v||30);for(let i=0;i<3*f;i++)chunks_.emit(x+rnd(.8),e.y+.6,-e.z-1.5,rnd(6),2+Math.random()*4,rnd(4)-(who?.v||30)*.8,.08+Math.random()*.12,paints[who?.car||0],1.2);jolt(mine?.5+.5*f:.2)}
  if(e.k==='splash'){
   const f=clamp(e.v/46,.3,1.2);for(const s of [-1,1])drench(x+s*1.2,e.y+.05,-e.z-1.3,s,e.v,mine?17:9);ripple(x,-e.z-1.3,1.3)
   if(mine&&e.v>10){douse((view?1.25:.95)*f);wipe=3.2;jolt(.3*f)}
   else if(!mine&&e.z-z>-2&&e.z-z<11&&abs(e.x-me.x)<5){douse(.34*f);wipe=max(wipe,1.6)}
  }
  if(e.k==='steam')for(let i=0;i<12;i++)soots.emit(x+rnd(),e.y+.8,-e.z+rnd(),rnd(1.4),2+Math.random()*2,rnd(1.4),1,3,.9+Math.random()*.5,0xb9b2aa,.4)
  if(e.k==='shock'){const m=waves.find(m=>m.age>.62)||waves[0];m.age=0;m.position.set(x,e.y+.1,-e.z);for(let i=0;i<26;i++){const a=i/26*6.283;soots.emit(x+cos(a)*2,e.y+.3,-e.z+sin(a)*2,cos(a)*19,1.4,sin(a)*19-20,1.3,4.5,.7,0xb08a68,.42)}jolt(.9);flash.position.set(x,e.y+2,-e.z);flash.color.setHex(0xa98bff);flash.intensity=55}
  if(e.k==='zap'){flash.color.setHex(0xbfd4ff);lightning(x,e.y+.6,-e.z,mine?1.7:1);explode(x,e.y,-e.z,false);sparks(x,e.y+.8,-e.z,16);jolt(mine?1:.4)}
  if(e.k==='smash'){sparks(x,e.y+.4,-e.z,30);explode(x,e.y,-e.z,false);jolt(1)}
  if(e.k==='lift')jolt(mine?1.2:.3)
  if(e.k==='turbo'||e.k==='stunt'||e.k==='start'||e.k==='draft')for(let i=0;i<10;i++)fire.emit(x+rnd(.6),e.y+.5,-e.z+2.6,rnd(2.6),1+Math.random()*2,2,.5,.8,.22+Math.random()*.2,e.k==='turbo'&&e.n?sparkTones[e.n]:0x8fd0ff,.8)
  if(e.k==='flop'){sparks(x,e.y,-e.z,18);jolt(mine?.9:.2)}
  if(e.k==='block'){jolt(mine?.4:0);if(who){const by=cars.filter(c=>c!==who).sort((p,q)=>Math.hypot(p.x-who.x,p.z-who.z)-Math.hypot(q.x-who.x,q.z-who.z))[0],u=racerOf(who).dome.material.uniforms;u.hit.value.set(by?by.x-who.x:0,.35,by?who.z-by.z:1,0);flash.position.set(x,e.y+1.6,-e.z);flash.color.setHex(0x58b8ff);flash.intensity=30}}
  if(e.k==='pick'&&mine)sparks(x,e.y+.6,-e.z,8)
 }
}
// One soft burst of dust from a landing or a knock, out of the same pool as the tyre trails.
function billow(x,y,z,v,w,grow,alpha){const p=dust[cursor++%dust.length];p.visible=true;p.age=.02;p.v=v;p.w=w;p.position.set(x,y,z);p.size=1.2;p.grow=grow;p.rotation=Math.random()*6.28;p.opacity=p.alpha=alpha}
// How hard one tyre presses, about .25 at rest. Cars that arrive over the network only say where their
// wheels are, so for those a wheel within reach of the ground counts as evenly loaded.
const bearing=(a,i)=>a.goal&&a.id!==me.id?(a.wheels[i]>DROOP+.02?.25:0):a.press?.[i]??.25
function effects(dt){
 breeze.value+=dt*(track.wind?2.4:1)
 airX=(track.wind?-6:-1.5)*(.7+.4*sin(breeze.value*.9));fire.step(dt);hot.step(dt);soots.step(dt);spray.step(dt);drip.step(dt);mist.step(dt);chunks_.step(dt);rollWheels(dt);runDrops(dt);blow(dt);water.uniforms.time.value+=dt;for(const g of rings)if(g.z>=0&&(g.z+=dt)>2.6)g.z=-1
 flash.intensity*=exp(-9*dt)
 if(track.wind&&Math.random()<.8){
  const p=dust[cursor++%dust.length],g=sin(performance.now()*.0009)*.5+1
  p.visible=true;p.age=0;p.v=-9*g;p.position.set(cam.position.x+16+Math.random()*10,cam.position.y-3+Math.random()*4,cam.position.z-9-Math.random()*36)
  p.w=0;p.grow=5.35;p.rotation=Math.random()*6.28;p.opacity=p.alpha=.3
 }
 for(let p of dust)if(p.visible){
 // Thrown back off the tyre at first, then it hangs, spreads and drifts with the air.
 let age=p.age+=dt;const k=exp(-3.2*dt);p.w*=k;p.v=airX*.35+(p.v-airX*.35)*exp(-.9*dt)
 p.position.y+=dt*(.45+.5*age);p.position.x+=p.v*dt;p.position.z-=p.w*dt
 p.size=1.2+age*p.grow+.5*Math.sqrt(age);p.opacity=(1-age)*(1-age*.35)*min(1,.35+age*7)*p.alpha
 if(age>=1)p.visible=false
 }
 puff+=dt
 while(puff>.043){
 puff-=.043
 // Dust comes off the rear tyres where they really are, and only while they press on the ground. A
 // wheel that slides, brakes or runs on the loose verge lifts far more than one rolling on packed road.
 for(let a of cars)if(a.z>=me.z-3&&a.z<me.z+120&&a.v>2)for(let s of [-1,1]){
 const w=s<0?1:3,bite=bearing(a,w);if(bite<=0)continue
 const c=cos(a.yaw),n=sin(a.yaw),lx=a.x+s*1.2*c-1.5*n,lz=a.z-1.5*c-s*1.2*n
 const damp=soak(lx,lz)>-.3;if(damp)continue
 const slip=min(1,abs(a.yaw)*2.2+(a.drift||a.spin?.7:0)+(a.ax<-12?.5:a.throttle&&a.v<16?.6:0)),soft=abs(lx)>5?1.35:1
 let p=dust[cursor++%dust.length]
 p.visible=true;p.age=0;p.v=s*(.5+Math.random()*1.4)+a.vx*.12;p.w=a.v*(.10+.12*Math.random())
 p.position.set(road(lz)+lx,hill(lz)+.20,-lz+.4)
 p.size=1.1+.35*Math.random();p.grow=3.6+2.4*soft*Math.random()+2.2*slip;p.rotation=Math.random()*6.28
 p.opacity=p.alpha=(a===me?.34:.42)*min(1,a.v/28)*soft*(1+.75*slip)*clamp(.45+1.6*bite,.4,1.25)
 }
 }
 let count=0
 for(let p of dust)if(p.visible){
 centers.setXYZW(count,p.position.x,p.position.y,p.position.z,p.size)
 spin.setXY(count++,p.rotation,p.opacity)
 }
 smokeGeo.instanceCount=count;centers.needsUpdate=spin.needsUpdate=true
}

let cursor=0,puff=0,cars=[],me,camY=null,camX=null,camHeading=null,camFov=60,camVy=0,hang=0,beside=0,rough=0,camYaw=0,camRoll=0,blur=0,redness=0
// Views: 0 chase, 1 bonnet, 2 road only, 3 driver's seat.
export const views=['Chase','Bonnet','Road','Cockpit']
let view=0,hands=0,headY=null,nod=0
export function setView(n){view=((n%4)+4)%4;headY=camX=camY=camHeading=null;return view}
const inside=m=>{m.onBeforeCompile=s=>{s.fragmentShader=s.fragmentShader.replace('#include <dithering_fragment>','#include <dithering_fragment>\ngl_FragColor.a=0.;')};return m}
const cabin=(()=>{
 const g=group(),skin=carMaterial();skin.userData.cab.value=0;skin.envMapIntensity=1.5;g.visible=false
 const shell=mesh(g,kit.models.cockpit,skin,0,0,0,false),column=group(g),rim=mesh(column,kit.models.rim,skin,0,0,0,false)
 shell.receiveShadow=rim.receiveShadow=true;column.position.set(-.36,1.135,-.12);column.rotation.x=.42
 const wipers=[-.62,.02].map(x=>{const a=group(g);a.position.set(x,1.175,-.715);a.rotation.x=-.93;const m=mesh(a,kit.models.wiper,skin,0,0,0,false);m.scale.setScalar(1.05);return a})
 const pad=document.createElement('canvas');pad.width=512;pad.height=216;const ink=pad.getContext('2d'),face=new T.CanvasTexture(pad);face.colorSpace=T.SRGBColorSpace
 const pod=group(g);pod.position.set(-.02,1.185,-.40);pod.rotation.order='YXZ';pod.rotation.set(-.10,.32,0);const dash=mesh(pod,panel,inside(basic({map:face,fog:false,color:new T.Color(1.25,1.25,1.25)})),0,0,.0195,false);dash.scale.set(.282,.119,1)
 const back=new T.WebGLRenderTarget(384,96,{type:T.HalfFloatType}),rear=new T.PerspectiveCamera(17,4,.3,190),glassy=mesh(g,panel,inside(basic({map:back.texture,fog:false})),0,1.511,-.066,false)
 back.texture.wrapS=T.RepeatWrapping;back.texture.repeat.x=-1;glassy.rotation.x=.10;glassy.scale.set(.283,.066,1)
 const still=tex(8,64,(c,w,h)=>{const q=c.createLinearGradient(0,0,0,h);q.addColorStop(0,'#8fb0cf');q.addColorStop(.45,'#e6cdb0');q.addColorStop(.5,'#b57a4e');q.addColorStop(1,'#8a5230');c.fillStyle=q;c.fillRect(0,0,w,h)})
 return {coat:skin.userData.coat.value,still,g,rim,column,wipers,ink,face,back,rear,glassy,skin,last:0,tick:0}
})()
function gauges(a,t){
 if(t-cabin.last<.07&&t>cabin.last)return
 cabin.last=t;const c=cabin.ink,gear=(a.gear||0)+1,rev=clamp(a.rpm||0,0,1),bars=16
 c.fillStyle='#0a0c0f';c.fillRect(0,0,512,216)
 for(let i=0;i<bars;i++){c.fillStyle=i/bars<rev?(i<8?'#48e08a':i<12?'#ffc23d':'#ff4433'):'#20262c';c.fillRect(18+i*30,14,23,22)}
 c.textAlign='center';c.textBaseline='alphabetic';c.fillStyle='#fff';c.font='800 118px -apple-system,Arial';c.fillText(a.v<1?'N':gear,256,150)
 c.font='800 62px -apple-system,Arial';c.fillText(Math.round(a.v*3.6),108,118);c.font='600 20px -apple-system,Arial';c.fillStyle='#8c97a3';c.fillText('km/h',108,146);c.fillText('BOOST',416,82)
 c.fillStyle='#20262c';c.fillRect(350,96,132,20);c.fillStyle='#ffbd4e';c.fillRect(350,96,132*a.fuel,20);c.fillStyle='#8c97a3';c.fillText('BODY',416,148)
 c.fillStyle='#20262c';c.fillRect(350,160,132,20);c.fillStyle=a.health<.4?'#ff4433':'#48e08a';c.fillRect(350,160,132*a.health,20)
 c.fillStyle='#8c97a3';c.fillText(track.name.toUpperCase(),256,196);cabin.face.needsUpdate=true
}
let world=null,surge=0,lastV=0
export function resetView(){
 surge=hang=beside=rough=camVy=0
 gloom=0;strike=0;bolt.visible=false;twisters.forEach(g=>g.visible=false);waves.forEach(m=>{m.age=9;m.visible=false});fire.clear();hot.clear();soots.clear();chunks_.clear();flotsam.visible=false;for(const l of loose.splice(0))scene.remove(l.g);mist.clear();drops.length=0;film=wipe=0;leaves.forEach(l=>l.p.z=1e6);spray.clear();drip.clear();rings.forEach(g=>g.z=-1);shake=0;stream(0,true);shots.forEach(m=>m.visible=false);mines.forEach(m=>m.visible=false)
 headY=camX=camY=camHeading=null;nod=camYaw=camRoll=blur=redness=0
 dust.forEach(p=>p.visible=false)
 racers.forEach(r=>{r.root.visible=false;r.lean=r.dive=r.lv=r.dv=0;r.pv=r.pvx=0;r.scar=0;r.wrecked=false;r.skin.userData.grime.value.set(0,0);r.spots.forEach(g=>g.visible=true)})
}
const pivot=new T.Euler(),hub=V(),up3=V(),fwd3=V(),side3=V(),scale3=V(4.4,6.2,1)
const follow=(from,to,k,dt)=>from==null?to:from+(to-from)*(1-exp(-k*dt))
export function draw(t,dt,states,id,menu=false,w=null){
 posing=menu;if(torch){torch=false;flash.intensity=0;flash.distance=34}
 cars=states;me=cars.find(a=>a.id===id)||cars[0]
 if(!me)return
 assign(cars);const z=me.z,heading=angle(z),cx=road(z)+me.x,step=max(dt,.008)
 stream(z,false,dt)
 for(const c of chunks.values()){
  c.p.visible=c.start>=z-(view===3?140:76)&&c.start<z+Q.far-10
  if(c.turf)c.turf.visible=c.start<z+(Q===levels.ultra?170:105)&&c.start>z-70
  // Only the stretch around the cars needs to cast shadows.
  const near=c.start<z+(Q.lite?2:42);if(c.near!==near&&c.start!==job?.id*64){c.near=near;c.casters??=c.p.children.filter(o=>o.castShadow);for(const o of c.casters)o.castShadow=near}
 }
 racers.forEach(r=>r.root.visible=r.contact.visible=false)
 for(let a of cars){
  const r=racerOf(a),{root,body,wheels}=r,plain=!Q.shadow&&a!==me;if(r.plain!==plain){r.plain=plain;const model=(k,n)=>plain?coarse(k,n):kit.models[k];r.shell.geometry=model('car'+r.model,30);for(const w of wheels)w.children[0].geometry=model(r.model?'wheelL':'wheel',15)}
  const d=a.z,rise=max(0,a.y-ground(a.x,d))
  root.visible=d>z-(view===3?70:6.5)&&d<z+160
  // The suspension carries the real weight shift. The shell adds a little give in its own mounts.
  const side=clamp((a.vx-r.pvx)/step,-40,40),push=clamp((a.v-r.pv)/step,-40,30);r.pvx=a.vx;r.pv=a.v
  r.lv+=((side*.0016+a.turn*.012-r.lean)*95-r.lv*11)*step;r.lean=clamp(r.lean+r.lv*step,-.17,.17)
  r.dv+=((push*.0012-a.land*.03-r.dive)*110-r.dv*11)*step;r.dive=clamp(r.dive+r.dv*step,-.10,.11)
  // A rival tumbling right in front of the lens would hide the race.
  if(a!==me&&!menu&&Math.hypot(road(d)+a.x-cam.position.x,a.y+1-cam.position.y,d+cam.position.z)<(a.grounded===false?4.6:2.6))root.visible=false
  if(!root.visible)continue
  if(a.ghost>.4&&t*11%1>.55){root.visible=false;continue}
  root.position.set(road(d)+a.x,a.y-.043,-d)
  root.rotation.order='YXZ'
  root.rotation.set(a.pitch+(a.loop||0),-angle(d)-a.yaw,a.roll+a.flip)
  // Tumbling turns about the middle of the car, not the road beneath it.
  if(a.flip||a.loop){pivot.set(a.pitch,-angle(d)-a.yaw,a.roll,'YXZ');root.position.add(hub.set(0,.95,0).applyEuler(pivot)).sub(hub.set(0,.95,0).applyEuler(root.rotation))}
  if(!a.wreck&&r.lost)r.lost=null
  // The shell buzzes with the wheels: hard on broken ground, a faint tremble from the engine at rest,
  // nothing in the air.
  {let work=0;const s=r.strokes??=[0,0,0,0];for(let i=0;i<4;i++){work+=abs(a.wheels[i]-s[i]);s[i]=a.wheels[i]}
   r.buzz=follow(r.buzz||0,a.grounded===false||menu?0:min(1.6,work/step*.22),9,step)}
  const hum=.0016*(1-min(1,a.v/14))*(menu?0:1),jar=r.buzz*min(1,a.v/22)
  body.rotation.z=r.lean+(.0022*jar+hum)*sin(t*47+a.i*2);body.rotation.x=r.dive+.0042*jar*sin(t*41+a.i)
  body.position.y=-a.land*.05+.0055*jar*sin(t*61+a.i*3)
  // Wheels turn with the road while they grip. They lock under braking, and run at engine speed when
  // they spin up off the line, hang out in a drift or leave the ground.
  const drive=(a.rpm||0)*gearTop(a.car??0,a.gear||0),wheel=i=>{const free=a.wheels[i]<=DROOP+.01,back=i%2===1;return free?back?drive:a.v*.96:back&&(a.drift||a.v<14&&a.throttle)?max(a.v,drive*.9):a.ax<-13&&a.v>4?a.v*.45:a.v}
  wheels.forEach((g,i)=>{
   g.visible=!r.lost?.includes(i)
   g.rotation.order='YXZ';g.rotation.x=r.turned[i]=(r.turned[i]-wheel(i)*step/.55)%(PI*2)
   g.rotation.y=i%2?0:clamp(-a.turn*.42+a.yaw*.7,-.6,.6)
   g.position.y=.56+a.wheels[i]
  })
  {const c=r.contact,u=c.material.uniforms,cs=cos(angle(d)+a.yaw),sn=sin(angle(d)+a.yaw),h=i=>{const lx=i<2?-1.21:1.21,lz=i%2?-1.34:1.34;return ground(a.x+lx,d+lz)},g0=h(0),g1=h(1),g2=h(2),g3=h(3),mid=(g0+g1+g2+g3)/4
   // The patch lies in the plane of the four points under the wheels.
   const gx=(g2+g3-g0-g1)/4.84,gz=(g0+g2-g1-g3)/5.36,k=rise<6&&!a.wreck
   c.visible=rise<6;up3.set(-gx,1,gz).normalize();fwd3.set(sn,gx*sn+gz*cs,-cs).normalize();side3.crossVectors(fwd3,up3).normalize();c.matrixAutoUpdate=false;c.matrix.makeBasis(side3,fwd3,up3).scale(scale3);c.matrix.setPosition(road(d)+a.x,mid-.012,-d);c.matrixWorldNeedsUpdate=true
   const off=i=>k?max(0,a.y+a.pitch*(i%2?-1.34:1.34)+a.roll*(i<2?-1.21:1.21)+a.wheels[i]-h(i)):1;u.gap.value.set(off(0),off(1),off(2),off(3));u.lift.value=max(0,rise-.05);u.dark.value=look.stars?.6:.86}
  // Health comes back in a race; the marks do not. A rebuilt car after a wreck starts half clean.
  if(a.wreck){r.wrecked=true;r.scar=1}else if(r.wrecked){r.wrecked=false;r.scar=.45}else r.scar=max(r.scar||0,min(.85,(1-a.health)*.95))
  r.skin.userData.hurt.value=follow(r.skin.userData.hurt.value,r.scar,6,step)
  {const g=r.skin.userData.grime.value,on=a.grounded!==false&&a.v>6?step*a.v/50:0;g.x=clamp(g.x+on*(abs(a.x)>6?.045:.016),0,1);if(a.wet>.02)g.y=min(1,g.y+step*2.2);else g.y=max(0,g.y-step*.012);if(a.storm>0){g.x=max(0,g.x-step*.10);g.y=max(0,g.y-step*.16)}
   for(let i=0;i<r.spots.length;i++)r.spots[i].visible=!(r.scar>=.52&&r.spots[i].position.x>0||r.scar>=.8)}
  const bang=a.shift>.04&&a.change>0&&a.v>20&&!a.power;for(let jet of r.jets){jet.visible=!!a.power||bang&&Math.random()>.3;jet.material.color.copy(bang?popFlame:blueFlame);const n=bang?.4+.5*Math.random():1;jet.scale.set(n+.1,(.75+.4*Math.random())*n,n+.1)}
 }
 for(let m of windmills)m.rotation.z=t*.59
 for(let {beam,sign} of beams)beam.rotation.z=sign*sin(t*1.5)*.21
 if(w!==world){world=w;if(w)furnish(w);props.visible=!!w}
 cars.forEach((a,i)=>pushers[i]?.set(road(a.z)+a.x,-a.z,a.y-ground(a.x,a.z)<.6?1:0));for(let i=cars.length;i<5;i++)pushers[i].z=0
 flutter(t);weather(t,dt,w);battle(t,dt,w);effects(dt)
 const portrait=cam.aspect<1,quick=clamp(me.v/60,0,1.25),flying=me.grounded===false&&!menu
 // The camera is a weight on a spring. It is left behind when the car darts, sinks after it on a
 // landing and floats up over a crest, so the car moves in the frame instead of being nailed to it.
 camX=follow(camX,me.x,me.drift?4.2:5.2,dt);camHeading=follow(camHeading,heading,6.5,dt)
 if(camY==null||abs(camY-me.y)>9){camY=me.y;camVy=0}
 for(let left=min(dt,.1);left>1e-5;left-=.008){const h=min(left,.008);camVy+=((me.y-camY)*(flying?26:105)-(camVy-(flying?.55:.35)*me.vy)*(flying?7:15))*h;camY+=camVy*h}
 if(dt>0&&!flying)camY=clamp(camY,me.y-.85,me.y+1.1)
 camYaw=follow(camYaw,clamp(me.wreck||me.spin?0:me.yaw,-.4,.4)*(me.drift?.62:.45),3.2,dt);camRoll=follow(camRoll,-me.vx*.0034-me.turn*.007-(me.roll||0)*.10,5,dt)
  // The car pulls away from the camera under power and falls back into it on a gear change.
 surge=follow(surge,menu?0:clamp((me.v-lastV)/step*.075,-.8,1.1)+(me.power?.55:0),3.6,dt);lastV=me.v
 hang=follow(hang,flying?clamp(me.air,0,1.2):0,flying?2.4:4.5,dt)
 beside=follow(beside,!menu&&cars.some(c=>c!==me&&!c.done&&abs(c.z-me.z)<5.5&&abs(c.x-me.x)<5)?1:0,2,dt)
 const slope=clamp((hill(z+9)-hill(z-9))/18,-.12,.16),dist=(portrait?8.4:6.9)+quick*.75+surge+hang*1.5+beside*.55,lift=(portrait?4.5:3.05)-.50*quick+hang*.45
 const h=camHeading+camYaw,bx=sin(h),bz=cos(h),x0=road(z)+camX*.9+me.x*.1
 let px=x0-bx*dist-me.turn*.35;const pz=z-bz*dist,room=(walled(pz)?7.6:11.5)
 // Never inside a cliff, never under the ground.
 px=road(pz)+clamp(px-road(pz),-room,room)
 const high=max(ground(clamp(px-road(pz),-12,12),pz)+1.1,camY+lift-slope*dist*.9)
 cam.position.set(px,high,-pz)
 const far=portrait?13:14,ax=road(z)+me.x*.62+camX*.38
 cam.lookAt(ax+bx*far,camY+(portrait?-.9:.75)+far*slope*.75-hang*1.1,-z-bz*far)
 cam.rotateZ(camRoll)
 // The other views ride on the car itself, with the head absorbing part of every bump.
 const own=racerOf(me),seat=!menu&&view&&!me.wreck&&!me.lift&&!me.trick&&!me.loop&&!me.flip?view:0
 own.skin.userData.cut.value.set(seat===1?-.5:seat===3?-.70:9,seat===1?1.33:seat===3?1.30:9)
 own.fixed??=own.body.children.filter(o=>o!==own.gun&&!own.jets.includes(o)&&o!==cabin.g)
 for(const o of own.fixed)o.visible=!seat||o===own.shell&&seat!==2
 if(seat){own.gun.visible=false;for(const o of own.jets)o.visible=false}
own.root.visible&&=seat!==2;if(seat)own.dome.visible=false
 cabin.g.visible=seat===3
 if(seat){
  const e=own.root,look3=seat===3?V(portrait?-.32:-.36,portrait?1.475:1.455,portrait?.36:.45):seat===1?V(0,1.47,-.28):V(0,.80,-2.35)
  headY=follow(headY,me.y,seat===3?26:18,dt);nod=follow(nod,me.pitch*(seat===3?.94:seat===2?.8:.6)+own.dive*(seat===3?.8:.4),seat===3?30:9,dt)
  e.updateMatrixWorld();cam.position.copy(look3).applyMatrix4(e.matrixWorld);cam.position.y+=(headY-me.y)*.5
  const g=clamp(own.lean,-.17,.17);cam.rotation.order='YXZ';cam.rotation.set(nod-(seat===3?.075:seat===1?.085:.03)-(portrait?seat===3?.06:.05:0),e.rotation.y-me.turn*(seat===3?.10:.05),seat===3?(me.roll+g)*.82:(me.roll+g*.5)*.45)
  if(seat===3){
   if(cabin.g.parent!==own.body){own.body.add(cabin.g);cabin.coat.copy(paints[own.model])}
   hands=follow(hands,me.turn*1.35+(me.drift?-me.turn*2.1:0)+(me.grounded===false?0:.018*sin(t*23)*quick),11,dt);cabin.rim.rotation.z=-hands
   if(wipe>0||cabin.sweep>0){cabin.sweep=(cabin.sweep||0)+dt*4.6;if(cabin.sweep>PI*2){cabin.sweep=wipe>0?cabin.sweep-PI*2:0}wipe-=dt}
   const arc=1.42-1.25*(1-cos(cabin.sweep||0));cabin.wipers.forEach(a=>{a.rotation.order='XYZ';a.rotation.z=arc>0?-1.42+(1.42-arc)*1.06:-1.42+(1.42-arc)*1.06})
   gauges(me,t)
   // A blade clears whatever it passes over.
   if(cabin.sweep>0){cam.updateMatrixWorld();const wx=max(cam.aspect,1),wy=max(1/cam.aspect,1);for(const a of cabin.wipers){a.updateMatrixWorld();const p=V(0,0,0).applyMatrix4(a.matrixWorld).project(cam),q=V(0,.65,0).applyMatrix4(a.matrixWorld).project(cam),ax=p.x*wx,ay=p.y*wy,bx=q.x*wx-ax,by=q.y*wy-ay,n=bx*bx+by*by;for(let i=drops.length;i--;){const d=drops[i],u=clamp(((d.x-ax)*bx+(d.y-ay)*by)/n,0,1);if(Math.hypot(d.x-ax-bx*u,d.y-ay-by*u)<.09)drops.splice(i,1)}}}
  }
 }
 if(seat===3){const map=Q.rear?cabin.back.texture:cabin.still;if(cabin.glassy.material.map!==map){cabin.glassy.material.map=map;cabin.glassy.material.needsUpdate=true}}
 cam.near=seat===3?.05:.2
 camFov=follow(camFov,(seat?seat===3?(portrait?64:62):portrait?72:60:portrait?63:52)+(seat===3?6*quick:4*quick+11*quick*quick)+(me.power?seat===3?6:10:0)+(me.draft>.2?5*min(1,me.draft):0),me.power?7:4,dt)
 blur=follow(blur,menu?0:clamp((me.v-26)/34,0,1.1)**1.3*.62+(me.power?.5:0),5,dt)
 redness=follow(redness,menu?0:me.burn>0||me.health<.3?1:0,6,dt)
 if(menu){
  const a=.55+sin(t*.16)*.22
  // Over the results the car has to stand clear of the card in the lower half.
  const up=portrait&&menu==='podium',r=up?11.5:portrait?9.4:6.6
  cam.position.set(cx+sin(a)*r*(portrait?-1:1),me.y+(up?3.4:portrait?2.5:1.75),-z+cos(a)*r)
  cam.lookAt(cx+(portrait?.35:1.5),me.y+(up?-2.9:portrait?.55:.95),-z-.3)
  camFov=portrait?56:45
 }
 if(look.beam){const g=heading+me.yaw;beamLight.position.set(cx,me.y+2.3,-z);beamLight.target.position.set(cx+Math.tan(clamp(g,-1.2,1.2))*20,me.y+.75,-z-20)}
 // The lens shivers with what the wheels are really doing: smooth in the air, busy on rough ground.
 {rough=own.buzz||0;const k=(.003+.0065*rough)*quick*(seat?.6:1);if(k){cam.position.x+=k*sin(t*37);cam.position.y+=k*1.3*sin(t*53+1);cam.rotateZ(k*.10*sin(t*29))}}
 if(shake>.01){shake*=exp(-6*dt);cam.position.x+=rnd(.3)*shake;cam.position.y+=rnd(.22)*shake;cam.rotateZ(rnd(.022)*shake)}
 cam.fov=camFov;cam.updateProjectionMatrix()
 sky.position.copy(cam.position);horizon.position.copy(cam.position);horizon.position.y+=30
 sun.target.position.set(Math.round(cx),Math.round(camY),-Math.round(z)-(menu?0:19))
 sun.position.copy(sun.target.position).add(sunFrom)
 shine();torches(t)
 present(t,dt)
}
// Half-float scene, quarter-size bloom, then filmic grade with speed blur in a single pass.
const quad=new T.Mesh(new T.PlaneGeometry(2,2)),flatCam=new T.OrthographicCamera(-1,1,1,-1,0,1);quad.frustumCulled=false
const flatScene=new T.Scene();flatScene.add(quad)
const pass=(uniforms,fragment)=>new T.ShaderMaterial({uniforms,depthTest:false,depthWrite:false,vertexShader:'varying vec2 v,vOrig;void main(){v=vOrig=uv;gl_Position=vec4(position.xy,0.,1.);}',fragmentShader:(fragment.includes('vOrig')?'varying vec2 vOrig;':'varying vec2 v;')+fragment})
const half={type:T.HalfFloatType,depthBuffer:false},full=new T.WebGLRenderTarget(4,4,{type:T.HalfFloatType,samples:2}),ping=new T.WebGLRenderTarget(4,4,half),pong=new T.WebGLRenderTarget(4,4,half)
// Contact shade: half size, worked out from the depth of the finished picture. Six looks around each point,
// turned a little from pixel to pixel, then smoothed by the mix at the end.
const shadeA=new T.WebGLRenderTarget(4,4,{depthBuffer:false}),shadeB=new T.WebGLRenderTarget(4,4,{depthBuffer:false})
const occlude=pass({deep:{value:null},px:{value:new T.Vector2()},lensing:{value:new T.Vector4()}},`uniform sampler2D deep;uniform vec2 px;uniform vec4 lensing;
 float dist(vec2 u){float z=texture2D(deep,u).r*2.-1.;return 2.*lensing.x*lensing.y/(lensing.y+lensing.x-z*(lensing.y-lensing.x));}
 vec3 spot(vec2 u){float d=dist(u);return vec3((u*2.-1.)*lensing.zw*d,-d);}
 void main(){
  float raw=texture2D(deep,v).r;if(raw>.99999){gl_FragColor=vec4(1.);return;}
  vec3 p=spot(v);if(-p.z>85.){gl_FragColor=vec4(1.);return;}
  vec3 r=spot(v+vec2(px.x,0.))-p,l=p-spot(v-vec2(px.x,0.)),u=spot(v+vec2(0.,px.y))-p,b=p-spot(v-vec2(0.,px.y));
  vec3 dx=abs(r.z)<abs(l.z)?r:l,dy=abs(u.z)<abs(b.z)?u:b,n=normalize(cross(dx,dy));
  float turn=6.2832*fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))),occ=0.;
  float size=1.15+(-p.z)*.012;vec2 reach=size/(-p.z)/lensing.zw*.5;reach=min(reach,vec2(.16));
  for(int i=0;i<6;i++){float f=(float(i)+.6)/6.,a=turn+float(i)*2.39996;vec2 q=v+vec2(cos(a),sin(a))*reach*f;vec3 o=spot(q)-p;float d2=dot(o,o),c=max(dot(o,n)-.03-.0016*-p.z,0.);occ+=c/(sqrt(d2)*.55+.12)*max(0.,1.-d2/(size*size*2.2));}
  gl_FragColor=vec4(vec3(clamp(1.-occ/6.*2.1,0.,1.)),1.);
 }`)
const settleAo=pass({m:{value:shadeA.texture},deep:{value:null},px:{value:new T.Vector2()},lensing:occlude.uniforms.lensing},`uniform sampler2D m,deep;uniform vec2 px;uniform vec4 lensing;
 float dist(vec2 u){float z=texture2D(deep,u).r*2.-1.;return 2.*lensing.x*lensing.y/(lensing.y+lensing.x-z*(lensing.y-lensing.x));}
 void main(){float d=dist(v),s=0.,w=0.;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 q=v+vec2(x,y)*1.35*px;float k=exp(-abs(dist(q)-d)*3./(1.+d*.05));s+=texture2D(m,q).r*k;w+=k;}gl_FragColor=vec4(vec3(s/max(w,.001)),1.);}`)
const pick=pass({m:{value:full.texture},px:{value:new T.Vector2()}},'uniform sampler2D m;uniform vec2 px;void main(){vec3 c=vec3(0.);for(int i=0;i<4;i++){vec2 o=vec2(i%2==0?-1.:1.,i<2?-1.:1.);c+=min(texture2D(m,v+o*px).rgb,vec3(12.));}c*=.25;float l=max(c.r,max(c.g,c.b));gl_FragColor=vec4(c*smoothstep(.95,2.1,l),1.);}')
const smear=pass({m:{value:null},px:{value:new T.Vector2()}},'uniform sampler2D m;uniform vec2 px;void main(){vec3 c=texture2D(m,v).rgb*.20;for(int i=1;i<5;i++){float k=float(i),w=.20*exp(-k*k*.11);c+=(texture2D(m,v+px*k*1.6).rgb+texture2D(m,v-px*k*1.6).rgb)*w;}gl_FragColor=vec4(c*.72,1.);}')
const copy=pass({m:{value:full.texture}},'uniform sampler2D m;void main(){gl_FragColor=texture2D(m,v);}')
const grade=pass({ao:{value:null},touch:{value:0},cheap:{value:0},lens:{value:0},seat:{value:0},tint:{value:sprayTone},glass:{value:glass.texture},m:{value:full.texture},g:{value:ping.texture},speed:{value:0},red:{value:0},ev:{value:1},t:{value:0},wide:{value:1},mid:{value:new T.Vector2(.5,.55)}},`uniform sampler2D m,g;
#define v0 vOrig
uniform float speed,red,ev,t,wide,lens,seat,touch,cheap;uniform sampler2D ao;uniform vec2 mid;uniform vec3 tint;uniform sampler2D glass;
vec3 film(vec3 x){x*=.66;return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}
float hh(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*45758.5);}
float cl(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hh(i),hh(i+vec2(1,0)),f.x),mix(hh(i+vec2(0,1)),hh(i+1.),f.x),f.y);}
float fb(vec2 p){return cl(p)*.55+cl(p*2.1+3.)*.3+cl(p*4.3+9.)*.15;}
void main(){vec2 v=v0;vec4 raw=texture2D(m,v);float out_=mix(1.,clamp(raw.a,0.,1.),seat);
// A sheet of water rolls up the glass, folds the picture and breaks apart.
float sheet=0.,foam=0.;if(lens>.01&&out_>.5){vec2 p=vec2(v.x*wide,v.y);float go=1.-lens,n=fb(p*vec2(3.4,2.6)-vec2(0.,go*2.2)),n2=fb(p*vec2(11.,9.)-vec2(0.,go*3.));
 float body=smoothstep(go*1.05-.10,go*1.05+.28,n*.75+n2*.25+.12*(1.-v.y));sheet=body*smoothstep(0.,.18,lens);
 vec2 gr=vec2(fb(p*vec2(3.4,2.6)+vec2(.05,0.)-vec2(0.,go*2.2))-n,fb(p*vec2(3.4,2.6)+vec2(0.,.05)-vec2(0.,go*2.2))-n)/.05;
 v+=gr*.040*sheet+vec2(0.,-.03)*sheet;foam=sheet*smoothstep(.50,.80,n2*.7+n*.4)*lens;}
vec4 wt=texture2D(glass,v0);vec2 bn=vec2(0.);float bm=0.;if(wt.a>.02&&out_>.5){bn=wt.rg/wt.a*2.-1.;bm=smoothstep(.02,.5,wt.a);v=clamp(v0-bn*bm*vec2(.20,.42)+vec2(0.,.10*bm),.003,.997);}
vec2 d=v-mid;float e=smoothstep(.24,.80,length(d*vec2(wide,1.)))*out_;vec4 c4=texture2D(m,v);if(seat>.5&&out_>.5&&c4.a<.5)c4=raw;vec3 c=c4.rgb;
// Each pixel starts its smear at a slightly different place, so the steps melt together and no copies show.
if(speed>.02&&e>.01&&bm<.5){float n=cheap>.5?5.:8.,a=speed*e*.135,w=1.,j=fract(52.9829189*fract(dot(gl_FragCoord.xy+t*37.,vec2(.06711056,.00583715))));for(int i=0;i<8;i++){if(float(i)>=n)break;vec4 q=texture2D(m,v-d*a*(float(i)+j)/n);float k=mix(1.,step(.5,q.a),seat);c+=q.rgb*k;w+=k;}c/=w;}
if(touch>.5&&seat<.5)c*=mix(vec3(.10,.085,.10),vec3(1.),mix(texture2D(ao,v).r,1.,clamp(e*speed*1.6,0.,.85)));
if(bm>0.){float rim=length(bn);c=mix(c,c*1.16+.05,bm)*mix(1.,1.-.42*smoothstep(.74,1.,rim),bm);c+=bm*vec3(1.1,1.05,.98)*(smoothstep(.55,.9,dot(bn,normalize(vec2(-.5,.8))))*smoothstep(1.,.8,rim)*.75+.10*smoothstep(.3,.9,-bn.y));}
c=mix(c,tint*(.75+.5*sheet),foam*.5);
c+=texture2D(g,v).rgb*.42;c=film(c*ev);
float l=dot(c,vec3(.3,.59,.11));
// Dirt in sunlight is tan, not orange: calm the strongest oranges and leave paint, fire and sky alone.
float dirt=smoothstep(.10,.42,c.r-c.b)*smoothstep(.20,.42,c.g/max(c.r,.001))*(1.-smoothstep(.72,.95,l));c=mix(c,mix(vec3(l),c,.74)*vec3(1.,1.015,1.05),dirt*.8);
c=mix(vec3(l),c,1.08);c=mix(c,c*c*(3.-2.*c),.62);c*=mix(vec3(.93,.985,1.09),vec3(1.045,1.005,.95),smoothstep(.02,.62,l));
float vg=smoothstep(1.18,.38,length((v-.5)*vec2(1.15,1.05)));c*=mix(.66,1.,vg);
c=mix(c,vec3(.75,.06,.02)*(.3+l),red*(1.-vg)*(.75+.25*sin(t*9.)));
c=pow(max(c,0.),vec3(1./2.2));c+=(fract(sin(dot(gl_FragCoord.xy+t,vec2(12.9898,78.233)))*43758.5453)-.5)*.012;
gl_FragColor=vec4(c,1.);}`)
const pace=governor();export const paced=()=>pace.locked
export const rest=dt=>pace.idle(dt)
export const retry=()=>{if(pace.fresh())resize()}
let W=1,H=1,count=0,told=()=>{}
renderer.info.autoReset=false
function blit(m,to){quad.material=m;renderer.setRenderTarget(to);renderer.render(flatScene,flatCam)}
function present(t,dt){
 // Drop resolution, never smoothness, when a device cannot keep up; on Auto, step down a level if that is not enough.
 const change=pace.tick(dt,auto||level==='low',level==='least')
 if(change?.down){const to=below(change.down);apply(to);told(to)}
 else if(change)resize()
 finish_(t)
}
function finish_(t){
 count++;renderer.info.reset()
 if(cabin.g.visible&&Q.rear&&count%3===0){
  const r=racerOf(me);cabin.g.visible=false;r.root.visible=false;const auto0=renderer.shadowMap.autoUpdate;renderer.shadowMap.autoUpdate=false
  cabin.rear.position.set(road(me.z)+me.x,me.y+1.75,-me.z+1.2);cabin.rear.rotation.set(0,-angle(me.z)+PI-me.yaw*.6,0,'YXZ');sky.position.copy(cabin.rear.position);cabin.rear.updateMatrixWorld()
  renderer.setRenderTarget(cabin.back);renderer.render(scene,cabin.rear);renderer.shadowMap.autoUpdate=auto0;cabin.g.visible=r.root.visible=true;sky.position.copy(cam.position)
 }
 renderer.shadowMap.autoUpdate=Q.every===1||count%Q.every===0
 for(const g of twisters)if(g.visible){const u=g.core.material.uniforms;cam.updateMatrixWorld();u.eye.value.copy(cam.position).sub(g.position);u.vp.value.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse).multiply(g.matrixWorld);const near=Math.hypot(u.eye.value.x,u.eye.value.z)<34;const side=near?T.BackSide:T.FrontSide;if(g.core.material.side!==side)g.core.material.side=side;g.core.material.depthTest=true}
 renderer.setRenderTarget(full);renderer.render(scene,cam)
 if(Q.mirror&&ponds().some(p=>p.z>me.z-20&&p.z<me.z+170)){blit(copy,mirror);mirrorVP.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse)}
 if(Q.deep){
  const h=cam.projectionMatrix.elements;occlude.uniforms.lensing.value.set(cam.near,cam.far,1/h[0],1/h[5]);occlude.uniforms.deep.value=settleAo.uniforms.deep.value=full.depthTexture
  occlude.uniforms.px.value.set(1/W,1/H);settleAo.uniforms.px.value.set(1/shadeA.width,1/shadeA.height);blit(occlude,shadeA);blit(settleAo,shadeB)
 }
 if(Q.bloom){
  pick.uniforms.px.value.set(1/W,1/H);blit(pick,ping)
  smear.uniforms.m.value=ping.texture;smear.uniforms.px.value.set(4/W,0);blit(smear,pong)
  smear.uniforms.m.value=pong.texture;smear.uniforms.px.value.set(0,4/H);blit(smear,ping)
 }
 renderer.setRenderTarget(glass);renderer.setClearColor(0,0);renderer.clear();if(drops.length)renderer.render(glassScene,flatCam);renderer.setClearColor(look.fog,1)
 const u=grade.uniforms;u.speed.value=blur;u.ao.value=shadeB.texture;u.touch.value=Q.deep?1:0;u.cheap.value=Q.lite?1:0;u.red.value=redness;u.lens.value=film;u.seat.value=cabin.g.visible?1:0;u.ev.value=look.exposure*(posing&&look.stars?1.45:1)*(1-(look.stars?0:.16)*gloom)*(1+strike*.9);u.t.value=t%60;u.wide.value=min(1.6,cam.aspect);blit(grade,null)
}
function resize(){
 cam.aspect=innerWidth/innerHeight
 const ratio=min(devicePixelRatio,Q.dpr,Math.sqrt(Q.px/(innerWidth*innerHeight)))*pace.scale
 renderer.setSize(innerWidth*ratio,innerHeight*ratio,false);W=canvas.width;H=canvas.height
 full.setSize(W,H);if(Q.deep){shadeA.setSize(max(1,W>>1),max(1,H>>1));shadeB.setSize(max(1,W>>1),max(1,H>>1))}mirror.setSize(max(1,W>>1),max(1,H>>1));ping.setSize(max(1,W>>2),max(1,H>>2));pong.setSize(max(1,W>>2),max(1,H>>2));glass.setSize(max(1,W>>1),max(1,H>>1))
 cam.updateProjectionMatrix()
}
// A first guess from the device; the frame timer corrects it within seconds.
function guess(){
 const n=navigator,phone=/Android|iPhone|iPad|Mobile/i.test(n.userAgent)||n.maxTouchPoints>1&&/Mac/.test(n.platform),mem=n.deviceMemory||0,cores=n.hardwareConcurrency||4
 let gpu='';try{const g=renderer.getContext(),x=g.getExtension('WEBGL_debug_renderer_info');gpu=String(g.getParameter(x?x.UNMASKED_RENDERER_WEBGL:g.RENDERER))}catch{}
 if(/swiftshader|llvmpipe|software|basic render/i.test(gpu))return 'least'
 if(phone)return /iPhone|iPad|Mac/.test(n.userAgent)?(cores<6&&!/iPad/.test(n.userAgent)?'medium':'high'):mem>=8?'high':mem>=4?'medium':'low'
 return /RTX|RX [5-9]\d{3}|Apple M|Arc/i.test(gpu)?'ultra':mem&&mem<=4||cores<=2?'low':/Intel/i.test(gpu)||mem&&mem<8?'medium':'high'
}
const thrifty=()=>{const c=navigator.connection;return !!c&&(c.saveData||/2g|3g/.test(c.effectiveType||''))}
// n levels down, but never past the last.
const ladder=['ultra','high','medium','low','least'],below=n=>ladder[min(ladder.length-1,ladder.indexOf(level)+n)]
function apply(name){
 level=name;Q=levels[name];pace.reset();fine.value=Q.lite?0:1
 for(const m of priced){price(m);m.needsUpdate=true}
 ambient(0);sun.castShadow=Q.shadow>0
 full.samples=Q.samples;full.dispose();full.depthTexture?.dispose();full.depthTexture=Q.deep?new T.DepthTexture(4,4,T.UnsignedIntType):null;preheat();served();ping.dispose();if(!Q.bloom){renderer.setRenderTarget(ping);renderer.setClearColor(0,1);renderer.clear();renderer.setRenderTarget(null);renderer.setClearColor(look.fog)}
 if(Q.shadow)sun.shadow.mapSize.set(Q.shadow,Q.shadow);sun.shadow.map?.dispose();sun.shadow.map=null
 for(const t of Object.values(kit))if(t.isTexture&&t.anisotropy!==Q.aniso){t.anisotropy=Q.aniso;t.needsUpdate=true}
 for(const id of [...chunks.keys()])scrap(id);resize();stream(me?me.z:0,true)
 if(!trying)upgrade(auto&&thrifty()?0:Q.pack)
}
// 'auto' or a level name. Returns the level in use; the callback hears about automatic changes.
export function setQuality(name,heard){if(heard)told=heard;auto=!levels[name];trying=auto||name==='low';apply(auto?guess():name);if(me)fit();return level}
// Time a few real frames before anyone has to drive through them, and step down until they come fast enough.
// Reading one pixel back makes the graphics chip finish first, so this is its true speed.
let trying=false
export function fit(){
 if(trying){
  const gl=renderer.getContext(),px=new Uint8Array(4)
  for(;;){
   let best=1e9;for(let i=0;i<4;i++){const a=performance.now();count=0;finish_(0);gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,px);const ms=performance.now()-a;if(i)best=min(best,ms);if(i&&best>400)break}
   trial=best;if(best<24||level==='least')break
   apply(below(best>150?2:1))
  }
  trying=false;upgrade(auto&&thrifty()?0:Q.pack)
 }
 return level
}
let trial=0
export const quality=()=>level
addEventListener('resize',()=>{pace.reset();resize()})
setTrack(0)
// Light baked from the sky lives only in graphics memory. Bake it again if the phone took that away.
canvas.addEventListener('webglcontextrestored',()=>{const n=scenic;skies.length=0;oven=null;preheat();served();scenic=-1;setTrack(n);resize()})

// Draw every effect once behind the loading screen. Phones build each one on first use, and that
// used to land as a freeze on the first explosion.
export function warm(){
 if(!me)return
 const x=cam.position.x,y=cam.position.y,z=cam.position.z-14,shown=[],show=o=>{if(!o.visible){o.visible=true;shown.push(o)}}
 explode(x,y,z,true);sparks(x,y,z,4);drench(x,y,z,1,40,3);hot.emit(x,y,z,0,1,0,.1,0,1,0xffb14a);ripple(x,z,1);mist.emit(x,y,z,0,0,0,1,0,1,sprayTone,.1);wetDrop(0,0,.05);film=.5
 for(const r of racers)for(const o of [r.root,r.dome,r.gun,r.plow,...r.jets,...r.glow])show(o)
 for(const g of twisters){show(g);g.core.material.uniforms.grow.value=1;g.position.set(x,y-20,z-60)}
 for(const o of [flotsam,bolt,cabin.g,...waves,...shots])show(o)
 effects(.016);flotsam.count=44;finish_(0)
 for(const o of shown)o.visible=false
 resetView()
}
// Numbers for the optional diagnostics panel. Reading them costs nothing until somebody asks.
export function vitals(){const r=racerOf(me),i=renderer.info;return {level,auto,trial,scale:pace.scale,ms:pace.ms,locked:pace.locked,capped:pace.capped,w:W,h:H,calls:i.render.calls,tris:i.render.triangles,textures:i.memory.textures,geometries:i.memory.geometries,lean:r?.lean||0,dive:r?.dive||0,buzz:r?.buzz||0}}
