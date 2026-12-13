<?php
header('Content-Type: application/json');
header('Cache-Control: no-store');
function reply($status, $body) {
    http_response_code($status);
    echo json_encode($body);
    exit;
}
if (!in_array(parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH), ['/api/php-quote', '/api/php-quote.php'], true)) reply(404, ['error'=>'not_found']);
if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    header('Allow: POST');
    reply(405, ['error'=>'method_not_allowed']);
}
if (trim(explode(';', $_SERVER['CONTENT_TYPE'] ?? '')[0]) !== 'application/json') reply(415, ['error'=>'expected_json']);
$raw = file_get_contents('php://input', false, null, 0, 4097);
if (strlen($raw) > 4096) reply(413, ['error'=>'body_too_large']);
$in = json_decode($raw, true);
if (!is_array($in) || count($in) !== 3 || !isset($in['sku'], $in['quantity'], $in['coupon']) || !is_string($in['sku']) || !is_int($in['quantity']) || !is_string($in['coupon'])) reply(400, ['error'=>'invalid_input']);
$catalog = ['notebook'=>[2500,10], 'pen'=>[500,30], 'bag'=>[8500,5]];
if (!isset($catalog[$in['sku']])) reply(404, ['error'=>'unknown_product']);
[$price,$stock] = $catalog[$in['sku']];
$q = $in['quantity'];
if ($q < 1 || $q > 20) reply(422, ['error'=>'invalid_quantity']);
if ($q > $stock) reply(409, ['error'=>'insufficient_stock']);
$subtotal = $price * $q;
if ($in['coupon'] !== '' && $in['coupon'] !== 'SAVE10') reply(422, ['error'=>'invalid_coupon']);
$discount = $in['coupon'] === 'SAVE10' ? intdiv($subtotal, 10) : 0;
reply(200, ['sku'=>$in['sku'], 'quantity'=>$q, 'subtotal'=>$subtotal, 'discount'=>$discount, 'total'=>$subtotal-$discount, 'currency'=>'GHS']);
