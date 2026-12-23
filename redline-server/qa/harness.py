"""Opens the real game in a real browser. The shipped files are served as they are, with two additions:
a read-only probe at the end of drive.js, and (unless draw=True) the final drawing pass skipped, because
this machine has no graphics card. Everything else, including the scene update, runs unchanged."""
import http.server,threading,functools,os,sys
from playwright.sync_api import sync_playwright
ROOT=os.path.abspath(os.path.join(os.path.dirname(__file__),'../../public'))
PROBE="\n;window.__g={get cars(){return cars},get screen(){return screen},get elapsed(){return elapsed},get world(){return world},get room(){return room},get me(){return cars.find(c=>c.id===me)},get touches(){return touches.size},get keys(){return Object.values(keys).filter(Boolean).length},get padId(){return padId},frame,launch,events,get kit(){return kit},get ride(){return ride},get wanted(){return wanted}};"
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a):pass
    def handle(self):
        try:super().handle()
        except (ConnectionResetError,BrokenPipeError):pass
def serve(root=ROOT,port=0):
    s=http.server.ThreadingHTTPServer(('127.0.0.1',port),functools.partial(Quiet,directory=root));threading.Thread(target=s.serve_forever,daemon=True).start();return s
ARGS=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--autoplay-policy=no-user-gesture-required','--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream','--enable-precise-memory-info','--js-flags=--expose-gc','--disable-features=WebRtcHideLocalIpsWithMdns,LocalNetworkAccessChecks,LocalNetworkAccessChecksWebRTC,LocalNetworkAccessChecksWebSockets']
def add(route,extra):
    p=ROOT+route.request.url.split('/race/')[0][0:0]+'/race/'+route.request.url.split('/race/')[1].split('?')[0]
    return open(p).read()+extra
def open_page(b,url,draw=False,w=390,h=743,touch=True,init=None,ctx=None,swap=None,wait=True,**kw):
    c=ctx or b.new_context(viewport={'width':w,'height':h},has_touch=touch,is_mobile=touch,permissions=['microphone'],**kw);g=c.new_page();g.errs=[]
    g.on('pageerror',lambda e:g.errs.append(str(e)[:300]))
    if init:g.add_init_script(init)
    def js(r):
        name=r.request.url.split('/race/')[1].split('?')[0];s=open(ROOT+'/race/'+name).read()
        if name=='drive.js':s+=PROBE
        if name=='scene.js' and not draw:assert ' present(t,dt)\n}' in s;s=s.replace(' present(t,dt)\n}',' pace.tick(dt,auto,level==="low");if(window.__draw)present(t,dt)\n}')
        for a,z in (swap or {}).get(name,[]):assert a in s,(name,a[:60]);s=s.replace(a,z)
        r.fulfill(content_type='text/javascript',body=s)
    g.route(lambda u:any(u.split('?')[0].endswith('/race/'+n) for n in {'drive.js','scene.js',*(swap or {})}),js)
    g.goto(url)
    if wait:ready(g)
    return g
def ready(g):g.wait_for_function("document.querySelector('#boot')?.hidden",timeout=120000,polling=200)
results=[]
def check(name,ok,note=''):
    results.append((name,bool(ok),str(note)));print(('PASS ' if ok else 'FAIL ')+name+('  '+str(note) if note!='' else ''),flush=True)
def done():
    bad=[r for r in results if not r[1]];print(f'{len(results)-len(bad)} passed, {len(bad)} failed');sys.exit(1 if bad else 0)
