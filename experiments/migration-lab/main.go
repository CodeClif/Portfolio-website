package main

import (
 "encoding/json"
 "io"
 "net/http"
 "os"
 "strings"
 "time"
)

type Product struct { Price int; Stock int }
var catalog=map[string]Product{"notebook":{2500,10},"pen":{500,30},"bag":{8500,5}}
type Input struct { SKU string `json:"sku"`; Quantity int `json:"quantity"`; Coupon string `json:"coupon"` }
type Output map[string]any
func quote(in Input)(int,Output){
 p,ok:=catalog[in.SKU]
 if !ok{return 404,Output{"error":"unknown_product"}}
 if in.Quantity<1||in.Quantity>20{return 422,Output{"error":"invalid_quantity"}}
 if in.Quantity>p.Stock{return 409,Output{"error":"insufficient_stock"}}
 subtotal:=p.Price*in.Quantity
 discount:=0
 switch in.Coupon {case "":case "SAVE10":discount=subtotal/10;default:return 422,Output{"error":"invalid_coupon"}}
 return 200,Output{"sku":in.SKU,"quantity":in.Quantity,"subtotal":subtotal,"discount":discount,"total":subtotal-discount,"currency":"GHS"}
}
func reply(w http.ResponseWriter,status int,out Output){w.Header().Set("Content-Type","application/json");w.Header().Set("Cache-Control","no-store");w.WriteHeader(status);json.NewEncoder(w).Encode(out)}
func handler(w http.ResponseWriter,r *http.Request){
 if r.URL.Path!="/api/quote"{reply(w,404,Output{"error":"not_found"});return}
 if r.Method!="POST"{w.Header().Set("Allow","POST");reply(w,405,Output{"error":"method_not_allowed"});return}
 if strings.TrimSpace(strings.Split(r.Header.Get("Content-Type"),";")[0])!="application/json"{reply(w,415,Output{"error":"expected_json"});return}
 data,err:=io.ReadAll(http.MaxBytesReader(w,r.Body,4096));if err!=nil{reply(w,413,Output{"error":"body_too_large"});return}
 var fields map[string]json.RawMessage
 if json.Unmarshal(data,&fields)!=nil||len(fields)!=3{reply(w,400,Output{"error":"invalid_input"});return}
 var in Input
 for _,f:=range []struct{key string; dest any}{{"sku",&in.SKU},{"quantity",&in.Quantity},{"coupon",&in.Coupon}}{
  raw,ok:=fields[f.key];if !ok||string(raw)=="null"||json.Unmarshal(raw,f.dest)!=nil{reply(w,400,Output{"error":"invalid_input"});return}
 }
 status,out:=quote(in);reply(w,status,out)
}
func main(){port:=os.Getenv("PORT");if port==""{port="8080"};s:=http.Server{Addr:"127.0.0.1:"+port,Handler:http.HandlerFunc(handler),ReadHeaderTimeout:5*time.Second,ReadTimeout:10*time.Second,WriteTimeout:10*time.Second};if err:=s.ListenAndServe();err!=nil{panic(err)}}
