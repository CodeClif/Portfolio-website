"""Layout, touch sizes, keyboard and contrast on a range of screen sizes. Emulated sizes, not devices."""
from harness import *
SIZES=[('oldest phone, tall',320,480,1),('340 wide',340,700,1),('355 wide',355,700,1),('356 wide',356,700,1),('small phone',320,568,1),('Android 360',360,640,1),('phone',390,743,1),('tall phone',412,915,1),('small landscape',568,320,1),('landscape',844,390,1),('tablet',820,1180,1),('tablet landscape',1180,820,1),('laptop',1366,768,0),('narrow window',430,780,0)]
BOX="""()=>{const vis=e=>{const r=e.getBoundingClientRect(),s=getComputedStyle(e);return r.width>0&&r.height>0&&s.visibility!=='hidden'&&!e.closest('[hidden]')&&+s.opacity>0};const out=[];
for(const e of document.querySelectorAll('button,a,input,#pad')){if(!vis(e))continue;const r=e.getBoundingClientRect();out.push({n:e.id||e.getAttribute('aria-label')||e.textContent.trim().slice(0,18),w:Math.round(r.width),h:Math.round(r.height),x:Math.round(r.left),y:Math.round(r.top),r:Math.round(r.right),b:Math.round(r.bottom),label:!!(e.getAttribute('aria-label')||e.textContent.trim()||e.labels?.length||e.placeholder)})}return out}"""
with sync_playwright() as p:
    s=serve();U=f'http://127.0.0.1:{s.server_port}/race/';b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=ARGS);small={};out=[];hit=[];nolabel=set()
    for name,w,h,t in SIZES:
        g=open_page(b,U,w=w,h=h,touch=bool(t));tap=lambda q:g.evaluate("q=>document.querySelector(q).click()",q)
        def look(scr):
            B=g.evaluate(BOX)
            for e in B:
                if min(e['w'],e['h'])<44 and t:small.setdefault((scr,e['n']),[]).append((name,e['w'],e['h']))
                inside=g.evaluate("([x,y,r,b])=>{const c=document.querySelector('.card:not([hidden])');return x>=-1&&r<=innerWidth+1&&(y>=-1&&b<=innerHeight+1||!!c&&c.scrollHeight>c.clientHeight)}",[e['x'],e['y'],e['r'],e['b']])
                if not inside:out.append((name,scr,e['n'],e['x'],e['y'],e['r'],e['b']))
                if not e['label']:nolabel.add((scr,e['n']))
            for i,a in enumerate(B):
                for c in B[i+1:]:
                    ox=min(a['r'],c['r'])-max(a['x'],c['x']);oy=min(a['b'],c['b'])-max(a['y'],c['y'])
                    if ox>4 and oy>4 and scr=='race':hit.append((name,scr,a['n'],c['n']))
        look('home');tap('#garage');g.wait_for_timeout(100);look('garage');tap('#totune');look('tune');tap('#save');tap('#drivecar');tap('#settings');look('settings');tap('#done');tap('#friends');look('friends');tap('#multi .back');tap('#solo');g.wait_for_function("__g.elapsed>.5",timeout=30000);g.evaluate("__g.me.item=1;__g.me.rounds=3");g.wait_for_timeout(200);look('race');tap('#pause');look('paused');g.evaluate("__g.me.z=1e4;document.querySelector('#resume').click()");g.wait_for_function("__g.screen==='result'",timeout=30000);look('result');g.context.close()
    check('Every control is on screen or can be scrolled to',not out,out[:6]);check('Race controls never overlap',not hit,hit[:5]);check('Every control has a name for screen readers',not nolabel,list(nolabel))
    print('UNDER 44 px:',{f'{k[0]}/{k[1]}':v[0] for k,v in small.items()})
    # keyboard only
    g=open_page(b,U,w=1366,h=768,touch=False);seen=[]
    for _ in range(8):g.keyboard.press('Tab');seen.append(g.evaluate("[document.activeElement.id||document.activeElement.getAttribute('aria-label')||document.activeElement.textContent.trim(),getComputedStyle(document.activeElement).outlineStyle]"))
    check('Menus work from the keyboard with a visible focus ring',any(x[0]=='solo' for x in seen) and all(x[1]!='none' for x in seen[:7]),seen)
    g.keyboard.press('Escape');g.evaluate("document.activeElement.blur()");g.keyboard.press('Enter');g.wait_for_function("__g.elapsed>.5",timeout=30000);v=g.evaluate("__g.me.x");g.keyboard.down('KeyD');g.keyboard.down('Space');g.wait_for_timeout(900);r=g.evaluate("[__g.me.x,__g.me.power]");g.keyboard.up('KeyD');g.keyboard.up('Space');check('Keyboard steers and boosts together',r[0]>v+.1 and r[1],r)
    r=g.evaluate("""()=>{const lum=c=>{const [r,g,b]=c.match(/[\\d.]+/g).map(v=>{v/=255;return v<=.03928?v/12.92:((v+.055)/1.055)**2.4});return .2126*r+.7152*g+.0722*b};const k=(a,b)=>{const x=lum(a),y=lum(b);return +((Math.max(x,y)+.05)/(Math.min(x,y)+.05)).toFixed(1)};return {gold:k(getComputedStyle(document.querySelector('.gold')).color,getComputedStyle(document.querySelector('.gold')).backgroundColor),muted:k('rgb(219,201,183)','rgb(23,16,13)')}}""");check('Menu text contrast at least 4.5 to 1',min(r.values())>=4.5,r)
    b.close();done()
