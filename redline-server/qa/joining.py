"""Getting into a race when things go wrong: a full send queue, different physics, failed knocks at the door,
matchmaking dropping out and a stalled phone. Real rooms.js, real WebRTC, local matchmaking (node broker.cjs).
ROOMS=<file> runs the same checks against another copy of rooms.js."""
import os
from harness import *
SRC=os.environ.get('ROOMS',ROOT+'/race/rooms.js')
LIB="""window.wait=ms=>new Promise(r=>setTimeout(r,ms));window.until=async(f,ms=15000)=>{const t=performance.now();while(!f()){if(performance.now()-t>ms)return false;await wait(20)}return true};
window.errs=[];addEventListener('error',e=>errs.push(e.message));addEventListener('unhandledrejection',e=>errs.push('rejected '+e.reason));
window.conns=[];window.peers=[];let P;Object.defineProperty(window,'Peer',{configurable:true,get:()=>P&&function(id,o){const p=new P(id,o);peers.push(p);const k=p.connect.bind(p);p.connect=(...a)=>{const c=k(...a);conns.push(c);return c};p.on('connection',c=>conns.push(c));return p},set:v=>P=v});
window.player=async(name,code)=>{const {connect}=await import('./rooms.js');const o={log:[],notices:0,frames:0};const t=performance.now();o.link=await connect(code||'',{name,kit:[2,2,1],car:0},m=>{o[m.type]=m;if(m.type==='frame')o.frames++;else if(m.type==='notice')o.notices++;else o.log.push(m.type);if(m.type==='error')o.after=Math.round(performance.now()-t)});return o};
// Fill the line for real: 6 MB queued on every open connection, then the call, in the same moment.
window.jam=()=>{for(const c of conns)if(c.open)for(let i=0;i<400;i++)c.send({type:'ping',pad:'x'.repeat(15000)});return Math.max(...conns.filter(c=>c.open).map(c=>c.dataChannel.bufferedAmount))}"""
HTML='<!doctype html><meta charset=utf-8><script>'+LIB+'</script>ok'
A=lambda t:'async()=>{'+t+'}'
with sync_playwright() as p:
    s=serve();U=f'http://127.0.0.1:{s.server_port}/race/qa.html';b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=ARGS);made=[]
    def page(physics=None,noice=False):
        c=b.new_context();g=c.new_page();made.append(c);g.route('**/qa.html*',lambda r:r.fulfill(content_type='text/html',body=HTML))
        t=open(SRC).read();a="{secure:true,config:{iceServers}}";assert a in t
        t=t.replace(a,"{host:'127.0.0.1',port:9100,path:'/',secure:false,config:{iceServers:[]"+(",iceTransportPolicy:'relay'" if noice else '')+"}}")
        g.route('**/rooms.js*',lambda r:r.fulfill(content_type='text/javascript',body=t))
        if physics:
            ph=open(ROOT+'/race/physics.mjs').read();assert physics[0] in ph,physics
            g.route('**/physics.mjs*',lambda r:r.fulfill(content_type='text/javascript',body=ph.replace(*physics)))
        g.goto(U);return g
    host=A("window.H=await player('Host');await until(()=>H.roster);return H.link.key")
    def clear():
        while made:made.pop().close()
    # 1. Messages that must arrive, sent while the line is full
    g=page();h=page();k=g.evaluate(host);h.evaluate("async k=>{window.G=await player('G',k);await until(()=>G.roster)}",k);g.evaluate(A("await until(()=>H.roster.players.length===2)"))
    q=g.evaluate(A("const q=jam();H.link.track(2);return q"));r=h.evaluate(A("await until(()=>G.roster.track===2,9000);return G.roster.track"));check('Track choice arrives through a full queue',r==2,f'{q/1000:.0f} KB queued')
    g.evaluate(A("await until(()=>conns.every(c=>c.dataChannel.bufferedAmount===0));window.q=jam();H.link.start()"));r=h.evaluate(A("await until(()=>G.start,9000);await until(()=>G.frames>20,9000);return [G.log.filter(x=>x==='start').length,G.frames]"));check('Race start arrives through a full queue, once, and the race runs',r[0]==1 and r[1]>20,r)
    clear()
    # 2. Different physics
    lines=[('host',('const drag','const drag')) ]
    import re
    src=open(ROOT+'/race/physics.mjs').read();m=re.search(r"const t=n\*step;update\(cars,",src);alter=("h=Math.imul(h^Math.round(a[k]*200)","h=Math.imul(h^Math.round(a[k]*200+1)")
    for who in('host','guest'):
        g=page(alter if who=='host' else None);h=page(alter if who=='guest' else None);k=g.evaluate(host)
        r=h.evaluate("async k=>{const o=await player('G',k);await until(()=>o.error||o.roster,24000);return [o.error?.message||'',!!o.roster]}",k);n=g.evaluate(A("await wait(900);return H.roster.players.length"));check(f'Altered physics on the {who}: refused with a reason',r[0] and not r[1] and n==1,(r,n));clear()
    g=page();h=page();k=g.evaluate(host)
    r=h.evaluate("""async k=>{const {edition}=await import('./rooms.js');await player('x','ZZZZZZZZ').catch(()=>{});await until(()=>window.Peer);const id='clif-redline-v2-RAWGUEST'+Math.random().toString(36).slice(2),p=new Peer(id,{host:'127.0.0.1',port:9100,path:'/',secure:false,config:{iceServers:[]}});await until(()=>p.open);const c=p.connect('clif-redline-v2-'+k,{serialization:'json',reliable:true}),got=[];c.on('data',m=>got.push(m));await until(()=>c.open);c.send({type:'join',edition,profile:{name:'Quiet'}});await wait(900);return got.map(m=>m.type+':'+(m.message||''))}""",k);check('A guest that names no physics is refused by the host',any(x.startswith('reject') for x in r),r);clear()
    # 3. Knocks that never get through
    g=page();k=g.evaluate(host);blocked=page(noice=True)
    blocked.evaluate("async k=>{window.T=[];for(let i=0;i<10;i++)T.push(await player('B'+i,k))}",k);g.wait_for_timeout(23500)
    msg=blocked.evaluate("T.map(o=>[o.error?.message,o.after])");print('INFO blocked guests saw',msg[0])
    h=page();r=h.evaluate("async k=>{const o=await player('Healthy',k);await until(()=>o.error||o.roster,24000);return [!!o.roster,o.error?.message]}",k);check('A healthy friend still gets in after ten failed tries by others',r[0],r);clear()
    # 4. Matchmaking blips while joining
    ok=0;why=[]
    for i in range(6):
        g=page();h=page();k=g.evaluate(host)
        r=h.evaluate("""async([k,ms])=>{const o=await player('G',k);await until(()=>peers.length&&peers.at(-1).open);await wait(ms);const w=peers.at(-1).socket._socket;w.close();w.onclose?.({});await until(()=>o.error||o.roster?.players.length===2,24000);await wait(700);return [!o.error&&o.roster?.players.length===2,o.error?.message]}""",[k,i*4]);n=g.evaluate("H.roster.players.length");ok+=r[0] and n==2;why+=[] if r[0] and n==2 else [(i*4,r,n)];clear()
    check('Joining survives a matchmaking blip, 6 tries',ok==6,why[:3])
    # 5. Matchmaking gone for good: no hammering
    g=page();g.evaluate(host);r=g.evaluate(A("const p=peers.at(-1);let n=0;const real=p.reconnect.bind(p);p.reconnect=()=>{n++;return real()};p.options.port=9;p.socket._baseUrl=p.socket._baseUrl.replace('9100','9');const w=p.socket._socket;w.close();w.onclose?.({});await wait(5000);return [n,H.notices]"));check('Matchmaking down for 5 s: at most a few tries and one notice',r[0]<=5 and r[1]<=2,f'{r[0]} tries, {r[1]} notices');clear()
    # 6. A phone that was asleep
    g=page();h=page();k=g.evaluate(host);h.evaluate("async k=>{window.G=await player('G',k);await until(()=>G.roster)}",k);g.evaluate(A("await until(()=>H.roster.players.length===2)"))
    g.evaluate("()=>{const t=Date.now();while(Date.now()-t<14000);}");g.evaluate("()=>{const r=performance.now.bind(performance);performance.now=()=>r()+9000}")
    r=g.evaluate(A("await wait(4000);return H.roster.players.length"));e=h.evaluate("G.error?.message||''");check('Host phone freezes for a while in the lobby: the friend is still there',r==2 and not e,(r,e))
    h.evaluate("()=>{const t=Date.now();while(Date.now()-t<14000);}");h.evaluate("()=>{const r=performance.now.bind(performance);performance.now=()=>r()+9000}")
    r=[h.evaluate(A("await wait(4000);return G.error?.message||''")),g.evaluate("H.roster.players.length")];check('Guest phone freezes for a while in the lobby: still in the room',not r[0] and r[1]==2,r)
    # 7. The real screens: what a player reads, and the way back in
    if SRC==ROOT+'/race/rooms.js':
        swap={'rooms.js':[("{secure:true,config:{iceServers}}","{host:'127.0.0.1',port:9100,path:'/',secure:false,config:{iceServers:[],...(window.__blocked&&{iceTransportPolicy:'relay'})}}"),("},22000)","},window.__short||22000)") if "},22000)" in open(SRC).read() else ("),22000)","),window.__short||22000)")]}
        say=lambda g:g.evaluate("[document.querySelector('#status').textContent,document.querySelector('#join').textContent,document.querySelector('#join').disabled,document.body.dataset.screen]");made.clear()
        g=open_page(b,f'http://127.0.0.1:{s.server_port}/race/',swap=swap);h=open_page(b,f'http://127.0.0.1:{s.server_port}/race/',swap=swap,w=320,h=568)
        tap=lambda q,sel:q.evaluate("s=>document.querySelector(s).click()",sel)
        tap(g,'#friends');tap(g,'#create');g.wait_for_function("document.querySelector('#room').textContent.length===8",timeout=20000);k=g.evaluate("document.querySelector('#room').textContent")
        tap(h,'#friends');h.fill('#code','ZZZZZZZZ');tap(h,'#join');h.wait_for_function("document.querySelector('#join').textContent==='Retry'",timeout=20000);r=say(h);check('Wrong code: says so and offers another try','not found' in r[0] and not r[2],r);h.screenshot(path='/tmp/retry320.png')
        h.fill('#code',k);r=say(h);check('Typing a new code puts the button back to Join',r[1]=='Join',r)
        h.evaluate("window.__blocked=1");tap(h,'#join');h.wait_for_timeout(7000);r=say(h);check('Slow join: the player is told it is still trying','Still trying' in r[0] and r[2],r)
        h.wait_for_function("document.querySelector('#join').textContent==='Retry'",timeout=25000);r=say(h);check('Unreachable host: says what to do and offers another try','keep the game open' in r[0] and not r[2],r)
        h.evaluate("window.__blocked=0");h.evaluate("()=>{const j=document.querySelector('#join');j.click();j.click();j.click()}");h.wait_for_function("document.querySelectorAll('#drivers>*').length===2",timeout=20000);g.wait_for_timeout(1500);r=g.evaluate("document.querySelectorAll('#drivers>*').length");check('Try again, tapped three times fast, joins exactly once',r==2,f'{r} drivers in the room')
        tap(h,'#leave');g.wait_for_function("document.querySelectorAll('#drivers>*').length===1",timeout=15000);tap(h,'#friends');h.fill('#code',k);h.evaluate("window.__blocked=1");tap(h,'#join');h.wait_for_timeout(500);tap(h,'#multi .back');h.wait_for_timeout(500);h.evaluate("window.__blocked=0");tap(h,'#friends');r=say(h);tap(h,'#join');h.wait_for_function("document.body.dataset.screen==='lobby'&&document.querySelectorAll('#drivers>*').length===2",timeout=20000);check('Back out while connecting, then join again',r[1]=='Join' and not r[2] and not g.errs and not h.errs,(r,g.errs,h.errs))
        tap(g,'#leave');h.wait_for_function("document.body.dataset.screen!=='lobby'&&document.querySelector('#join').textContent==='Retry'",timeout=30000);r=say(h);check('Host leaves the lobby: the friend is told and can try again','Lost connection' in r[0],r)
    b.close();done()
