<?php
require_once __DIR__ . '/../config.php';
require_once __DIR__ . '/../helpers.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    json_response(["error" => "Method not allowed"], 405);
}

$body = get_json_body();
$name = trim($body['name'] ?? '');
$email = trim($body['email'] ?? '');
$password = $body['password'] ?? '';

if ($name === '' || $email === '' || $password === '') {
    json_response(["error" => "Name, email and password are required"], 400);
}

if (strlen($password) < 6) {
    json_response(["error" => "Password must be at least 6 characters"], 400);
}

// Check if email already exists
$stmt = $pdo->prepare("SELECT id FROM users WHERE email = ?");
$stmt->execute([$email]);
if ($stmt->fetch()) {
    json_response(["error" => "An account with this email already exists"], 409);
}

$passwordHash = password_hash($password, PASSWORD_BCRYPT);

// New users start with 5 credits (spec Γ2)
$stmt = $pdo->prepare(
    "INSERT INTO users (name, email, password_hash, role, credits) VALUES (?, ?, ?, 'student', 5)"
);
$stmt->execute([$name, $email, $passwordHash]);

$userId = $pdo->lastInsertId();

$_SESSION['user_id'] = $userId;

json_response([
    "id" => $userId,
    "name" => $name,
    "email" => $email,
    "role" => "student",
    "credits" => 5
], 201);
