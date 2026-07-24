<?php
require_once __DIR__ . '/../config.php';
require_once __DIR__ . '/../helpers.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    json_response(["error" => "Method not allowed"], 405);
}

require_login();

if (!isset($_FILES['photo']) || $_FILES['photo']['error'] !== UPLOAD_ERR_OK) {
    json_response(["error" => "No file uploaded or upload error"], 400);
}

$file = $_FILES['photo'];

// Validate it's actually an image
$allowedTypes = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'];
$finfo = finfo_open(FILEINFO_MIME_TYPE);
$mimeType = finfo_file($finfo, $file['tmp_name']);
finfo_close($finfo);

if (!in_array($mimeType, $allowedTypes)) {
    json_response(["error" => "Only JPG, PNG, GIF and WebP images are allowed"], 400);
}

// Max 5MB
if ($file['size'] > 5 * 1024 * 1024) {
    json_response(["error" => "Image must be under 5MB"], 400);
}

$ext = match($mimeType) {
    'image/jpeg' => 'jpg',
    'image/png'  => 'png',
    'image/gif'  => 'gif',
    'image/webp' => 'webp',
};

$filename = uniqid('photo_', true) . '.' . $ext;
$uploadDir = __DIR__ . '/../../uploads/';
$destination = $uploadDir . $filename;

if (!move_uploaded_file($file['tmp_name'], $destination)) {
    json_response(["error" => "Failed to save image"], 500);
}

// Return a URL relative to the project root that the browser can load
json_response(["url" => "uploads/" . $filename]);
