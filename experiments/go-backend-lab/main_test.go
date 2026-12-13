package main

import (
 "net/http"
 "net/http/httptest"
 "strings"
 "testing"
 "time"
 "encoding/json"
)

func TestAPI(t *testing.T) {
 h := newHandler()
 tests := []struct{method,path,body,token string; code int}{
 {"GET","/api/health","","",200},
 {"POST","/api/messages",`{"message":"hello"}`,"",200},
 {"POST","/api/messages",`{"message":""}`,"",422},
 {"POST","/api/messages",`{"message":123}`,"",400},
 {"POST","/api/messages",`{"message":"hi"}{}`,"",400},
 {"POST","/api/messages",`{"message":"hi","extra":1}`,"",400},
 {"POST","/api/messages",`{"message":"`+strings.Repeat("x",5000)+`"}`,"",413},
 {"GET","/api/profile","","",401},
 {"GET","/api/profile","","Bearer demo-token",200},
 {"GET","/api/missing","","",404},
 {"POST","/api/health","","",405},
 {"GET","/api/limited","","",200},
 }
 for _,tt:=range tests {
  t.Run(tt.method+tt.path+tt.body[:min(len(tt.body),20)],func(t *testing.T){
   r:=httptest.NewRequest(tt.method,tt.path,strings.NewReader(tt.body))
   r.Header.Set("Content-Type","application/json")
   r.Header.Set("Authorization",tt.token)
   w:=httptest.NewRecorder()
   h.ServeHTTP(w,r)
   if w.Code!=tt.code {t.Fatalf("got %d want %d: %s",w.Code,tt.code,w.Body)}
   if !json.Valid(w.Body.Bytes()) {t.Fatal("invalid JSON")}
  })
 }
}
func TestMediaType(t *testing.T){
 w:=httptest.NewRecorder()
 newHandler().ServeHTTP(w,httptest.NewRequest(http.MethodPost,"/api/messages",strings.NewReader("hi")))
 if w.Code!=415 {t.Fatal(w.Code)}
}
func TestLimiter(t *testing.T){
 l:=&limiter{}
 now:=time.Now()
 for i:=0;i<5;i++ {if ok,_:=l.allow(now);!ok {t.Fatal("early limit")}}
 if ok,retry:=l.allow(now);ok||retry<1 {t.Fatal("missing limit")}
 if ok,_:=l.allow(now.Add(15*time.Second));!ok {t.Fatal("did not reset")}
}
func TestHome(t *testing.T){
 w:=httptest.NewRecorder()
 newHandler().ServeHTTP(w,httptest.NewRequest("GET","/",nil))
 if w.Code!=200||!strings.Contains(w.Body.String(),"Backend Lab") {t.Fatal("missing UI")}
}
