package main

import (
 "encoding/json"
 "fmt"
 "io"
 "net/http"
 "net/http/httptest"
 "os"
 "runtime"
 "sort"
 "sync"
 "time"
)
const jobs=120
const capacity=4
const serviceTime=15*time.Millisecond
type Sample struct { Status int `json:"status"`; MS float64 `json:"ms"` }
type Result struct { Mode string `json:"mode"`; Concurrency int `json:"concurrency"`; Trial int `json:"trial"`; Requests int `json:"requests"`; OK int `json:"ok"`; Rejected int `json:"rejected"`; Errors int `json:"errors"`; RPS float64 `json:"rps"`; Goodput float64 `json:"goodput"`; P95OK *float64 `json:"p95_ok_ms"`; P95All float64 `json:"p95_all_ms"` }
func percentile(v []float64)*float64{if len(v)==0{return nil};sort.Float64s(v);x:=v[(95*len(v)+99)/100-1];return &x}
func service(mode string) http.Handler{
 slots:=make(chan struct{},capacity)
 return http.HandlerFunc(func(w http.ResponseWriter,r *http.Request){
  if mode=="reject"{select{case slots<-struct{}{}:default:w.Header().Set("Retry-After","1");http.Error(w,"busy",503);return}}else{select{case slots<-struct{}{}:case <-r.Context().Done():return}}
  defer func(){<-slots}()
  select{case <-time.After(serviceTime):w.Write([]byte("ok"));case <-r.Context().Done():}
 })
}
func run(mode string,concurrency,trial int) Result{
 srv:=httptest.NewServer(service(mode));defer srv.Close()
 client:=&http.Client{Timeout:3*time.Second,Transport:&http.Transport{MaxIdleConns:32,MaxIdleConnsPerHost:32}};defer client.CloseIdleConnections()
 for i:=0;i<4;i++{r,e:=client.Get(srv.URL);if e==nil{io.Copy(io.Discard,r.Body);r.Body.Close()}}
 work:=make(chan int,jobs);samples:=make(chan Sample,jobs)
 for i:=0;i<jobs;i++{work<-i};close(work)
 var wg sync.WaitGroup;start:=time.Now()
 for i:=0;i<concurrency;i++{wg.Add(1);go func(){defer wg.Done();for range work{t:=time.Now();r,e:=client.Get(srv.URL);status:=0;if e==nil{b,err:=io.ReadAll(r.Body);r.Body.Close();if err==nil&&(r.StatusCode!=200||string(b)=="ok"){status=r.StatusCode}};samples<-Sample{status,float64(time.Since(t).Microseconds())/1000}}}()}
 wg.Wait();elapsed:=time.Since(start).Seconds();close(samples)
 out:=Result{Mode:mode,Concurrency:concurrency,Trial:trial,Requests:jobs,RPS:float64(jobs)/elapsed};all:=[]float64{};ok:=[]float64{}
 for s:=range samples{all=append(all,s.MS);switch s.Status{case 200:out.OK++;ok=append(ok,s.MS);case 503:out.Rejected++;default:out.Errors++}}
 out.Goodput=float64(out.OK)/elapsed;out.P95OK=percentile(ok);out.P95All=*percentile(all);return out
}
func main(){results:=[]Result{};for _,n:=range []int{2,8,16}{for t:=1;t<=3;t++{modes:=[]string{"queue","reject"};if t%2==0{modes=[]string{"reject","queue"}};for _,m:=range modes{r:=run(m,n,t);if r.OK+r.Rejected+r.Errors!=jobs||r.Errors!=0{fmt.Fprintln(os.Stderr,"unexpected failure",r);os.Exit(1)};results=append(results,r)}}};json.NewEncoder(os.Stdout).Encode(map[string]any{"go":runtime.Version(),"os":runtime.GOOS,"arch":runtime.GOARCH,"logical_cpus":runtime.NumCPU(),"capacity":capacity,"service_ms":15,"results":results})}
