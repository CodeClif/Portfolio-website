import * as T from './three.js'
import {road,angle,base,hill,ground,closed as walled,track,finish,useTrack} from "./physics.mjs"
import {icons,itemColours} from "./icons.js"
const $=s=>document.querySelector(s),canvas=$('canvas')
const {sin,cos,PI,abs,min,max,pow,exp}=Math, V=(...v)=>new T.Vector3(...v),clamp=T.MathUtils.clamp
let seed=6093
const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
const renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'})
const scene=new T.Scene(),cam=new T.PerspectiveCamera(54,1,.13,410)
scene.fog=new T.FogExp2(0xf4ccae,.011)
renderer.shadowMap.enabled=true
renderer.shadowMap.type=T.PCFShadowMap
const sun=new T.DirectionalLight(0xffe0c9,3.57)
const air=new T.HemisphereLight(0xe9dceb,0xb36d56,1.18)
scene.add(sun,sun.target,air)
sun.castShadow=true
Object.assign(sun.shadow.camera,{left:-39,right:39,bottom:-41,top:41,near:1,far:160})
sun.shadow.mapSize.set(1024,1024);sun.shadow.bias=-.00045;sun.shadow.normalBias=.045
function tex(w,h,fn){
 const b=document.createElement('canvas');b.width=w;b.height=h
 fn(b.getContext('2d'),w,h)
 let m=new T.CanvasTexture(b);m.colorSpace=T.SRGBColorSpace;m.wrapS=m.wrapT=T.RepeatWrapping;m.anisotropy=4;return m
}
function noise(c,w,h,rock){
 c.fillStyle=rock?'#985441':'#ca8d64';c.fillRect(0,0,w,h)
 for(let scale=4;scale<=w;scale*=2){
 let b=document.createElement('canvas');b.width=scale;b.height=rock?min(h,scale*2):max(4,scale/2)
 let ctx=b.getContext('2d'),img=ctx.createImageData(b.width,b.height)
 for(let i=0;i<img.data.length;i+=4){img.data[i]=img.data[i+1]=img.data[i+2]=255*random();img.data[i+3]=255}
 ctx.putImageData(img,0,0);c.globalCompositeOperation='overlay';c.globalAlpha=rock?.29:.085;c.drawImage(b,0,0,w,h)
 }
 c.globalCompositeOperation='source-over';c.globalAlpha=1
 if(!rock){
 let before=c.getImageData(0,0,w,h)
 for(let j=0;j<h;j++)for(let i=0;i<w;i++){
 let idx=(j*w+i)*4,g=before.data[idx+1]
 let fade=Math.min(1,j/65,(h-j)/65,i/30,(w-i)/30)
 for(let k=0;k<3;k++)before.data[idx+k]=before.data[idx+k]*fade+[202,141,100][k]*(1-fade)
 }
 c.putImageData(before,0,0)
 }
 if(rock){
 for(let i=0;i<85;i++){let y=random()*h;c.fillStyle='#340f063b';c.fillRect(0,y,w,random()*5);c.fillStyle='#ffbd7838';c.fillRect(0,y-1,w,1)}
 }else{
 for(let i=0;i<135;i++){
 let x=w*random();c.fillStyle='#5e30120a';c.fillRect(x,0,random()*8,h)
 }
 for(let j of [-5,-3,-1,1,3,5]){
 for(let i=0;i<23;i++){
 let x=w*(.5+j/16)+(random()-.5)*43
 c.fillStyle='#5926120a';c.fillRect(x,0,random()*14,h)
 }
 }
 for(let i=0;i<14000;i++){
 let x=w*random(),y=h*random(),r=pow(random(),5)*3
 c.fillStyle='#421d1545';c.fillRect(x,y,r*1.8,r);c.fillStyle='#ffebb867';c.fillRect(x,y-r,r,r*.5)
 }
 }
}
const dirt=tex(1024,1024,(...v)=>noise(...v,false)),stone=tex(512,512,(...v)=>noise(...v,true))
const basic=o=>new T.MeshBasicMaterial(o),lit=o=>new T.MeshStandardMaterial(o)
const loadMap=async path=>{
 const map=await new T.TextureLoader().loadAsync(new URL(path,import.meta.url).href)
 map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;return map
}
const [livery,crag]=await Promise.all([loadMap('paint.jpg'),loadMap('crag.jpg')])
crag.wrapS=crag.wrapT=T.MirroredRepeatWrapping
const earth=lit({map:dirt,vertexColors:true,roughness:1}),sandstone=lit({map:tex(512,512,(c,w,h)=>{
 c.drawImage(stone.image,0,0,w,h)
 c.globalCompositeOperation='soft-light'
 c.drawImage(crag.image,0,0,w,h)
 c.globalCompositeOperation='overlay';c.globalAlpha=.4;c.drawImage(stone.image,0,0,w,h)
}),vertexColors:true,bumpMap:stone,bumpScale:.24,roughness:1,side:T.DoubleSide})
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
const cube=new T.BoxGeometry(),cyl=new T.CylinderGeometry(1,1,1,12),rockGeo=new T.DodecahedronGeometry(1,0)
const patina=tex(512,512,(c,w,h)=>{
 c.fillStyle='#fff';c.fillRect(0,0,w,h)
 for(let i=0;i<11000;i++){
 let x=random()*w,y=random()*h
 c.fillStyle=i%5?'#31140869':'#190a09af';c.fillRect(x,y,random()*6,random()*3)
 }
 for(let i=0;i<80;i++){c.fillStyle='#37171748';c.fillRect(w*random(),h*random(),random()*60,random()*2)}
 let g=c.createLinearGradient(0,0,0,h);g.addColorStop(0,'#54271342');g.addColorStop(.2,'#ffffff00');g.addColorStop(.7,'#ffffff00');g.addColorStop(1,'#35140878')
 c.fillStyle=g;c.fillRect(0,0,w,h)
})
// A warm sky reflected in the enamel and exposed metal.
const reflection=tex(512,256,(ctx,w,h)=>{
 let g=ctx.createLinearGradient(0,0,0,h)
 for(let [p,color] of [[0,'#a1c0e7'],[.32,'#fff5ec'],[.42,'#ffc89b'],[.475,'#995442'],[.48,'#461e13'],[.62,'#b48668'],[1,'#331913']])g.addColorStop(p,color)
 ctx.fillStyle=g;ctx.fillRect(0,0,w,h)
 for(let j=0;j<83;j++){ctx.fillStyle=random()<.5?'#2f1916aa':'#562319cc';ctx.fillRect(random()*w,104+random()*20,random()*27,14+random()*30)}
 ctx.fillStyle='#fff';ctx.fillRect(36,68,90,29);ctx.fillRect(256,40,75,45)
})
reflection.mapping=T.EquirectangularReflectionMapping
const bodyMat=lit({map:patina,vertexColors:true,roughness:.29,metalness:.47,envMap:reflection,envMapIntensity:1.05}),grit=new T.MeshLambertMaterial({vertexColors:true})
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
function decal(p,text,x,y,z,w,h,color='#fff1bd',bg='#1c1717'){
 const map=tex(256,96,c=>{
 c.fillStyle=bg;c.fillRect(0,0,256,96);c.strokeStyle=color;c.lineWidth=4;c.strokeRect(4,4,248,88)
 c.fillStyle=color;c.textAlign='center';c.font='italic 900 75px Arial';c.fillText(text,128,75,237)
 })
 let m=mesh(p,panel,basic({map,color:0xb6a193}),x,y,z,false);m.scale.set(w,h,1);return m
}
function shadow(p,w,h){
 let m=mesh(p,panel,basic({map:soot,color:0x230d08,transparent:true,opacity:.9,depthWrite:false}),0,.039,0,false)
 m.rotation.x=-PI/2;m.scale.set(w,h,1);return m
}
function wheel(){
 let b=batch()
 b.tube(rubber,.508,[-.27,0,0],[.27,0,0])
 for(let s of [-1,1]){
 const axle=(color,r,x,w)=>b.tube(color,r,[x*s,0,0],[(x+w)*s,0,0])
 axle(black,.43,.27,.018);axle(iron,.315,.29,.013);axle(black,.268,.304,.014);axle(alloy,.096,.32,.034)
 for(let i=0;i<26;i++){
 let a=i*PI/13,sy=sin(a),cz=cos(a)
 b.box(i%2?0x272529:0x2b2426,s*.154,.527*sy,.527*cz,.272,.087,.075,-a,0,s*.32)
 if(i%2===0)b.box(iron,s*.32,.18*sy,.18*cz,.04,.055,.16,-a)
 }
 }
 return b.build(new T.Group()).geometry
}
const tyreFinish=lit({map:patina,vertexColors:true,roughness:.8}),tireGeo=wheel(),tailLamp=basic({color:0xff2438}),lens=new T.SphereGeometry(.068,9,7)
const glow=basic({map:soot,transparent:true,color:0xff1300,opacity:.13,blending:T.AdditiveBlending,depthWrite:false})
const palette=[0xae1026,0xe59e24,0x078e88,0x182d76,0x24222a]
function buggy(i){
 let root=group(),body=group(root),b=batch(),wheels=[],paint=palette[i],truck=i===2||i===4
 shadow(root,3.8,5.4)
 b.box(black,0,.68,0,1.76,.38,3.85)
 if(i===1||i===3){
 let roof=decal(body,i===1?'23':'58',0,1.925,-.25,1.16,1.33,'#3d2d29','#f9deb0')
 roof.rotation.x=-PI*.5
 }
 if(i===2||i===4){
 b.box(iron,0,1.85,.49,1.5,.04,.42)
 b.box(paint,0,1.18,1.33,1.83,.32,.98)
 for(let side of [-1,1]){
 b.tube(paint,.078,[side*.76,1.82,.55],[side*.93,1.2,1.66])
 b.box(iron,side*.93,.68,.25,.19,.09,2.38)
 }
 }
 b.box(paint,0,1.03,-.33,1.94,.43,3.22)
 b.box(0x161820,0,1.43,-.29,1.57,.65,1.79)
 b.box(paint,0,1.82,-.29,1.62,.1,1.95)
 b.box(black,0,1.88,-.29,1.15,.028,1.8)
 b.box(paint,0,1.9,-.29,1.5,.024,1.8)
 b.box(iron,0,.61,1.26,2.49,.18,.17)
 b.box(paint,0,.94,1.79,2.07,.32,.23)
 b.box(black,0,.92,1.922,1.97,.24,.04)
 b.box(black,0,.65,1.96,1.5,.14,.14)
 b.box(iron,0,.46,1.53,.78,.29,.64)
 b.box(black,0,1.2,1.21,1.19,.57,1.02)
 b.box(iron,0,1.5,1.24,.5,.17,.82)
 b.tube(iron,.24,[0,1.27,1.71],[0,1.27,1.82])
 b.tube(black,.19,[0,1.27,1.82],[0,1.27,1.84])
 for(let j=-3;j<=3;j++)b.box(alloy,j*.046,1.27,1.85,.012,.25,.01)
 for(let s of [-1,1]){
 for(let f of [-1,1]){
 let w=mesh(root,tireGeo,tyreFinish,s*1.21,.56,f*1.34);wheels.push(w)
 b.box(paint,s*1.00,1.18,1.34*f,.25,.11,1.04,0,0,-s*.13)
 b.tube(iron,.071,[0,.51,f*1.34],[s*1.22,.55,f*1.34])
 b.tube(black,.055,[s*.88,1.16,f*1.18],[s*.81,1.83,f*.91-.29])
 }
 b.tube(iron,.05,[s*.74,1.79,.53],[s*.99,1.02,1.76])
 b.tube(paint,.045,[s*.87,1.81,.54],[s*1.05,1.05,1.68])
 b.tube(iron,.044,[s*.95,.88,1.85],[s*.31,.45,1.91])
 b.tube(black,.057,[s*.95,.57,1.89],[s*.39,.38,1.95])
 b.box(iron,s*1.08,1.42,-.96,.3,.18,.15)
 for(let j=0;j<2;j++){
 b.tube(alloy,.044,[s*(.24+j*.11),1.46,1.49],[s*(.24+j*.11),1.31,1.74])
 b.tube(iron,.086,[s*.35,1.37,1.3],[s*.66,1.44+j*.04,1.51+j*.11])
 b.tube(alloy,.104,[s*.66,1.44+j*.04,1.51+j*.11],[s*.68,1.46+j*.04,1.57+j*.11])
 b.tube(black,.083,[s*.68,1.46+j*.04,1.57+j*.11],[s*.68,1.46+j*.04,1.58+j*.11])
 }
 for(let j of [.53,.79]){
 b.tube(iron,.107,[j*s,.94,1.92],[j*s,.94,1.96])
 mesh(body,lens,tailLamp,j*s,.94,1.99,false)
 mesh(body,panel,glow,j*s,.94,2.07,false).scale.set(.55,.55,1)
 }
 b.tube(alloy,.095,[s*.51,.67,1.73],[s*.52,.64,2.13])
 b.tube(black,.076,[s*.52,.64,2.13],[s*.52,.64,2.14])
 }
 if(truck||i===1){
 b.box(paint,0,1.29,.96,1.78,.39,1.6)
 b.box(black,0,1.48,.82,1.58,.46,1.52)
 for(let side of [-1,1])b.tube(paint,.07,[side*.86,1.84,.45],[side*.91,1.06,1.76])
 if(i===1)b.box(iron,0,1.76,.56,1.64,.064,.26)
 for(let j=0;j<5;j++)b.box(black,0,1.14+j*.122,1.81-j*.186,1.63,.09,.13)
 }else if(i===3){
 for(let s of [-1,1])b.box(iron,s*.73,1.55,1.61,.08,1,.15)
 b.box(paint,0,2,1.67,2.7,.12,.56,-.15)
 for(let s of [-1,1]){
 b.box(paint,1.34*s,2,1.67,.055,.26,.69)
 b.tube(paint,.047,[.81*s,.97,1.87],[.15*s,1.79,.63])
 }
 b.box(0xeb4431,0,1.74,.78,1.2,.06,.2);decal(body,'58',0,.93,2.014,.58,.29,'#ffe9c1','#242339')
 }else{
 for(let j=-2;j<=2;j++){
 b.tube(black,.124,[j*.288,2,-.7],[j*.288,2,-.51])
 b.tube(iron,.087,[j*.288,2,-.73],[j*.288,2,-.7])
 }
 }
 if(!i){
 for(let s of [-1,1]){
 for(let j=0;j<3;j++){
 let a=.41+j*.18
 b.tube(iron,.083,[s*a,1.25,1.44],[s*a,1.47,1.63])
 b.tube(alloy,.082,[s*a,1.47,1.63],[s*a,1.48,1.71])
 b.tube(black,.057,[s*a,1.48,1.71],[s*a,1.49,1.73])
 }
 for(let j=0;j<5;j++)b.box(alloy,s*(.38+j*.13),.81,1.962,.024,.026,.02)
 b.tube(iron,.026,[s*.13,1.96,-.54],[s*.82,1.91,.52])
 b.tube(iron,.026,[s*.84,1.91,-.48],[s*.84,1.91,.53])
 }
 b.tube(black,.014,[.91,1.07,1.36],[1,2.47,1.73])
 
 }
 if(!i){
 for(let side of [-1,1]){
 for(let n=0;n<2;n++){
 const x=side*(.73+n*.155),y=1.58-n*.18
 b.tube(iron,.127,[x,y-.38,.4],[x,y,1.58])
 b.tube(alloy,.129,[x,y,1.58],[x,y+.01,1.61])
 b.tube(black,.107,[x,y+.01,1.61],[x,y+.016,1.64])
 }
 b.tube(iron,.024,[side*.34,.35,2.04],[side*.9,.71,1.86])
 }
 b.add(new T.TorusGeometry(.085,.023,6,18),paint,.39,.32,2.07,1,1,1)
 b.box(paint,0,1.587,1.24,.52,.046,.84)
 for(let k=-1;k<=1;k++){
 b.tube(alloy,.081,[k*.16,1.49,1.62],[k*.16,1.49,1.676])
 b.tube(black,.063,[k*.16,1.49,1.676],[k*.16,1.49,1.69])
 }
 }
 if(i===1||i===3){
 for(let side of [-1,1]){
 for(let k=0;k<5;k++)mesh(body,cube,tailLamp,side*(.51+.069*k),.96,2.044,false).scale.set(.047,.1,.018)
 b.box(black,side*.87,1.25,.18,.095,.67,2)
 const sideNo=decal(body,i===1?'23':'58',side*.98,1.06,-.05,1.25,.51,i===1?'#292327':'#ddd0ae',i===1?'#efb23e':'#1a2462')
 sideNo.rotation.y=side*PI/2
 }
 }
 if(!i)decal(body,'DF-0'+(i||7),0,.92,1.974,.62,.235)
 let shell=b.build(body)
 if(!i){
 // Map the supplied buggy finish onto each rigid panel. Leave running gear independent.
 const {position:v,uv,normal:n}=shell.geometry.attributes
 const factors=[]
 for(let j=0;j<v.count;j++){
 let x=v.getX(j),y=v.getY(j),z=v.getZ(j)
 let u=102+x*(66+z*4.2),top=116-(y-.94)*69.4+(z-1.92)*14
 if(y>=1.8&&y<1.95&&Math.abs(x)<.84){
 u=102+x*52;top=19+7.8*(z+.29)
 }
 if(y>1.53&&y<1.63&&Math.abs(x)<.28&&z>.79){u=102+x*67;top=55+14*(z-1.24)}
 let valid=top>10&&top<163&&Math.abs(u-102)<(top<30?42:top<70?56:top<122?76:45)
 let amount=valid&&y<1.95&&z> -1.5&&Math.abs(x)<1.04?.81:0
 factors.push(amount,u/204,1-top/180)
 }
 shell.geometry.setAttribute('finishUV',new T.Float32BufferAttribute(factors,3))
 shell.material=bodyMat.clone()
 shell.material.onBeforeCompile=shader=>{
 shader.uniforms.lacquer={value:livery}
 shader.vertexShader='attribute vec3 finishUV; varying vec3 projected;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nprojected=finishUV;')
 shader.fragmentShader='uniform sampler2D lacquer; varying vec3 projected;\n'+shader.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\nvec3 coat=texture2D(lacquer,projected.yz).rgb;diffuseColor.rgb=mix(diffuseColor.rgb,coat*1.88,projected.x);')
 }
 }
 return {root,body,wheels}
}
const racers=palette.map((_,i)=>buggy(i))
const dust=Array.from({length:180},()=>({position:V(),visible:false}))
// Render the entire dust trail in one instanced draw call.
const smokeGeo=new T.InstancedBufferGeometry().copy(panel)
const centers=new T.InstancedBufferAttribute(new Float32Array(dust.length*4),4)
const spin=new T.InstancedBufferAttribute(new Float32Array(dust.length*2),2)
smokeGeo.setAttribute('centerSize',centers);smokeGeo.setAttribute('spinAlpha',spin)
const smoke=new T.Mesh(smokeGeo,new T.ShaderMaterial({
 transparent:true,depthWrite:false,uniforms:{light:{value:1},cloud:{value:cloud},tint:{value:new T.Color(.89,.666,.46)}},
 vertexShader:`attribute vec4 centerSize;attribute vec2 spinAlpha; varying vec2 st;varying float opacity;
 void main(){float c=cos(spinAlpha.x),s=sin(spinAlpha.x);
 vec4 p=viewMatrix*vec4(centerSize.xyz,1.);
 p.xy+=mat2(c,-s,s,c)*position.xy*centerSize.w;
 st=uv;opacity=spinAlpha.y;gl_Position=projectionMatrix*p;}`,
 fragmentShader:`uniform sampler2D cloud;uniform float light;uniform vec3 tint;varying vec2 st;varying float opacity;
 void main(){gl_FragColor=vec4(tint*light,opacity*texture2D(cloud,st).a*smoothstep(.35,.58,st.y));}`
}))
smoke.frustumCulled=false;scene.add(smoke)
const sky=new T.Mesh(new T.SphereGeometry(340,30,18),new T.ShaderMaterial({
 side:T.BackSide,depthWrite:false,
 uniforms:{low:{value:new T.Color()},high:{value:new T.Color()},puffs:{value:new T.Color()},halo:{value:new T.Color()},stars:{value:0}},
 vertexShader:'varying vec3 v;void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
 fragmentShader:`varying vec3 v;uniform vec3 low,high,puffs,halo;uniform float stars;
 float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
 float n(vec2 p){vec2 f=fract(p),i=floor(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);}
 void main(){
 vec3 d=normalize(v);
 vec2 q=d.xz/max(.02,d.y)*.88;
 float vapour=.55*n(q)+.27*n(q*2.1)+.13*n(q*4.3)+.08*n(q*9.);
 vec3 col=mix(low,high,smoothstep(.045,.42,d.y));
 col=mix(col,puffs,smoothstep(.31,.63,vapour)*(1.-stars*.55));
 vec2 cell=floor(d.xy*150.);
 col+=stars*step(.9965,hash(cell+floor(d.z*9.)))*smoothstep(.12,.4,d.y)*hash(cell+3.);
 float a=length(d-normalize(vec3(.06,.245,-1.)));
 col+=halo*exp(-a*3.2)+stars*vec3(.95,.95,.86)*smoothstep(.045,.040,a);
 gl_FragColor=vec4(col,1.);}`
}))
scene.add(sky)
const skyline=tex(1024,256,(c,w,h)=>{
 for(let j=0;j<3;j++){
 for(let i=0;i<22;i++){
 let x=random()*w,a=8+random()*35,y=78+random()*86+j*32
 c.fillStyle=['#ecd6be','#ebcdb1','#e8c4a6'][j]
 c.beginPath();c.moveTo(x-a,h)
 for(let k=h;k>y;k-=5)c.lineTo(x-a*(.7+(k-y)/320)-random()*4,k)
 for(let k=y;k<h;k+=5)c.lineTo(x+a*(.68+(k-y)/310)+random()*4,k)
 c.fill()
 }
 }
 c.globalCompositeOperation='source-atop'
 let haze=c.createLinearGradient(0,0,0,h);haze.addColorStop(0,'#fffefa55');haze.addColorStop(.45,'#ffeabb25');haze.addColorStop(.82,'#f4ccae');c.fillStyle=haze;c.fillRect(0,0,w,h)
 c.globalCompositeOperation='source-over'
 c.filter='blur(3px)';c.drawImage(c.canvas,0,0)
})
skyline.wrapT=T.ClampToEdgeWrapping
const horizon=mesh(scene,new T.CylinderGeometry(280,280,100,64,1,true),basic({map:skyline,transparent:true,side:T.BackSide,fog:false,depthWrite:false}),0,25,0,false)
horizon.renderOrder=-2
skyline.repeat.x=5
const brushTexture=tex(128,128,c=>{
 for(let i=0;i<230;i++){
 let angle=random()*PI,r=random()**.55
 let x=64+60*r*cos(angle),y=109-85*r*sin(angle)+random()*14
 c.strokeStyle=['#655e3d','#897954','#343222','#514326'][i%4]
 c.lineWidth=.5+random()*.86;c.beginPath();c.moveTo(64+random()*18-9,119);c.quadraticCurveTo(x,105,x,y);c.stroke()
 c.fillStyle=c.strokeStyle;c.fillRect(x-2,y,4,5)
 }
})
const brush=new T.MeshLambertMaterial({map:brushTexture,alphaTest:.26,side:T.DoubleSide,vertexColors:true})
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
flag(racers[0].body,1,2.47,1.73,.55,.29)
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
// Eroded sandstone towers with separate horizontal strata and vertical fissures.
function mesa(p,x,z,r,h,far){
 const sides=far?17:29,rows=far?19:40,k=random()*9,phase=random()*5,y0=base(z)-4
 let g=surface(sides,rows,(i,j)=>{
 let u=j/rows,a=2*PI*i/sides,band=sin(j*1.91+k)*.036+.047*cos(j*.8+phase)+.028*cos(j*3+k)
 let crack=.072*cos(6*a+phase+u)+.046*sin(13*a+u*2+k)+.09*cos(a*3+phase)
 let rad=r*(1.08-.29*u+crack+band*.58+.06*sin(a*5+phase)+.026*cos(j*.76+a)+.018*sin(7*a+8*u)+.019*sin(18*a+j*.6))
 let cap=j===rows
 let x1=cos(a)*rad,z1=sin(a)*rad
 let y=y0+h*u+.19*sin(a*3+phase+u)+.12*sin(i*2*PI/sides*9)+.09*sin(j+k)
 if(cap){x1*=.03;z1*=.03;y+=.11}
 return [x+x1,y,-z+z1,i/sides*Math.round(max(3,r*.65)),y*.126,.95+.13*sin(j*1.91+k)+.09*sin(a*8+k)+.1*sin(j*.83+phase)]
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
const shared=new Set([panel,cube,lens])
function scrap(id){
 const {p}=chunks.get(id);chunks.delete(id);scene.remove(p)
 p.traverse(o=>{if(o.geometry&&!shared.has(o.geometry))o.geometry.dispose()})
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
function section(id){
 seed=(id+79)*921
 let start=id*64,p=group(),b=batch(),sc=batch(),bush=batch()
 chunks.set(id,{start,p})
 let floor=surface(56,64,(i,j)=>{
 let z=start+64-j,x=(i-28)*(abs(i-28)<=10?1:1+(abs(i-28)-10)*.12)
 let edge=clamp((abs(x)-8)/3,0,1),slope=.38+.22*sin(z/12+x*.12)+.13*sin(x*2+z*.5)
 let y=ground(x,z)*(1-edge)+edge*(base(z)+slope+abs(x)*.023+.32*cos(z*.47+x))
 let light=.93-edge*(.31+.09*sin(z*.31+x*2))+.025*sin(z*.63+x)
 return [road(z)+x,y-.036,-z,.5+x/21,z/21,light]
 })
 mesh(p,floor,earth,0,0,0,false)
 for(let s of [-1,1]){
 for(let k=0;k<4;k++){
 let z=start+16*k+random()*6,r=6+random()*10,closed=walled(z)
 let distance=closed?10+random()*4:34+random()*50
 if(id<3||track.open)distance+=31
 let x=road(z)+s*(r+distance)
 mesa(p,x,z,r,(closed?16:6)+random()*(closed?17:21),!closed)
 if(k%2===0)mesa(p,x+s*16,z,7+random()*10,24+random()*27,true)
 if(k===2&&!closed)mesa(p,road(z)+s*40,z,11,12+random()*4,true)
 if(closed)mesa(p,road(z)+s*17,z,6,7+random()*7,false)
 }
 for(let j=0;j<110;j++){
 let z=start+64*random(),d=8.4+random()**1.35*28,x=road(z)+s*d,y=base(z)+.34+.025*d
 let edge=clamp((d-8)/3,0,1);if(d<12&&hill(z)-base(z)>1)continue
 y=hill(z)*(1-edge)+edge*(base(z)+.28+.22*sin(z/12+(s*d)*.12)+.024*d)
 let r=.045+random()**5*min(2.5,(d-7)*.08)
 sc.add(rockGeo,random()<.5?0x874e36:0x6b4032,x,y-.068,-z,r*1.37,r*.7,r,new T.Quaternion().setFromAxisAngle(V(0,1,0),x))
 if(j%3===0){
 let size=.55+random()*1.23
 for(let a of [0,1.42])bush.add(panel,0xe9d6b7,x,y+size*.19,-z,size,size*.69,1,new T.Quaternion().setFromAxisAngle(V(0,1,0),a))
 }
 }
 if(id%3===1||id===2){
 let z=start+31+s*12,x=road(z)+s*18,y=base(z)
 b.tube(0x42432a,.25,[x,y,-z],[x,y+4.7,-z])
 for(let k of [-1,1]){
 b.tube(0x42432a,.16,[x,y+2,-z],[x+.79*k,y+2.4,-z])
 b.tube(0x42432a,.16,[x+.79*k,y+2.4,-z],[x+.79*k,y+3.66+k*.48,-z])
 }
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
 b.build(p,grit);sc.build(p,grit,false);bush.build(p,brush,false)
}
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
function pool(n,blending){
 const g=new T.InstancedBufferGeometry().copy(panel),items=Array.from({length:n},()=>({age:9,life:1,p:V(),v:V(),c:new T.Color()}))
 const a=new T.InstancedBufferAttribute(new Float32Array(n*4),4),b=new T.InstancedBufferAttribute(new Float32Array(n*4),4)
 g.setAttribute('at',a);g.setAttribute('tone',b)
 const m=new T.Mesh(g,new T.ShaderMaterial({transparent:true,depthWrite:false,blending,uniforms:{cloud:{value:cloud}},
  vertexShader:'attribute vec4 at,tone;varying vec2 st;varying vec4 k;void main(){vec4 p=viewMatrix*vec4(at.xyz,1.);float c=cos(at.w*3.),s=sin(at.w*3.);p.xy+=mat2(c,-s,s,c)*position.xy*at.w;st=uv;k=tone;k.a*=smoothstep(5.5,13.,-p.z);gl_Position=projectionMatrix*p;}',
  fragmentShader:'uniform sampler2D cloud;varying vec2 st;varying vec4 k;void main(){gl_FragColor=vec4(k.rgb,k.a*texture2D(cloud,st).a);}'}))
 m.frustumCulled=false;m.renderOrder=3;scene.add(m)
 let cursor=0
 return {
  emit(x,y,z,vx,vy,vz,size,grow,life,color,alpha=1){
   const o=items[cursor++%n];o.p.set(x,y,z);o.v.set(vx,vy,vz);Object.assign(o,{size,grow,life,alpha,age:0});o.c.set(color)
  },
  step(dt){
   let i=0
   for(const o of items)if((o.age+=dt)<o.life){
    o.p.addScaledVector(o.v,dt);const u=o.age/o.life
    a.setXYZW(i,o.p.x,o.p.y,o.p.z,o.size+o.grow*o.age);b.setXYZW(i++,o.c.r,o.c.g*(1-u*.72),o.c.b*(1-u),o.alpha*(1-u)*min(1,u*9+.3))
   }
   g.instanceCount=i;a.needsUpdate=b.needsUpdate=true
  },
  clear(){items.forEach(o=>o.age=9)}
 }
}
const fire=pool(260,T.AdditiveBlending),soots=pool(110,T.NormalBlending),rnd=(a=1)=>(Math.random()-.5)*2*a
const flash=new T.PointLight(0xff8a35,0,34,1.4);scene.add(flash)
const beamLight=new T.SpotLight(0xffe2b0,0,95,.5,.75,.9);scene.add(beamLight,beamLight.target)
function explode(x,y,z,big){
 for(let i=0;i<(big?26:11);i++)fire.emit(x+rnd(.7),y+.6+rnd(.4),z+rnd(.7),rnd(big?7:4),2+Math.random()*(big?7:3),rnd(big?7:4),big?1.6:.8,big?5:3,.45+Math.random()*.4,i%3?0xff7a24:0xffc27a,.62)
 for(let i=0;i<(big?8:2);i++)soots.emit(x+rnd(),y+1+rnd(.5),z+rnd(),rnd(2.6),2.4+Math.random()*3,rnd(2.6),1.8,3.6,1+Math.random()*.9,0x2a201b,.42)
 flash.position.set(x,y+2,z);flash.intensity=big?48:24
}
const sparks=(x,y,z,n)=>{for(let i=0;i<n;i++)fire.emit(x+rnd(.8),y+.5+Math.random()*.6,z+rnd(),rnd(6),1+Math.random()*5,rnd(6),.17,0,.25+Math.random()*.3,0xffc66a)}
// Road props, laid out by the same seeded list the physics uses.
let props=group(),boxes=[],hazards=[],mines=[],shake=0
function plate(kind){
 const colour=itemColours[kind]
 return tex(128,128,c=>{
  c.fillStyle='#241a16';c.fillRect(0,0,128,128);c.drawImage(patina.image,0,0,128,128,0,0,128,128)
  c.fillStyle='#1c1412d9';c.fillRect(0,0,128,128);c.lineWidth=9;c.strokeStyle=colour;c.strokeRect(9,9,110,110)
  c.translate(24,24);c.scale(80/24,80/24);c.fillStyle=colour;c.fill(new Path2D(icons[kind]))
 })
}
const crates=[0,1,2,3,4].map(k=>{if(!k)return null;const map=plate(k);return lit({map,emissiveMap:map,emissive:0xffffff,emissiveIntensity:.85,roughness:.5})})
const halos=itemColours.map(c=>c&&basic({map:soot,color:c,transparent:true,opacity:.34,blending:T.AdditiveBlending,depthWrite:false}))
const boulder=(()=>{const g=new T.IcosahedronGeometry(1,2),a=g.attributes.position,colour=[]
 for(let i=0;i<a.count;i++){const x=a.getX(i),y=a.getY(i),z=a.getZ(i),f=1+.15*sin(x*5+z*3)+.1*cos(y*7+x*4);a.setXYZ(i,x*f*1.42,y*f*1.02,z*f*1.2);const l=.7+.25*y;colour.push(l,l,l)}
 g.setAttribute('color',new T.Float32BufferAttribute(colour,3));g.computeVertexNormals();return g})()
const drums=(()=>{const b=batch()
 for(const [x,z,c] of [[-.52,.25,0xb0281a],[.55,.3,0xc7461c],[0,-.6,0x9a2016]]){
  b.tube(c,.47,[x,0,z],[x,1.32,z]);for(const y of [.04,.45,.87,1.28])b.tube(iron,.5,[x,y,z],[x,y+.055,z]);b.box(0xf0b030,x,.68,z+.46,.4,.24,.06)
 }
 const m=b.build(new T.Group());return m.geometry})()
const oily=lit({color:0x07070b,roughness:.06,metalness:.85,envMap:reflection,envMapIntensity:.8,transparent:true,alphaMap:tex(128,128,c=>{c.fillStyle='#000';c.fillRect(0,0,128,128);c.fillStyle='#fff';c.filter='blur(3px)';for(let i=0;i<15;i++){c.beginPath();c.ellipse(64+rnd(26),64+rnd(26),12+Math.random()*18,9+Math.random()*15,0,0,7);c.fill()}}),polygonOffset:true,polygonOffsetFactor:-2,depthWrite:false})
const mineGeo=(()=>{const b=batch();b.tube(iron,.62,[0,0,0],[0,.2,0]);b.tube(black,.42,[0,.2,0],[0,.31,0]);for(let i=0;i<6;i++)b.box(alloy,cos(i*PI/3)*.62,.13,sin(i*PI/3)*.62,.17,.17,.17,0,-i*PI/3);return b.build(new T.Group()).geometry})()
const redEye=basic({color:0xff3020}),shots=Array.from({length:10},()=>{const m=mesh(scene,new T.SphereGeometry(.36,10,8),basic({color:0xfff0b0,fog:false}),0,0,0,false);m.visible=false;return m})
function furnish(w){
 scene.remove(props);props.traverse(o=>{if(o.userData.own)o.geometry.dispose()});props=group();boxes=[];hazards=[]
 for(const b of w.boxes){
  const g=group(props);g.position.set(road(b.z)+b.x,hill(b.z)+1.15,-b.z)
  const box=mesh(g,cube,crates[b.kind]);box.scale.setScalar(1.28)
  const glowPad=mesh(g,panel,halos[b.kind],0,-1.02,0,false);glowPad.rotation.x=-PI/2;glowPad.scale.set(4,4,1);boxes.push({g,box})
 }
 for(const h of w.hazards){
  const y=hill(h.z),x=road(h.z)+h.x;let m
  if(h.kind==='slick'){
   const g=surface(8,8,(i,j)=>{const z=h.z+2.7-j*.675,dx=(i-4)*.72;return [road(h.z)+h.x+dx,ground(h.x+dx,z)-.005,-z,i/8,1-j/8,1]})
   m=mesh(props,g,oily,0,0,0,false);m.userData.own=true;m.renderOrder=1
  }else{m=mesh(props,h.kind==='rock'?boulder:drums,h.kind==='rock'?sandstone:bodyMat,x,y+(h.kind==='rock'?.35:0),-h.z);m.rotation.y=h.z}
  hazards.push(m)
 }
 mines.forEach(m=>m.visible=false)
}
const bubble=new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,uniforms:{t:{value:0}},
 vertexShader:'varying vec3 n,e,q;void main(){q=position;n=normalize(normalMatrix*normal);vec4 p=modelViewMatrix*vec4(position,1.);e=normalize(-p.xyz);gl_Position=projectionMatrix*p;}',
 fragmentShader:'varying vec3 n,e,q;uniform float t;void main(){float f=pow(1.-abs(dot(n,e)),2.2);float w=.5+.5*sin(q.y*9.-t*7.);gl_FragColor=vec4(vec3(.25,.72,1.)*(f*1.5+.09*w),1.);}'})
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
 {fog:0xf4ccae,thick:.011,sun:0xffe0c9,power:3.57,up:0xe9dceb,down:0xb36d56,air:1.18,low:[1,.898,.796],high:[.31,.6,.84],puffs:[1,.993,.98],halo:[.61,.47,.35],stars:0,skyline:0xffffff,dust:[.89,.666,.46],land:0xffffff,beam:0},
 {fog:0x1b2338,thick:.0088,sun:0xa9c0ff,power:1.9,up:0x8496cc,down:0x4a3434,air:1.25,low:[.16,.17,.27],high:[.018,.03,.085],puffs:[.10,.12,.2],halo:[.16,.2,.34],stars:1,skyline:0x39415f,dust:[.42,.40,.46],land:0xe6dfee,beam:170},
 {fog:0xc98951,thick:.0205,sun:0xffc58a,power:2.2,up:0xf0c59a,down:0xa8683c,air:1.35,low:[.80,.54,.32],high:[.62,.40,.24],puffs:[.86,.62,.40],halo:[.4,.27,.12],stars:0,skyline:0xd9a070,dust:[.85,.60,.37],land:0xffe2bd,beam:14}
]
let look=themes[0],scenic=-1
export function setTrack(n){
 useTrack(n);if(scenic===n)return
 scenic=n;look=themes[n];track.open=n===1
 for(const id of [...chunks.keys()])scrap(id)
 scene.fog.color.set(look.fog);scene.fog.density=look.thick;renderer.setClearColor(look.fog)
 sun.color.set(look.sun);sun.intensity=look.power;air.color.set(look.up);air.groundColor.set(look.down);air.intensity=look.air
 const u=sky.material.uniforms;for(const k of ['low','high','puffs','halo'])u[k].value.setRGB(...look[k]);u.stars.value=look.stars
 horizon.material.color.set(look.skyline);smoke.material.uniforms.tint.value.setRGB(...look.dust)
 earth.color.set(look.land);sandstone.color.set(look.land);beamLight.intensity=look.beam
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
  if(a.burn>0||a.wreck>0)for(let i=0;i<2;i++)fire.emit(x+rnd(.7),a.y+1+rnd(.35),-a.z+rnd(1.3),rnd(.6),2.6+Math.random()*2,-a.v*.72,.8,1.6,.34,Math.random()>.4?0xff7a1e:0xffc04d,.8)
  if((a.health<.5||a.burn>0||a.wreck>0)&&Math.random()<.42)soots.emit(x+rnd(.4),a.y+1.7,-a.z-.4,rnd(.5),2.3,-a.v*.45,.6,2.4,.9,0x2a201c,.38)
 }
 if(!w)return
 for(const [i,b] of w.boxes.entries()){
  const {g,box}=boxes[i]||{};if(!g)continue
  g.visible=b.until<w.now&&b.z>z-6&&b.z<z+150;if(g.visible){box.rotation.y=t*1.5+i;box.position.y=.1*sin(t*2.6+i)}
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
  if(e.k==='block')jolt(mine?.4:0)
  if(e.k==='pick'&&mine)sparks(x,e.y+.6,-e.z,8)
 }
}
function effects(dt){
 fire.step(dt);soots.step(dt);flash.intensity*=exp(-9*dt)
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
 p.opacity=p.alpha=(a===me?.34:.46)*min(1,a.v/28)*(a.drift||a.spin?1.7:1)
 }
 }
 let count=0
 for(let p of dust)if(p.visible){
 centers.setXYZW(count,p.position.x,p.position.y,p.position.z,p.size)
 spin.setXY(count++,p.rotation,p.opacity)
 }
 smokeGeo.instanceCount=count;centers.needsUpdate=spin.needsUpdate=true
}

