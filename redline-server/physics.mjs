const {sin,cos,abs,min,max,atan,hypot}=Math
export const clamp=(v,a,b)=>min(b,max(a,v)),finish=892,step=1/120
export const road=z=>14*cos((z-28)/72)-9*sin((z+2)/47)+6*sin((z-12)/109)+4.1*sin((z+24)/30)
export const angle=z=>atan((road(z+1)-road(z-1))*.5)
export const base=z=>.83*sin(z/41)+.46*sin(z/21)+.09*sin(z/8)
export function hill(z){
 let y=base(z)
 for(let lip of [57,474,709]){
  const d=z-lip
  if(d>=-34&&d<=0)y+=.00355*(34+d)**2
  if(d>0&&d<20)y+=4.1038*(1-d/20)**2
 }
 return y
}
export const ground=(x,z)=>hill(z)+.035*sin(x*1.5+z*.9)+.028*sin(z*.62-x*.4)+.021*cos(z*1.23+x)
export function loadout(v){
 return Array.isArray(v)&&v.length===3&&v.every(x=>Number.isInteger(x)&&x>=0&&x<=3)&&v[0]+v[1]+v[2]<=5?v.slice():[2,2,1]
}
export function grid(players){
 return players.map(({id,name,kit,bot},i)=>({
  id,name,i,kit:loadout(kit),bot:!!bot,x:[0,-3.4,3.4,-6.5,6.5][i],z:0,v:0,vx:0,turn:0,y:hill(0),vy:0,pitch:0,roll:0,wp:0,wr:0,
  fuel:1,power:false,air:0,land:0,done:0,bumps:0,grounded:true,wheels:[0,0,0,0]
 }))
}
// Four contact patches. Integrate spring, damping, heave and angular velocities
// independently of the display refresh rate. No tyre forces during flight.
export function suspension(a,dt){
 let fy=-9.81,Tp=0,Tr=0,contact=0,minY=-Infinity
 const k=128+22*a.kit[2],damp=12+2.3*a.kit[2]
 for(let i=0;i<4;i++){
  const x=i<2?-1.21:1.21,z=i%2?-1.34:1.34
  const h=ground(a.x+x,a.z+z)
  const at=a.y+a.pitch*z+a.roll*x
  const stroke=clamp(h-at,-.24,.22)
  a.wheels[i]=stroke
  minY=max(minY,h-.22-a.pitch*z-a.roll*x)
  if(h<at-.24)continue
  const roadSpeed=(ground(a.x+x+a.vx*dt,a.z+z+a.v*dt)-h)/dt
  const force=clamp(9.81+k*stroke+damp*(roadSpeed-a.vy-a.wp*z-a.wr*x),0,104)*.25
  fy+=force;Tp+=z*force;Tr+=x*force;contact++
 }
 if(contact===0){a.air+=dt;Tp=-.29}
 else{
  if(a.air>.18){a.land=clamp(-a.vy*.09,.18,1);a.fuel=min(1,a.fuel+.16);a.v*=1-.019*(3-a.kit[2])}
  a.air=0
 }
 a.grounded=contact>0
 a.vy+=fy*dt;a.y+=a.vy*dt
 if(a.y<minY){a.y=minY;a.vy=max(a.vy,-1)}
 a.wp+=(Tp/2.15-1.5*a.wp)*dt
 a.wr+=(Tr/1.65-2*a.wr)*dt
 a.pitch=clamp(a.pitch+dt*a.wp,-.36,.31)
 a.roll=clamp(a.roll+dt*a.wr,-.18,.18)
 a.land=max(0,a.land-3*dt)
}
export function update(cars,controls,time,dt=step){
 for(const a of cars){
  if(a.done)continue
  const [engine,grip]=a.kit
  const curve=(angle(a.z+3)-angle(a.z-3))/6
  let input=controls[a.id]||{}
  if(a.bot){
   let aim=sin(a.z/48+a.i*1.13)*3.9
   for(const b of cars)if(b!==a&&b.z>a.z&&b.z-a.z<13&&abs(b.x-a.x)<2.85)aim=b.x+(a.x>b.x?3:-3)
   input={steer:clamp((aim-a.x)*.28+curve*10,-1,1),boost:a.z>65*a.i&&((time+a.i*2)%11)<1.35}
  }
  const steer=clamp(+input.steer||0,-1,1)
  a.turn+=(steer-a.turn)*dt*8
  let prev=a.v,last=a.vx
  a.power=!!input.boost&&!input.brake&&a.fuel>.004&&a.grounded
  a.fuel=clamp(a.fuel+dt*(a.power?-.30:input.boost?0:.049),0,1)
  if(a.grounded){
   const edge=clamp((abs(a.x)-5.45)/1.55,0,1)
   const target=(a.bot?33+a.i*.49:31.9+engine*1.35)+(a.power?11:0)
   let accel=(10+engine*1.1)*(1-(a.v/target)**2)+(a.power?6:0)-edge*a.v*.41
   accel-=abs(a.turn)*a.v*.078+9.81*sin(a.pitch)
   if(input.brake)accel=-18
   a.v=clamp(a.v+accel*dt,0,target+4)
   const maxGrip=14+grip*3.1
   const required=curve*a.v*a.v
   const yaw=(a.turn*min(a.v*.53,10)-a.vx)*(3+grip*.43)
   a.vx+=dt*(clamp(yaw+required*.56,-maxGrip,maxGrip)-required)
   a.wr+=dt*(a.vx-last)/dt*.31
   a.wp+=dt*(a.v-prev)/dt*.29
  }
  a.x+=a.vx*dt
  if(abs(a.x)>7){a.x=Math.sign(a.x)*7;a.vx*=-.27;a.v=max(a.v*.994,min(a.v,10))}
  const ds=dt*a.v/Math.hypot(1,Math.tan(angle(a.z)))
  a.z+=ds
  suspension(a,dt)
  if(a.z>=finish)a.done=time+dt-dt*(a.z-finish)/max(.001,ds)
 }
 for(let i=0;i<cars.length;i++)for(let j=i+1;j<cars.length;j++){
  let a=cars[i],b=cars[j]
  if(a.done||b.done||abs(a.y-b.y)>1.65)continue
  const dx=a.x-b.x,dz=a.z-b.z,s=Math.sign(dx)||1
  if(abs(dz)>=4.05||abs(dx)>=2.78)continue
  if(4.05-abs(dz)<2.78-abs(dx)){
   let front=dz>0?a:b,back=dz>0?b:a
   const impact=max(0,back.v-front.v)
   front.v+=impact*.36;back.v-=impact*.78;back.z=front.z-4.05
  }else{
   let sep=(2.78-abs(dx))*.5
   a.x=clamp(a.x+s*sep,-7,7);b.x=clamp(b.x-s*sep,-7,7)
   const push=max(0,(b.vx-a.vx)*s)*.66
   a.vx+=s*push;b.vx-=s*push
  }
 }
}
