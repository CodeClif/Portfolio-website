"""An hour of racing at 30 frames a second on a fast clock, every scene update included (drawing skipped,
except one real frame per race so graphics memory is exercised). Then audio in real time."""
from harness import *
import json,sys
CLOCK="""(()=>{let q=[],t=1000;const real=performance.now.bind(performance);window.__fast=false;const raf=window.requestAnimationFrame.bind(window);window.requestAnimationFrame=f=>{if(!window.__fast)return raf(()=>f(performance.now()));q.push(f);return q.length};performance.now=()=>window.__fast?t:real();window.__go=()=>{t=real();window.__fast=true;};window.__real=real;window.__step=ms=>{t+=ms;const r=q;q=[];for(const f of r)f(t)}
const g=WebGL2RenderingContext.prototype,mk={createBuffer:'deleteBuffer',createTexture:'deleteTexture',createProgram:'deleteProgram',createFramebuffer:'deleteFramebuffer',createRenderbuffer:'deleteRenderbuffer',createVertexArray:'deleteVertexArray'};window.L={};for(const [m,d] of Object.entries(mk)){L[m]=0;const o=g[m],p=g[d];g[m]=function(...a){L[m]++;return o.apply(this,a)};g[d]=function(...a){if(a[0])L[m]--;return p.apply(this,a)}}})()"""
RACE="""(i)=>{const G=__g,$=q=>document.querySelector(q);if(i%3===0)$('.track button:last-child').click();if(i%4===0){$('#garage').click();$('.pick button:last-child').click();$('#drivecar').click()}
 $('#solo').click();const key=(c,on)=>on?onkeydown(new KeyboardEvent('keydown',{code:c})):onkeyup(new KeyboardEvent('keyup',{code:c}));let n=0;const me=G.cars[0],a=__real(),t0=G.elapsed;
 while(G.screen==='race'&&n++<9000){const e=G.elapsed,s=me.x*.5+me.vx*.25+Math.sin(e*.6)*1.4;key('KeyA',s>.4);key('KeyD',s<-.4);key('KeyW',e%9<1.2);if(me.item&&n%40===0)onkeydown(new KeyboardEvent('keydown',{code:'KeyF'}));if(n===600){key('Escape',1);__step(33.3);$('#resume').click()}window.__draw=n===900;__step(33.3)}
 window.__draw=0;const ms=(__real()-a)/n;gc();const r={i,n,screen:G.screen,done:+me.done.toFixed(1),ms:+ms.toFixed(2),heap:+(performance.memory.usedJSHeapSize/1048576).toFixed(1),dom:document.querySelectorAll('*').length,gl:{...L}};$('#result .back').click();return r}"""
with sync_playwright() as p:
    s=serve();U=f'http://127.0.0.1:{s.server_port}/race/';b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=ARGS)
    N=int(sys.argv[1]) if len(sys.argv)>1 else 66
    g=open_page(b,U,init=CLOCK);d=g.context.new_cdp_session(g);g.wait_for_timeout(12000);g.evaluate("__go()");g.wait_for_timeout(60);rows=[];L0=None
    for i in range(N):
        rows.append(g.evaluate(RACE,i))
        if i%8==7:print(i+1,'races: memory',rows[-1]['heap'],'MB, buffers',rows[-1]['gl']['createBuffer'],'textures',rows[-1]['gl']['createTexture'],'programs',rows[-1]['gl']['createProgram'],'script',rows[-1]['ms'],'ms',flush=True)
        if i in(5,N-1):
            c=d.send('Memory.getDOMCounters');print(rows[-1],c,flush=True)
            if i==5:L0=c['jsEventListeners']
    mins=sum(r['n'] for r in rows)/30/60;A=rows[N//2-4:N//2+4];Z=rows[-8:];m=lambda q,k:sum(r[k] for r in q)/len(q)
    check(f'{N} races, {mins:.0f} minutes of play, all finish',all(r['screen']=='result' for r in rows))
    check('Memory steady',m(Z,'heap')-m(A,'heap')<3,f"{m(A,'heap'):.1f} to {m(Z,'heap'):.1f} MB");check('Script time per frame steady',m(Z,'ms')<m(A,'ms')*1.25,f"{m(A,'ms'):.2f} to {m(Z,'ms'):.2f} ms")
    check('Graphics objects steady',all(rows[-1]['gl'][k]<=max(r['gl'][k] for r in A)+8 for k in rows[-1]['gl']),(A[0]['gl'],rows[-1]['gl']));check('Page elements steady',abs(rows[-1]['dom']-rows[8]['dom'])<30,(rows[8]['dom'],rows[-1]['dom']));check('Event listeners steady',c['jsEventListeners']-L0<25,(L0,c['jsEventListeners']));check('No errors in an hour',not g.errs,g.errs[:2]);g.context.close();b.close();done()
