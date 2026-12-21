export const PALETTE = { raise:'#c52628', sun:'#faaf3b', grow:'#246644' };
export const SIZE=12;
export const VIEW={width:760,height:650};
const hash=(x,y)=> ((x*1717+y*5923+x*y*431+37)%101)/101;
const key=(x,y)=>y*SIZE+x;
const C={earth:'#64513c',land:'#4f7650',grass:'#246644',sand:'#e0ab60',brick:'#c52628',bright:'#faaf3b',dark:'#571f24',paper:'#f7dfa7',ink:'#10201c'};
const active=(x,y)=>x>=0&&y>=0&&x<SIZE&&y<SIZE&&(((x-5.6)/6.15)**2+((y-5.5)/5.35)**2)<1.03;

export function createWorld(){
  const cells=[];
  for(let y=0;y<SIZE;y++)for(let x=0;x<SIZE;x++){
    const valid=active(x,y);
    const hill=valid?Math.max(1,Math.round(1.25+5.2*Math.exp(-((x-4.1)**2/16+(y-3.1)**2/12))+
      1.65*Math.exp(-((x-7.9)**2/7+(y-7.9)**2/8))+hash(x,y)*.65)):0;
    const path=valid&&(x===6||y===6||y===3&&x>2&&x<8||x===4&&y>=4&&y<=6);
    const built=valid&&!path&&((hill>=3&&hash(x,y)>.34)||(hill===2&&hash(x,y)>.73));
    const trees=valid&&!path&&!built&&hash(x+4,y+2)>.57;
    cells.push({x,y,hill,path,building:built?(hash(y,x)>.7?2:1):0,grove:trees?1+(hash(x+3,y+3)>.7?1:0):0});
  }
  return {cells,sun:{x:8,y:3}};
}

export function editWorld(world,mode,x,y){
  if(!Number.isInteger(x)||!Number.isInteger(y)||!active(x,y))return world;
  if(mode==='sun'){
    return x===world.sun.x&&y===world.sun.y ? world : {...world,sun:{x,y}};
  }
  const old=world.cells[key(x,y)];
  let cell;
  if(mode==='raise')cell={...old,building:(old.building+1)%4};
  if(mode==='grow')cell={...old,grove:(old.grove+1)%4};
  if(!cell)return world;
  const cells=world.cells.slice();cells[key(x,y)]=cell;
  return {...world,cells};
}
const defaultWorld=createWorld();
export function encodeCity(world){
  return `1:${world.sun.x},${world.sun.y}:${world.cells.map(c=>(c.building*4+c.grove).toString(16)).join('')}`;
}
export function decodeCity(value){
  if(typeof value!=='string'||value.length>155)return null;
  const match=/^1:(\d{1,2}),(\d{1,2}):([0-9a-f]{144})$/.exec(value);
  if(!match)return null;
  const [,sx,sy,data]=match,x=Number(sx),y=Number(sy);
  if(!active(x,y))return null;
  const cells=defaultWorld.cells.map((c,i)=>{
    const code=parseInt(data[i],16);
    return {...c,building:c.hill?code>>2:0,grove:c.hill?code&3:0};
  });
  return {cells,sun:{x,y}};
}
// Sample between pointer events so quick strokes don't skip the blocks they cross.
export function strokePoints(from,to){
  if(!from)return [to];
  const dx=to.x-from.x,dy=to.y-from.y;
  const steps=Math.min(32,Math.max(1,Math.ceil(Math.hypot(dx,dy)/4)));
  return Array.from({length:steps},(_,i)=>({x:from.x+dx*(i+1)/steps,y:from.y+dy*(i+1)/steps}));
}
export function moveCursor(cursor,dx,dy){
  for(let k=1;k<SIZE;k++){const x=cursor.x+dx*k,y=cursor.y+dy*k;if(active(x,y))return {x,y};}
  return cursor;
}
function iso(x,y,z){
  return [380+(x-y)*31,172+(x+y)*15.5-z*24];
}
const n=v=>Math.round(v*10)/10;
const points=vs=>vs.map(p=>p.map(n).join(',')).join(' ');
const poly=(vs,fill,other='')=>`<polygon points="${points(vs)}" fill="${fill}" ${other}/>`;
const line=(a,b,color,extra='')=>`<path d="M${a.map(n).join(' ')}L${b.map(n).join(' ')}" stroke="${color}" fill="none" ${extra}/>`;
const top=(x,y,z,w=1)=>[iso(x,y,z),iso(x+w,y,z),iso(x+w,y+w,z),iso(x,y+w,z)];
const faint='stroke="#14261e" stroke-opacity=".45" stroke-width="1.1" stroke-linejoin="round"';
const sort=(a,b)=>(a.x+a.y)-(b.x+b.y)||a.y-b.y;
const side=(x,y,z,q)=>(q===1?[iso(x+1,y,z),iso(x+1,y+1,z)]:[iso(x,y+1,z),iso(x+1,y+1,z)]);

