import {draw,resetView} from './scene.js'
import {grid,loadout,clamp,update,step,finish} from './physics.mjs'
import {connect,valid} from './rooms.js'
const $=s=>document.querySelector(s),set=(id,value)=>{if($(id).textContent!==value)$(id).textContent=value}
const read=k=>{try{return localStorage.getItem('redline.'+k)}catch{}}
function store(k,v){try{localStorage.setItem('redline.'+k,v)}catch{}}
let kit=loadout(),name=read('name')||'',screen,room=null,roster=[],busy=false,generation=0
try{kit=loadout(JSON.parse(read('kit')))}catch{}
$('#name').value=name
const colours=['#ef5244','#ffe18d','#6fd5c4','#9ab1f8','#aaa']
const preview=grid([{id:'me'},{id:'a'},{id:'b'}])
preview[1].z=10;preview[2].z=16
let cars=preview,me='me',elapsed=0,carry=0,last=0,nextInput=0,toastTimer,deadline,latest=0
const keys={},touches=new Map()
function input(){
 const down=(type,...codes)=>[...touches.values()].includes(type)||codes.some(c=>keys[c])
 return {steer:+down('right','ArrowRight','KeyD')-down('left','ArrowLeft','KeyA'),brake:down('brake','ArrowDown','KeyS'),boost:down('boost','Space','ArrowUp','KeyW')}
}
function clear(){touches.clear();for(let key in keys)keys[key]=false;document.querySelectorAll('.on[data-input]').forEach(b=>b.classList.remove('on'))}
function show(page){
 screen=page;document.body.dataset.screen=page;clear()
 document.querySelectorAll('section').forEach(el=>el.hidden=el.id!==page)
 $('#hud').hidden=page!=='race'
 $('#pause').hidden=page!=='race'||!!room
 $('#leave').hidden=!room
 $('#exit').hidden=!!room||page==='race'
 $('#mic').hidden=$('#listen').hidden=!room
 set('#parts',kit.join(' / '))
 if(page==='home'||page==='lobby')resetView()
}
function toast(msg){
 set('#toast',msg);$('#toast').hidden=false;clearTimeout(toastTimer)
 toastTimer=setTimeout(()=>$('#toast').hidden=true,3300)
}
function addRow(target,left,right,i){
 const el=document.createElement('div'),label=document.createElement('span'),score=document.createElement('b')
 el.className='ranking';label.style.color=colours[i];label.textContent=left;score.textContent=right
 el.append(label,score);$(target).append(el)
}
function tune(){
 const remaining=5-kit.reduce((a,b)=>a+b)
 set('#points',remaining+' of 5 points left · Equal budget for every driver')
 $('#tuners').replaceChildren()
 ;[['Engine','Faster acceleration and top speed'],['Tyres','More grip in corners'],['Suspension','Less speed lost on landing']].forEach(([title,detail],i)=>{
 let row=document.createElement('div');row.className='tuner'
 row.innerHTML='<div>'+title+'<small>'+detail+'</small></div><button aria-label="Reduce '+title+'">−</button><b>'+kit[i]+'</b><button aria-label="Increase '+title+'">+</button>'
 let [minus,plus]=row.querySelectorAll('button')
 minus.disabled=kit[i]===0;plus.disabled=!remaining||kit[i]>=3
 minus.onclick=()=>{kit[i]--;tune()};plus.onclick=()=>{kit[i]++;tune()}
 $('#tuners').append(row)
 })
}
$('#garage').onclick=()=>{tune();show('tune')}
$('#save').onclick=()=>{store('kit',JSON.stringify(kit));show('home')}
function launch(gridCars,id){
 resetView();cars=gridCars;me=id;carry=0;elapsed=-3;deadline=95;nextInput=0;latest=performance.now();last=latest
 show('race')
 set('#tip',matchMedia('(pointer:coarse)').matches?'Auto throttle · Hold arrows to steer':'A / D to steer · S to brake · Space to boost')
}
function solo(){
 launch(grid(['You','Flint','Jade','Cobalt','Axle'].map((name,i)=>({name,id:'solo'+i,bot:i>0,kit:i?[2,1,2]:kit}))),'solo0')
}
$('#solo').onclick=solo
const clock=t=>t?t.toFixed(2)+' s':'DNF'
function result(states){
 let ranking=states.slice().sort((a,b)=>(a.done||999)-(b.done||999)||b.z-a.z)
 let idx=ranking.findIndex(c=>c.id===me),mine=ranking[idx]
 if(!mine)return
 show('result')
 set('#outcome',!mine.done?'Time up':idx===0?'Victory':('P'+(idx+1)+' / '+ranking.length))
 $('#times').replaceChildren()
 ranking.forEach((a,i)=>addRow('#times',(i+1)+'　'+a.name+(room&&a.id===me?' · You':''),clock(a.done),a.i))
 const best=Number(read('best'))||Infinity
 if(mine.done&&mine.done<best)store('best',String(mine.done))
 set('#record',mine.done&&mine.done<best?'New personal best':best<Infinity?'Personal best · '+clock(best):'')
 set('#again',room?room.host?'Back to room':'Waiting for host':'Race again')
 $('#again').disabled=!!room&&!room.host
}
$('#again').onclick=()=>room?room.back():solo()
function status(text){set('#status',text)}
function hangup(){
 generation++;room?.close();room=null;roster=[];busy=false;$('#create').disabled=$('#join').disabled=false
 set('#mic','Mic off');$('#mic').classList.remove('on');set('#listen','Voice on')
 if(location.hash)history.replaceState(null,'',location.pathname+location.search)
}
function home(){hangup();show('home')}
$('#leave').onclick=home
document.querySelectorAll('.back').forEach(el=>el.onclick=home)
$('#friends').onclick=()=>{status("Host stays online. Direct connections may reveal your IP to other drivers.");show('multi')}
function events(m){
 if(m.type==='error'){hangup();show('multi');status(m.message);return}
 if(m.type==='notice')toast(m.message)
 if(m.type==='mic'){set('#mic',m.on?'Mic on':'Mic off');$('#mic').classList.toggle('on',m.on)}
 if(m.type==='roster'){
  roster=m.players
  if(m.phase!=="lobby"){if(screen==="result"&&room.host){$("#again").disabled=false;set("#again","Back to room")}
   cars=cars.filter(a=>roster.some(p=>p.id===a.id))
   return
  }
  if(screen!=='lobby')show('lobby')
  set('#room',room.key);$('#drivers').replaceChildren()
  roster.forEach((p,i)=>addRow('#drivers',p.name+(p.id===room.id?' · You':''),i===0?'Host':'Ready',i))
  $('#start').hidden=!room.host;$('#start').disabled=roster.length<2
  set('#waiting',room.host?roster.length<2?'Waiting for a friend. Keep this tab open.':'Everyone is ready. Keep this tab open.':'Waiting for the host to start.')
 }
 if(m.type==='start')launch(m.cars,room.id)
 if(m.type==='frame'&&screen==='race'){
  elapsed=m.t;latest=performance.now()
  for(let row of m.cars){
   const [i,x,z,y,v,vx,pitch,roll,turn,fuel,power,land,done,...wheels]=row
   const a=cars.find(c=>c.i===i)
   if(a)Object.assign(a,{goal:{x,z,y,v,vx,pitch,roll,turn},fuel,power,land,done,wheels})
  }
 }
 if(m.type==='results')result(m.cars)
}
async function openRoom(create){
 if(busy)return
 let invite=create?'':$('#code').value.toUpperCase().replace(/[ -]/g,'')
 if(!create&&!valid(invite))return status('Enter the eight characters from your invite.')
 name=$('#name').value.trim();store('name',name)
 busy=true;$('#create').disabled=$('#join').disabled=true;status(create?'Opening room…':'Connecting to host…')
 const attempt=++generation
 try{
  const link=await connect(invite,{name:name||(create?'Host':'Driver'),kit},m=>{if(generation===attempt)events(m)})
  if(generation!==attempt)return link.close()
  room=link
 }catch(e){if(generation===attempt){hangup();status(e.message)}}
}
$('#create').onclick=()=>openRoom(true);$('#join').onclick=()=>openRoom(false)
$('#start').onclick=()=>room?.start()
$('#mic').onclick=()=>room?.voice()
$('#listen').onclick=()=>set('#listen',room?.listen()?'Voice muted':'Voice on')
document.addEventListener('pointerdown',()=>room?.resume())
async function copy(value){try{await navigator.clipboard.writeText(value);toast('Copied')}catch{prompt('Copy your invitation',value)}}
$('#copy').onclick=()=>copy(room.key)
$('#share').onclick=async()=>{
 const url=location.origin+location.pathname+'#join='+room.key
 if(navigator.share)try{await navigator.share({title:'Redline',text:'Race me in Redline · '+room.key,url});return}catch(e){if(e.name==='AbortError')return}
 await copy(url)
}
$('#pause').onclick=()=>{if(!room)show('paused')}
$('#resume').onclick=()=>{last=performance.now();show('race')}
onkeydown=e=>{
 if(screen!=='race')return
 if(e.code==='Escape'&&!room)return show('paused')
 if(['Space','ArrowUp','ArrowDown','ArrowRight','ArrowLeft'].includes(e.code))e.preventDefault()
 keys[e.code]=true
}
onkeyup=e=>keys[e.code]=false
onblur=()=>{clear();if(screen==='race'&&!room)show('paused')}
onpagehide=()=>{if(room)home()}
document.addEventListener('visibilitychange',()=>{if(document.hidden&&room&&$('#mic').classList.contains('on'))room.voice()})
for(let b of document.querySelectorAll('[data-input]')){
 b.onpointerdown=e=>{e.preventDefault();b.setPointerCapture(e.pointerId);touches.set(e.pointerId,b.dataset.input);b.classList.add('on')}
 b.onpointerup=b.onpointercancel=b.onlostpointercapture=e=>{touches.delete(e.pointerId);b.classList.remove('on')}
}
function play(dt,now){
 if(room){
  if(now>=nextInput){room.input(input());nextInput=now+45}
  const ahead=Math.min(.09,(now-latest)/1000)
  for(let a of cars)if(a.goal){
   for(let [k,v] of Object.entries(a.goal)){
    let target=v+(k==='z'&&!a.done?a.goal.v*ahead:0)
    a[k]+=(target-a[k])*(1-Math.exp(-dt*27))
   }
  }
 }else{
  carry+=dt;const controls={[me]:input()}
  while(carry>=step){
   if(elapsed>=0)update(cars,controls,elapsed)
   elapsed+=step;carry-=step
  }
  if(cars[0].done||elapsed>deadline){while(elapsed<deadline&&cars.some(a=>!a.done)){update(cars,controls,elapsed);elapsed+=step}return result(cars)}
 }
 let mine=cars.find(c=>c.id===me);if(!mine)return
 draw(now*.001,dt,cars,me)
 const ahead=cars.filter(a=>a!==mine&&(a.done?(!mine.done||a.done<mine.done):!mine.done&&a.z>mine.z)).length
 set('#position',(ahead+1)+' / '+cars.length)
 set('#count',mine.done?'Finished':elapsed<0?String(Math.ceil(-elapsed)):elapsed<.6?'GO':'')
 $('#tip').hidden=elapsed>1.2&&!mine.done
 if(mine.done)set('#tip','Waiting for the remaining drivers')
 $('#line div').style.width=Math.min(100,mine.z/finish*100)+'%'
 const value=Math.round(mine.v*3.6)
 if($('#speed').dataset.v!==String(value)){
  $('#speed').dataset.v=value;$('#speed').innerHTML=value+'<small>KM/H</small>'
 }
 $('#controls').style.setProperty('--fuel',mine.fuel*100+'%')
}
function frame(now){
 let dt=Math.min(.22,(now-last)*.001);last=now
 if(screen==='race')play(dt,now)
 else if(screen!=='paused'&&now-lastMenu>60){draw(now*.001,dt,preview,'me',true);lastMenu=now}
 requestAnimationFrame(frame)
}
let lastMenu=0
const invite=new URLSearchParams(location.hash.slice(1)).get('join')
show(invite?'multi':'home')
if(invite){$('#code').value=invite.slice(0,8);status('You have an invite. Enter a name and tap Join. Drivers connect directly.')}
draw(0,0,preview,'me',true);$('#boot').hidden=true
requestAnimationFrame(frame)
