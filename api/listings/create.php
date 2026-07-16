<?php
require_once __DIR__ . '/../config.php';
require_once __DIR__ . '/../helpers.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    json_response(["error" => "Method not allowed"], 405);
}

$userId = require_login();
$body = get_json_body();

$title = trim($body['title'] ?? '');
$notes = trim($body['notes'] ?? '');
$photoUrl = trim($body['photo_url'] ?? '');
$allergens = trim($body['allergens'] ?? ''); // comma-separated string, e.g. "gluten,nuts"
$portions = (int)($body['portions'] ?? 0);
$pickupLocation = trim($body['pickup_location'] ?? '');
$pickupTime = trim($body['pickup_time'] ?? ''); // expected format: "YYYY-MM-DD HH:MM:SS"
$latitude = isset($body['latitude']) ? (float)$body['latitude'] : null;
$longitude = isset($body['longitude']) ? (float)$body['longitude'] : null;

// Validation — title, portions, pickup location and pickup time are mandatory (spec B1/B2)
if ($title === '') {
    json_response(["error" => "Title is required"], 400);
}
if ($portions < 1) {
    json_response(["error" => "Portions must be at least 1"], 400);
}
if ($pickupLocation === '') {
    json_response(["error" => "Pickup location is required"], 400);
}
if ($pickupTime === '' || strtotime($pickupTime) === false) {
    json_response(["error" => "A valid pickup time is required"], 400);
}

$stmt = $pdo->prepare(
    "INSERT INTO listings
        (cook_id, title, notes, photo_url, allergens, portions_total, portions_available, pickup_location, pickup_time, latitude, longitude)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
);
$stmt->execute([
    $userId, $title, $notes, $photoUrl ?: null, $allergens ?: null,
    $portions, $portions, $pickupLocation, $pickupTime, $latitude, $longitude
]);

$listingId = $pdo->lastInsertId();

json_response(["id" => $listingId, "message" => "Listing created"], 201);
