<?php
require_once __DIR__ . '/../config.php';
require_once __DIR__ . '/../helpers.php';

if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
    json_response(["error" => "Method not allowed"], 405);
}

$userId = require_login();

// mode=incoming -> requests made BY OTHERS on listings this user cooks (cook's dashboard, B3)
// mode=mine     -> requests this user made as a consumer (default)
$mode = $_GET['mode'] ?? 'mine';

if ($mode === 'incoming') {
    $stmt = $pdo->prepare(
        "SELECT r.*, l.title AS listing_title, l.pickup_time, l.pickup_location,
                u.name AS consumer_name
         FROM requests r
         JOIN listings l ON l.id = r.listing_id
         JOIN users u ON u.id = r.consumer_id
         WHERE l.cook_id = ?
         ORDER BY r.requested_at DESC"
    );
    $stmt->execute([$userId]);
} else {
    $stmt = $pdo->prepare(
        "SELECT r.*, l.title AS listing_title, l.pickup_time, l.pickup_location,
                u.name AS cook_name,
                (SELECT id FROM ratings WHERE request_id = r.id) AS rating_id
         FROM requests r
         JOIN listings l ON l.id = r.listing_id
         JOIN users u ON u.id = l.cook_id
         WHERE r.consumer_id = ?
         ORDER BY r.requested_at DESC"
    );
    $stmt->execute([$userId]);
}

json_response($stmt->fetchAll());
