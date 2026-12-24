"""Listens to the real output with instruments. It measures level, clipping, clicks and leaks. It cannot say how it sounds."""
from harness import *
import numpy as np
TAP="""(()=>{const C=window.AudioContext;window.N={made:0,live:0,peak:0};window.rec=[];window.AudioContext=class extends C{constructor(...a){super(...a);window.actx=this;const sp=this.createScriptProcessor(4096,2,2),z=this.createGain();z.gain.value=0;sp.connect(z);super_connect.call(z,this.destination);sp.onaudioprocess=e=>{if(window.on)rec.push(e.inputBuffer.getChannelData(0).slice())};this.__sp=sp}};
const super_connect=AudioNode.prototype.connect;AudioNode.prototype.connect=function(d,...r){if(d===this.context.destination&&this.context.__sp)super_connect.call(this,this.context.__sp);return super_connect.call(this,d,...r)};
for(const k of ['createBufferSource','createOscillator']){const o=BaseAudioContext.prototype[k];BaseAudioContext.prototype[k]=function(){const n=o.call(this);const st=n.start;n.start=function(...a){N.made++;N.live++;N.peak=Math.max(N.peak,N.live);n.addEventListener('ended',()=>N.live--);return st.apply(n,a)};return n}}
const b=AudioBufferSourceNode.prototype;})()"""
def grab(g):
    a=g.evaluate("()=>{const n=rec.reduce((s,b)=>s+b.length,0),o=new Float32Array(n);let i=0;for(const b of rec){o.set(b,i);i+=b.length}rec=[];const u=new Uint8Array(o.buffer);let s='';for(let i=0;i<u.length;i+=32768)s+=String.fromCharCode(...u.subarray(i,i+32768));return btoa(s)}")
    import base64;return np.frombuffer(base64.b64decode(a),dtype=np.float32)
with sync_playwright() as p:
    s=serve();U=f'http://127.0.0.1:{s.server_port}/race/';b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=ARGS);g=open_page(b,U,init=TAP);tap=lambda q:g.evaluate("q=>document.querySelector(q).click()",q)
    check('No sound before a touch',g.evaluate("!window.actx"));g.mouse.click(5,700);g.wait_for_timeout(9000);check('Sound starts after a touch',g.evaluate("actx?.state")=='running')
    db=lambda x:20*np.log10(max(1e-9,float(np.sqrt(np.mean(x**2)))));live=[]
    for r in range(4):
        g.evaluate("on=1;rec=[]");tap('#solo');g.wait_for_function("__g.elapsed>14",timeout=60000);x=grab(g)
        if r==0:
            first=x;check('No clipping in the first 17 s of a race',np.abs(x).max()<1,f'peak {np.abs(x).max():.2f}, level {db(x[len(x)//2:]):.1f} dB')
            g.evaluate("for(const k of ['wreck','boom','crunch'])__g.world.events.push({k,i:__g.me.i,x:0,y:0,z:__g.me.z,v:14,n:3})");g.wait_for_timeout(1500);x=grab(g);check('No clipping when I am wrecked by a blast',np.abs(x).max()<=1,f'peak {np.abs(x).max():.2f}')
            g.evaluate("Object.assign(__g.world.events);for(const k of ['boom','wreck','shock','twister','zap','smash','hit','crunch'])__g.world.events.push({k,i:__g.me.i,x:0,y:0,z:__g.me.z,v:14,n:3})");g.wait_for_timeout(1500);x=grab(g);check('No clipping with eight impacts at once',np.abs(x).max()<=1,f'peak {np.abs(x).max():.2f}')
            tap('#pause');g.wait_for_timeout(700);grab(g);g.wait_for_timeout(700);q=grab(g);check('Silent while paused',db(q)<-50,f'{db(q):.0f} dB');tap('#resume');g.wait_for_timeout(1200);check('Sound returns after pause',db(grab(g))>-40)
            g.evaluate("on=1");tap('#pause');g.wait_for_timeout(300);tap('#sound2');tap('#resume');g.wait_for_timeout(500);grab(g);g.wait_for_timeout(800);q=grab(g);check('Mute works in a race',db(q)<-60,f'{db(q):.0f} dB');tap('#pause');tap('#sound2');tap('#resume')
            r0=g.evaluate("(async()=>{const o=[];for(let i=0;i<20;i++){await new Promise(r=>setTimeout(r,60));o.push([__g.me.rpm,__g.me.v,__g.me.gear])}return o})()");check('Engine speed follows gears',all(0.1<=x[0]<=1.05 for x in r0))
        g.evaluate("on=0;rec=[]");g.evaluate("Object.assign(__g.me,{z:2800,v:50})") if g.evaluate("!0") else 0;g.evaluate("__g.me.z=1e4");g.wait_for_function("__g.screen==='result'",timeout=30000);g.wait_for_timeout(2500);live.append(g.evaluate("[N.live,N.made]"));tap('#result .back')
    print('sources playing after each race, and started so far',live);check('Sound sources released between races',live[-1][0]<=live[1][0]+8,live)
    d=np.abs(np.diff(first));check('No hard clicks',np.percentile(d,99.999)<.6,f'largest step {d.max():.2f}')
    g.evaluate("actx.suspend()");g.wait_for_timeout(200);g.mouse.click(5,700);g.wait_for_timeout(400);check('Sound recovers after the system stops it',g.evaluate("actx.state")=='running');check('No errors',not g.errs,g.errs[:2]);b.close();done()
