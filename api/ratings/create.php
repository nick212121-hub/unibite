<?php
require_once __DIR__ . '/../config.php';
require_once __DIR__ . '/../helpers.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    json_response(["error" => "Method not allowed"], 405);
}

$userId = require_login();
$body = get_json_body();

$requestId = (int)($body['request_id'] ?? 0);
$stars = (int)($body['stars'] ?? 0);
$comment = trim($body['comment'] ?? '');

if ($requestId <= 0 || $stars < 1 || $stars > 5) {
    json_response(["error" => "request_id and stars (1-5) are required"], 400);
}

// Confirm this request belongs to the logged-in consumer and was picked up
$stmt = $pdo->prepare(
    "SELECT r.*, l.cook_id
     FROM requests r
     JOIN listings l ON l.id = r.listing_id
     WHERE r.id = ?"
);
$stmt->execute([$requestId]);
$request = $stmt->fetch();

if (!$request) {
    json_response(["error" => "Request not found"], 404);
}
if ((int)$request['consumer_id'] !== (int)$userId) {
    json_response(["error" => "You can only rate your own requests"], 403);
}
if ($request['status'] !== 'picked_up') {
    json_response(["error" => "Only picked-up portions can be rated"], 400);
}

$stmt = $pdo->prepare("SELECT id FROM ratings WHERE request_id = ?");
$stmt->execute([$requestId]);
if ($stmt->fetch()) {
    json_response(["error" => "This portion has already been rated"], 409);
}

$pdo->beginTransaction();
try {
    $stmt = $pdo->prepare("INSERT INTO ratings (request_id, stars, comment) VALUES (?, ?, ?)");
    $stmt->execute([$requestId, $stars, $comment ?: null]);

    // Cook earns 1 bonus credit when the rating exceeds 3/5 (spec B4)
    if ($stars > 3) {
        $pdo->prepare("UPDATE users SET credits = credits + 1 WHERE id = ?")
            ->execute([$request['cook_id']]);
    }

    $pdo->commit();
} catch (Exception $e) {
    $pdo->rollBack();
    json_response(["error" => "Could not save rating"], 500);
}

json_response(["message" => "Rating submitted"], 201);
