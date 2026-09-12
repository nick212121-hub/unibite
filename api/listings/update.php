<?php
require_once __DIR__ . '/../config.php';
require_once __DIR__ . '/../helpers.php';

if ($_SERVER['REQUEST_METHOD'] !== 'PUT') {
    json_response(["error" => "Method not allowed"], 405);
}

$userId = require_login();
$body = get_json_body();

$listingId = (int)($body['id'] ?? 0);
if ($listingId <= 0) {
    json_response(["error" => "Listing id is required"], 400);
}

// Make sure this listing belongs to the logged-in cook
$stmt = $pdo->prepare("SELECT * FROM listings WHERE id = ? AND is_deleted = 0");
$stmt->execute([$listingId]);
$listing = $stmt->fetch();

if (!$listing) {
    json_response(["error" => "Listing not found"], 404);
}
if ((int)$listing['cook_id'] !== (int)$userId) {
    json_response(["error" => "You can only edit your own listings"], 403);
}

// Only allow editing fields that make sense to correct (spec B1: "edit in case of mistake")
$title = isset($body['title']) ? trim($body['title']) : $listing['title'];
$notes = isset($body['notes']) ? trim($body['notes']) : $listing['notes'];
$photoUrl = isset($body['photo_url']) ? trim($body['photo_url']) : $listing['photo_url'];
$allergens = isset($body['allergens']) ? trim($body['allergens']) : $listing['allergens'];
$pickupLocation = isset($body['pickup_location']) ? trim($body['pickup_location']) : $listing['pickup_location'];
$pickupTime = isset($body['pickup_time']) ? trim($body['pickup_time']) : $listing['pickup_time'];
$portionsAvailable = isset($body['portions_available']) ? max(0, (int)$body['portions_available']) : $listing['portions_available'];

if ($title === '') {
    json_response(["error" => "Title cannot be empty"], 400);
}
if ($pickupLocation === '') {
    json_response(["error" => "Pickup location cannot be empty"], 400);
}
if (strtotime($pickupTime) === false) {
    json_response(["error" => "Invalid pickup time"], 400);
}

$stmt = $pdo->prepare(
    "UPDATE listings
     SET title = ?, notes = ?, photo_url = ?, allergens = ?, pickup_location = ?, pickup_time = ?, portions_available = ?
     WHERE id = ?"
);
$stmt->execute([$title, $notes, $photoUrl ?: null, $allergens ?: null, $pickupLocation, $pickupTime, $portionsAvailable, $listingId]);

json_response(["message" => "Listing updated"]);
