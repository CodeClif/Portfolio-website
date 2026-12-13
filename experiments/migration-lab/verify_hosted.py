import json, urllib.request, urllib.error
from pathlib import Path
root=Path(__file__).resolve().parent
cases=json.loads((root/'contract.json').read_text())
base='https://clifcode-migration-lab.vercel.app'
for c in cases:
    for language in ('php','go'):
        req=urllib.request.Request(base+'/api/'+language+'-quote',data=json.dumps(c['input']).encode(),headers={'Content-Type':'application/json','User-Agent':'migration-lab-contract-ci'})
        try:
            with urllib.request.urlopen(req,timeout=25) as r: actual=(r.status,json.load(r))
        except urllib.error.HTTPError as e: actual=(e.code,json.load(e))
        expected=(c['status'],c['expected'])
        if actual!=expected: raise AssertionError((language,c['title'],actual,expected))
    print('PASS hosted PHP + Go',c['title'],flush=True)
print(f'{len(cases)}/{len(cases)} hosted cases passed against both implementations')
