"""What happens when the device or the network misbehaves."""
from harness import *
import time,json,re
with sync_playwright() as p:
    s=serve();U=f'http://127.0.0.1:{s.server_port}/race/';b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=ARGS)
    tap=lambda g,q:g.evaluate("q=>document.querySelector(q).click()",q)
    # --- no graphics
    g=open_page(b,U,wait=False,init="const o=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(k,...a){return /webgl/.test(k)?null:o.call(this,k,...a)}");g.wait_for_timeout(4000);t=g.inner_text('#boot')
    check('No WebGL 2: says so',re.search('webgl|3d graphics',t,re.I),t);g.context.close()
    # --- one asset never arrives
    g=open_page(b,U,wait=False,init="const w=window.setTimeout;window.setTimeout=(f,ms,...a)=>w(f,ms>300?ms/20:ms,...a)");
    c=b.new_context(viewport={'width':390,'height':743});g=c.new_page();g.route('**/assets/lo/road_d.webp*',lambda r:r.abort());g.add_init_script("const w=window.setTimeout;window.setTimeout=(f,ms,...a)=>w(f,ms>300?ms/20:ms,...a)");g.goto(U);g.wait_for_timeout(9000);t=g.inner_text('#boot');check('Asset that never arrives: useful message',re.search('connection',t,re.I),t);c.close()
    # --- asset fails twice then works
    c=b.new_context(viewport={'width':390,'height':743});g=c.new_page();n=[0]
    def flaky(r):
        n[0]+=1
        if n[0]<3:r.abort()
        else:r.continue_()
    g.route('**/assets/lo/road_d.webp*',flaky);g.goto(U);ready(g);check('Interrupted download retries and recovers',True,f'{n[0]} tries');c.close()
    # --- saved data
    bad={'kit not JSON':{'kit':'{oops'},'kit over budget':{'kit':'[3,3,3]'},'kit wrong shape':{'kit':'{"a":1}'},'car 99':{'car':'99'},'track NaN':{'track':'abc'},'graphics junk':{'graphics':'plaid'},'camera 77':{'camera':'77'},'record junk':{'lap.0':'soon'},'old version data':{'best':'31.2','kit':'[3,1,1]','name':'Ama'}}
    for k,v in bad.items():
        g=open_page(b,U,init=f"for(const [k,v] of Object.entries({json.dumps(v)}))localStorage.setItem('redline.'+k,v)");tap(g,'#settings');q=g.inner_text('#qnote');tap(g,'#done');tap(g,'#solo');g.wait_for_timeout(500);ok=g.evaluate("__g.screen")=='race' and not g.errs and 'undefined' not in q and 'NaN' not in q
        check('Saved data: '+k,ok,(g.errs[:1] or q));
        if k=='old version data':check('Old setup and name survive the update',g.evaluate("[__g.kit.join(),document.querySelector('#name').value]")==['3,1,1','Ama'])
        g.context.close()
    g=open_page(b,U,init="Object.defineProperty(window,'localStorage',{get(){throw new DOMException('denied','SecurityError')}});Object.defineProperty(window,'caches',{get(){throw new DOMException('denied','SecurityError')}})");tap(g,'#solo');g.wait_for_timeout(500);check('Storage blocked: still plays',g.evaluate("__g.screen")=='race' and not g.errs,g.errs[:1]);g.context.close()
    g=open_page(b,U,init="Storage.prototype.setItem=()=>{throw new DOMException('full','QuotaExceededError')};if(window.Cache)Cache.prototype.put=()=>Promise.reject(new DOMException('full','QuotaExceededError'))");tap(g,'#garage');tap(g,'.pick button:last-child');tap(g,'#drivecar');tap(g,'#solo');g.wait_for_timeout(500);check('Storage full: still plays',g.evaluate("__g.screen")=='race' and not g.errs,g.errs[:1]);g.context.close()
    # --- preferences persist
    g=open_page(b,U);tap(g,'#garage');tap(g,'.pick button:last-child');tap(g,'#totune');g.evaluate("document.querySelectorAll('.tuner')[0].querySelectorAll('button')[0].click()");g.evaluate("document.querySelectorAll('.tuner')[1].querySelectorAll('button')[1].click()");tap(g,'#save');tap(g,'#drivecar');tap(g,'.track button:last-child');tap(g,'#settings');g.evaluate("document.querySelectorAll('#quality button')[1].click();document.querySelectorAll('#cameras button')[1].click();document.querySelector('#sound2').click()");a=g.evaluate("[__g.ride,__g.kit.join(),localStorage['redline.track'],__g.wanted,document.body.dataset.view,document.querySelector('#sound2').textContent]");g2=open_page(b,U,ctx=g.context);z=g2.evaluate("[__g.ride,__g.kit.join(),localStorage['redline.track'],__g.wanted,document.body.dataset.view,document.querySelector('#sound2').textContent]");check('Car, setup, track, graphics, camera, sound survive a reopen',a==z and a[0]==1 and a[1]=='1,3,1',z);g.context.close()
    # --- lost graphics context in a race
    g=open_page(b,U,draw=True,init="window.__draw=1");tap(g,'#solo');g.wait_for_function("__g.elapsed>-1",timeout=60000)
    g.evaluate("window.__x=document.querySelector('canvas').getContext('webgl2').getExtension('WEBGL_lose_context');__x.loseContext()");g.wait_for_timeout(1500);st=g.evaluate("[__g.screen,document.querySelector('#toast').hidden?'':document.querySelector('#toast').textContent]");g.evaluate("__x.restoreContext()");g.wait_for_timeout(6000);g.evaluate("window.__sh=(()=>{const c=document.querySelector('canvas'),t=document.createElement('canvas');t.width=32;t.height=32;return ()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>{t.getContext('2d').drawImage(c,0,0,32,32);const d=t.getContext('2d').getImageData(0,0,32,32).data,s=new Set();for(let i=0;i<d.length;i+=4)s.add(d[i]>>4<<8|d[i+1]>>4<<4|d[i+2]>>4);r(s.size)})))})()")
    g.screenshot(path='/tmp/ctx.png',timeout=120000);check('Graphics context lost: game holds instead of racing blind',st[0]=='paused',st);check('No errors after restore',not g.errs,g.errs[:2]);g.context.close()
    # --- loading over slow links (Chrome's own throttling, real transfer sizes from the server)
    for name,down,rtt in [('Wi-Fi 30 Mbit',30e6,20),('Good 4G 9 Mbit',9e6,60),('Slow 4G 1.6 Mbit',1.6e6,150),('3G 0.75 Mbit',.75e6,300)]:
        c=b.new_context(viewport={'width':390,'height':743},has_touch=True);g=c.new_page();d=c.new_cdp_session(g);d.send('Network.enable');got={'n':0}
        d.on('Network.loadingFinished',lambda e:got.__setitem__('n',got['n']+e['encodedDataLength']));d.send('Network.emulateNetworkConditions',{'offline':False,'latency':rtt,'downloadThroughput':down/8,'uploadThroughput':down/16});t0=time.time();g.goto(U,wait_until='commit');ready(g);t1=time.time()-t0;first=got['n'];g.evaluate("caches.open('redline-assets').then(c=>c.keys()).then(k=>k.length)");got['n']=0;g.wait_for_timeout(1500);t0=time.time();g.reload(wait_until='commit');ready(g);t2=time.time()-t0
        print(f'LOAD {name}: ready to race in {t1:.1f} s, {first/1e6:.2f} MB; second visit {t2:.1f} s',flush=True);c.close()
    # --- offline after loading
    c=b.new_context(viewport={'width':390,'height':743},has_touch=True);g=open_page(b,U,ctx=c);g.wait_for_timeout(500);c.set_offline(True);tap(g,'.track button:last-child');tap(g,'#garage');tap(g,'.pick button:last-child');tap(g,'#drivecar');tap(g,'#solo');g.wait_for_function("__g.elapsed>3",timeout=30000);check('Solo works with the network gone',not g.errs,g.errs[:1]);g.evaluate("Object.assign(__g.me,{z:2800,v:50})");g.wait_for_function("__g.screen==='result'",timeout=20000);g.evaluate("document.querySelector('#result .back').click()");tap(g,'#friends');tap(g,'#create');g.wait_for_timeout(2500);t=g.inner_text('#status');check('Friends offline: clear message, not stuck',re.search('load|network|connection|offline',t,re.I) and not g.evaluate("document.querySelector('#create').disabled"),t);c.close()
    b.close();done()
