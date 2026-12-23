"""Race flow, timing, pausing, restarting, controls and menus, driven through the real interface."""
from harness import *
CLOCK="""(()=>{let q=[],t=1000;window.requestAnimationFrame=f=>{q.push(f);return q.length};window.__real=performance.now.bind(performance);window.__t=()=>t;
performance.now=()=>t;window.__step=ms=>{t+=ms;const r=q;q=[];for(const f of r)f(t)}})()"""
RUN="""(o)=>{const G=window.__g,key=(c,on)=>on?onkeydown(new KeyboardEvent('keydown',{code:c})):onkeyup(new KeyboardEvent('keyup',{code:c}));
 document.querySelector('#solo').onclick();let n=0,seed=5,ms=1000/o.fps;const down={};const set=(c,on)=>{if(!!down[c]!==on){down[c]=on;key(c,on)}};if(o.alone){G.cars.length=1;G.world.boxes=[];G.world.hazards=[]}const mine=G.cars[0],marks=[];
 while(G.screen==='race'&&n++<200000){const e=G.elapsed;
  // Alone, the driver steers back to the middle like a person would, so a late key press is corrected.
  // In the full field the keys follow race time.
  set('KeyW',e>-.6&&e<1.5||e>6&&e<8||e>20&&e<22||e>33&&e<35);const s=o.alone?-(mine.x*.5+mine.vx*.25):Math.sin(e*1.3);set('KeyD',e>3&&s>.8);set('KeyA',e>3&&s<-.8);
  let d=ms;if(o.drop&&((seed=seed*48271%2147483647)%100)<o.drop)d=ms*3;if(o.jitter)d*=.6+.8*((seed=seed*48271%2147483647)%1000)/1000;__step(d);
  if(marks.length<3&&e>10*(marks.length+1))marks.push(+mine.z.toFixed(1))}
 return {time:+mine.done.toFixed(3),marks,rivals:G.cars.slice(1).map(c=>+c.done.toFixed(2)),frames:n}}"""
