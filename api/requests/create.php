<?php
require_once __DIR__ . '/../config.php';
require_once __DIR__ . '/../helpers.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    json_response(["error" => "Method not allowed"], 405);
}

$userId = require_login();
$body = get_json_body();
$listingId = (int)($body['listing_id'] ?? 0);

if ($listingId <= 0) {
    json_response(["error" => "listing_id is required"], 400);
}

// Check the consumer has enough credits (spec Γ2: needs at least 1)
$stmt = $pdo->prepare("SELECT credits FROM users WHERE id = ?");
$stmt->execute([$userId]);
$user = $stmt->fetch();

if ((int)$user['credits'] < 1) {
    json_response(["error" => "You need at least 1 credit to request a portion"], 403);
}

// Check the listing exists, is not deleted, and is currently active
$stmt = $pdo->prepare("SELECT * FROM listings WHERE id = ? AND is_deleted = 0");
$stmt->execute([$listingId]);
$listing = $stmt->fetch();

if (!$listing) {
    json_response(["error" => "Listing not found"], 404);
}
if ((int)$listing['cook_id'] === (int)$userId) {
    json_response(["error" => "You cannot request your own listing"], 400);
}
if (compute_listing_status($listing) !== 'active') {
    json_response(["error" => "This listing is no longer available"], 400);
}

// Prevent duplicate pending/approved requests from the same consumer on the same listing
$stmt = $pdo->prepare(
    "SELECT id FROM requests WHERE listing_id = ? AND consumer_id = ? AND status IN ('pending', 'approved')"
);
$stmt->execute([$listingId, $userId]);
if ($stmt->fetch()) {
    json_response(["error" => "You already have an active request for this listing"], 409);
}

$stmt = $pdo->prepare("INSERT INTO requests (listing_id, consumer_id, status) VALUES (?, ?, 'pending')");
$stmt->execute([$listingId, $userId]);

json_response(["id" => $pdo->lastInsertId(), "message" => "Request sent"], 201);