function building(c,light){
  const {x,y,building}=c,d=building*.54;
  const [px,py]=iso(x,y,c.hill);
  const hill=0,ax=.055,ay=.055,w=.88;
  const market=x===7&&y===8,court=x===8&&y===8;
  const kind=market?1:court?2:Math.floor(hash(y+1,x)*4);
  const z=d*(kind===0?.89:kind===1?1.1:kind===2?1.23:1.46);
  const [a,b,f,e]=top(ax,ay,z,w);
  const [,b0,f0,e0]=top(ax,ay,hill,w);
  const colors=[
    ['#f1cf98','#a88b69','#c52628'],
    ['#c52628','#812626','#faaf3b'],
    ['#4b895b','#246644','#7aa267'],
    ['#faaf3b','#a0733f','#f5ce86'],
  ][kind];
  const [brick,dark,ac]=colors, trim='#f7d8a2';
  const clip=(face,u,v)=>face===0?iso(ax+u,ay+w+.008,v):iso(ax+w+.008,ay+u,v);
  let out=poly(top(-.006,-.01,.012,1.0),'#a99a73',faint)
    +poly([b,f,f0,b0],brick,faint)+poly([e,f,f0,e0],dark,faint);
  if(light<.38)out+=poly([b,f,f0,b0],'#192d24','opacity=".19"')+poly([e,f,f0,e0],'#122721','opacity=".18"');
  const at=clip;
  const quad=(face,u,v,ww,hh)=>[at(face,u,v+hh),at(face,u+ww,v+hh),at(face,u+ww,v),at(face,u,v)];
  let warm='',dim='',frame='',cornice='';
  const seg=(a,b)=>`M${a.map(n).join(' ')}L${b.map(n).join(' ')}`;
  const shape=vs=>`M${vs.map(p=>p.map(n).join(' ')).join('L')}Z`;
  const pitch=z/building;
  for(let floor=0;floor<building;floor++){
    for(let face=0;face<2;face++){
      const band=floor*pitch;
      if(floor)cornice+=seg(at(face,0,band),at(face,w,band));
      const columns=kind===2?2:3, gap=kind===2?.35:.255;
      for(let j=0;j<columns;j++){
        const u=.12+j*gap,h=band+pitch*.23,ww=kind===2?.23:kind===3?.15:.13,hh=pitch*.47;
        const glow=light+(hash(x+floor,y+j)-.5)*.35>.52;
        const aperture=shape(quad(face,u,h,ww,hh));
        if(glow)warm+=aperture;else dim+=aperture;
        frame+=seg(at(face,u-.022,h-.028),at(face,u+ww+.022,h-.028));
        if(kind===2||kind===3)frame+=seg(at(face,u+ww*.53,h),at(face,u+ww*.53,h+hh));
      }
    }
  }
  out+=`<path d="${dim}" fill="#174539" stroke="#1b342e" stroke-width="1.5"/><path d="${warm}" fill="${light>.64?'#ffe0a3':'#faaf3b'}" stroke="#603b2e" stroke-width="1"/><path d="${frame}" fill="none" stroke="${trim}" stroke-width="1.05" opacity=".85"/><path d="${cornice}" fill="none" stroke="${trim}" stroke-width="1.8" opacity=".91"/>`;
  out+=poly(quad(1,.58,0,.17,Math.min(.33,pitch*.67)),'#19352a',faint);
  if(kind===1){
    const awning=Math.min(z*.80,.54);
    const awn=(u,v)=>[iso(ax+u,ay+w,awning+.08),iso(ax+v,ay+w,awning+.08),iso(ax+v,ay+w+.16,awning-.08),iso(ax+u,ay+w+.16,awning-.08)];
    out+=poly(awn(.025,.855),'#faaf3b',faint);
    for(const [u,v] of [[.15,.23],[.38,.46],[.62,.70]])out+=poly(awn(u,v),'#f9dfa7');
    out+=poly(quad(0,.105,0,.68,awning-.12),'#214a39',faint);
    out+=poly(quad(0,.18,.04,.24,awning-.23),'#d08340')+poly(quad(0,.46,.04,.20,awning-.23),'#9a6e36');
    if(market){
      out+=poly(quad(0,.10,awning+.1,.69,.16),'#6b2a2b',faint);
      for(const i of [.19,.29,.39,.49,.59,.69])out+=line(at(0,i,awning+.15),at(0,i+.027,awning+.15),'#fae0a5','stroke-width="1.75" stroke-linecap="round"');
    }
  }else if(kind===3&&building>1){
    const h=pitch+.03,p=ay+w+.13;
    out+=poly([iso(ax+.08,ay+w,h),iso(ax+.70,ay+w,h),iso(ax+.70,p,h),iso(ax+.08,p,h)],trim,faint);
    out+=line(iso(ax+.08,p,h+.19),iso(ax+.70,p,h+.19),'#f4c796','stroke-width="1.65"');
    for(const u of [.1,.31,.52,.69])out+=line(iso(ax+u,p,h),iso(ax+u,p,h+.18),'#503729','stroke-width="1.2"');
  }
  if(kind===0||kind===3){
    const rise=kind===0?.39:.33;
    const l=iso(ax+(kind===3?.14:0),ay+w*.5,z+rise);
    const r=iso(ax+w-(kind===3?.14:0),ay+w*.5,z+rise);
    out+=poly([a,b,r,l],ac,faint)+poly([e,l,r,f],kind===0?'#a5322c':'#aa753c',faint);
    out+=poly([b,r,f],'#862e2b',faint)+line(l,r,'#ffc086','stroke-width="1.05" opacity=".8"');
  }else{
    const edge=top(ax-.023,ay-.023,z+.03,w+.046);
    out+=poly(edge,trim,faint)+poly(top(ax+.037,ay+.037,z+.045,w-.074),kind===1?'#932b29':'#276848',faint);
    if(kind===2){
      const deck=top(ax+.095,ay+.12,z+.061,.65);
      out+=poly(deck,'#8db076',faint);
      out+=poly(top(ax+.17,ay+.19,z+.073,.27),'#246644',faint);
      out+=poly(top(ax+.50,ay+.48,z+.074,.19),court?'#faaf3b':'#b5a470',faint);
      for(const [u,v] of [[.15,.18],[.26,.32],[.65,.22],[.68,.62]]){
        const [cx,cy]=iso(ax+u,ay+v,z+.09);
        out+=`<circle cx="${n(cx)}" cy="${n(cy-2)}" r="2.6" fill="#174a37" stroke="#b2c389" stroke-width=".6"/>`;
      }
    }else if(building>=2){
      const cap=top(ax+.23,ay+.23,z+.15,.35);
      const [,v0,t0,u0]=top(ax+.23,ay+.23,z+.04,.35);
      out+=poly([cap[1],cap[2],t0,v0],'#a0523e')+poly([cap[3],cap[2],t0,u0],'#6a2e2c')+poly(cap,'#e0a05e',faint);
    }
  }
  return `<g ${market?'data-market-hall=""':court?'data-roof-courtyard=""':''} data-roof-style="${['gable','shop','terrace','hip'][kind]}" transform="translate(${n(px-380)} ${n(py-172)})">${out}</g>`;
}
function tree(c,index,light){
  const packed=c.building>0;
  const [x,y]=iso(c.x+(packed?.48:.27)+index*.19,c.y+.48+(index%2)*.16,c.hill+c.building*.53);
  const h=packed?21:26+hash(c.x+index,c.y)*16;
  return `<path d="M${n(x)} ${n(y)}v${-n(h*.75)}" stroke="#4d3326" stroke-width="3"/>
  <path d="M${n(x-11)} ${n(y-h*.4)}q-9 -15 6 ${-n(h*.46)}q4 -12 11 -2q14 13 8 ${n(h*.48)}q-9 11 -25 3Z" fill="${light>.47?'#246644':'#194739'}" stroke="#132c23" stroke-width="1.2"/>
  <path d="M${n(x-6)} ${n(y-h*.47)}q-3 -17 8 ${-n(h*.37)}" stroke="#b8bd6a" stroke-opacity=".54" stroke-width="1.4" fill="none"/>`;
}

