import { createWorld, editWorld, moveCursor, renderIsland, VIEW, encodeCity, decodeCity, strokePoints } from './city.mjs';

const storageKey='clifcode.inkfall.city.v1';
const modes={
  raise:{hint:'Tap to build. Sweep to raise a whole street.', stage:'RAISING ROOFS', done:'Roofs changed.'},
  sun:{hint:'Drag across the ridge. Watch the windows follow the sun.', stage:'CHASING LIGHT', done:'Sun moved and windows relit.'},
  grow:{hint:'Plant a canopy, even on rooftops.', stage:'GROWING CANOPY', done:'Canopy changed.'},
};
const imageFrom=url=>new Promise((resolve,reject)=>{const i=new Image();i.onload=()=>resolve(i);i.onerror=reject;i.src=url;});
async function saveCity(world){
  const source=URL.createObjectURL(new Blob([renderIsland(world)],{type:'image/svg+xml;charset=utf-8'}));
  try{
    const image=await imageFrom(source);
    const canvas=document.createElement('canvas');
    canvas.width=VIEW.width*2;canvas.height=VIEW.height*2;
    const ctx=canvas.getContext('2d');if(!ctx)throw new Error('Canvas unavailable');
    ctx.drawImage(image,0,0,canvas.width,canvas.height);
    const file=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
    if(!file)throw new Error('PNG unavailable');
    const url=URL.createObjectURL(file);
    const link=document.createElement('a');
    link.href=url;link.download='inkfall-your-city.png';
    document.body.append(link);link.click();link.remove();
    setTimeout(()=>URL.revokeObjectURL(url),30_000);
  }finally{URL.revokeObjectURL(source);}
}

