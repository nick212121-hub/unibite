<?php
require_once __DIR__ . '/../config.php';
require_once __DIR__ . '/../helpers.php';

$userId = require_login();

apply_late_rating_penalties($pdo, $userId);

$stmt = $pdo->prepare("SELECT id, name, email, role, credits FROM users WHERE id = ?");
$stmt->execute([$userId]);
$user = $stmt->fetch();

if (!$user) {
    json_response(["error" => "User not found"], 404);
}

json_response($user);
