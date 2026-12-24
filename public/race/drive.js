import {hunt,bake,draw,warm,resetView,setTrack,setView,views,setQuality,paced,rest,retry,vitals,fit} from './scene.js'
import {grid,loadout,garage,carId,gearbox,closed,stage,update,step,finish,newWorld,tracks,trackId,restore,settle,track,hill,G} from './physics.mjs'
import {icons,itemNames,itemColours} from './icons.js'
import * as sound from './audio.js'
import {packSize} from './assets.js'
import {connect,valid} from './rooms.js'
const $=s=>document.querySelector(s),set=(id,value)=>{if($(id).textContent!==value)$(id).textContent=value}
const read=k=>{try{return localStorage.getItem('redline.'+k)}catch{}}
function store(k,v){try{localStorage.setItem('redline.'+k,v)}catch{}}
let kit=loadout(),name=read('name')||'',screen,room=null,roster=[],busy=false,generation=0
try{kit=loadout(JSON.parse(read('kit')))}catch{}
let ride=carId(+read('car'))
$('#name').value=name
const colours=['#ef5244','#ffe18d','#6fd5c4','#9ab1f8','#aaa']
const others=n=>[0,1,2,3,4].filter(c=>c!==n)
const preview=grid([{id:'me',car:ride},{id:'a',car:others(ride)[0]},{id:'b',car:others(ride)[1]}])
preview[1].z=10;preview[2].z=16
let world=null,course=trackId(+read('track')),shoot=false,beeps=0
let cars=preview,me='me',elapsed=0,carry=0,last=0,nextInput=0,toastTimer,deadline,latest=0,beat=50
const keys={},touches=new Map()
let steering=0,padId=null
// Any standard gamepad: stick to steer, right trigger or A to boost, left trigger to drift, X or B to fire.
let padHeld={}
function gamepad(){
 const g=[...(navigator.getGamepads?.()||[])].find(p=>p?.connected&&p.mapping==='standard');if(!g)return null
 const b=i=>g.buttons[i]?.pressed||g.buttons[i]?.value>.3,x=g.axes[0]||0,once=(i,fn)=>{if(b(i)&&!padHeld[i])fn();padHeld[i]=b(i)}
 once(3,()=>turnCamera(1));once(8,()=>room?.voice());once(9,()=>{if(!room)show(screen==='race'?'paused':'race')})
 once(2,()=>shoot=true);once(1,()=>shoot=true)
 const steer=Math.abs(x)>.09?Math.sign(x)*((Math.abs(x)-.09)/.91)**1.4:(b(15)?1:0)-(b(14)?1:0),used=steer||b(0)||b(7)||b(6)||b(5)
 if(used)document.body.classList.add('desk')
 return used?{steer,brake:!!(b(6)||b(4)),boost:!!(b(0)||b(7)||b(5))}:null
}
let wheelSoft=0
const eased=x=>Math.sign(x)*Math.abs(x)**1.25
function input(){
 const down=(type,...codes)=>[...touches.values()].includes(type)||codes.some(c=>keys[c])
 const g=gamepad(),key=+down('right','ArrowRight','KeyD')-down('left','ArrowLeft','KeyA')
 return {steer:padId!==null?eased(steering):g?g.steer:key,brake:!!g?.brake||down('brake','ArrowDown','KeyS'),boost:!!g?.boost||down('boost','Space','ArrowUp','KeyW'),fire:shoot||down('fire','KeyF','Enter')}
}
function clear(){touches.clear();padId=null;steering=0;$('#pad').classList.remove('on');$('#pad').style.setProperty('--steer',0);for(let key in keys)keys[key]=false;document.querySelectorAll('.on[data-input]').forEach(b=>b.classList.remove('on'))}
function show(page){
 screen=page;document.body.dataset.screen=page;clear()
 document.querySelectorAll('section').forEach(el=>el.hidden=el.id!==page)
 $('#hud').hidden=page!=='race'
 $('#pause').hidden=page!=='race'||!!room
 $('#leave').hidden=!room
 // The arrow always goes back one step. Cards with their own way out do not need it.
 $('#exit').hidden=!!room||!['home','cars','multi'].includes(page)
 $('#mic').hidden=$('#listen').hidden=!room;$('#speakers').hidden=!room
 $('#view').hidden=page!=='race';$('#settings').hidden=page!=='home'
 if(page==='home'||page==='lobby'){world=null;resetView();showTrack()}
 if(page!=='race')sound.drive()
}
function toast(msg){
 set('#toast',msg);$('#toast').hidden=false;clearTimeout(toastTimer)
 toastTimer=setTimeout(()=>$('#toast').hidden=true,3300)
}
function addRow(target,left,right,i){
 const el=document.createElement('div'),label=document.createElement('span'),score=document.createElement('b')
 el.className='ranking';label.style.color=colours[i];label.textContent=left;score.textContent=right
 el.append(label,score);$(target).append(el);return el
}
function showTrack(){
 setTrack(course);const t=tracks[course]
 document.querySelectorAll('.track').forEach(el=>{
  el.querySelector('b').textContent=t.name;el.querySelector('small').textContent=t.note
  el.querySelectorAll('button').forEach(b=>b.hidden=!!room&&!room.host)
 })
 dots('#home',tracks.length,course)
}
const dots=(page,n,at)=>$(page+' .dots').replaceChildren(...Array.from({length:n},(_,i)=>{const e=document.createElement('u');if(i===at)e.className='on';return e}))
function pickTrack(d){
 course=(course+d+tracks.length)%tracks.length;store('track',course)
 if(room)room.track(course)
 resetView();showTrack()
}
document.querySelectorAll('.track button').forEach((b,i)=>b.onclick=()=>pickTrack(i%2?1:-1))
function tune(){
 const remaining=5-kit.reduce((a,b)=>a+b),pips=n=>[1,2,3].map(i=>'<u'+(i<=n?' class="on"':'')+'></u>').join('')
 $('#points').innerHTML='<b>'+remaining+'</b> '+(remaining===1?'point':'points')+' left'
 $('#tuners').replaceChildren()
 ;[['Engine','Speed and acceleration'],['Tyres','Grip in corners'],['Suspension','Softer landings']].forEach(([title,detail],i)=>{
 let row=document.createElement('div');row.className='tuner'
 row.innerHTML='<div>'+title+'<small>'+detail+'</small></div><button aria-label="Reduce '+title+'">−</button><b class="pips" aria-label="'+kit[i]+' of 3">'+pips(kit[i])+'</b><button aria-label="Increase '+title+'">+</button>'
 let [minus,plus]=row.querySelectorAll('button')
 minus.disabled=kit[i]===0;plus.disabled=!remaining||kit[i]>=3
 minus.onclick=()=>{kit[i]--;tune()};plus.onclick=()=>{kit[i]++;tune()}
 $('#tuners').append(row)
 })
 store('kit',JSON.stringify(kit))
}
// Garage: one car on show, engine running.
function pickCar(d=0){
 ride=(ride+d+garage.length)%garage.length;store('car',ride)
 const c=garage[ride],rest=others(ride);preview.forEach((p,i)=>p.car=i?rest[i-1]:ride)
 set('#carname',c.name);set('#carnote',c.engine+' · '+c.note)
 $('#bars').replaceChildren(...['Speed','Launch','Grip','Armour'].map((n,i)=>{const e=document.createElement('div');e.innerHTML='<span>'+n+'</span><u><u style="width:'+c.bars[i]*100+'%"></u></u>';return e}))
 dots('#cars',garage.length,ride);sound.prepare(ride,rest)
}
document.querySelectorAll('.pick button').forEach((b,i)=>b.onclick=()=>pickCar(i?1:-1))
$('#garage').onclick=()=>{pickCar();show('cars')}
$('#drivecar').onclick=()=>solo()
$('#totune').onclick=()=>{tune();show('tune')}
$('#save').onclick=()=>show('cars')
$('#exit').onclick=e=>{if(screen!=='home'){e.preventDefault();home()}}
// Swipe anywhere on the picture to change track or car.
let swipe=null
document.addEventListener('pointerdown',e=>swipe=(screen==='home'||screen==='cars')&&!e.target.closest('button,a,input')?[e.clientX,e.clientY]:null)
document.addEventListener('pointerup',e=>{if(!swipe)return;const x=e.clientX-swipe[0],y=e.clientY-swipe[1];swipe=null;if(Math.abs(x)>45&&Math.abs(x)>Math.abs(y)*1.6)(screen==='home'?pickTrack:pickCar)(x<0?1:-1)})
function launch(gridCars,id,n){
 course=trackId(n);setTrack(course);world=newWorld(course);world.now=0;shoot=false;beeps=0
 foe=null;hunt(null);resetView();retry();cars=gridCars;me=id;carry=0;elapsed=-3;deadline=150;nextInput=0;latest=performance.now();last=latest
 show('race')
 set('#tip',matchMedia('(pointer:coarse)').matches?'Hold boost on 1 for a perfect start':'Hold Space on 1 for a perfect start');set('#keys','A D steer　S drift　Space boost　F fire　C camera'+(room?'　M mic':'　Esc pause'))
}
function solo(){
 // New places on the grid, new moods and new reactions every race, so nobody owns the start.
 const mix=a=>{for(let i=a.length;i>1;){const j=Math.random()*i--|0;[a[i],a[j]]=[a[j],a[i]]}return a}
 const order=mix([1,2,3,4]),moods=mix([0,1,2,3,4]),starts=mix([Math.random()<.85?.6:0,Math.random()<.4?.7:1.3,1.3,0]),names=['You','Flint','Jade','Cobalt','Axle']
 launch(grid([0,...order].map((k,i)=>({name:names[k],id:'solo'+k,car:k?others(ride)[k-1]:ride,bot:k>0,kit:k?[2,1,2]:kit,mind:moods[i],react:i?starts[i-1]:0}))),'solo0',course)
}
$('#solo').onclick=solo
const clock=t=>t?t.toFixed(2)+' s':'DNF'
let podium=null
function result(states){
 let ranking=states.slice().sort((a,b)=>(a.done||999)-(b.done||999)||b.z-a.z)
 let idx=ranking.findIndex(c=>c.id===me),mine=ranking[idx]
 if(!mine)return
 show('result')
 // The cars pull up just past the line, and the result is shown over them. It used to cut back to the start.
 podium=grid([mine,...ranking.filter(a=>a!==mine)].map(({id,car,bot,i})=>({id,car:car??i,bot})));podium.forEach((a,i)=>{a.z=track.finish+(i?9+i*4.5:3);a.x=[0,-4.6,4.4,-7.4,7.6][i];a.y=hill(a.z)});resetView()
 set('#outcome',!mine.done?'Time up':idx===0?'Victory':('P'+(idx+1)+' / '+ranking.length))
 $('#times').replaceChildren()
 ranking.forEach((a,i)=>addRow('#times',(i+1)+'　'+a.name+(room&&a.id===me?' · You':'')+(a.wrecks?'　'+a.wrecks+(a.wrecks>1?' wrecks':' wreck'):''),clock(a.done),a.i).classList.toggle('mine',a.id===me))
 const best=Number(read('lap.'+course))||Infinity
 if(mine.done&&mine.done<best)store('lap.'+course,String(mine.done))
 set('#record',mine.done&&mine.done<best?'New personal best':best<Infinity?'Personal best · '+clock(best):'')
 set('#again',room?room.host?'Back to room':'Waiting for host':'Race again')
 $('#again').disabled=!!room&&!room.host
}
$('#again').onclick=()=>room?room.back():solo()
function status(text){set('#status',text)}
const typed=()=>$('#code').value.toUpperCase().replace(/[ -]/g,'')
// After a failed join the same button offers another go. Each try is a fresh connection.
let patience
function joinLook(again){set('#join',again?'Retry':'Join')}
$('#code').oninput=()=>joinLook(false)
function hangup(){
 generation++;clearTimeout(patience);joinLook(false);room?.close();sound.talking(false);room=null;roster=[];busy=false;$('#create').disabled=$('#join').disabled=false
 micLook(false);$('#listen').classList.remove('off');$('#speakers').replaceChildren()
 if(location.hash)history.replaceState(null,'',location.pathname+location.search)
}
function home(){hangup();show('home')}
$('#leave').onclick=home
document.querySelectorAll('.back').forEach(el=>el.onclick=home)
$('#friends').onclick=()=>{status("Direct connections can show your IP address to other drivers.");show('multi')}
// A frame from a host is only used when every number in it is a sensible number.
const num=v=>Number.isFinite(v)&&Math.abs(v)<1e5,sane=m=>num(m.t)&&['cars','shots','mines','winds','used','gone'].every(k=>Array.isArray(m[k])&&m[k].length<300&&m[k].flat().every(num))&&m.cars.every(r=>r.length===34)&&Array.isArray(m.events)&&m.events.length<400&&m.events.every(e=>typeof e?.k==='string'&&num(e.x)&&num(e.y)&&num(e.z))
function events(m){
 if(m.type==='error'){fault(m.message);hangup();show('multi');status(m.message);joinLook(m.retry&&valid(typed()));return}
 if(m.type==='notice')toast(m.message)
 if(m.type==='mic'){micLook(m.on);toast(m.on?'Mic on. Friends can hear you':'Mic off');sound.talking(m.on)}
 if(m.type==='roster'){
  roster=m.players;course=trackId(m.track)
  if(m.phase!=="lobby"){if(screen==="result"&&room.host){$("#again").disabled=false;set("#again","Back to room")}
   cars=cars.filter(a=>roster.some(p=>p.id===a.id))
   return
  }
  if(screen!=='lobby')show('lobby')
  showTrack();set('#room',room.key);$('#drivers').replaceChildren()
  roster.forEach((p,i)=>addRow('#drivers',p.name+(p.id===room.id?' · You':''),i===0?'Host':'Ready',i))
  roster.forEach((p,i)=>{if(p.id===room.id)return
   const b=document.createElement('button');b.className='hush';b.textContent=room.hushed(p.id)?'Muted':'Mute';b.setAttribute('aria-label','Mute '+p.name)
   b.onclick=()=>b.textContent=room.hush(p.id)?'Muted':'Mute';$('#drivers').children[i].append(b)})
  $('#start').hidden=!room.host;$('#start').disabled=roster.length<2
  // The bright button is always the next thing to do: invite someone, then start.
  {const go=room.host&&roster.length>1;$('#start').classList.toggle('gold',go);$('#share').classList.toggle('gold',!go)}
  set('#waiting',room.host?roster.length<2?'Waiting for a friend. Keep this tab open.':'Everyone is ready. Keep this tab open.':'Waiting for the host to start.')
 }
 if(m.type==='start')launch(m.cars,room.id,m.track)
 if(m.type==='frame'&&screen==='race'&&sane(m)){
  elapsed=world.now=m.t;{const t=performance.now();beat+=(t-latest-beat)*.1;latest=t};restore(m,cars,world)
 }
 if(m.type==='results')result(m.cars)
}
async function openRoom(create){
 if(busy)return
 let invite=create?'':typed()
 if(!create&&!valid(invite))return status('Enter the eight characters from your invite.')
 name=$('#name').value.trim();store('name',name)
 busy=true;$('#create').disabled=$('#join').disabled=true;joinLook(false);status(create?'Opening room…':'Connecting to host…')
 patience=setTimeout(()=>{if(busy&&!roster.length)status(create?'Still opening. Weak networks take longer.':'Still trying. This can take 20 seconds on a weak network.')},6000)
 const attempt=++generation
 try{
  const link=await connect(invite,{name:name||(create?'Host':'Driver'),kit,car:ride},m=>{if(generation===attempt)events(m)})
  if(generation!==attempt)return link.close()
  room=link
 }catch(e){if(generation===attempt){hangup();status(e.message);joinLook(!create)}}
}
$('#create').onclick=()=>openRoom(true);$('#join').onclick=()=>openRoom(false)
$('#start').onclick=()=>room?.start()
$('#mic').onclick=()=>room?.voice()
$('#listen').onclick=()=>{const off=!!room?.listen();$('#listen').classList.toggle('off',off);$('#listen').setAttribute('aria-label',off?"Friends' voices off":"Friends' voices on");toast(off?"Friends' voices off":"Friends' voices on")}
function micLook(on){$('#mic').classList.toggle('on',on);$('#mic').classList.toggle('off',!on);$('#mic').setAttribute('aria-label',on?'Microphone on':'Microphone off')}
micLook(false)
// Names light up while a friend talks, and the engine drops so you can hear them.
let talkShown='',ducked=false
function speakers(){
 if(!room?.levels)return
 const lv=room.levels(),live=roster.filter(p=>p.id!==room.id&&(lv[p.id]||0)>.12),key=live.map(p=>p.id).join()
 if(key!==talkShown){talkShown=key;$('#speakers').replaceChildren(...live.map(p=>{const e=document.createElement('span');e.textContent=p.name;e.style.setProperty('--n',colours[roster.indexOf(p)]);return e}))}
 const on=live.length>0||$('#mic').classList.contains('on');if(on!==ducked){ducked=on;sound.talking(on)}
}
// Camera and graphics choices are remembered on this device.
let cameraView=0,wanted=['low','medium','high','ultra'].find(k=>k===read('graphics'))||'auto'
function turnCamera(d,to){cameraView=setView(to??cameraView+d);store('camera',cameraView);document.body.dataset.view=cameraView;if(screen==='race')toast(views[cameraView]);segments()}
$('#view').onclick=()=>turnCamera(1)
const mb=n=>(n/1048576).toFixed(n<1048576?1:0)+' MB'
const labels={least:'Low'},names={auto:'Auto',low:'Low',medium:'Medium',high:'High',ultra:'Ultra'}
let using='medium'
function segments(){
 $('#quality').replaceChildren(...Object.entries(names).map(([k,label])=>{const b=document.createElement('button');b.textContent=label;b.className=k===wanted?'on':'';b.onclick=()=>{wanted=k;store('graphics',k);using=setQuality(k);segments()};return b}))
 set('#qnote',wanted==='auto'?'Now on '+(labels[using]||names[using]):({low:'Older phones, weak signal',medium:'Most phones',high:'Newer phones and laptops',ultra:'Gaming PCs, full screen resolution'})[wanted]+' · '+mb(packSize({low:0,medium:1,high:1,ultra:2}[wanted]))+' once')
 $('#cameras').replaceChildren(...views.map((v,i)=>{const b=document.createElement('button');b.textContent=v;b.className=i===cameraView?'on':'';b.onclick=()=>turnCamera(0,i);return b}))
}
let cameFrom='home'
const openSettings=()=>{cameFrom=screen;segments();show('prefs')}
$('#settings').onclick=$('#tosettings').onclick=openSettings
// Developer numbers: tap the word Settings three times, or press the ` key. Nothing loads until then.
let panel=null,taps=0,tapped=0;const faults=[],fault=t=>{t=String(t||'unknown').slice(0,80);if(faults.at(-1)!==t&&faults.push(t)>5)faults.shift()}
addEventListener('error',e=>fault(e.message));addEventListener('unhandledrejection',e=>fault(e.reason?.message||e.reason))
async function diagnose(on=!panel){
 store('diagnostics',on?1:0)
 if(!on){panel?.close();panel=null;return}
 const {open}=await import('./diagnostics.js');panel??=open({vitals,car:()=>cars.find(c=>c.id===me)||null,race:()=>({elapsed,cars:cars.length,track:course}),errors:()=>faults,net:()=>room&&{line:room.line,host:room.host,players:roster.length,physics:room.physics,late:performance.now()-latest,every:beat}})
}
$('#prefs h2').onclick=()=>{const now=performance.now();if(now-tapped>4000){taps=0;tapped=now}taps++;if(taps===3){taps=0;diagnose().then(()=>toast(panel?'Diagnostics on':'Diagnostics off'))}}
if(read('diagnostics')==='1')diagnose(true)
$('#done').onclick=()=>show(cameFrom==='paused'?'paused':'home')
// iPhones only allow sound from the end of a touch, and a keyboard player may never touch at all.
for(const e of ['pointerdown','touchend','click','keydown'])document.addEventListener(e,()=>{sound.unlock();room?.resume()},{passive:true})
function showSound(){$('#sound2').setAttribute('aria-checked',!sound.quiet())}
$('#sound2').onclick=()=>{sound.toggle();showSound()};showSound()
async function copy(value){try{await navigator.clipboard.writeText(value);toast('Copied')}catch{prompt('Copy your invitation',value)}}
$('#copy').onclick=()=>copy(room.key)
$('#share').onclick=async()=>{
 const url=location.origin+location.pathname+'#join='+room.key
 if(navigator.share)try{await navigator.share({title:'Redline',text:'Race me in Redline · '+room.key,url});return}catch(e){if(e.name==='AbortError')return}
 await copy(url)
}
$('#pause').onclick=()=>{if(!room)show('paused')}
$('#restart').onclick=()=>solo()
$('#resume').onclick=()=>{last=performance.now();show('race')}
onkeydown=e=>{
 if(screen==='home'&&e.code==='Enter'&&e.target===document.body){e.preventDefault();return solo()}
 if(screen==='cars'){if(e.code==='ArrowLeft'||e.code==='ArrowRight')return pickCar(e.code==='ArrowLeft'?-1:1);if(e.code==='Escape'||e.code==='Enter'&&e.target===document.body)return show('home')}
 if(screen==='paused'&&e.code==='Escape')return $('#resume').click()
 if(screen==='result'&&e.code==='Enter'&&e.target===document.body&&!$('#again').disabled){e.preventDefault();return $('#again').click()}
 if(!e.repeat&&e.code==='Backquote')return void diagnose()
 if(screen!=='race')return
 if(e.code==='Escape'&&!room)return show('paused')
 if(!e.repeat&&e.code==='KeyC')return turnCamera(1)
 if(!e.repeat&&e.code==='KeyM')return room?.voice()
 document.body.classList.add('desk')
 if(['Space','ArrowUp','ArrowDown','ArrowRight','ArrowLeft'].includes(e.code))e.preventDefault()
 sound.unlock();if(e.code==='KeyF'||e.code==='Enter')shoot=true
 keys[e.code]=true
}
onkeyup=e=>keys[e.code]=false
onblur=()=>{clear();if(screen==='race'&&!room)show('paused')}
onpagehide=()=>{if(room)home()}
document.addEventListener('visibilitychange',()=>{if(document.hidden&&room&&$('#mic').classList.contains('on'))room.voice()})
// Safari starts text selection, callouts and zoom on a long press; a game must refuse all of them.
const typing=e=>e.target.closest?.('input')
for(const type of ['selectstart','contextmenu','dragstart','gesturestart','dblclick'])document.addEventListener(type,e=>{if(!typing(e))e.preventDefault()})
$('#hud').addEventListener('touchstart',e=>e.preventDefault(),{passive:false})
document.addEventListener('touchmove',e=>{if(screen==='race')e.preventDefault()},{passive:false})
// Analogue steering: put a thumb anywhere on the pad and slide.
const pad=$('#pad')
function steerTo(e){
 const r=pad.getBoundingClientRect(),reach=r.width/2-r.height/2
 steering=Math.max(-1,Math.min(1,(e.clientX-r.left-r.width/2)/(reach*.86)))
 pad.style.setProperty('--steer',steering*reach)
}
pad.onpointerdown=e=>{e.preventDefault();if(e.pointerType==='touch')document.body.classList.remove('desk');if(padId!==null)return;padId=e.pointerId;try{pad.setPointerCapture(padId)}catch{};pad.classList.add('on');steerTo(e)}
pad.onpointermove=e=>{if(e.pointerId===padId)steerTo(e)}
for(let b of document.querySelectorAll('[data-input]'))b.onpointerdown=e=>{
 e.preventDefault();try{b.setPointerCapture(e.pointerId)}catch{}
 touches.set(e.pointerId,b.dataset.input);b.classList.add('on');if(b.dataset.input==='fire')shoot=true;navigator.vibrate?.(8)
}
// Release at the window, so a control can never stay pressed after the finger has gone.
function release(id){
 if(id===padId){padId=null;steering=0;pad.classList.remove('on');pad.style.setProperty('--steer',0)}
 if(touches.delete(id))for(const b of document.querySelectorAll('[data-input].on'))if(![...touches.values()].includes(b.dataset.input))b.classList.remove('on')
}
// A phone short of memory can take the graphics away. Hold a solo race until they are back.
let dark=0
$('canvas').addEventListener('webglcontextlost',()=>{if(screen==='race'&&!room)show('paused');toast('Graphics interrupted. One moment.');clearTimeout(dark);dark=setTimeout(()=>{fault('graphics lost');set('#toast','Graphics did not come back. Refresh the page.');$('#toast').hidden=false;clearTimeout(toastTimer)},6000)})
$('canvas').addEventListener('webglcontextrestored',()=>{clearTimeout(dark);toast('Graphics are back')})
addEventListener('pointerup',e=>release(e.pointerId));addEventListener('pointercancel',e=>release(e.pointerId))
addEventListener('touchend',e=>{if(!e.touches.length&&screen==='race'){for(const id of [...touches.keys(),padId])if(id!==null)release(id)}})
function play(dt,now){
 if(room){
  const mine=cars.find(c=>c.id===me),held=input()
  if(now>=nextInput){room.input(held);nextInput=now+45;shoot=false}
  // Drive my own car locally so steering answers at once on a slow connection,
  // then ease it toward the shared race. Other cars follow the latest frame.
  if(mine&&!mine.done){
   carry=Math.min(.1,carry+dt)
   while(carry>=step){if(!mine.wreck)update([mine],{[me]:held},elapsed);carry-=step}
  }
  // Nothing a host sends may leave my car without a place in the world.
  if(mine&&!Number.isFinite(mine.x+mine.y+mine.v+mine.vx+mine.yaw+mine.hang+mine.roll+mine.pitch))for(const k in mine)if(typeof mine[k]==='number'&&!Number.isFinite(mine[k]))mine[k]=mine.goal?.[k]??0
  const ahead=Math.min(.35,(now-latest)/1000)
  for(let a of cars)if(a.goal){
   const rate=a===mine&&!mine.wreck&&!mine.done?5:22,ease=1-Math.exp(-dt*rate)
   for(let [k,v] of Object.entries(a.goal)){
    let target=v+(k==='z'&&!a.done?a.goal.v*ahead:0)
    if((k==='flip'||k==='yaw'||k==='x'&&a.ghost>2.2)&&Math.abs(target-a[k])>2.5)a[k]=target
    else a[k]+=(target-a[k])*ease
   }
   if(a!==mine){settle(a);if(elapsed>0&&!a.done){a.grounded=a.wheels.some(w=>w>-.235);a.air=a.grounded?0:(a.air||0)+dt;gearbox(a,a.wreck||a.spin?0:1,dt)}}
  }
 }else{
  carry+=dt;const controls={[me]:input()}
  while(carry>=step){
   update(cars,controls,elapsed,step,world);if(elapsed>=0){controls[me].fire=shoot=false}
   elapsed+=step;carry-=step
  }
  world.now=elapsed
  if(cars[0].done||elapsed>deadline){while(elapsed<deadline&&cars.some(a=>!a.done)){update(cars,controls,elapsed,step,world);world.events=[];elapsed+=step}return result(cars)}
 }
 let mine=cars.find(c=>c.id===me);if(!mine)return
 draw(now*.001,dt,cars,me,false,world)
 for(const e of world.events){
  sound.hear(e,mine)
  if(e.i===mine.i)praise(e)
  if(e.k==='pick'&&e.i===mine.i&&e.n)rolling=now+720
  if(e.k==='twister'&&e.i!==mine.i)call('Tornado',true)
  if(e.k==='mark'||e.k==='wreck'&&e.by&&e.i===mine.i)grudge(e)
  if(e.k==='wreck'&&foe&&e.by===me&&cars.find(c=>c.i===e.i)?.id===foe.id){call('Payback');foe=null;hunt(null)}
  if(e.k==='wreck'){const by=cars.find(c=>c.id===e.by),who=cars.find(c=>c.i===e.i);if(who)toast(by&&by!==who?(by===mine?'You':by.name)+' wrecked '+(who===mine?'you':who.name):who===mine?'Wrecked':who.name+' wrecked')}
 }
 world.events=[]
 sound.drive(mine,!mine.done,{cars,twisters:world.twisters,windy:!!track.wind,view:cameraView,walls:closed(mine.z)&&mine.z<finish,wait:Math.max(0,-elapsed),t:now*.001})
 if(now-lastTalk>120){lastTalk=now;speakers()}
 $('#hud').classList.toggle('weak',!!room&&now-latest>900)
 const n=elapsed<0?Math.ceil(-elapsed):0
 if(n!==beeps){if(n||beeps)sound.beep(!n);beeps=n}
 // A mystery crate spins through the possibilities before it settles.
 const slot=$('#fire'),face=mine.item&&now<rolling?1+Math.floor(now/75)%8:mine.item;if(slot.dataset.item!==String(face)){
  slot.dataset.item=face;slot.hidden=!mine.item;slot.classList.toggle('rolling',now<rolling)
  if(face){$('#fire path').setAttribute('d',icons[face]);slot.style.setProperty('--c',itemColours[face]);slot.setAttribute('aria-label','Use '+itemNames[mine.item])}
 }
 // In the air the drift button is the flip button. It lights up only while a whole turn still fits before landing.
 const up=mine.air>.2&&mine.grounded===false&&!mine.lift&&!mine.wreck&&!mine.done,fits=up&&!mine.trick&&mine.y+mine.vy*.75-G*.28>hill(mine.z+mine.v*.75),acts=$('#acts')
 acts.classList.toggle('fly',fits||up&&!!mine.trick);acts.style.setProperty('--turn',mine.trick?mine.spun%(Math.PI*2)/(Math.PI*2)*100+'%':'0%')
 if(fits&&!flipped&&now-lastLesson>4000){lastLesson=now;call(document.body.classList.contains('desk')?'Hold S to flip':'Hold to flip')}
 $('#acts').classList.toggle('charging',mine.charge>.42);$('#acts').style.setProperty('--stage',['#fff','#ffd98a','#ff7b2e','#ff3d7f'][stage(mine.charge)])
 set('#rounds',mine.rounds>1?String(mine.rounds):'')
 $('#health div').style.width=mine.health*100+'%';$('#health').classList.toggle('low',mine.health<.4)
 const ahead=cars.filter(a=>a!==mine&&(a.done?(!mine.done||a.done<mine.done):!mine.done&&(a.goal?a.goal.z:a.z)>(mine.goal?mine.goal.z:mine.z))).length
 set('#position b',String(ahead+1));set('#position span','/'+cars.length)
 track_(mine);set('#count',mine.done?'Finished':elapsed<0?String(Math.ceil(-elapsed)):elapsed<.6?'GO':'')
 $('#tip').hidden=elapsed>1.2&&!mine.done
 if(mine.done)set('#tip','Waiting for the remaining drivers')
 $('#line div').style.width=Math.min(100,mine.z/finish*100)+'%'
 const value=Math.round(mine.v*3.6)
 if($('#speed').dataset.v!==String(value)){
  $('#speed').dataset.v=value;set('#speed b',String(value))
 }
 const revs=Math.min(1,mine.rpm);set('#gear',elapsed<0?'N':String(mine.gear+1));$('#revs u').style.transform='scaleX('+revs.toFixed(3)+')';$('#speed').classList.toggle('hot',revs>.93)
 $('#acts').style.setProperty('--fuel',mine.fuel*100+'%')
}
function frame(now){
 // Asked for first: if one frame goes wrong, the next one still comes.
 requestAnimationFrame(frame)
 if(screen==='race'&&paced()&&now-last<29)return
 let dt=Math.max(0,Math.min(.22,(now-last)*.001));last=now
 // The gaps between frames that drew nothing show how fast this screen can go at all.
 if(idle)rest(dt);idle=screen!=='race'&&screen!=='paused'
 if(screen==='race'){const a=performance.now();play(dt,now);panel?.frame(dt,performance.now()-a,now)}
 else if(screen!=='paused'&&now-lastMenu>60){bake();idle=false;draw(now*.001,dt,screen==='result'&&podium?podium:preview,screen==='result'&&podium?podium[0].id:'me',screen==='result'&&podium?'podium':true);lastMenu=now;if(room)speakers();if(screen==='cars')sound.show(ride,now*.001)}
}
let idle=false,lastMenu=0,lastTalk=0,rolling=0,callTimer,lastLesson=0,flipped=read('flipped')==='1'
// Whoever hits you is named, marked above their car and tracked by distance, so you can go after them.
let foe=null
function grudge(e){
 const by=cars.find(c=>c.id===e.by),who=cars.find(c=>c.i===e.i);if(!by||!who||by===who)return
 if(who.id===me){foe={id:by.id,until:elapsed+14};hunt(by.id)
  const el=$('#foe');el.style.setProperty('--n',colours[by.i]);set('#foe b',by.name);if(e.n)el.querySelector('path').setAttribute('d',icons[e.n]);el.classList.remove('new');void el.offsetWidth;el.classList.add('new')
 }else if(by.id===me&&e.n)call(who.name+' hit')
}
function track_(mine){
 const a=foe&&cars.find(c=>c.id===foe.id),el=$('#foe');if(foe&&(!a||a.done||mine.done||elapsed>foe.until)){foe=null;hunt(null)}
 el.hidden=!foe;if(!foe)return
 const d=Math.round(a.z-mine.z);set('#foe span',(d<0?'▼ ':'▲ ')+Math.abs(d)+' m')
}
function call(text,bad){const e=$('#call');e.textContent=text;e.className='';void e.offsetWidth;e.className=bad?'on bad':'on';clearTimeout(callTimer);callTimer=setTimeout(()=>e.className='',1300)}
function praise(e){
 if(e.k==='stunt'&&!flipped){flipped=true;store('flipped','1')}
 const many=['','','Double ','Triple ']
 const text=e.k==='stunt'?(many[Math.min(3,e.n)]+(e.way?'backflip':'barrel roll')).replace(/^./,c=>c.toUpperCase()):e.k==='start'?'Perfect start':e.k==='draft'?'Slipstream':e.k==='turbo'&&e.n>1?(e.n>2?'Mega drift':'Drift boost'):e.k==='flop'?'Bad landing':e.k==='block'?'Blocked':null
 if(text)call(text,e.k==='flop')
}
setTimeout(()=>sound.prepare(ride,others(ride)),900)
if(matchMedia('(pointer:fine)').matches&&!matchMedia('(pointer:coarse)').matches)document.body.classList.add('desk')
turnCamera(0,+read('camera')||0)
using=setQuality(wanted,now=>{using=now;segments()});segments()
const invite=new URLSearchParams(location.hash.slice(1)).get('join')
show(invite?'multi':'home')
if(invite){$('#code').value=invite.slice(0,8);status('You have an invite. Enter a name and tap Join. Drivers connect directly.')}
draw(0,0,preview,'me',true);using=fit();segments();warm();draw(0,0,preview,'me',true);$('#boot').hidden=true
requestAnimationFrame(frame)
