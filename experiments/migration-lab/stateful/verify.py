import hashlib,json,os,secrets,sqlite3,subprocess,tempfile,time,urllib.request,urllib.error
from pathlib import Path
root=Path(__file__).resolve().parent
with tempfile.TemporaryDirectory() as d:
    db=Path(d)/'orders.db';binary=Path(d)/'server';tokens=[secrets.token_hex(32) for _ in range(3)]
    with sqlite3.connect(db) as conn:
        conn.executescript((root/'schema.sql').read_text())
        conn.executemany('INSERT INTO sessions VALUES(?,?,?)',[(hashlib.sha256(t.encode()).hexdigest(),f'user{i}',int(time.time())+(600 if i<2 else -60)) for i,t in enumerate(tokens)])
    subprocess.run(['go','mod','download','github.com/mattn/go-sqlite3'],cwd=root,check=True)
    subprocess.run(['go','build','-o',str(binary),'.'],cwd=root,check=True)
    def start(lang):
        port=18481 if lang=='php' else 18482
        cmd=['php','-S',f'127.0.0.1:{port}','legacy.php'] if lang=='php' else [str(binary)]
        p=subprocess.Popen(cmd,cwd=root,env={**os.environ,'DB_PATH':str(db),'PORT':str(port)},stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
        for _ in range(100):
            try: call(lang,'GET',token=tokens[0]);return p
            except OSError: time.sleep(.1)
        p.terminate();raise RuntimeError('server failed to start')
    def call(lang,method,path='/api/orders',data=None,token=None):
        port=18481 if lang=='php' else 18482
        headers={'Content-Type':'application/json'}
        if token is not None: headers['Authorization']='Bearer '+token
        req=urllib.request.Request(f'http://127.0.0.1:{port}'+path,data=json.dumps(data).encode() if data is not None else None,headers=headers,method=method)
        try:
            with urllib.request.urlopen(req,timeout=5) as r:return r.status,json.load(r)
        except urllib.error.HTTPError as e:return e.code,json.load(e)
    ps={}
    def check(label,actual,expected):
        assert actual==expected,(label,actual,expected)
        print('PASS',label,flush=True)
    try:
        ps['php']=start('php');ps['go']=start('go');a,b,expired=tokens
        check('PHP rejects missing session',call('php','GET'),(401,{'error':'unauthorized'}))
        check('Go rejects expired session',call('go','GET',token=expired),(401,{'error':'unauthorized'}))
        status,order=call('php','POST',data={'sku':'pen','quantity':2},token=a)
        assert status==201 and order['sku']=='pen';oid=order['id'];path=f'/api/orders/{oid}'
        print('PASS PHP creates persisted order',flush=True)
        check('Go reads PHP order with same session',call('go','GET',token=a),(200,[order]))
        check('Go isolates other owner',call('go','GET',token=b),(200,[]))
        check('Go rejects cross-owner mutation',call('go','PUT',path,{'sku':'bag','quantity':1},b),(404,{'error':'not_found'}))
        updated={'id':oid,'sku':'bag','quantity':1}
        check('Go updates legacy order',call('go','PUT',path,{'sku':'bag','quantity':1},a),(200,updated))
        check('PHP rollback reads Go update',call('php','GET',token=a),(200,[updated]))
        ps['go'].terminate();ps['go'].wait(timeout=5);ps['go']=start('go')
        check('Go restart preserves data',call('go','GET',token=a),(200,[updated]))
        check('PHP rejects invalid quantity',call('php','PUT',path,{'sku':'bag','quantity':0},a),(422,{'error':'invalid_input'}))
        check('Go rejects invalid quantity',call('go','PUT',path,{'sku':'bag','quantity':0},a),(422,{'error':'invalid_input'}))
        check('PHP deletes Go-updated order',call('php','DELETE',path,token=a),(200,{'deleted':True}))
        check('Go sees deletion',call('go','GET',token=a),(200,[]))
        print('13/13 stateful migration checks passed')
    finally:
        for p in ps.values():p.terminate()
        for p in ps.values():p.wait(timeout=5)
