import * as T from './three.js'
const $=s=>document.querySelector(s),canvas=$('canvas'),menu=$('main')
const {sin,cos,PI,abs,min,max,pow,exp}=Math, V=(...v)=>new T.Vector3(...v),clamp=T.MathUtils.clamp
let seed=6093
const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
const renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'})
const scene=new T.Scene(),cam=new T.PerspectiveCamera(54,1,.13,410)
scene.fog=new T.FogExp2(0xffdbb3,.012)
renderer.shadowMap.enabled=true
renderer.shadowMap.type=T.PCFShadowMap
const sun=new T.DirectionalLight(0xffe2bb,3.8)
scene.add(sun,sun.target,new T.HemisphereLight(0xfff1e9,0x945c56,1.15))
sun.castShadow=true
Object.assign(sun.shadow.camera,{left:-32,right:32,bottom:-31,top:31,near:1,far:160})
sun.shadow.mapSize.set(1024,1024);sun.shadow.bias=-.00045;sun.shadow.normalBias=.045
const sky=new T.Mesh(new T.SphereGeometry(350,32,16),new T.ShaderMaterial({
 side:T.BackSide,depthWrite:false,
 vertexShader:'varying vec3 v; void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
 fragmentShader:`varying vec3 v; void main(){
 vec3 d=normalize(v);float a=length(d-normalize(vec3(.13,.24,-1.)));
 vec3 col=mix(vec3(1.,.84,.68),vec3(.24,.49,.71),smoothstep(.01,.55,d.y));
 col+=vec3(1.,.81,.59)*(.37*exp(-a*3.)+.64*exp(-a*15.)+1.-smoothstep(.031,.035,a));
 gl_FragColor=vec4(col,1.);}`
}))
scene.add(sky)
function tex(w,h,fn){
 const b=document.createElement('canvas');b.width=w;b.height=h
 fn(b.getContext('2d'),w,h)
 let m=new T.CanvasTexture(b);m.colorSpace=T.SRGBColorSpace;m.wrapS=m.wrapT=T.RepeatWrapping;m.anisotropy=4;return m
}
function noise(c,w,h,rock){
 c.fillStyle=rock?'#9d5440':'#cf9168';c.fillRect(0,0,w,h)
 for(let scale=4;scale<=w;scale*=2){
 let b=document.createElement('canvas');b.width=scale;b.height=rock?min(h,scale*5):max(4,scale/2)
 let ctx=b.getContext('2d'),img=ctx.createImageData(b.width,b.height)
 for(let i=0;i<img.data.length;i+=4){img.data[i]=img.data[i+1]=img.data[i+2]=255*random();img.data[i+3]=255}
 ctx.putImageData(img,0,0);c.globalCompositeOperation='overlay';c.globalAlpha=rock?.33:.21;c.drawImage(b,0,0,w,h)
 }
 c.globalCompositeOperation='source-over';c.globalAlpha=1
 if(rock){
 for(let i=0;i<85;i++){let y=random()*h;c.fillStyle='#340f063b';c.fillRect(0,y,w,random()*5);c.fillStyle='#ffbd7838';c.fillRect(0,y-1,w,1)}
 }else{
 for(let i=0;i<135;i++){
 let x=w*random();c.fillStyle='#5e301213';c.fillRect(x,0,random()*8,h)
 }
 for(let j of [-5,-3,-1,1,3,5]){
 for(let i=0;i<23;i++){
 let x=w*(.5+j/16)+(random()-.5)*43
 c.fillStyle='#451a0c12';c.fillRect(x,0,random()*9,h)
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
const earth=lit({map:dirt,vertexColors:true,roughness:1}),sandstone=lit({map:stone,vertexColors:true,roughness:1,side:T.DoubleSide})
const soot=tex(128,128,(c,w)=>{let g=c.createRadialGradient(64,64,0,64,64,64);g.addColorStop(0,'#fff');g.addColorStop(.48,'#ffffffcf');g.addColorStop(1,'#ffffff00');c.fillStyle=g;c.fillRect(0,0,w,w)})
const cloud=tex(256,256,c=>{for(let i=0;i<60;i++){
 let a=random()*PI*2,r=random()*80,x=128+cos(a)*r,y=128+sin(a)*r
 let g=c.createRadialGradient(x,y,0,x,y,random()*29+18)
 g.addColorStop(0,'#ffffffad');g.addColorStop(1,'#ffffff00');c.fillStyle=g;c.fillRect(0,0,256,256)
}})
const road=z=>16*sin(z/76)+8*sin(z/39)-6*sin(z/121)
const angle=z=>Math.atan((road(z+2)-road(z-2))/4)
const hill=z=>2.4*sin(z/37)+1.9*sin(z/56)+.24*sin(z/9)
const group=(p=scene)=>{let g=new T.Group();p.add(g);return g}
function mesh(p,g,m,x=0,y=0,z=0,cast=true){
 const a=new T.Mesh(g,m);a.position.set(x,y,z);a.castShadow=cast;a.receiveShadow=true;p.add(a);return a
}
const cube=new T.BoxGeometry(),cyl=new T.CylinderGeometry(1,1,1,12),rockGeo=new T.DodecahedronGeometry(1,0)
const patina=tex(512,512,(c,w,h)=>{
 c.fillStyle='#fff';c.fillRect(0,0,w,h)
 for(let i=0;i<11000;i++){
 let x=random()*w,y=random()*h
 c.fillStyle=i%5?'#39160a38':'#21120b70';c.fillRect(x,y,random()*6,random()*3)
 }
 for(let i=0;i<80;i++){c.fillStyle='#37171748';c.fillRect(w*random(),h*random(),random()*60,random()*2)}
 let g=c.createLinearGradient(0,0,0,h);g.addColorStop(0,'#54271342');g.addColorStop(.2,'#ffffff00');g.addColorStop(.7,'#ffffff00');g.addColorStop(1,'#35140878')
 c.fillStyle=g;c.fillRect(0,0,w,h)
})
const bodyMat=lit({map:patina,vertexColors:true,roughness:.49,metalness:.29}),grit=new T.MeshLambertMaterial({vertexColors:true})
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
const chunks=new Map()
function section(id){
 seed=(id+521)*2117
 let base=id*60,parent=group(),b=batch()
 let floor=surface(48,40,(i,j)=>{
 const x=(i-24)*1.4,z=base+60-j*1.5,k=max(0,abs(x)-7)
 return [road(z)+x,hill(z)-.05+k*(.19+.06*sin(z/4)+.04*cos(z+x))+.017*sin(z*1.9+x),-z,.5+x/16,z/16,(.93+.05*sin(z+x))*max(.46,1-k*.052)]
 })
 mesh(parent,floor,earth,0,0,0,false)
 for(let s of [-1,1]){
 const wall=z=>13+8*(1+sin(z/43+s*1.6))+3*cos(z/12)
 // Sandstone shelves with undercuts, weathering and broken edges.
 for(let layer=0;layer<2;layer++){
 let f=surface(30,32,(i,j)=>{
 let z=base+60-i*2,u=j/32,step=(j%4)/4
 let h=(18+11*sin(z/39+s)+5*sin(z/12)+3*cos(z/6))*(layer?1.5:1)
 let x=wall(z)+layer*15+2*sin(z/4)+sin(z*1.1)+u*5+.85*random()+step*1.4
 if(i===0||i===30){x-=.85*random();z+=i===0?1:-1}
 if(j===32)x+=10
 let y=hill(z)-3+u*(h+6)+.25*random()+.45*cos(z/5)
 return [road(z)+s*x,y,-z,z/10,y/9,.57+step*.38+random()*.23]
 })
 mesh(parent,f,sandstone)
 }
 for(let i=0;i<115;i++){
 let z=base+60*random(),x=7+random()**2*13,h=hill(z)+(x-7)*.21,r=.04+random()**4*(x-6)*.24
 b.add(rockGeo,random()<.5?0x90523b:0x62382e,road(z)+s*x,h,-z,r*1.3,r*.77,r)
 if(i%4===0){
 let xx=road(z)+s*x
 for(let j=-3;j<=3;j++)b.box(j%2?0x715330:0x54422b,xx+j*.084,h+.18,-z+random()*.4,.06,.38+random()*.44,.08,random()-.5,0,-j*.36)
 }
 }
 for(let i=0;i<2;i++){
 let z=base+i*30,x=road(z)+s*8.6,y=hill(z)
 b.box(0x372825,x,y+1.7,-z,.085,3.6,.085)
 b.box(0xd32a15,x+s*.53,y+3.16,-z,1.06,.72,.045,0,-s*.27,-s*.11)
 b.box(0xb61408,x+s*1.38,y+3.09,-z+.08,.78,.71,.035,.11,s*.19,-s*.055)
 }
 }
 b.build(parent,grit,false);chunks.set(id,parent)
}
function terrain(){
 const center=Math.floor(me.z/60)
 for(let [id,p] of chunks)if(id<center-1||id>center+4){p.traverse(o=>o.geometry?.dispose());scene.remove(p);chunks.delete(id)}
 for(let i=center-1;i<=center+4;i++)if(!chunks.has(i))section(i)
}
const black=0x19171a,rubber=0x221f21,iron=0x484346,alloy=0xafa398
const panel=new T.PlaneGeometry(1,1)
function decal(p,text,x,y,z,w,h,color='#fff1bd',bg='#1c1717'){
 const map=tex(256,96,c=>{
 c.fillStyle=bg;c.fillRect(0,0,256,96);c.strokeStyle=color;c.lineWidth=4;c.strokeRect(4,4,248,88)
 c.fillStyle=color;c.textAlign='center';c.font='italic 900 75px Arial';c.fillText(text,128,75,237)
 })
 let m=mesh(p,panel,basic({map}),x,y,z,false);m.scale.set(w,h,1);return m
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
 b.box(i%2?0x272529:0x363031,s*.15,.527*sy,.527*cz,.272,.087,.075,-a,0,s*.32)
 if(i%2===0)b.box(iron,s*.32,.18*sy,.18*cz,.04,.055,.16,-a)
 }
 }
 return b.build(new T.Group()).geometry
}
const tireGeo=wheel(),tailLamp=basic({color:0xff2419}),lens=new T.SphereGeometry(.068,9,7)
const glow=basic({map:soot,transparent:true,color:0xff1300,opacity:.44,blending:T.AdditiveBlending,depthWrite:false})
const palette=[0xd51821,0xffb617,0x078e88,0x2446be,0x292932,0xca5824]
function buggy(i){
 let root=group(),body=group(root),b=batch(),wheels=[],paint=palette[i],truck=i===2||i===4
 shadow(root,3.8,5.4)
 b.box(black,0,.68,0,1.76,.38,3.85)
 b.box(paint,0,1.03,-.33,1.94,.43,3.22)
 b.box(0x161820,0,1.43,-.29,1.57,.65,1.79)
 b.box(paint,0,1.82,-.29,1.77,.1,1.95)
 b.box(black,0,1.88,-.29,1.15,.028,1.8)
 b.box(paint,0,1.9,-.29,1,.024,1.8)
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
 let w=mesh(root,tireGeo,bodyMat,s*1.14,.56,f*1.34);wheels.push(w)
 b.box(paint,s*1.079,1.18,1.34*f,.58,.11,1.04,0,0,-s*.13)
 b.tube(iron,.071,[0,.51,f*1.34],[s*1.22,.55,f*1.34])
 b.tube(black,.055,[s*.88,1.16,f*1.18],[s*.81,1.83,f*.91-.29])
 }
 b.tube(iron,.05,[s*.74,1.79,.53],[s*.99,1.02,1.76])
 b.tube(paint,.045,[s*.87,1.81,.54],[s*1.05,1.05,1.68])
 b.tube(iron,.044,[s*.95,.88,1.85],[s*.31,.45,1.91])
 b.tube(black,.057,[s*.95,.57,1.89],[s*.39,.38,1.95])
 b.box(iron,s*1.08,1.42,-.96,.3,.18,.15)
 for(let j=0;j<4;j++){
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
 b.box(paint,0,1.37,1,1.76,.66,1.54)
 for(let j=0;j<5;j++)b.box(black,0,1.2+j*.117,1.79,1.62,.086,.065)
 }else if(i===3){
 for(let s of [-1,1])b.box(iron,s*.73,1.55,1.61,.08,1,.15)
 b.box(paint,0,2,1.67,2.7,.12,.56,-.15);decal(body,'58',0,1.48,1.91,.64,.34)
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
 b.tube(iron,.083,[s*a,1.22,1.47],[s*a,1.57,1.67])
 b.tube(alloy,.082,[s*a,1.57,1.67],[s*a,1.58,1.73])
 b.tube(black,.057,[s*a,1.58,1.73],[s*a,1.59,1.75])
 }
 for(let j=0;j<5;j++)b.box(alloy,s*(.38+j*.13),.81,1.962,.024,.026,.02)
 b.tube(iron,.026,[s*.13,1.96,-.54],[s*.82,1.91,.52])
 b.tube(iron,.026,[s*.84,1.91,-.48],[s*.84,1.91,.53])
 }
 b.tube(black,.014,[.91,1.07,1.36],[1,2.66,1.73])
 b.box(0xb22019,1.23,2.51,1.87,.57,.316,.025,.05,-.49,-.13)
 }
 decal(body,'DF-0'+(i+1),0,.92,1.974,.62,.235)
 b.build(body)
 return {root,body,wheels}
}
const racers=palette.map((_,i)=>buggy(i))
const jets=[-1,1].map(s=>{
 let j=mesh(racers[0].body,new T.ConeGeometry(.115,1,9),basic({color:0x7efaff}),s*.52,.64,2.56,false)
 j.rotation.x=PI*.5;return j
})
const guard=mesh(racers[0].root,new T.SphereGeometry(2.5,20,12),basic({color:0x74eaff,wireframe:true,transparent:true,opacity:.12}),0,1,0,false)
guard.scale.y=.62
function rider(color){
 let p=group(),b=batch()
 for(let s of [-1,1]){
 let z=s*.94
 b.add(new T.TorusGeometry(.39,.103,8,22),black,0,.5,z,1,1,1,new T.Quaternion().setFromAxisAngle(V(0,1,0),PI/2))
 for(let j=0;j<10;j++){
 let a=j*PI/5;b.tube(iron,.013,[0,.5,z],[0,.5+sin(a)*.39,z+.39*cos(a)])
 }
 b.tube(alloy,.059,[0,.5,z],[0,1.31,z*.67])
 b.tube(black,.11,[.16*s,1.31,.27],[.19*s,.99,-.16])
 b.tube(iron,.092,[.19*s,.99,-.16],[.19*s,.54,.27])
 b.tube(black,.076,[s*.16,1.93,-.18],[s*.33,1.58,.09])
 b.tube(color,.078,[s*.33,1.58,.09],[s*.36,1.51,-.66])
 }
 b.box(iron,0,.77,0,.43,.53,.55);b.box(color,0,1.09,.02,.46,.26,1.52,.12)
 b.box(black,0,1.21,.39,.42,.095,.87)
 b.box(color,0,1.1,-.99,.32,.071,.65,-.12)
 b.tube(color,.24,[0,1.24,.33],[0,1.9,-.16])
 b.add(new T.SphereGeometry(1,12,10),0xffe0a2,0,2.17,-.32,.255,.285,.29)
 b.box(black,0,2.18,-.51,.54,.146,.32)
 b.box(color,0,2.32,-.49,.5,.05,.47,.12)
 b.box(black,0,1.74,.13,.39,.45,.24,-.47)
 for(let s of [-1,1]){
 b.box(black,s*.18,.54,.19,.2,.14,.39)
 b.tube(iron,.03,[s*.36,1.51,-.66],[0,1.4,-.64])
 b.tube(alloy,.059,[s*.13,.74,.15],[s*.22,1.15,.89])
 }
 b.build(p);p.scale.setScalar(1.18)
 return p
}
const bikes=[rider(0xff5117),rider(0x228dc9)]
const pickups=Array.from({length:9},(_,i)=>{
 let p=group(),c=['#ffbf24','#42eaff','#ed72ff'][i%3]
 let rim=mesh(p,new T.TorusGeometry(.67,.064,7,28),basic({color:c}),0,0,0,false)
 mesh(p,new T.CircleGeometry(.67,32),basic({color:0x221411,transparent:true,opacity:.77}),0,0,0,false)
 const map=tex(128,128,ctx=>{ctx.fillStyle=c;ctx.font='italic 900 93px Arial';ctx.textAlign='center';ctx.fillText('NSE'[i%3],64,96)})
 mesh(p,panel,basic({map,transparent:true}),0,0,.05,false).scale.set(1.3,1.3,1)
 mesh(p,panel,basic({color:c,map:soot,blending:T.AdditiveBlending,transparent:true,opacity:.65,depthWrite:false}),0,0,-.03,false).scale.set(3,3,1)
 return p
})
const finish=group()
decal(finish,'FINISH',0,6,0,15,2.4)
for(let s of [-1,1]){
 let b=batch()
 for(let x of [7.6,8.5])b.box(iron,x*s,3.65,0,.21,7.4,.21)
 for(let j=0;j<7;j++)b.box(black,8.05*s,j+.5,0,.15,1.45,.14,0,0,j%2?.75:-.75)
 b.build(finish)
}
const dust=Array.from({length:180},()=>({position:V(),visible:false}))
// Render the entire dust trail in one instanced draw call.
const smokeGeo=new T.InstancedBufferGeometry().copy(panel)
const centers=new T.InstancedBufferAttribute(new Float32Array(dust.length*4),4)
const spin=new T.InstancedBufferAttribute(new Float32Array(dust.length*2),2)
smokeGeo.setAttribute('centerSize',centers);smokeGeo.setAttribute('spinAlpha',spin)
const smoke=new T.Mesh(smokeGeo,new T.ShaderMaterial({
 transparent:true,depthWrite:false,uniforms:{cloud:{value:cloud}},
 vertexShader:`attribute vec4 centerSize;attribute vec2 spinAlpha; varying vec2 st;varying float opacity;
 void main(){float c=cos(spinAlpha.x),s=sin(spinAlpha.x);
 vec4 p=viewMatrix*vec4(centerSize.xyz,1.);
 p.xy+=mat2(c,-s,s,c)*position.xy*centerSize.w;
 st=uv;opacity=spinAlpha.y;gl_Position=projectionMatrix*p;}`,
 fragmentShader:`uniform sampler2D cloud;varying vec2 st;varying float opacity;
 void main(){gl_FragColor=vec4(.91,.694,.5,opacity*texture2D(cloud,st).a);}`
}))
smoke.frustumCulled=false;scene.add(smoke)
let cursor=0,puff=0,shake=0,sway=0,mode='ready',cars,drops,t,next,boost,shield,flash,stun,hit,me,rank,keys={},speed
let audio,gain,engine,muted=true
$('#sound').onclick=()=>{
 if(!audio){
 audio=new AudioContext();gain=audio.createGain();gain.gain.value=0;gain.connect(audio.destination)
 let low=audio.createBiquadFilter();low.frequency.value=235;low.connect(gain)
 engine=[1,1.52,2.01].map(r=>{let o=audio.createOscillator();o.type='sawtooth';o.frequency.value=50*r;o.connect(low);o.start();return o})
 }
 audio.resume();muted=!muted;$('#sound').textContent=muted?'Sound off':'Sound on'
 if(muted)gain.gain.setTargetAtTime(0,audio.currentTime,.03)
}
function drop(i){return {i,z:88+i*90,x:[0,-3,2,4,-2,-4,0,3,-2,2,-4,1][i%12],k:i%3}}
function reset(){
 t=boost=shield=flash=stun=hit=shake=sway=puff=0;next=12;speed=25;rank=6
 cars=racers.map((model,i)=>({model,i,x:[0,-3.8,5.8,2.2,-6,-.9][i],z:[0,4,3,7,10,12][i],vx:0,v:29}))
 me=cars[0];drops=Array.from({length:9},(_,i)=>drop(i))
 dust.forEach(p=>p.visible=false);finish.visible=false
}
function state(m){
 mode=m;keys={};menu.hidden=m==='run';$('footer').hidden=$('#pause').hidden=!menu.hidden
 if(m==='run')return
 if(audio)gain.gain.setTargetAtTime(0,audio.currentTime,.025)
 $('h1').textContent={pause:'PAUSED',win:'VICTORY',out:'KNOCKED OUT'}[m]
 $('#info').textContent=m==='pause'?'Stay on the road. EMP slows rivals ahead.':'Finished '+rank+' / 6 • '+Math.floor(me.z)+' m'
 $('#start').textContent=m==='pause'?'RESUME':'RACE AGAIN'
}
$('#start').onclick=()=>{if(mode!=='pause')reset();state('run')}
$('#pause').onclick=()=>state('pause')
onblur=()=>{if(mode==='run')state('pause')}
onkeydown=e=>{keys[e.key.toLowerCase()]=true;if(e.key==='Escape'&&mode==='run')state('pause')}
onkeyup=e=>keys[e.key.toLowerCase()]=false
document.querySelectorAll('footer button').forEach((b,i)=>{
 b.onpointerdown=e=>{b.setPointerCapture(e.pointerId);keys[i]=true}
 b.onlostpointercapture=b.onpointercancel=b.onpointerup=()=>keys[i]=false
})
function tick(dt){
 t+=dt;boost-=dt;shield-=dt;flash-=dt;hit-=dt;stun-=dt
 const steer=Number(!!(keys[1]||keys.d||keys.arrowright))-Number(!!(keys[0]||keys.a||keys.arrowleft))
 me.vx+=dt*10*(steer*9+2.8*sin(me.z/43)+1.7*sin(me.z/81)-me.vx)
 me.x=clamp(me.x+dt*me.vx,-7,7)
 speed+=((abs(me.x)>5.8?18:hit>0?23:boost>0?43:31)-speed)*dt*3
 me.z+=speed*dt
 sway+=(me.vx-sway)*dt*4
 shake=max(0,shake-dt*2.5)
 for(let a of cars)if(a!==me){
 let gap=me.z-a.z
 const pursuit=gap>0?min(9,gap*.55):max(-5,gap*.39)
 const burst=sin(t*1.04+a.i*1.7)*3.8
 let target=stun>0&&gap<0?19:29.5+.65*a.i+burst+pursuit
 a.v+=dt*2.1*(target-a.v)
 a.z+=dt*a.v
 let x=4.9*sin(t*.59+a.i*2.4)
 for(let o of cars)if(o!==a&&abs(o.z-a.z)<5&&abs(o.x-a.x)<2.6)x+=Math.sign(a.x-o.x)*6
 a.vx+=(clamp((x-a.x)*.82,-4,4)-a.vx)*dt*4
 a.x=clamp(a.x+dt*a.vx,-6.3,6.3)
 if(abs(a.z-me.z)<3.88&&abs(a.x-me.x)<2.44){
 const side=me.x>a.x?1:-1
 a.x=clamp(a.x-side*dt*7,-7,7)
 if(shield>0||boost>0)a.v=12
 else if(hit<=0&&a.z>me.z-1){hit=.42;shake=1;me.vx=side*10;a.vx=-side*7}
 }
 }
 for(let [j,d] of drops.entries()){
 if(abs(me.z-d.z)<2&&abs(me.x-d.x)<1.56){
 if(d.k===0)boost=1.38
 if(d.k===1)shield=6
 if(d.k===2){stun=1.6;flash=.45}
 }else if(d.z>me.z-4)continue
 drops[j]=drop(d.i+9)
 }
 cars.sort((a,b)=>b.z-a.z);rank=cars.indexOf(me)+1
 if(t>=next){next+=12;if(cars.pop()===me)state('out');else if(cars.length===1)state('win')}
}
function effects(dt){
 for(let p of dust)if(p.visible){
 let age=p.age+=dt;p.position.y+=dt*.74;p.position.x+=p.v*dt
 p.size=1.34+age*5.3;p.opacity=(1-age)*p.alpha
 if(age>=1)p.visible=false
 }
 puff+=dt
 while(puff>.055){
 puff-=.055
 for(let a of cars)if(a.z>=me.z-2&&a.z-me.z<65)for(let s of [-1,1]){
 let p=dust[cursor++%dust.length]
 p.visible=true;p.age=0;p.v=s*(.7+Math.random()*2)
 p.position.set(road(a.z-1.9)+a.x+s*1.21,hill(a.z)+.32,-a.z+1.9)
 p.size=1.1;p.rotation=Math.random()*6.28
 p.opacity=p.alpha=a===me?.34:.42
 }
 }
}
function draw(dt){
 const z=me.z,heading=angle(z),cx=road(z)+me.x,cy=hill(z)
 terrain()
 for(let a of racers)a.root.visible=false
 for(let a of cars.concat(mode==='out'?[me]:[])){
 let {root,body,wheels}=a.model
 root.visible=a.z>z-(abs(a.x-me.x)>2.5?5:2.6)&&a.z<z+120
 root.position.set(road(a.z)+a.x,hill(a.z),-a.z)
 root.rotation.order='YXZ'
 root.rotation.set((hill(a.z+2)-hill(a.z-2))/4,-angle(a.z)-a.vx*.021,0)
 body.rotation.z=a.vx*.008+.012*sin(a.z*.69)
 body.rotation.x=.01*sin(a.z*.83)+(a===me&&boost>0?.04:0)
 body.position.y=.022*sin(a.z*.8)+.011*cos(a.z*1.22)
 wheels.forEach((w,i)=>{w.rotation.x=-a.z/.55;w.position.y=.56+.032*sin(a.z*1.27+i*2)})
 }
 jets.forEach(j=>{j.visible=boost>0;j.scale.y=.89+sin(t*39)*.19})
 guard.visible=shield>0
 for(let [i,d] of drops.entries()){
 let p=pickups[i];p.visible=d.z<z+130
 p.position.set(road(d.z)+d.x,hill(d.z)+1.41+.19*sin(t*4),-d.z)
 p.rotation.y=-angle(d.z)
 }
 // Cross the road at the apex of each jump, travelling between high rock ledges.
 for(let [i,b] of bikes.entries()){
 let jump=Math.floor((t+1)/8),u=(t+1)%8-2.9-i*.48,side=jump%2?1:-1
 let x=side*u*15.4,d=21+i*5-u*19
 b.visible=abs(u)<1.24
 b.position.set(road(z+d)+x,hill(z+d)+6.06-4.905*u*u+i*.36,-z-d)
 b.rotation.order='YXZ';b.rotation.set(-.52*u,-side*.97,.33*cos(u*2.5))
 }
 finish.visible=t>=56
 if(finish.visible){
 let line=z+(60-t)*speed;finish.position.set(road(line),hill(line),-line);finish.rotation.y=-angle(line)
 }
 effects(dt)
 let count=0
 for(let p of dust)if(p.visible){
 centers.setXYZW(count,p.position.x,p.position.y,p.position.z,p.size)
 spin.setXY(count++,p.rotation,p.opacity)
 }
 smokeGeo.instanceCount=count;centers.needsUpdate=spin.needsUpdate=true
 let portrait=cam.aspect<1,dist=portrait?10.6:8.85,lean=sway*.089
 if(mode==='ready')dist=9.1
 let lift=portrait?4.6:3.73
 cam.position.set(cx-Math.tan(heading)*dist-lean+(mode==='ready'?3:0),cy+lift+.023*sin(z*.91)+shake*.13*sin(t*83),-z+dist)
 cam.lookAt(cx+Math.tan(heading)*9+lean*.32,cy+.55+(hill(z+14)-cy)*.34,-z-9)
 cam.rotateZ(-.003*sway+shake*.012*cos(t*73))
 cam.fov=(portrait?71:52)+clamp((speed-31)*.67,0,8);cam.updateProjectionMatrix()
 sky.position.copy(cam.position)
 sun.target.position.set(Math.round(cx),Math.round(cy),-Math.round(z)-17)
 sun.position.copy(sun.target.position).add(V(39,38,-54))
 renderer.render(scene,cam)
 if(mode!=='run')return
 if(audio&&!muted){
 gain.gain.setTargetAtTime(.045,audio.currentTime,.05)
 engine.forEach((o,i)=>o.frequency.setTargetAtTime([1,1.52,2.01][i]*(speed*2.2+sin(t*4)*2),audio.currentTime,.06))
 }
 $('#score').textContent=rank+'/'+cars.length+'   ·   KO '+Math.ceil(next-t)+'s'
 const label=Math.round(speed*3.6)+' km/h<br><b>'+[boost>0?'NITRO':'',shield>0?'SHIELD':'',stun>0?'EMP':'',abs(me.x)>5.8?'OFF ROAD':''].filter(Boolean).join(' ')+'</b>'
 if($('#perk').innerHTML!==label)$('#perk').innerHTML=label
 $('#lens').style.setProperty('--fx',flash>0?'#eb69fa':hit>.29?'#f33110':boost>0?'#5ceeff60':'transparent')
}
function resize(){
 cam.aspect=innerWidth/innerHeight
 renderer.setPixelRatio(min(1.6,devicePixelRatio,Math.sqrt(1650000/(innerWidth*innerHeight))))
 renderer.setSize(innerWidth,innerHeight,false)
 draw(0)
}
reset();onresize=resize;resize()
$('#start').textContent='RACE NOW';$('#start').disabled=false
let last=0
function frame(now){
 if(mode==='run'){
 let dt=min(.1,(now-last)/1000),left=dt
 while(left>0&&mode==='run'){tick(min(left,.016));left-=.016}
 draw(dt)
 }
 last=now;requestAnimationFrame(frame)
}
requestAnimationFrame(frame)