export function setupInkfall(root){
  if(!root)return;
  const el=s=>root.querySelector(`#if-${s}`);
  const board=el('board'), view=el('scene'), history=[], future=[];
  const buttons=[...root.querySelectorAll('button[data-mode]')];
  let restored=null;
  try{restored=decodeCity(localStorage.getItem(storageKey));}catch{}
  const initialWorld=createWorld(), initialCode=encodeCity(initialWorld);
  let world=restored??initialWorld, mode='raise', cursor={x:6,y:6};
  let showCursor=false, frame=0, stroke=null, saving=false, lastMark=null;
  function persist(){
    try{
      const code=encodeCity(world);
      if(code===initialCode)localStorage.removeItem(storageKey);
      else localStorage.setItem(storageKey,code);
    }catch{}
  }
  function render(){
    frame=0;
    view.innerHTML=renderIsland(world,showCursor?cursor:null,lastMark);
    lastMark=null;
    el('undo').disabled=history.length===0;
    el('redo').disabled=future.length===0;
    el('reset').disabled=encodeCity(world)===initialCode;
  }
  function queue(){if(!frame)frame=requestAnimationFrame(render);}
  function remember(snapshot){history.push(snapshot);if(history.length>40)history.shift();}
  function select(next){
    if(!Object.hasOwn(modes,next))return;
    mode=next;root.dataset.mode=mode;
    for(const b of buttons)b.setAttribute('aria-pressed',String(b.dataset.mode===mode));
    el('hint').textContent=modes[mode].hint;
    el('stage-label').textContent=modes[mode].stage;
  }
  function edit(x,y,keep=true){
    const next=editWorld(world,mode,x,y);
    if(next===world)return false;
    if(keep){remember(world);future.length=0;}
    world=next;lastMark={mode,x,y};queue();return true;
  }
  function brush(event){
    const point={x:event.clientX,y:event.clientY};
    const points=strokePoints(stroke.last,point);
    stroke.last=point;
    // Keep the sun under the pointer; only the paint brushes need a continuous path.
    let painted=false;
    for(const p of mode==='sun'?[point]:points){
      const tile=document.elementFromPoint(p.x,p.y)?.closest('[data-cell]');
      if(!tile||!view.contains(tile)||(mode!=='sun'&&stroke.seen.has(tile.dataset.cell)))continue;
      stroke.seen.add(tile.dataset.cell);
      const [x,y]=tile.dataset.cell.split(',').map(Number);
      if(edit(x,y,!stroke.changed))painted=stroke.changed=true;
    }
    if(painted)splash(point.x,point.y);
  }
  function splash(x,y){
    if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;
    const layer=el('splashes'), bounds=board.getBoundingClientRect();
    const mark=document.createElement('span');
    mark.className='if-splash';
    mark.dataset.ink=mode;
    mark.style.left=`${x-bounds.left}px`;
    mark.style.top=`${y-bounds.top}px`;
    mark.append(document.createElement('i'),document.createElement('b'));
    if(layer.childElementCount>=9)layer.firstElementChild.remove();
    layer.append(mark);
    mark.addEventListener('animationend',e=>{if(e.target===mark)mark.remove();});
    setTimeout(()=>mark.remove(),900);
  }
  board.addEventListener('pointerdown',event=>{
    if(stroke||event.button!==0||!event.isPrimary)return;
    stroke={id:event.pointerId,seen:new Set(),changed:false,last:null};
    showCursor=false;
    board.setPointerCapture(event.pointerId);
    brush(event);queue();
  });
  board.addEventListener('pointermove',event=>{if(stroke?.id===event.pointerId)brush(event);});
  function end(event){
    if(stroke?.id!==event.pointerId)return;
    if(stroke.changed){persist();el('message').textContent=modes[mode].done;}
    stroke=null;
  }
  board.addEventListener('pointerup',end);
  board.addEventListener('pointercancel',end);
  board.addEventListener('lostpointercapture',end);
  board.addEventListener('blur',()=>{if(showCursor){showCursor=false;queue();}});
  board.addEventListener('focus',()=>{if(!stroke){showCursor=true;queue();}});
  board.addEventListener('keydown',event=>{
    const steps={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]};
    if(steps[event.key]){
      event.preventDefault();cursor=moveCursor(cursor,...steps[event.key]);showCursor=true;queue();
    }else if(event.key==='Enter'||event.key===' '){
      event.preventDefault();showCursor=true;
      if(edit(cursor.x,cursor.y)){persist();el('message').textContent=modes[mode].done;}
    }else if(/^[123]$/.test(event.key)){
      event.preventDefault();select(['raise','sun','grow'][Number(event.key)-1]);
    }else if((event.key.toLowerCase()==='z'||event.key.toLowerCase()==='y')&&(event.ctrlKey||event.metaKey)){
      event.preventDefault();
      if(event.shiftKey||event.key.toLowerCase()==='y')redo();else undo();
    }
  });
  for(const b of buttons){b.disabled=false;b.addEventListener('click',()=>select(b.dataset.mode));}
  function undo(){
    if(stroke||!history.length)return;
    future.push(world);world=history.pop();persist();queue();el('message').textContent='Last change undone.';
  }
  function redo(){
    if(stroke||!future.length)return;
    remember(world);world=future.pop();persist();queue();el('message').textContent='Change restored.';
  }
  el('undo').addEventListener('click',undo);
  el('redo').addEventListener('click',redo);
  el('reset').addEventListener('click',()=>{
    if(stroke)return;
    remember(world);future.length=0;world=initialWorld;persist();queue();el('message').textContent='City reset. Undo brings it back.';
  });
  if(restored&&encodeCity(restored)!==initialCode){queue();el('message').textContent='Your city is back.';}
  const save=el('save');save.disabled=false;
  save.addEventListener('click',async()=>{
    if(saving)return;saving=true;
    save.setAttribute('aria-disabled','true');save.textContent='Saving…';
    try{await saveCity(world);el('message').textContent='City download started.';}
    catch{el('message').textContent='Couldn’t export the city. Try again.';}
    finally{saving=false;save.removeAttribute('aria-disabled');save.textContent='Save city';}
  });
}
