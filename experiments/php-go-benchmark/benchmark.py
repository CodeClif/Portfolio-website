import concurrent.futures as cf
import http.client, json, math, os, platform, signal, statistics, subprocess, time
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
    return {'requests_per_second':round(N/elapsed,1),'p50_ms':round(statistics.median(times),3),'p95_ms':round(sorted(times)[math.ceil(.95*N)-1],3),'validated':len(times)}

def main():
    cpus=sorted(os.sched_getaffinity(0))
    subprocess.run(['go','build','-o','report-server','main.go'],cwd=ROOT,check=True)
    ports={'php':18181,'go':18182}; results=[]
    for count in (1,4):
        if len(cpus)<count: continue
        processes=[]
        try:
            affinity=','.join(map(str,cpus[:count])); prefix=['taskset','-c',affinity]
            php_env={**os.environ}; php_env.pop('PHP_CLI_SERVER_WORKERS',None)
            if count>1: php_env['PHP_CLI_SERVER_WORKERS']=str(count)
            commands={'php':(prefix+['php','-d','opcache.enable_cli=1','-S','127.0.0.1:18181','router.php'],php_env),'go':(prefix+[str(ROOT/'report-server')],{**os.environ,'PORT':'18182','GOMAXPROCS':str(count)})}
            for cmd,env in commands.values():
                processes.append(subprocess.Popen(cmd,cwd=ROOT,env=env,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,start_new_session=True))
            for port in ports.values():
                for i in range(50):
                    try: request(port); break
                    except OSError: time.sleep(.1)
                else: raise RuntimeError('server failed to start')
                for _ in range(50): request(port)
            for workers in (1,8):
                for trial in range(3):
                    for lang in (('php','go') if trial%2==0 else ('go','php')):
                        results.append({'language':lang,'server_cpus':count,'concurrency':workers,'trial':trial+1,**measure(ports[lang],workers)})
        finally:
            for p in processes:
                try: os.killpg(p.pid,signal.SIGTERM)
                except ProcessLookupError: pass
            for p in processes: p.wait(timeout=5)
    meta={'go':subprocess.check_output(['go','version'],text=True).strip(),'php':subprocess.check_output(['php','-v'],text=True).splitlines()[0],'platform':platform.platform(),'cpu':next((line.split(':',1)[1].strip() for line in Path('/proc/cpuinfo').read_text().splitlines() if line.startswith('model name')),'unknown'),'cpu_quota':Path('/sys/fs/cgroup/cpu.max').read_text().strip() if Path('/sys/fs/cgroup/cpu.max').exists() else 'unknown','php_server':'PHP CLI development server; OPcache enabled for CLI; 1 or 4 workers','go_server':'net/http; GOMAXPROCS matches CPU affinity','transport':'HTTP loopback, new connection per request','client':'Python http.client; same host; shares CPU resources','warmup_per_server_per_config':50}
    print(json.dumps({'environment':meta,'expected':EXPECTED,'requests_per_trial':N,'results':results},indent=2))
if __name__=='__main__': main()
