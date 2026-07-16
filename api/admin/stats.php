<?php
require_once __DIR__ . '/../config.php';
require_once __DIR__ . '/../helpers.php';

if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
    json_response(["error" => "Method not allowed"], 405);
}

require_admin($pdo);

// Total portions successfully shared (picked up) in the last 30 days (spec Δ1)
$stmt = $pdo->prepare(
    "SELECT COUNT(*) AS total
     FROM requests
     WHERE status = 'picked_up'
       AND picked_up_at >= (NOW() - INTERVAL 30 DAY)"
);
$stmt->execute();
$portionsLastMonth = (int)$stmt->fetch()['total'];

// A few extra numbers that are cheap to compute and useful on a dashboard
$totalUsers = (int)$pdo->query("SELECT COUNT(*) AS c FROM users WHERE role = 'student'")->fetch()['c'];
$activeListings = (int)$pdo->query(
    "SELECT COUNT(*) AS c FROM listings
     WHERE is_deleted = 0 AND created_at >= (NOW() - INTERVAL 48 HOUR) AND portions_available > 0"
)->fetch()['c'];
$totalPortionsAllTime = (int)$pdo->query("SELECT COUNT(*) AS c FROM requests WHERE status = 'picked_up'")->fetch()['c'];

json_response([
    "portions_last_30_days" => $portionsLastMonth,
    "total_portions_all_time" => $totalPortionsAllTime,
    "total_students" => $totalUsers,
    "active_listings_now" => $activeListings,
]);
