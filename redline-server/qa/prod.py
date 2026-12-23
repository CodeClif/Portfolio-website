"""The built site as visitors get it: old version first, then the new one, with the site's own service worker,
at a domain root and under an /ipfs/<cid>/ path. python3 prod.py <new dist> <old dist>"""
from harness import *
import http.server,time,sys,threading,mimetypes
NEW,OLD=sys.argv[1],sys.argv[2];state={'dir':OLD,'prefix':'/','slow':{},'log':[]}
class H(http.server.BaseHTTPRequestHandler):
    protocol_version='HTTP/1.1'
    def log_message(self,*a):pass
    def do_GET(self):
        path=self.path.split('?')[0]
        if not path.startswith(state['prefix']):return self.out(404,b'','text/plain')
        f=path[len(state['prefix']):]
        if f=='' or f.endswith('/'):f+='index.html'
        state['log'].append(self.path)
        for k,sec in state['slow'].items():
            if f.endswith(k):time.sleep(sec)
        try:b=open(state['dir']+'/'+f,'rb').read()
        except OSError:return self.out(404,b'none','text/plain')
        t='text/javascript' if f.endswith(('.js','.mjs')) else mimetypes.guess_type(f)[0] or 'application/octet-stream';self.out(200,b,t)
    def out(self,c,b,t):
        try:
            self.send_response(c);self.send_header('Content-Type',t);self.send_header('Content-Length',str(len(b)));self.send_header('Cache-Control',state.get('cc','public, max-age=300'));self.end_headers();self.wfile.write(b)
        except (BrokenPipeError,ConnectionResetError):pass
s=http.server.ThreadingHTTPServer(('127.0.0.1',0),H);threading.Thread(target=s.serve_forever,daemon=True).start();O=f'http://127.0.0.1:{s.server_port}'
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=ARGS);errs=[]
    def go(c,u):
        g=c.new_page();g.on('pageerror',lambda e:errs.append(str(e)[:200]));g.goto(u);return g
    boot="document.querySelector('#boot').hidden||/Cannot|cannot/.test(document.querySelector('#boot').textContent)"
    def state_of(g):
        g.wait_for_function(boot,timeout=120000,polling=200);return g.evaluate("[document.querySelector('#boot').hidden,document.querySelector('#boot').textContent.slice(0,60),document.querySelector('meta[name=build]')?.content||'old']")
    for name,slow in [('normal network',{}),('slow scene.js, 8 s',{'scene.js':8}),('slow drive.js, 8 s',{'drive.js':8})]:
        state.update(dir=OLD,slow={});c=b.new_context(viewport={'width':390,'height':743},has_touch=True);g=go(c,O+'/');g.wait_for_timeout(2500);g=go(c,O+'/race/');r0=state_of(g);g.wait_for_timeout(1500)
        state.update(dir=NEW,slow=slow);del errs[:];g=go(c,O+'/race/');r=state_of(g);g.evaluate("document.querySelector('#solo').click()");g.wait_for_timeout(1500);check(f'Live version to release, returning visitor, {name}',r[0] and r[2]!='old' and g.evaluate("document.body.dataset.screen")=='race' and not errs,(r0,r,errs[:1]))
        # and the next visit with no network at all
        if name=='normal network':g.wait_for_timeout(2500);c.set_offline(True);g=go(c,O+'/race/');r=state_of(g);check('Opens with no network on the next visit',r[0],r);c.set_offline(False)
        c.close()
    # rolling back: release first, then the old site again
    state.update(dir=NEW,slow={});c=b.new_context(viewport={'width':390,'height':743},has_touch=True);g=go(c,O+'/');g.wait_for_timeout(2500);g=go(c,O+'/race/');state_of(g);g.evaluate("localStorage.setItem('redline.kit','[1,3,1]')");g.wait_for_timeout(1500);state.update(dir=OLD);del errs[:];g=go(c,O+'/race/');r=state_of(g);check('Rolling back: returning visitor gets a working old game, setup kept',r[0] and r[2]=='old' and not errs and g.evaluate("localStorage.getItem('redline.kit')")=='[1,3,1]',(r,errs[:1]));c.close()
    # release to a later release where two files changed together
    import shutil,subprocess,os,tempfile,re
    NEXT=tempfile.mkdtemp()+'/n';shutil.copytree(NEW,NEXT);q=NEXT+'/race/'
    t=open(q+'physics.mjs').read();open(q+'physics.mjs','w').write(t+'\nexport const later=1\n');t=open(q+'scene.js').read();open(q+'scene.js','w').write("import {later} from './physics.mjs'\n"+t);h=open(q+'index.html').read()
    plain=h
    for f in('physics.mjs','scene.js'):h=re.sub(re.escape(f)+r'\?v=\w+',f+'?v=next1234',h)
    open(q+'index.html','w').write(h)
    for label,html in [('without stamps (the old way)',re.sub(r'\?v=\w+','',re.sub(r'<script type="importmap">.*?</script>','',plain))),('with stamps',None)]:
        if html is None:base,new=NEW,NEXT
        else:
            base=tempfile.mkdtemp()+'/a';shutil.copytree(NEW,base);new=tempfile.mkdtemp()+'/b';shutil.copytree(NEXT,new)
            for d in(base,new):open(d+'/race/index.html','w').write(html)
        state.update(dir=base,slow={},cc='no-cache');c=b.new_context(viewport={'width':390,'height':743});g=go(c,O+'/');g.wait_for_timeout(2500);state_of(go(c,O+'/race/'));time.sleep(2);state.update(dir=new,slow={'physics.mjs':8});del errs[:];g=go(c,O+'/race/');r=state_of(g);print('UPDATE',label,r,errs[:1],flush=True)
        if html is None:check('Release to next release on a slow line: files never mix',r[0] and not errs,r)
        c.close()
    # path gateway
    state.update(dir=NEW,prefix='/ipfs/bafytest/',slow={},log=[]);c=b.new_context(viewport={'width':390,'height':743},has_touch=True);del errs[:];g=go(c,O+'/ipfs/bafytest/race/');r=state_of(g);bad=[x for x in state['log'] if not x.startswith('/ipfs/bafytest/')];g.evaluate("document.querySelector('#solo').click()");g.wait_for_timeout(1200);check('Works under an /ipfs/<cid>/ path',r[0] and not bad and not errs,(r,bad))
    g.reload();check('Refreshing the page works',state_of(g)[0]);g=go(c,O+'/ipfs/bafytest/race/#join=ABCDEFGH');state_of(g);check('Invite link opens the join screen with the code',g.evaluate("[document.body.dataset.screen,document.querySelector('#code').value]")==['multi','ABCDEFGH']);c.close();b.close();done()
