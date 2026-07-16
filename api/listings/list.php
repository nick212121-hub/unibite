<?php
require_once __DIR__ . '/../config.php';
require_once __DIR__ . '/../helpers.php';

if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
    json_response(["error" => "Method not allowed"], 405);
}

// Optional query params:
//   ?mine=1                -> only listings created by the logged-in user (cook dashboard)
//   ?lat=..&lng=..          -> sort by distance from this point
//   ?max_distance_km=..     -> filter out listings farther than this
$mineOnly = isset($_GET['mine']) && $_GET['mine'] == '1';
$lat = isset($_GET['lat']) ? (float)$_GET['lat'] : null;
$lng = isset($_GET['lng']) ? (float)$_GET['lng'] : null;
$maxDistanceKm = isset($_GET['max_distance_km']) ? (float)$_GET['max_distance_km'] : null;
$limit = isset($_GET['limit']) ? max(1, (int)$_GET['limit']) : null;

$sql = "SELECT l.*, u.name AS cook_name
        FROM listings l
        JOIN users u ON u.id = l.cook_id
        WHERE l.is_deleted = 0";
$params = [];

if ($mineOnly) {
    $userId = require_login();
    $sql .= " AND l.cook_id = ?";
    $params[] = $userId;
}

$sql .= " ORDER BY l.created_at DESC";

$stmt = $pdo->prepare($sql);
$stmt->execute($params);
$listings = $stmt->fetchAll();

$result = [];
foreach ($listings as $listing) {
    $status = compute_listing_status($listing);

    // Public feed (mine=0) never shows expired listings — spec says they
    // disappear from the list/map but stay in the DB for stats.
    if (!$mineOnly && $status === 'expired') {
        continue;
    }

    $listing['allergens'] = $listing['allergens'] ? explode(',', $listing['allergens']) : [];
    $listing['status'] = $status;

    if ($lat !== null && $lng !== null && $listing['latitude'] !== null && $listing['longitude'] !== null) {
        $listing['distance_km'] = round(
            haversine_km($lat, $lng, (float)$listing['latitude'], (float)$listing['longitude']),
            2
        );
    } else {
        $listing['distance_km'] = null;
    }

    if ($maxDistanceKm !== null && $listing['distance_km'] !== null && $listing['distance_km'] > $maxDistanceKm) {
        continue;
    }

    $result[] = $listing;
}

// Sort by distance if coordinates were provided
if ($lat !== null && $lng !== null) {
    usort($result, function ($a, $b) {
        if ($a['distance_km'] === null) return 1;
        if ($b['distance_km'] === null) return -1;
        return $a['distance_km'] <=> $b['distance_km'];
    });
}

// Limit the number of results returned (spec Γ1: "περιορίζοντας το πλήθος των αποτελεσμάτων")
if ($limit !== null) {
    $result = array_slice($result, 0, $limit);
}

json_response($result);

// Great-circle distance between two lat/lng points, in kilometers
function haversine_km($lat1, $lng1, $lat2, $lng2) {
    $earthRadiusKm = 6371;
    $dLat = deg2rad($lat2 - $lat1);
    $dLng = deg2rad($lng2 - $lng1);
    $a = sin($dLat / 2) ** 2 + cos(deg2rad($lat1)) * cos(deg2rad($lat2)) * sin($dLng / 2) ** 2;
    $c = 2 * atan2(sqrt($a), sqrt(1 - $a));
    return $earthRadiusKm * $c;
}
