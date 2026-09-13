<?php
// ============================================
// UniBite - Shared helper functions
// ============================================

function json_response($data, $statusCode = 200) {
    http_response_code($statusCode);
    echo json_encode($data);
    exit();
}

function get_json_body() {
    $data = json_decode(file_get_contents("php://input"), true);
    return $data ?? [];
}

// Blocks the request unless a user is logged in. Returns the user id.
function require_login() {
    if (!isset($_SESSION['user_id'])) {
        json_response(["error" => "Not authenticated"], 401);
    }
    return $_SESSION['user_id'];
}

// Blocks the request unless the logged-in user is an admin.
function require_admin($pdo) {
    $userId = require_login();
    $stmt = $pdo->prepare("SELECT role FROM users WHERE id = ?");
    $stmt->execute([$userId]);
    $user = $stmt->fetch();
    if (!$user || $user['role'] !== 'admin') {
        json_response(["error" => "Admin access required"], 403);
    }
    return $userId;
}

// Checks all of this user's picked-up requests that have no rating and are
// past the 48h window, deducts 1 credit each (once), and marks them so it's
// never applied twice. Call this whenever the consumer's data is loaded.
function apply_late_rating_penalties($pdo, $userId) {
    $stmt = $pdo->prepare(
        "SELECT r.id, r.picked_up_at
         FROM requests r
         LEFT JOIN ratings rt ON rt.request_id = r.id
         WHERE r.consumer_id = ?
           AND r.status = 'picked_up'
           AND rt.id IS NULL
           AND r.late_rating_penalty_applied = 0
           AND r.picked_up_at IS NOT NULL
           AND r.picked_up_at < (NOW() - INTERVAL 48 HOUR)"
    );
    $stmt->execute([$userId]);
    $lateRequests = $stmt->fetchAll();

    foreach ($lateRequests as $late) {
        $pdo->prepare("UPDATE users SET credits = credits - 1 WHERE id = ?")->execute([$userId]);
        $pdo->prepare("UPDATE requests SET late_rating_penalty_applied = 1 WHERE id = ?")->execute([$late['id']]);
    }
}

// Computes a listing's live status: active / inactive / expired
// - expired: more than 48h since created_at
// - inactive: within 48h but 0 portions available
// - active: within 48h and has portions available

function compute_listing_status($listing) {
    $createdAt = strtotime($listing['created_at']);
    $hoursSinceCreation = (time() - $createdAt) / 3600;

    if ($hoursSinceCreation > 48) {
        return 'expired';
    }
    if ((int)$listing['portions_available'] <= 0) {
        return 'inactive';
    }
    return 'active';
}
