<?php
require_once __DIR__ . '/../config.php';
require_once __DIR__ . '/../helpers.php';

if ($_SERVER['REQUEST_METHOD'] !== 'DELETE') {
    json_response(["error" => "Method not allowed"], 405);
}

$userId = require_login();
$body = get_json_body();

$listingId = (int)($body['id'] ?? 0);
if ($listingId <= 0) {
    json_response(["error" => "Listing id is required"], 400);
}

$stmt = $pdo->prepare("SELECT cook_id FROM listings WHERE id = ? AND is_deleted = 0");
$stmt->execute([$listingId]);
$listing = $stmt->fetch();

if (!$listing) {
    json_response(["error" => "Listing not found"], 404);
}
if ((int)$listing['cook_id'] !== (int)$userId) {
    json_response(["error" => "You can only delete your own listings"], 403);
}

// Soft delete — keeps the row in the DB for statistics, but hides it everywhere
$stmt = $pdo->prepare("UPDATE listings SET is_deleted = 1 WHERE id = ?");
$stmt->execute([$listingId]);

json_response(["message" => "Listing deleted"]);
