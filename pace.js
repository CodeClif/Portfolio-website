// Decides how much picture a device can afford. No drawing in here, so it can be tested against
// simulated phones: see redline-server/pace.test.mjs.
// tick(dt, auto, cheapest) takes one frame's length and answers null, or what to change:
// {size:true} the resolution scale moved, {down:true} drop one graphics level.
const FULL=50
export function governor(){
 const times=new Float32Array(FULL),sorted=new Float32Array(FULL)
 let n=0,strikes=0,short=0,struggling=0,tried=0,calm=0,patience=6,climbed=false,relocks=0
 const g={scale:1,capped:false,locked:false,ms:0,lid:null,reset,fresh,tick,idle}
 const size={size:true},down={down:true,size:true}
 function reset(){n=strikes=short=struggling=tried=calm=0;patience=6;climbed=false;g.scale=1;if(g.locked)g.locked=g.capped=false}
 // A phone that was hot or busy in the last race may have recovered. Try again, but not for ever.
 function fresh(){n=0;if(g.locked&&relocks<2){relocks++;g.locked=g.capped=false;g.scale=.7;struggling=1;return true}return false}
 // Frame gaps while nothing is being drawn tell what the screen itself allows.
 let still=0,wait=0
 function idle(dt){
  if(!(dt>0&&dt<.1))return
  wait+=dt*1000;if(++still<20)return
  const gap=wait/20;still=wait=0;g.lid=gap>30&&gap<37?true:gap<24?false:g.lid
 }
 function tick(dt,auto,cheapest){
  if(!(dt>0&&dt<.2))return null
  times[n++]=dt*1000;if(n<FULL)return null
  n=0;sorted.set(times);sorted.sort()
  // One long hitch, from a file or a phone call, is not a slow graphics chip. Count it as usual.
  const usual=sorted[FULL>>1];let sum=0;for(const x of sorted)sum+=x>usual*3.4?usual:x
  const ms=g.ms=sum/FULL
  if(g.locked)return null
  // Low Power Mode caps a phone at 30 frames. The menu, which barely draws, shows whether that is so.
  // Without that hint, three cheaper pictures that come no faster give it away. One is not enough: a
  // chip that just misses 60 also lands on exactly 30, and would be left there for nothing.
  const lid=ms>31.5&&ms<35.5
  if(g.lid!==null)g.capped=g.lid
  else{
   if(g.capped&&ms<26)g.capped=false
   if(!g.capped&&lid&&++tried>3){g.capped=true;tried=0;g.scale=1;return size}
   if(!lid)tried=0
  }
  // As cheap as it gets and still short of 60: an even 30 feels better than a rate that wanders.
  if(!g.capped&&g.scale<=.63&&(cheapest||!auto)&&ms>22&&ms<60){if(++struggling>2){g.locked=g.capped=true;struggling=0;g.scale=.8;return size}}else struggling=0
  // One frame in ten arriving late already reads as a stutter. Act on it if it lasts.
  short=!g.capped&&ms>17.9?short+1:0
  if(ms>(g.capped?38:19.5)||short>1){
   // A step up that did not hold: go back and wait longer before the next attempt.
   if(climbed)patience=Math.min(48,patience*2)
   climbed=false;calm=short=0
   if(g.scale>.62){g.scale=Math.max(.6,g.scale-(ms>26?.1:.05));return size}
   if(auto&&++strikes>2&&!cheapest){strikes=0;g.scale=1;return down}
   return null
  }
  if(g.capped||g.scale>=1){calm=0;climbed=false;return null}
  // A 60 Hz screen never reports less than 16.7 ms, however idle the graphics chip is, so a steady
  // run of full-rate frames is the sign that there is room to give the resolution back.
  if(ms<14||ms<17&&++calm>=patience){calm=0;climbed=true;g.scale=Math.min(1,g.scale+.05);return size}
  return null
 }
 return g
}
