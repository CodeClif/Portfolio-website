import json, os, subprocess, tempfile, time, urllib.request, urllib.error
from pathlib import Path
root=Path(__file__).resolve().parent
cases=json.loads((root/'contract.json').read_text())
def request(port,case):
    req=urllib.request.Request(f'http://127.0.0.1:{port}/api/quote',data=json.dumps(case['input']).encode(),headers={'Content-Type':'application/json'})
    try:
        with urllib.request.urlopen(req,timeout=3) as r: return r.status,json.load(r)
    except urllib.error.HTTPError as e: return e.code,json.load(e)
with tempfile.TemporaryDirectory() as temp:
    binary=Path(temp)/'migration-lab'
    subprocess.run(['go','build','-o',str(binary),'.'],cwd=root,check=True)
    processes=[]
    try:
        processes.append(subprocess.Popen(['php','-S','127.0.0.1:18381','legacy.php'],cwd=root,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL))
        processes.append(subprocess.Popen([str(binary)],cwd=root,env={**os.environ,'PORT':'18382'},stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL))
        for port in (18381,18382):
            for i in range(100):
                try: request(port,cases[0]);break
                except OSError: time.sleep(.1)
            else: raise RuntimeError('Server did not start')
        for c in cases:
            legacy=request(18381,c);modern=request(18382,c);expected=(c['status'],c['expected'])
            if legacy!=expected or modern!=expected: raise AssertionError((c['title'],legacy,modern,expected))
            print('PASS',c['title'],c['status'])
        print(f'{len(cases)}/{len(cases)} contract cases passed against both implementations')
    finally:
        for p in processes: p.terminate()
        for p in processes: p.wait(timeout=5)