let cursor=0,puff=0,cars=[],me,camY=null,camX=null,camHeading=null,camFov=52
const direction=new T.Vector3(36,36,-54)
const exhaust=[]
for(const racer of racers){
 const jets=[]
 for(const side of [-1,1]){
 let flame=mesh(racer.body,new T.ConeGeometry(.088,1.16,10),basic({color:0x73e8ff}),side*.52,.64,2.66,false)
 flame.rotation.x=PI/2;jets.push(flame)
 }
 exhaust.push(jets)
}
let world=null
export function resetView(){
 fire.clear();soots.clear();shake=0;stream(0,true);shots.forEach(m=>m.visible=false);mines.forEach(m=>m.visible=false)
 camX=camY=camHeading=null
 dust.forEach(p=>p.visible=false)
 racers.forEach(r=>r.root.visible=false)
}
export function draw(t,dt,states,id,menu=false,w=null){
 cars=states;me=cars.find(a=>a.id===id)||cars[0]
 if(!me)return
 const z=me.z,heading=angle(z),cx=road(z)+me.x

 stream(z)
 for(let {start,p} of chunks.values())p.visible=start>=z-105&&start<z+180
 racers.forEach(r=>r.root.visible=false)
 for(let a of cars){
 let {root,body,wheels}=racers[a.i],d=a.z,rise=max(0,a.y-ground(a.x,d))
 root.visible=d>z-4.3&&d<z+130
 if(!root.visible)continue
 if(a.ghost>.4&&t*11%1>.55){root.visible=false;continue}
 root.position.set(road(d)+a.x,a.y+.018+.95*(1-cos(a.flip)),-d)
 root.rotation.order='YXZ'
 root.rotation.set(a.pitch,-angle(d)-a.yaw,a.roll+a.flip)
 body.rotation.x=-a.land*.018
 body.position.y=-a.land*.052
 wheels.forEach((w,i)=>{
  w.rotation.order='YXZ';w.rotation.x=-d/.55
  w.rotation.y=i%2?0:-a.turn*.3
  w.position.y=.56+a.wheels[i]
 })
 const contact=root.children.find(o=>o.geometry===panel)
 if(contact){contact.position.y=.037-rise;contact.material.opacity=.84/(1+rise)}
 for(let jet of exhaust[a.i]){jet.visible=!!a.power;jet.scale.y=.94+.18*sin(t*67)}
 }
 for(let m of windmills)m.rotation.z=t*.59
 for(let {beam,sign} of beams)beam.rotation.z=sign*sin(t*1.5)*.21
 if(w!==world){world=w;if(w)furnish(w);props.visible=!!w}
 flutter(t);battle(t,dt,w);effects(dt)
 const m=z%960;let shade=scenic?0:clamp((m-254)/28,0,1)*clamp((469-m)/33,0,1)
 smoke.material.uniforms.light.value=1-shade*.4
 const portrait=cam.aspect<1
 const dist=menu?(portrait?7.9:7.5):portrait?10.2:8.95
 const follow=(from,to,k)=>from==null?to:from+(to-from)*(1-exp(-k*dt))
 camX=follow(camX,me.x,8);camY=follow(camY,me.y,10);camHeading=follow(camHeading,heading,9)
 let slope=clamp((hill(z+9)-hill(z-9))/18,-.09,.13)
 let lift=(portrait?4.68:3.86)+.1*me.land
 const ahead=Math.tan(camHeading)
 const groundCam=max(hill(z-dist)+1.25,camY+lift-slope*dist)
 cam.position.set(road(z)+camX-ahead*dist,groundCam,-z+dist)
 cam.lookAt(cx+ahead*10,camY+(portrait?.35:.84)+10*slope,-z-10)
 cam.rotateZ(-.0023*me.vx)
 camFov=follow(camFov,(portrait?69:49)+me.v*.067+(me.power?4:0),5)
 if(menu){
  cam.position.set(cx+(portrait?2.9:3.65)+sin(t*.23)*.48,me.y+(portrait?3.55:2.92),-z+dist)
  cam.lookAt(cx-(portrait?1:5.3),me.y+(portrait?1:.46),-z-3)
  camFov=portrait?63:47
 }
 if(look.beam){const g=angle(z)+me.yaw;beamLight.position.set(cx,me.y+2,-z-1.5);beamLight.target.position.set(cx+Math.tan(clamp(g,-1.2,1.2))*20,me.y+.4,-z-21)}
 if(shake>.01){shake*=exp(-6*dt);cam.position.x+=rnd(.3)*shake;cam.position.y+=rnd(.22)*shake;cam.rotateZ(rnd(.018)*shake)}
 cam.fov=camFov;cam.updateProjectionMatrix()
 sky.position.copy(cam.position);horizon.position.copy(cam.position);horizon.position.y+=24
 sun.target.position.set(Math.round(cx),Math.round(camY),-Math.round(z)-17)
 sun.position.copy(sun.target.position).add(direction)
 renderer.render(scene,cam)
}
function resize(){
 cam.aspect=innerWidth/innerHeight
 let ratio=min(devicePixelRatio,1.55,Math.sqrt(1340000/(innerWidth*innerHeight)))
 renderer.setSize(innerWidth*ratio,innerHeight*ratio,false)
 cam.updateProjectionMatrix()
}
resize();addEventListener('resize',resize)
setTrack(0)
