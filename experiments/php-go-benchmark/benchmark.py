import concurrent.futures as cf
import http.client, json, math, os, statistics, subprocess, time
from pathlib import Path

ROOT=Path(__file__).resolve().parent
EXPECTED={'count':333,'total':sum((i*17)%1000 for i in range(3,1001,3))}
N=500

def request(port):
    start=time.perf_counter()
    conn=http.client.HTTPConnection('127.0.0.1',port,timeout=5)
    try:
        conn.request('GET','/api/report',headers={'Connection':'close'})
        res=conn.getresponse(); data=json.loads(res.read())
        if res.status!=200 or data!=EXPECTED: raise RuntimeError(f'Incorrect response: {res.status} {data}')
        return (time.perf_counter()-start)*1000
    finally: conn.close()

def measure(port,workers):
    start=time.perf_counter()
    with cf.ThreadPoolExecutor(max_workers=workers) as pool:
        times=list(pool.map(lambda _: request(port),range(N)))
    elapsed=time.perf_counter()-start
    return {'requests_per_second':round(N/elapsed,1),'p50_ms':round(statistics.median(times),3),'p95_ms':round(sorted(times)[math.ceil(.95*N)-1],3)}

def main():
    subprocess.run(['go','build','-o','report-server','main.go'],cwd=ROOT,check=True)
    ports={'php':18181,'go':18182}; processes=[]
    try:
        processes.append(subprocess.Popen(['php','-S','127.0.0.1:18181','router.php'],cwd=ROOT,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL))
        processes.append(subprocess.Popen([str(ROOT/'report-server')],cwd=ROOT,env={**os.environ,'PORT':'18182','GOMAXPROCS':'1'},stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL))
        for port in ports.values():
            for i in range(50):
                try: request(port); break
                except OSError: time.sleep(.1)
            else: raise RuntimeError('server failed to start')
            for _ in range(50): request(port)
        results=[]
        for workers in (1,8):
            for trial in range(3):
                for lang in (('php','go') if trial%2==0 else ('go','php')):
                    results.append({'language':lang,'concurrency':workers,'trial':trial+1,**measure(ports[lang],workers)})
        print(json.dumps({'expected':EXPECTED,'requests_per_trial':N,'results':results},indent=2))
    finally:
        for p in processes: p.terminate()
        for p in processes: p.wait(timeout=5)
if __name__=='__main__': main()
