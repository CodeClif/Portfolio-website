<?php
if ($_SERVER['REQUEST_METHOD'] !== 'GET' || parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH) !== '/api/report') {
    http_response_code(404); exit;
}
$count = 0; $total = 0;
for ($i = 1; $i <= 1000; $i++) {
    if ($i % 3 === 0) { $count++; $total += ($i * 17) % 1000; }
}
header('Content-Type: application/json');
echo json_encode(['count' => $count, 'total' => $total]);
