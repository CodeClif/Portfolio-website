package main
import (
 "crypto/sha256"
 "database/sql"
 "encoding/hex"
 "encoding/json"
 "errors"
 "io"
 "net/http"
 "os"
 "strconv"
 "strings"
 "time"
 _ "github.com/mattn/go-sqlite3"
)
type Order struct { ID int64 `json:"id"`; SKU string `json:"sku"`; Quantity int `json:"quantity"` }
type Input struct { SKU string `json:"sku"`; Quantity int `json:"quantity"` }
func send(w http.ResponseWriter,n int,v any){w.Header().Set("Content-Type","application/json");w.Header().Set("Cache-Control","no-store");w.WriteHeader(n);json.NewEncoder(w).Encode(v)}
func fail(w http.ResponseWriter,n int,s string){send(w,n,map[string]string{"error":s})}
func main(){
 db,e:=sql.Open("sqlite3",os.Getenv("DB_PATH")+"?_busy_timeout=5000");if e!=nil{panic(e)};defer db.Close();db.SetMaxOpenConns(1)
 mux:=http.HandlerFunc(func(w http.ResponseWriter,r *http.Request){
 token:=strings.TrimPrefix(r.Header.Get("Authorization"),"Bearer ");if token==""||token==r.Header.Get("Authorization"){fail(w,401,"unauthorized");return}
 sum:=sha256.Sum256([]byte(token));var owner string
 e:=db.QueryRow("SELECT owner FROM sessions WHERE token_hash=? AND expires_at>?",hex.EncodeToString(sum[:]),time.Now().Unix()).Scan(&owner)
 if errors.Is(e,sql.ErrNoRows){fail(w,401,"unauthorized");return};if e!=nil{fail(w,500,"database_error");return}
 path:=r.URL.Path;var id int64
 if path!="/api/orders"{if !strings.HasPrefix(path,"/api/orders/"){fail(w,404,"not_found");return};id,e=strconv.ParseInt(strings.TrimPrefix(path,"/api/orders/"),10,64);if e!=nil||id<1{fail(w,404,"not_found");return}}
 if r.Method=="GET"&&id==0{rows,e:=db.Query("SELECT id,sku,quantity FROM orders WHERE owner=? ORDER BY id",owner);if e!=nil{fail(w,500,"database_error");return};defer rows.Close();out:=[]Order{};for rows.Next(){var o Order;if rows.Scan(&o.ID,&o.SKU,&o.Quantity)!=nil{fail(w,500,"database_error");return};out=append(out,o)};if rows.Err()!=nil{fail(w,500,"database_error");return};send(w,200,out);return}
 if r.Method=="DELETE"&&id>0{res,e:=db.Exec("DELETE FROM orders WHERE id=? AND owner=?",id,owner);if e!=nil{fail(w,500,"database_error");return};n,_:=res.RowsAffected();if n==0{fail(w,404,"not_found");return};send(w,200,map[string]bool{"deleted":true});return}
 if !(r.Method=="POST"&&id==0||r.Method=="PUT"&&id>0){fail(w,405,"method_not_allowed");return}
 if strings.TrimSpace(strings.Split(r.Header.Get("Content-Type"),";")[0])!="application/json"{fail(w,415,"expected_json");return}
 raw,e:=io.ReadAll(http.MaxBytesReader(w,r.Body,4096));if e!=nil{fail(w,413,"body_too_large");return}
 var f map[string]json.RawMessage;var in Input
 if json.Unmarshal(raw,&f)!=nil||len(f)!=2||json.Unmarshal(f["sku"],&in.SKU)!=nil||json.Unmarshal(f["quantity"],&in.Quantity)!=nil||!(in.SKU=="pen"||in.SKU=="bag"||in.SKU=="notebook")||in.Quantity<1||in.Quantity>20{fail(w,422,"invalid_input");return}
 if r.Method=="POST"{res,e:=db.Exec("INSERT INTO orders(owner,sku,quantity) VALUES(?,?,?)",owner,in.SKU,in.Quantity);if e!=nil{fail(w,500,"database_error");return};id,e=res.LastInsertId();if e!=nil{fail(w,500,"database_error");return};send(w,201,Order{id,in.SKU,in.Quantity});return}
 res,e:=db.Exec("UPDATE orders SET sku=?,quantity=? WHERE id=? AND owner=?",in.SKU,in.Quantity,id,owner);if e!=nil{fail(w,500,"database_error");return};n,_:=res.RowsAffected();if n==0{fail(w,404,"not_found");return};send(w,200,Order{id,in.SKU,in.Quantity})
 });s:=http.Server{Addr:"127.0.0.1:"+os.Getenv("PORT"),Handler:mux,ReadHeaderTimeout:5*time.Second,ReadTimeout:10*time.Second,WriteTimeout:10*time.Second};panic(s.ListenAndServe())
}
