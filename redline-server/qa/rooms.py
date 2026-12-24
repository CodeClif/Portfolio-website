"""Real rooms.js in Chrome pages, talking over real WebRTC data channels on this machine. Changed for the test:
the matchmaking address, and a hook on send() that can delay or hold messages. Needs: node broker.cjs"""
from harness import *
import json
I="{secure:true,config:{iceServers}}"
SWAP={'rooms.js':[(I,"{host:'127.0.0.1',port:9100,path:'/',secure:false,config:{iceServers:[]}}"),("{if(c?.open)c.send(m)}","{if(c?.open)(window.__post||((c,m)=>c.send(m)))(c,m)}")]}
LIB="""window.now0=performance.now.bind(performance);window.SPEED=+(new URLSearchParams(location.search).get('x')||1);performance.now=()=>now0()*SPEED;
window.errs=[];addEventListener('error',e=>errs.push(e.message));addEventListener('unhandledrejection',e=>errs.push('rejected '+e.reason));
window.wait=ms=>new Promise(r=>setTimeout(r,ms));window.until=async(f,ms=15000)=>{const t=now0();while(!f()){if(now0()-t>ms)return false;await wait(20)}return true};
// Ordered delivery with a delay, jitter, loss (a lost packet is sent again after a round trip) and blackouts.
window.net=null;const last=new Map();window.__post=(c,m)=>{if(!net)return c.send(m);let d=net.delay/2+Math.random()*net.jitter;if(Math.random()<net.loss)d+=net.delay+200;let at=Math.max(now0()+d,(last.get(c)||0)+.01,net.dark&&now0()<net.dark?net.dark:0);last.set(c,at);const s=JSON.stringify(m);setTimeout(()=>{if(c.open)c.send(JSON.parse(s))},at-now0())};
window.player=async(name,code,extra={})=>{const {connect}=await import('./rooms.js');const o={log:[],frames:0,name};o.link=await connect(code||'',{name,kit:[2,2,1],car:0,...extra},m=>{o[m.type]=m;if(m.type==='frame'){o.frames++;o.last=now0();o.t=m.t}else o.log.push(m.type)});return o};
window.steer=(o,f)=>o.timer=setInterval(()=>{try{o.link.input(f?f(o):{steer:Math.sin(now0()/700)*.5,boost:Math.random()<.4,fire:Math.random()<.2,brake:false})}catch{}},45)"""
HTML='<!doctype html><meta charset=utf-8><script>'+LIB+'</script>ok'
with sync_playwright() as p:
    s=serve();U=f'http://127.0.0.1:{s.server_port}/race/qa.html';b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=ARGS)
    def page(x=1):
        c=b.new_context();g=c.new_page();g.route('**/qa.html*',lambda r:r.fulfill(content_type='text/html',body=HTML))
        def js(r):
            t=open(ROOT+'/race/rooms.js').read()
            for a,z in SWAP['rooms.js']:assert a in t,a[:40];t=t.replace(a,z)
            r.fulfill(content_type='text/javascript',body=t)
        g.route('**/rooms.js*',js);g.goto(U+f'?x={x}');return g
    import sys;only=sys.argv[1] if len(sys.argv)>1 else ''
    A=lambda t:'async()=>{'+t+'}'
    if only in('','basic'):
        g=page();h=page()
        r=g.evaluate(A("window.H=await player('Host');await until(()=>H.roster);return H.link.key"));check('Room opens with an 8 character code',len(r)==8,r)
        bad=h.evaluate("""async()=>{const {valid}=await import('./rooms.js');return ['','ABC','abcdefgh','ABCDEFG1','ABCDEFGHJ','<script>','ABCDEFG0'].map(valid)}""");check('Bad codes refused before connecting',not any(bad),bad)
        t=h.evaluate(A("const o=await player('X','ZZZZZZZZ');await until(()=>o.error,25000);return o.error?.message"));check('Unknown or expired room: clear message',t and 'not found' in t.lower(),t)
        n=h.evaluate("async k=>{window.G=await Promise.all(['A','B','C'].map(n=>player(n,k)));await until(()=>G.every(g=>g.roster?.players.length===4));return [G.map(g=>g.roster?.players.map(p=>p.name).join()),new Set(G.map(g=>g.link.id)).size]}",r);check('Three join at once, all see the same list',len(set(n[0]))==1 and n[1]==3,n)
        t=h.evaluate("async k=>{const o=await player('Fifth',k);await until(()=>o.error,20000);return o.error?.message}",r);check('Fifth player refused with a reason',t and 'full' in t.lower(),t)
        g.evaluate(A("H.link.start();await until(()=>H.start)"));t=h.evaluate("async k=>{G[0].link.close();const o=await player('Late',k);await until(()=>o.error,20000);return o.error?.message}",r);check('Joining a running race refused with a reason',t and 'progress' in t.lower(),t)
        n=g.evaluate(A("await until(()=>H.roster.players.length===3,20000);await until(()=>H.frame.cars.length===3);return [H.roster.players.map(p=>p.name).join(),H.frame.cars.length,H.frame.t]"));check('Leaving in the countdown removes only that player',n[1]==3 and n[2]<3,n)
        sync=h.evaluate(A("await until(()=>G[1].last&&G[2].last);return Math.abs(G[1].last-G[2].last)"));check('Start reaches guests together',sync<60,f'{sync:.0f} ms apart')
        g.evaluate(A("H.link.close()"));t=h.evaluate(A("await until(()=>G[1].error&&G[2].error,25000);return [G[1].error?.message,G[2].error?.message]"));check('Host leaves mid-race: guests are told',all(x and 'host' in x.lower() for x in t),t)
        check('No script errors',not g.evaluate('errs') and not h.evaluate('errs'),(g.evaluate('errs')+h.evaluate('errs'))[:3]);g.context.close();h.context.close()
    if only in('','races'):
        agree=0;total=0;odd=[];spd=5
        for batch in range(5):
            ps=[page(spd) for _ in range(5)]
            jobs="""async(o)=>{window.R=[];const run=async i=>{const n=2+i%3,h=await player('H'+i,'',{car:i%5});await until(()=>h.roster);const gs=[];for(let k=1;k<n;k++)gs.push(await player('G'+k,h.link.key,{car:(i+k)%5,kit:[1,2,2]}));const all=[h,...gs];if(!await until(()=>all.every(a=>a.roster?.players.length===n)))return {i,fail:'join',n,seen:all.map(a=>[a.name,a.roster?.players.length,a.error?.message])};h.link.track(i%3);await wait(60);all.forEach(a=>steer(a));h.link.start();if(!await until(()=>all.every(a=>a.results),60000))return {i,fail:'results',log:all.map(a=>a.log.join()+':'+a.frames)};all.forEach(a=>clearInterval(a.timer));const key=a=>JSON.stringify(a.results.cars.map(c=>[c.id,c.done,c.wrecks]));const same=all.every(a=>key(a)===key(h));h.link.back();const again=await until(()=>all.every(a=>a.roster.phase==='lobby'));all.forEach(a=>a.link.close());return {i,n,same,again,frames:all.map(a=>a.frames),done:h.results.cars.map(c=>c.done)}};return Promise.all([o*2,o*2+1].map(run))}"""
            for j,g in enumerate(ps):g.evaluate("([f,k])=>{window.P=eval('('+f+')')(k)}",[jobs,batch*5+j])
            for g in ps:
                for r in g.evaluate("async()=>await P"):
                    total+=1
                    if r.get('same') and r.get('again'):agree+=1
                    else:odd.append(r)
                e=g.evaluate('errs')
                if e:odd.append(e[:2])
                g.context.close()
            print('races so far',total,'agreed',agree,flush=True)
        check('50 races of 2 to 4 players: everyone gets the same result and returns to the lobby',agree==total==50,odd[:3])
    if only in('','net'):
        for name,n in [('60 ms, jitter 20, loss 1%',dict(delay=60,jitter=20,loss=.01)),('150 ms, jitter 60, loss 3%',dict(delay=150,jitter=60,loss=.03)),('400 ms, jitter 200, loss 8%',dict(delay=400,jitter=200,loss=.08))]:
            g=page();r=g.evaluate("""async n=>{net=n;const h=await player('H'),q=await (async()=>{await until(()=>h.roster);return player('G',h.link.key)})();await until(()=>q.roster?.players.length===2);steer(h);steer(q);h.link.start();const gaps=[];let l=0;const t=setInterval(()=>{if(q.last!==l){if(l)gaps.push(q.last-l);l=q.last}},4);await wait(11000);const lag=h.t-q.t;clearInterval(t);gaps.sort((a,b)=>a-b);h.link.close();q.link.close();return {lag,p50:gaps[gaps.length>>1],p99:gaps[Math.floor(gaps.length*.99)],frames:[h.frames,q.frames],errs}}""",n);check('Plays at '+name,r['frames'][1]>r['frames'][0]*.8 and not r['errs'],r);g.context.close()
        held=[];
        for rnd in range(5):
            ps=[page() for _ in range(4)];secs=[[1,3,6,10],[2,4,8,14],[.5,5,12,15],[24,26,1.5,7],[3,9,25,28]][rnd]
            F="""async sec=>{net={delay:40,jitter:10,loss:0};const h=await player('H');await until(()=>h.roster);const q=await player('G',h.link.key);await until(()=>q.roster?.players.length===2);steer(h);steer(q);h.link.start();await wait(4500);net.dark=now0()+sec*1000;await wait(sec*1000+3000);const f=q.frames,hz=h.frames;await wait(1200);const out={sec,guestRunning:q.frames>f+5,hostRunning:h.frames>hz+5,guestTold:q.error?.message||'',players:h.roster.players.length,errs};h.link.close();q.link.close();return out}"""
            for g,sec in zip(ps,secs):g.evaluate("([f,k])=>{window.P=eval('('+f+')')(k)}",[F,sec])
            for g in ps:held.append(g.evaluate("async()=>await P"));g.context.close()
        ok=[h for h in held if h['sec']<16];gone=[h for h in held if h['sec']>=16];check(f'{len(ok)} blackouts of 0.5 to 15 s: race carries on',all(h['guestRunning'] and h['hostRunning'] and not h['errs'] for h in ok),[h for h in ok if not h['guestRunning']][:2])
        check(f'{len(gone)} blackouts of 24 s or more: guest told, host carries on alone',all(h['guestTold'] and h['hostRunning'] and h['players']==1 for h in gone),gone)
    if only in('','hostile'):
        g=page();h=page();k=g.evaluate(A("window.H=await player('Host');await until(()=>H.roster);window.Q=await player('Honest',H.link.key);await until(()=>H.roster.players.length===2);return H.link.key"))
        RAW="""window.raw=async(k,pre='clif-redline-%s-')=>{const {connect}=await import('./rooms.js');if(!window.Peer){const s=document.createElement('script');s.src='link.js';document.head.append(s);await until(()=>window.Peer)}const id=pre+Math.random().toString(36).slice(2),p=new Peer(id,{host:'127.0.0.1',port:9100,path:'/',secure:false,config:{iceServers:[]}});await until(()=>p.open);const c=p.connect(pre+k,{serialization:'json',reliable:true});c.got=[];c.on('data',m=>c.got.push(m));c.on('close',()=>c.gone=true);await until(()=>c.open);c.me=id;return c};1"""
        ver=__import__('re').search(r"clif-redline-(v\d+)-",open(ROOT+'/race/rooms.js').read())[1];h.evaluate(RAW%ver)
        r=h.evaluate("""async k=>{const ED=(await import('./rooms.js')).edition,physics=(await import('./physics.mjs')).fingerprint();const c=await raw(k);for(const m of [5,'x',[],{},{type:'control',steer:1},{type:'join',edition:ED,physics,profile:{name:{a:1},kit:[9,9,9],car:-4}},{type:'join',edition:ED,physics,profile:null}])c.send(m);await wait(900);window.C=c;return c.got.filter(m=>m.type==='roster').at(-1)}""",k);me=r and r['players'][-1];check('Junk before and inside join: car and setup forced legal',me and me['car']==0 and me['kit']==[2,2,1] and len(me['name'])<=16,me)
        g.evaluate(A("H.link.start();await until(()=>H.start)"))
        r=h.evaluate("""async()=>{for(const m of [{type:'control',steer:1e9,boost:'yes',brake:1,fire:{}},{type:'control',steer:NaN},{type:'control',steer:'__proto__'},{type:'frame',t:999,cars:[]},{type:'results',cars:[]},{type:'start'},{type:'roster',players:[]},{type:'track',n:2},{type:'control',steer:0,x:9999,z:9999,v:500,fuel:9,item:5,done:1}])C.send(m);await wait(4500);const f=C.got.filter(m=>m.type==='frame').at(-1);return f.cars.map(c=>[c[0],c[1],c[2],c[4]])}""");check('Guest cannot set speed, place, items, results or other cars',all(abs(c[1])<8.3 and c[2]<150 and c[3]<84 for c in r),r)
        r=g.evaluate(A("/* the roster is only sent again when it changes */return [H.roster.phase,H.roster.track,H.results?1:0,H.frame.cars.length,errs]"));check('Host unmoved by forged messages',r[0]=='lobby' and r[1]==0 and r[2]==0 and r[3]==3 and not r[4],r)
        r=h.evaluate("""async()=>{const t=now0();for(let i=0;i<2500;i++)C.send({type:'control',steer:0});await until(()=>C.gone,8000);return [!!C.gone,Math.round(now0()-t)]}""");check('Flooding guest is cut off',r[0],r);check('Honest guest still racing',g.evaluate(A("const f=Q.frames;await wait(700);return Q.frames>f+5&&!Q.error")))
        r=h.evaluate("""async k=>{const c=await raw(k);if(c.gone)return 'closed';try{c.send({type:'join',profile:{name:'A'.repeat(200000)}})}catch(e){return 'refused '+e.message}await wait(600);return c.gone?'closed':'survived'}""",k);check('Oversized message harmless',g.evaluate(A("const f=H.frames;await wait(500);return H.frames>f&&!errs.length&&H.roster.players.every(p=>p.name.length<=16)")),r)
        r=h.evaluate("""async k=>{const before=performance.memory.usedJSHeapSize;const cs=[];for(let i=0;i<30;i++)cs.push(await raw(k).catch(()=>null));await wait(500);return cs.filter(c=>c&&c.open&&!c.gone).length}""",k);check('Silent connections are limited',r<=8,f'{r} of 30 idle connections still held');
        k2=g.evaluate(A("H.link.close();window.H2=await player('Host2');await until(()=>H2.roster);return H2.link.key"))
        r=h.evaluate("async k=>{const c=await raw(k);c.send({type:'join',profile:{name:'Old'},edition:-1});await wait(400);const d=await raw(k);d.send({type:'join',profile:{name:'Older'}});await wait(400);return [c,d].map(x=>x.got.find(m=>m.type==='reject')?.message)}",k2);check('Guest on another version refused with a reason',all(x and 'version' in x for x in r),r)
        check('Refused guests never enter the room',g.evaluate("H2.roster.players.length")==1)
        r=h.evaluate("async k=>{const q=await player('Edit',k);await until(()=>q.roster?.players.length===2);return [q.link.physics,(await import('./physics.mjs')).fingerprint()]}",k2);check('Guest can see the host runs the same physics',r[0]==r[1],r)
        for x in(g,h):x.context.close()
        # A hostile or broken host against a guest's real game page
        ED=int(__import__('re').search(r'edition=(\d+)',open(ROOT+'/race/rooms.js').read())[1])
        g=open_page(b,f'http://127.0.0.1:{s.server_port}/race/');rng=__import__('random').Random(4)
        g.evaluate("""async()=>{const P=await import('./physics.mjs');window.P=P;const cars=P.grid([{id:'h',name:'Host'},{id:'me',name:'Me'}]);window.W=P.newWorld(0);window.CARS=cars;window.__fuzz=1;window.good=()=>{P.update(cars,{},window.T=(window.T||0)+.01,P.step,W);return P.snapshot(cars,W,T)};__g.launch(structuredClone(cars),'me',0)}""")
        n=g.evaluate("""async()=>{let threw=0;const junk=[null,undefined,NaN,-1,1e9,'x',[],{},[null],[[1,2]],true],pick=()=>junk[Math.floor(Math.random()*junk.length)];
          for(let i=0;i<600;i++){const m=JSON.parse(JSON.stringify(good()));const ks=Object.keys(m);if(i%3===0)m[ks[1+Math.floor(Math.random()*(ks.length-1))]]=pick();else if(i%3===1){const r=m.cars[i%2];r[Math.floor(Math.random()*r.length)]=pick()}else m.events=[{k:['wreck','boom','hit','zap','nope'][i%5],i:pick(),x:pick(),y:pick(),z:pick(),by:pick()}];try{__g.events(m)}catch{threw++}if(i%10===0)await new Promise(r=>requestAnimationFrame(r))}
          for(let i=0;i<10;i++){__g.events(good());await new Promise(r=>setTimeout(r,60))}
          let f=0;const t=performance.now();while(performance.now()-t<1200){await new Promise(r=>requestAnimationFrame(r));const z=__g.me.z;f++}
          const a=[...__g.cars].map(c=>[c.x,c.z,c.v]);const lt=performance.now();T+=0;__g.me.v=30;const z0=__g.me.z;await new Promise(r=>setTimeout(r,600));const nan=__g.cars.map(c=>Object.keys(c).filter(k=>typeof c[k]==='number'&&!Number.isFinite(c[k])).join());return {nan,threw,alive:__g.me.z!==z0,finite:a.flat().every(Number.isFinite)}}""")
        check('600 broken frames from a bad host: the game keeps running and recovers',n['alive'] and n['finite'],(n,g.errs[:2]))
    b.close();done()
