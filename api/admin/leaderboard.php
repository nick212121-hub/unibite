<?php
require_once __DIR__ . '/../config.php';
require_once __DIR__ . '/../helpers.php';

if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
    json_response(["error" => "Method not allowed"], 405);
}

require_admin($pdo);

// Top donors — students ranked by how many portions they've successfully given away (spec Δ2)
$stmt = $pdo->query(
    "SELECT u.id, u.name, COUNT(r.id) AS portions_given
     FROM users u
     JOIN listings l ON l.cook_id = u.id
     JOIN requests r ON r.listing_id = l.id AND r.status = 'picked_up'
     GROUP BY u.id, u.name
     ORDER BY portions_given DESC
     LIMIT 10"
);
$topDonors = $stmt->fetchAll();

// Highest-rated meals — listings ranked by average star rating (spec Δ2)
$stmt = $pdo->query(
    "SELECT l.id, l.title, u.name AS cook_name,
            ROUND(AVG(rt.stars), 2) AS avg_rating, COUNT(rt.id) AS rating_count
     FROM listings l
     JOIN users u ON u.id = l.cook_id
     JOIN requests r ON r.listing_id = l.id
     JOIN ratings rt ON rt.request_id = r.id
     GROUP BY l.id, l.title, u.name
     ORDER BY avg_rating DESC, rating_count DESC
     LIMIT 10"
);
$topRatedMeals = $stmt->fetchAll();

json_response([
    "top_donors" => $topDonors,
    "top_rated_meals" => $topRatedMeals,
]);
