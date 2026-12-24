"""Menus and race buttons: back goes back one step, swipes, restart, sound switch, and the flip button on real jumps."""
from harness import *
with sync_playwright() as p:
    s=serve();U=f'http://127.0.0.1:{s.server_port}/race/';b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=ARGS)
    g=open_page(b,U);tap=lambda q:g.evaluate("q=>document.querySelector(q).click()",q);scr=lambda:g.evaluate("__g.screen");text=lambda q:g.evaluate("q=>document.querySelector(q).textContent",q)
    r=[]
    for way in(['#garage'],['#friends']):
        for q in way:tap(q)
        a=scr();tap('#exit');r.append((a,scr(),g.url==U))
    check('Back arrow returns to the menu instead of leaving the game',r==[('cars','home',True),('multi','home',True)],r)
    def swipe(d):g.evaluate("d=>{const c=document.querySelector('#home:not([hidden]),#cars:not([hidden])'),e=(t,x)=>c.dispatchEvent(new PointerEvent(t,{bubbles:true,clientX:x,clientY:300}));e('pointerdown',200);e('pointerup',200+d)}",d)
    a=text('.track b');swipe(-90);c=text('.track b');swipe(90);d=text('.track b');swipe(20);check('Swipe changes track both ways, a small slip does not',a!=c and a==d==text('.track b'),(a,c))
    tap('#garage');a=text('#carname');swipe(-90);check('Swipe changes car',a!=text('#carname'));swipe(90);tap('#totune');tap('.tuner button');k=g.evaluate("localStorage.getItem('redline.kit')");check('Tuning is saved as you change it',k=='[1,2,1]' and '1 point left' in text('#points'),(k,text('#points')));tap('.tuner button:last-child');tap('#save');tap('#exit')
    tap('#settings');a=g.get_attribute('#sound2','aria-checked');tap('#sound2');c=g.get_attribute('#sound2','aria-checked');tap('#sound2');tap('#done');check('Sound switch',(a,c)==('true','false'))
    tap('#garage');tap('#drivecar');check('Race straight from the garage',scr()=='race');g.wait_for_function("__g.elapsed>1.5",timeout=60000);tap('#pause');tap('#restart');r=g.evaluate("[__g.screen,__g.elapsed,__g.cars.length]");check('Restart begins a fresh race',r[0]=='race' and r[1]<-2 and r[2]==5,r)
    # Drive three whole tracks alone. Press the button whenever it lights up, let go after one turn.
    RUN="""n=>new Promise(done=>{document.querySelector('#solo').click();const G=__g,P=G.cars;const acts=document.querySelector('#acts'),b=document.querySelector('[data-input=brake]'),out={lit:0,flips:0,flops:0,dark:0};G.launch([P.find(c=>!c.bot)],G.me.id,n);const m=G.me,call=document.querySelector('#call');let was=false,held=false,last=0,t=performance.now(),said='';
     const key=(c,on)=>on?onkeydown(new KeyboardEvent('keydown',{code:c})):onkeyup(new KeyboardEvent('keyup',{code:c}));
     while(G.screen==='race'&&!m.done&&G.elapsed<100){t+=16.7;const s=m.x*.5+m.vx*.25;key('ArrowLeft',s>.4);key('ArrowRight',s<-.4);const before=m.trick,sp=m.spun;G.frame(t);const lit=acts.classList.contains('fly');if(lit&&!was){out.lit++;b.onpointerdown({preventDefault(){},pointerId:9});held=true}if(held&&m.spun>4){dispatchEvent(new PointerEvent('pointerup',{pointerId:9}));held=false}was=lit;if(call.textContent!==said||performance.now()<0){said=call.textContent}if(before&&!m.trick){if(m.fuel!==undefined&&sp>5.5)out.flips++;else out.flops++}}
     done(out)})"""
    for n in range(3):
        r=g.evaluate(RUN,n);check(f'Track {n+1}: the flip button lights on the big jumps and pressing it lands a flip',r['lit']>=3 and r['flips']>=r['lit']-1 and r['flops']<=1,r)
    check('After the first flip the reminder stops',g.evaluate("localStorage.getItem('redline.flipped')")=='1')
    deals=set()
    for i in range(8):g.evaluate("document.querySelector('#solo').click()");deals.add(tuple(g.evaluate("__g.cars.map(c=>c.name+(c.react||0))")))
    check('Rivals change places and reactions from race to race',len(deals)>=5,len(deals))
    r=g.evaluate('''()=>{const G=__g,m=G.me,f=G.cars.find(c=>c.bot);f.z=m.z+60;let t=performance.now();const now=()=>G.frame(t+=16),q=s=>document.querySelector(s);G.world.events.push({k:'mark',i:m.i,x:0,y:0,z:m.z,by:f.id,n:1});now();now();const a=[q('#foe').hidden,q('#foe b').textContent===f.name,q('#foe span').textContent];G.world.events.push({k:'wreck',i:f.i,x:0,y:0,z:f.z,by:m.id});now();now();return [...a,q('#foe').hidden,q('#call').textContent]}''')
    check('Whoever hits you is named and tracked, and wrecking them is payback',r[0]==False and r[1] and r[2].startswith('▲') and r[3] and r[4]=='Payback',r)
    check('No page errors',not g.errs,g.errs[:2]);b.close();done()
