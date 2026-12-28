import http.server, threading, pathlib, functools, re, os, sys
from playwright.sync_api import sync_playwright
class Handler(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*args): pass
    def do_GET(self):
        if getattr(self.server, 'fail_navigation',False) and self.path.endswith('/posts/notes-on-postgis/'):
            self.send_error(503); return
        if getattr(self.server, 'fail_asset', False) and re.search(r'/downloads/clifford-james-cv.pdf$',self.path):
            self.send_error(503); return
        super().do_GET()
servers=[]
# argv: root of IPFS build, parent of GitHub Pages build directory.
for path in sys.argv[1:3]:
    server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Handler,directory=path));threading.Thread(target=server.serve_forever,daemon=True).start();servers.append(server)
with sync_playwright() as p:
  engine=os.environ.get('READING_BROWSER','chromium'); browser=getattr(p,engine).launch()
  for server,base in zip(servers,('','/Portfolio-website')):
    url=f'http://127.0.0.1:{server.server_port}{base}/'
    context=browser.new_context(viewport={'width':375,'height':812},is_mobile=True,has_touch=True,device_scale_factor=2)
    page=context.new_page(); errors=[]; page.on('pageerror',lambda err: errors.append(str(err)))
    page.goto(url)
    page.wait_for_function('document.querySelector("#heroTaglineTyped").dataset.typed === "done"')
    assert page.locator('.hero-tagline').get_attribute('aria-label')=='Building things, learning out loud.'
    assert not page.locator('#offlineReading').is_visible()
    assert page.get_by_role('button',name='Save site for offline reading').count()==0
    # The UI is unchanged online; the complete snapshot is downloaded automatically.
    worker_status = """async (action) => {
        const worker=(await navigator.serviceWorker.ready).active;
        return new Promise(resolve=>{const channel=new MessageChannel();
          channel.port1.onmessage=event=>{channel.port1.close();resolve(event.data)};
          worker.postMessage({reading:action,page:location.origin+location.pathname},[channel.port2])});
    }"""
    page.wait_for_function("""async ()=> {
      if(!navigator.serviceWorker.controller)return false;
      return new Promise(resolve=>{const channel=new MessageChannel();
        channel.port1.onmessage=e=>{channel.port1.close();resolve(Boolean(e.data.state?.pages))};
        navigator.serviceWorker.controller.postMessage({reading:'status',page:location.origin+location.pathname},[channel.port2])});
    }""",timeout=60000)
    saved=page.evaluate(worker_status,'status')['state']
    assert saved['pages']>=23
    assert page.evaluate(worker_status,'auto')['state']['savedAt']==saved['savedAt']
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    print(base or '/', 'automatically saved', saved['pages'], 'pages; online indicator hidden',flush=True)
    # Force a failed update at the worker protocol (no UI button) and preserve the original.
    server.fail_asset=True
    assert not page.evaluate(worker_status,'save')['ok']
    server.fail_asset=False
    assert page.evaluate(worker_status,'status')['state']['savedAt']==saved['savedAt']
    server.fail_navigation=True
    page.goto(url+'posts/notes-on-postgis/')
    page.get_by_text('Offline, still learning.').wait_for(timeout=10000)
    server.fail_navigation=False
    page.goto(url)
    assert not page.locator('#offlineReading').is_visible()
    context.set_offline(True)
    page.get_by_text('Offline, still learning.').wait_for(timeout=10000)
    page.wait_for_function('document.querySelector("#offlineStatus").textContent.includes("pages saved")')
    assert not page.locator('.hero-tagline-live').is_visible()
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    print('connection lost: tagline switched to offline and timestamp',flush=True)
    page.goto(url+'posts/notes-on-postgis/');print('article',page.title(),flush=True);assert 'PostGIS' in page.title();assert page.locator('article.article-body').count() == 1
    page.goto(url+'cv/');assert 'Curriculum Vitae' in page.title();page.locator('img[data-cv-preview]').evaluate_all('(els)=>{els.forEach(e=>e.loading="eager")}');page.wait_for_function('Array.from(document.querySelectorAll("img[data-cv-preview]")).every(i=>i.complete&&i.naturalWidth>0)');print('CV screenshots loaded',flush=True)
    page.goto(url+'projects/pumply/');page.locator('img').evaluate_all('(els)=>{els.forEach(e=>e.loading="eager")}');page.wait_for_function('Array.from(document.images).every(i=>i.complete&&i.naturalWidth>0)');print('project images loaded',flush=True)
    page.goto(url);page.get_by_text('Offline, still learning.').wait_for();page.wait_for_function('document.querySelector("#offlineStatus").textContent.includes("pages saved")');page.locator('#askInput').fill('PostGIS');page.locator('#askAnswers a').first.wait_for(timeout=15000);print('offline search works',flush=True)
    page.goto(url+'nonexistent-test-page/');assert page.get_by_text('This page isn’t saved yet.').is_visible();print('uncached fallback works',flush=True)
    page.goto(url)
    context.set_offline(False)
    page.locator('.hero-tagline-live').wait_for(timeout=10000)
    assert not page.locator('#offlineReading').is_visible()
    print('reconnected: original tagline restored',flush=True)
    assert not errors, errors
    context.close()
  browser.close()
print('PASS: 2 deployment scopes, full offline reading flow')
