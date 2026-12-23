"""The unmodified game in Firefox and in WebKitGTK (the engine family of Safari, not Safari itself), drawing for real
on a software renderer. python3 engines.py firefox|webkit URL"""
import sys,time,os,json
from selenium import webdriver
kind=sys.argv[1]
from harness import serve,check,done
s=serve();U=(sys.argv[2] if len(sys.argv)>2 else f'http://127.0.0.1:{s.server_port}/race/')
if kind=='firefox':
    from selenium.webdriver.firefox.options import Options;from selenium.webdriver.firefox.service import Service
    o=Options();o.binary_location='/tmp/ff/env/bin/firefox';o.set_preference('webgl.force-enabled',True);o.set_preference('media.autoplay.default',0);o.set_preference('webgl.disable-fail-if-major-performance-caveat',True)
    d=webdriver.Firefox(options=o,service=Service('/tmp/ff/env/bin/geckodriver',log_output='/tmp/gecko.log'))
else:
    from selenium.webdriver.webkitgtk.options import Options;from selenium.webdriver.webkitgtk.service import Service
    o=Options();o.binary_location=os.environ['MINI'];o.add_argument('--automation');o.set_capability('browserName','MiniBrowser')
    d=webdriver.WebKitGTK(options=o,service=Service('/usr/bin/WebKitWebDriver'))
d.set_window_size(420,780);d.set_script_timeout(120)
try:
    print(d.capabilities.get('browserName'),d.capabilities.get('browserVersion'));d.get(U);t=time.time()
    while time.time()-t<200:
        time.sleep(1);b=d.execute_script("return [document.querySelector('#boot').hidden,document.querySelector('#boot').innerText]")
        if b[0] or 'Cannot' in b[1] or 'WebGL' in b[1]:break
    check(kind+' loads the game and draws the menu',b[0],b[1] if not b[0] else f'{time.time()-t:.0f} s');d.save_screenshot(f'/tmp/{kind}1.png')
    if b[0]:
        d.execute_script("window.errs=[];addEventListener('error',e=>errs.push(e.message));document.querySelector('#solo').click()");t=time.time()
        while time.time()-t<150 and int(d.execute_script("return document.querySelector('#speed b').textContent||0"))<60:time.sleep(2)
        d.save_screenshot(f'/tmp/{kind}2.png')
        r=d.execute_script("return [document.body.dataset.screen,document.querySelector('#speed b').textContent,document.querySelector('#gear').textContent,errs]");check(kind+' races',r[0]=='race' and int(r[1])>30 and not r[3],r)
        f=d.execute_async_script("const cb=arguments[arguments.length-1];import('./'+(performance.getEntriesByType('resource').some(e=>e.name.includes('physics.js'))?'physics.js':'physics.mjs')).then(P=>cb(P.fingerprint()),e=>cb(String(e)))");print('physics code in',kind,f)
        gl=d.execute_script("const g=document.createElement('canvas').getContext('webgl2');return [g.getParameter(g.VERSION),g.getParameter(g.MAX_TEXTURE_SIZE),!!window.RTCPeerConnection,HTMLScriptElement.supports?.('importmap')]");print(gl)
finally:d.quit()
done()
