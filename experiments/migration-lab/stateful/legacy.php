<?php
header('Content-Type: application/json');header('Cache-Control: no-store');
function send($n,$v){http_response_code($n);echo json_encode($v);exit;}
function fail($n,$s){send($n,['error'=>$s]);}
try {
$db=new PDO('sqlite:'.getenv('DB_PATH'));$db->setAttribute(PDO::ATTR_ERRMODE,PDO::ERRMODE_EXCEPTION);$db->exec('PRAGMA busy_timeout=5000');
$auth=$_SERVER['HTTP_AUTHORIZATION']??'';if(!str_starts_with($auth,'Bearer ')||strlen($auth)<=7)fail(401,'unauthorized');
$q=$db->prepare('SELECT owner FROM sessions WHERE token_hash=? AND expires_at>?');$q->execute([hash('sha256',substr($auth,7)),time()]);$owner=$q->fetchColumn();if($owner===false)fail(401,'unauthorized');
$path=parse_url($_SERVER['REQUEST_URI'],PHP_URL_PATH);$id=0;if($path!=='/api/orders'){if(!preg_match('~^/api/orders/([0-9]+)$~D',$path,$m)||($id=filter_var($m[1],FILTER_VALIDATE_INT))===false||$id<1)fail(404,'not_found');}
$method=$_SERVER['REQUEST_METHOD'];
if($method==='GET'&&$id===0){$q=$db->prepare('SELECT id,sku,quantity FROM orders WHERE owner=? ORDER BY id');$q->execute([$owner]);send(200,$q->fetchAll(PDO::FETCH_ASSOC));}
if($method==='DELETE'&&$id>0){$q=$db->prepare('DELETE FROM orders WHERE id=? AND owner=?');$q->execute([$id,$owner]);if(!$q->rowCount())fail(404,'not_found');send(200,['deleted'=>true]);}
if(!(($method==='POST'&&$id===0)||($method==='PUT'&&$id>0)))fail(405,'method_not_allowed');
if(trim(explode(';',$_SERVER['CONTENT_TYPE']??'')[0])!=='application/json')fail(415,'expected_json');
$raw=file_get_contents('php://input',false,null,0,4097);if(strlen($raw)>4096)fail(413,'body_too_large');$in=json_decode($raw,true);
if(!is_array($in)||count($in)!==2||!isset($in['sku'],$in['quantity'])||!is_string($in['sku'])||!in_array($in['sku'],['pen','bag','notebook'],true)||!is_int($in['quantity'])||$in['quantity']<1||$in['quantity']>20)fail(422,'invalid_input');
if($method==='POST'){$q=$db->prepare('INSERT INTO orders(owner,sku,quantity) VALUES(?,?,?)');$q->execute([$owner,$in['sku'],$in['quantity']]);$id=(int)$db->lastInsertId();$status=201;}else{$q=$db->prepare('UPDATE orders SET sku=?,quantity=? WHERE id=? AND owner=?');$q->execute([$in['sku'],$in['quantity'],$id,$owner]);if(!$q->rowCount())fail(404,'not_found');$status=200;}
send($status,['id'=>$id,'sku'=>$in['sku'],'quantity'=>$in['quantity']]);
}catch(Throwable $e){fail(500,'database_error');}
