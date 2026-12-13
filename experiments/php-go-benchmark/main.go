package main

import (
 "encoding/json"
 "net/http"
 "os"
 "time"
)

type Result struct {
 Count int `json:"count"`
 Total int `json:"total"`
}
func report() Result {
 result := Result{}
 for i:=1;i<=1000;i++ { if i%3==0 { result.Count++; result.Total += (i*17)%1000 } }
 return result
}
func main(){
 port:=os.Getenv("PORT");if port==""{port="8080"}
 mux:=http.NewServeMux()
 mux.HandleFunc("GET /api/report",func(w http.ResponseWriter,r *http.Request){w.Header().Set("Content-Type","application/json");json.NewEncoder(w).Encode(report())})
 s:=http.Server{Addr:"127.0.0.1:"+port,Handler:mux,ReadHeaderTimeout:5*time.Second}
 if err:=s.ListenAndServe();err!=nil{panic(err)}
}
