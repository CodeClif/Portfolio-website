import http.server, threading, pathlib, functools, re, os, sys
from playwright.sync_api import sync_playwright
class Handler(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*args): pass
    def do_GET(self):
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
    page.goto(url); page.get_by_role('button',name='Save site for offline reading').wait_for(timeout=15000)
    page.get_by_role('button',name='Save site for offline reading').click();page.get_by_role('button',name='Update offline copy').wait_for(timeout=60000)
    page.wait_for_function('document.querySelector("#offlineStatus").textContent.match(/\\d+ pages/)')
    print(base or '/',page.locator('#offlineStatus').inner_text(),flush=True)
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    # Offline update failure leaves a complete previous copy.
    server.fail_asset=True;page.get_by_role('button',name='Update offline copy').click();page.get_by_text('Update failed. Your previous copy is still saved.').wait_for(timeout=30000);server.fail_asset=False
    context.set_offline(True)
    page.goto(url+'posts/notes-on-postgis/');print('article',page.title(),flush=True);assert 'PostGIS' in page.title();assert page.locator('article.article-body').count() == 1
    page.goto(url+'cv/');assert 'Curriculum Vitae' in page.title();page.locator('img[data-cv-preview]').evaluate_all('(els)=>{els.forEach(e=>e.loading="eager")}');page.wait_for_function('Array.from(document.querySelectorAll("img[data-cv-preview]")).every(i=>i.complete&&i.naturalWidth>0)');print('CV screenshots loaded',flush=True)
    page.goto(url+'projects/pumply/');page.locator('img').evaluate_all('(els)=>{els.forEach(e=>e.loading="eager")}');page.wait_for_function('Array.from(document.images).every(i=>i.complete&&i.naturalWidth>0)');print('project images loaded',flush=True)
    page.goto(url);page.locator('#offlineStatus').wait_for();page.wait_for_function('document.querySelector("#offlineStatus").textContent.includes("Offline copy saved")');page.locator('#askInput').fill('PostGIS');page.locator('#askAnswers a').first.wait_for(timeout=15000);print('offline search works',flush=True)
    page.goto(url+'nonexistent-test-page/');assert page.get_by_text('This page isn’t saved yet.').is_visible();print('uncached fallback works',flush=True)
    assert not errors, errors
    context.close()
  browser.close()
print('PASS: 2 deployment scopes, full offline reading flow')