export function renderIsland(world,cursor=null, lastMark=null){
  const step=(world.sun.x-world.sun.y)/11;
  const sunX=380+step*245,sunY=73+((world.sun.x+world.sun.y)%9)*4;
  const tint=(world.sun.x+world.sun.y)%3===0?'#e9ac66':'#faaf3b';
  const header=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 760 650" width="760" height="650" role="img" aria-labelledby="inkfall-svg-title">
  <title id="inkfall-svg-title">A terraced hillside city above emerald water</title>
  <defs>
    <linearGradient id="if-sky" x2="0" y2="1"><stop stop-color="#16211f"/><stop offset=".54" stop-color="#4e4231"/><stop offset="1" stop-color="#b58148"/></linearGradient>
    <linearGradient id="if-water" x2="0" y2="1"><stop stop-color="#1b4537"/><stop offset="1" stop-color="#102520"/></linearGradient>
    <radialGradient id="if-halo" gradientUnits="userSpaceOnUse" cx="${n(sunX)}" cy="${n(sunY)}" r="245"><stop stop-color="#faaf3b" stop-opacity=".23"/><stop offset="1" stop-color="#faaf3b" stop-opacity="0"/></radialGradient>
    <pattern id="if-dots" width="6" height="6" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r=".85" fill="#f9dfae" opacity=".18"/></pattern>
    <pattern id="if-paper" width="13" height="13" patternUnits="userSpaceOnUse"><path d="M2 3h1m8 4h1m-3 5h1m-6-3h1" stroke="#d4d095" opacity=".24"/></pattern>
  </defs>
  <path d="M0 0h760v650H0z" fill="url(#if-sky)"/>
  <path d="M0 0h760v440H0z" fill="url(#if-halo)"/>
  <g ${lastMark?.mode==='sun'?'class="if-moon-pulse"':''}><circle cx="${n(sunX)}" cy="${n(sunY)}" r="38" fill="${tint}"/>
  <circle cx="${n(sunX)}" cy="${n(sunY)}" r="39" fill="url(#if-dots)"/>
  <circle cx="${n(sunX)}" cy="${n(sunY)}" r="49" stroke="#ffdc9a" stroke-opacity=".42" stroke-dasharray="2 5" fill="none"/></g>
  <path fill="#765848" d="M0 188 119 116l58 41 72 32 49-25 102 54 90-68 51-31 112 53 55-16 52 38v156H0z"/>
  <path d="M0 209 112 138l126 79 58-35 97 40m12 4 126-93 104 49" stroke="#e9b989" opacity=".29" stroke-width="1.2" fill="none"/>
  <path fill="#3c4e3d" d="M0 253 79 198l50 17 52-17 105 64 72-3 88-41 94 19 76-61 65 24 79-6v156H0z"/>
  <path d="M0 300h760v350H0z" fill="url(#if-water)"/>
  <path d="M0 301h760" stroke="#e1b975" opacity=".24"/>
  <path d="M28 377h45m29-9h23m513 22h33m15-9h51M67 488h31m530 20h36m-82 32h24m-451 10h28" stroke="#c9ce9c" stroke-width="1.2" stroke-linecap="round" opacity=".26"/>
  <path d="M0 317h760m-760 49h760m-760 64h760m-760 81h760m-760 98h760" stroke="#a2b393" stroke-opacity=".12" fill="none"/>
  <path d="M-20 394q201-60 407 2t400-23M-20 459q201-60 407 2t400-23m-795 97q170-63 358-16t418-51M-26 605q176-50 349-11t444-64" stroke="#a8b89a" stroke-opacity=".2" fill="none"/>
  <path d="M0 305h760v345H0z" fill="url(#if-paper)" opacity=".43"/>
  <ellipse cx="381" cy="421" rx="300" ry="111" fill="#101f19" opacity=".6"/>
  <ellipse cx="381" cy="429" rx="314" ry="116" fill="none" stroke="#afbd94" stroke-opacity=".24"/>
  <ellipse cx="381" cy="433" rx="323" ry="122" fill="none" stroke="#afbd94" stroke-opacity=".16"/>
  <path class="if-water-glint" d="M79 459c85 115 511 123 608-10M45 490c130 114 517 136 655-7" fill="none" stroke="#c3bf84" stroke-opacity=".46" stroke-width="1.6" stroke-dasharray="5 95" stroke-linecap="round"/>
  `;
  let shapes='';
  for(const c of world.cells.filter(c=>c.hill).sort(sort)){
    const {x,y,hill}=c;
    const light=Math.max(.07,1-Math.hypot(x-world.sun.x,y-world.sun.y)/9);
    const xDown=active(x+1,y)?world.cells[key(x+1,y)].hill:0;
    const yDown=active(x,y+1)?world.cells[key(x,y+1)].hill:0;
    const selected=cursor?.x===x&&cursor?.y===y;
    shapes+=`<g data-cell="${x},${y}" data-roofs="${c.building}" data-trees="${c.grove}">`;
    for(const [q,down,shade] of [[1,xDown,'#40593c'],[2,yDown,'#2c4939']]){
      if(down<hill){
        const [a,b]=side(x,y,hill,q),[d,e]=side(x,y,down,q);
        shapes+=poly([a,b,e,d],down===0?(q===1?'#674732':'#3e392f'):shade,faint);
        for(let j=down===0?1:down+1;j<hill;j++) shapes+=line(...side(x,y,j,q),j%2?'#c4945d':'#b1b17b','stroke-opacity=".22" stroke-width="1"');
      }
    }
    const t=top(x,y,hill);
    const fill=c.path?'#bda27a':hash(x+5,y)>.56?'#61794e':hash(x,y+4)>.48?'#58734d':'#51704b';
    shapes+=poly(t,fill,faint);
    if(light>.45)shapes+=poly(t,'#faaf3b',`opacity="${n(light*.26)}" pointer-events="none"`);
    if(c.path){
      const eastWest=y===6||y===3&&x>2&&x<8;
      const ew=[[0,.27],[1,.27],[1,.74],[0,.74]],ns=[[.27,0],[.74,0],[.74,1],[.27,1]];
      const road=pair=>poly(pair.map(([u,v])=>iso(x+u,y+v,hill+.02)),'#3d5145');
      shapes+=road(eastWest?ew:ns);
      if(x===6&&eastWest)shapes+=road(ns);
      else{
        const [ax,ay,bx,by]=eastWest?[.13,.5,.87,.5]:[.5,.13,.5,.87];
        shapes+=line(iso(x+ax,y+ay,hill+.024),iso(x+bx,y+by,hill+.024),'#fae0a5','stroke-width="1.5" stroke-dasharray="4 3" opacity=".78"');
      }
      // Stair nosings on one-storey drops make the terraces feel connected.
      const drop=eastWest?xDown:yDown;
      if(hill-drop===1&&drop>0){
        let stairs='';
        for(let step=1;step<=3;step++){
          const z=hill-step/4;
          const a=eastWest?iso(x+1,y+.34,z):iso(x+.34,y+1,z);
          const b=eastWest?iso(x+1,y+.70,z):iso(x+.70,y+1,z);
          stairs+=`M${a.map(n).join(' ')}L${b.map(n).join(' ')}`;
        }
        shapes+=`<path data-terrace-step="" d="${stairs}" stroke="#dabb8a" stroke-width="1.55" opacity=".76" fill="none"/>`;
      }
    }
    const hit=lastMark?.x===x&&lastMark?.y===y;
    if(c.building)shapes+=hit&&lastMark.mode==='raise'?'<g class="if-roof-pop">'+building(c,light)+'</g>':building(c,light);
    if(hit&&lastMark.mode==='grow')shapes+='<g class="if-tree-pop">';
    for(let i=0;i<c.grove;i++)shapes+=tree(c,i,light);
    if(hit&&lastMark.mode==='grow')shapes+='</g>';
    if(!c.building&&!c.grove&&c.path&&hash(y,x)>.77){
      const p=iso(x+.73,y+.34,hill);
      shapes+=`<path d="M${p.map(n).join(' ')}v-18h6" stroke="#393124" fill="none" stroke-width="1.3"/><circle cx="${n(p[0]+6)}" cy="${n(p[1]-18)}" r="2" fill="#fff0bb"/>`;
    }
    if(selected)shapes+=poly(t,'none','stroke="#ffdb77" stroke-width="3" stroke-dasharray="5 3" pointer-events="none"');
    shapes+='</g>';
  }
  return header+shapes+`
    <g fill="#e0ddba" opacity=".68" font-family="monospace" font-size="10" letter-spacing="2"><text x="27" y="31">INKFALL / TERRAIN 01</text><text x="732" y="625" text-anchor="end">CLIF CODE / 08</text></g>
    <path d="M26 50v12h12m684 0h12V50M26 600v-12h12m684 0h12v12" stroke="#e0ddba" opacity=".45" fill="none"/>
  </svg>`;
}