with sync_playwright() as p:
    s=serve();U=f'http://127.0.0.1:{s.server_port}/race/';b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=ARGS)
    g=open_page(b,U,init=CLOCK+";addEventListener('load',()=>{const f=()=>{__step(16);setTimeout(f,30)};window.__idle=f})",wait=False)
    for _ in range(600):
        g.wait_for_timeout(100)
        if g.evaluate("document.querySelector('#boot').hidden"):break
    out={}
    for o in [dict(fps=60),dict(fps=30),dict(fps=24),dict(fps=45),dict(fps=90),dict(fps=120),dict(fps=144),dict(fps=60,drop=20),dict(fps=30,drop=25),dict(fps=60,jitter=1),dict(fps=12)]:
        out[str(o)]=g.evaluate(RUN,{**o,'alone':1});print(o,out[str(o)],flush=True);g.evaluate("document.querySelector('#result .back').onclick()")
    t=[v['time'] for v in out.values()];check('Same driver alone finishes the same at 12 to 144 fps, with drops and jitter',max(t)-min(t)<.5,f'{min(t)} to {max(t)} s')
    f=[]
    for o in [dict(fps=30),dict(fps=60),dict(fps=120)]:f.append(g.evaluate(RUN,o)['time']);g.evaluate("document.querySelector('#result .back').onclick()")
    check('Full field at 30, 60 and 120 fps finishes in a normal time',all(45<x<75 for x in f),f)
    check('Page errors in timing runs',not g.errs,g.errs[:2]);g.close()
    # Real clock from here.
    g=open_page(b,U);tap=lambda q:g.evaluate("q=>document.querySelector(q).click()",q)
    tap('#solo');g.wait_for_timeout(700);n0=g.evaluate("__g.elapsed");check('Countdown runs',-3<n0<-1.5,n0);txt=g.inner_text('#count');check('Countdown shown',txt in '321',txt)
    g.wait_for_function("__g.elapsed>4",timeout=30000)
    def pause_at(label,set_up,cond):
        g.evaluate(set_up);g.wait_for_function(cond,timeout=15000);tap('#pause');a=g.evaluate("JSON.stringify([__g.elapsed,__g.cars.map(c=>[c.z,c.y,c.flip])])");g.wait_for_timeout(900);z=g.evaluate("JSON.stringify([__g.elapsed,__g.cars.map(c=>[c.z,c.y,c.flip])])");tap('#resume');g.wait_for_timeout(400);r=g.evaluate("[__g.screen,__g.elapsed]");check('Pause '+label+' freezes and resumes',a==z and r[0]=='race' and 0<r[1]-__import__('json').loads(z)[0]<1.2,round(r[1]-__import__('json').loads(z)[0],2))
    pause_at('in the air',"__g.me.vy=9;__g.me.y+=1","__g.me.air>.15")
    pause_at('inside a tornado',"__g.me.ghost=0;__g.me.shield=0;__g.me.lift=1.6;1","__g.me.lift>0&&__g.me.y>1")
    pause_at('while tumbling',"Object.assign(__g.me,{health:0,wreck:2.4,fr:6,lr:-2,vy:7})","__g.me.wreck>0")
    # finish while crashing
    g.evaluate("Object.assign(__g.me,{z:2590,v:50,health:0,wreck:2.4,fr:6,lr:-2,vy:7})");g.wait_for_function("__g.screen==='result'",timeout=20000);check('Finishing while tumbling gives a time',g.evaluate("__g.me.done>0"),g.inner_text('#outcome'))
    rows=g.evaluate("[...document.querySelectorAll('#times .ranking b')].map(e=>e.textContent)");check('Every driver has a result',len(rows)==5 and all('s' in r or r=='DNF' for r in rows),rows)
    # restart storms
    for i in range(25):tap('#again');g.wait_for_timeout(25);g.evaluate("onkeydown(new KeyboardEvent('keydown',{code:'Escape'}))");g.wait_for_timeout(10);tap('#paused .back');tap('#garage');tap('.pick button:last-child');tap('#totune');tap('#save');tap('#drivecar');tap('.track button:last-child');tap('#solo')
    g.wait_for_timeout(1500);check('25 fast loops of race, pause, garage, tune, track',g.evaluate("__g.screen")=='race' and not g.errs,g.errs[:2])
    # stuck controls
    g.evaluate("""()=>{const o=(t,id,q)=>{const e=document.querySelector(q),r=e.getBoundingClientRect();(t==='pointerdown'?e:window).dispatchEvent(new PointerEvent(t,{pointerId:id,pointerType:'touch',clientX:r.left+r.width*.8,clientY:r.top+20,bubbles:true}))};window.__touch=o;o('pointerdown',11,'#pad');o('pointerdown',12,'[data-input=boost]');o('pointerdown',13,'[data-input=brake]')}""")
    check('Steer, boost and drift held together',g.evaluate("[__g.padId,__g.touches]")==[11,2]);g.evaluate("onblur()");check('Leaving the page releases controls and pauses',g.evaluate("[__g.padId,__g.touches,__g.screen]")==[None,0,'paused'])
    tap('#resume');g.evaluate("__touch('pointerdown',21,'#pad');__touch('pointerdown',22,'[data-input=boost]')");g.set_viewport_size({'width':844,'height':390});g.wait_for_timeout(300);g.evaluate("dispatchEvent(new PointerEvent('pointercancel',{pointerId:21}));dispatchEvent(new PointerEvent('pointercancel',{pointerId:22}))");check('Rotating mid-race: controls free, still racing',g.evaluate("[__g.padId,__g.touches,__g.screen]")==[None,0,'race'])
    check('Canvas follows rotation',g.evaluate("(()=>{const c=document.querySelector('canvas');return Math.abs(c.width/c.height-844/390)<.03})()"))
    g.evaluate("__touch('pointerdown',31,'[data-input=boost]')");g.reload();ready(g);check('Reload during a race returns to a working menu',g.evaluate("__g.screen")=='home' and not g.errs)
    # cameras in a race
    tap('#solo');g.wait_for_function("__g.elapsed>1",timeout=20000);seen=[]
    for _ in range(4):tap('#view');g.wait_for_timeout(250);seen.append(g.evaluate("document.body.dataset.view"))
    check('All four cameras',sorted(seen)==['0','1','2','3'],seen);check('No page errors',not g.errs,g.errs[:3]);b.close();done()
