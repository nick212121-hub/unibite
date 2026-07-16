<?php
require_once __DIR__ . '/../config.php';
require_once __DIR__ . '/../helpers.php';

if ($_SERVER['REQUEST_METHOD'] !== 'PUT') {
    json_response(["error" => "Method not allowed"], 405);
}

$userId = require_login();
$body = get_json_body();

$requestId = (int)($body['id'] ?? 0);
$action = $body['action'] ?? ''; // 'approve' | 'reject' | 'picked_up' | 'no_show'

if ($requestId <= 0 || !in_array($action, ['approve', 'reject', 'picked_up', 'no_show'], true)) {
    json_response(["error" => "id and a valid action are required"], 400);
}

// Fetch the request together with its listing to confirm ownership
$stmt = $pdo->prepare(
    "SELECT r.*, l.cook_id, l.portions_available
     FROM requests r
     JOIN listings l ON l.id = r.listing_id
     WHERE r.id = ?"
);
$stmt->execute([$requestId]);
$request = $stmt->fetch();

if (!$request) {
    json_response(["error" => "Request not found"], 404);
}
if ((int)$request['cook_id'] !== (int)$userId) {
    json_response(["error" => "Only the cook of this listing can manage this request"], 403);
}

$pdo->beginTransaction();

try {
    if ($action === 'approve') {
        if ($request['status'] !== 'pending') {
            throw new Exception("Only pending requests can be approved");
        }
        if ((int)$request['portions_available'] <= 0) {
            throw new Exception("No portions available");
        }

        // Approval reduces available portions (spec B3) and spends the consumer's credit
        $pdo->prepare("UPDATE listings SET portions_available = portions_available - 1 WHERE id = ?")
            ->execute([$request['listing_id']]);
        $pdo->prepare("UPDATE users SET credits = credits - 1 WHERE id = ?")
            ->execute([$request['consumer_id']]);
        $pdo->prepare("UPDATE requests SET status = 'approved', responded_at = NOW() WHERE id = ?")
            ->execute([$requestId]);

    } elseif ($action === 'reject') {
        if ($request['status'] !== 'pending') {
            throw new Exception("Only pending requests can be rejected");
        }
        $pdo->prepare("UPDATE requests SET status = 'rejected', responded_at = NOW() WHERE id = ?")
            ->execute([$requestId]);

    } elseif ($action === 'picked_up') {
        if ($request['status'] !== 'approved') {
            throw new Exception("Only approved requests can be marked as picked up");
        }
        $pdo->prepare("UPDATE requests SET status = 'picked_up', picked_up_at = NOW() WHERE id = ?")
            ->execute([$requestId]);

    } elseif ($action === 'no_show') {
        if ($request['status'] !== 'approved') {
            throw new Exception("Only approved requests can be marked as no-show");
        }
        // Penalty: the consumer loses 1 additional credit for reserving and not collecting (spec B3)
        $pdo->prepare("UPDATE users SET credits = credits - 1 WHERE id = ?")
            ->execute([$request['consumer_id']]);
        $pdo->prepare("UPDATE requests SET status = 'no_show' WHERE id = ?")
            ->execute([$requestId]);
    }

    $pdo->commit();
} catch (Exception $e) {
    $pdo->rollBack();
    json_response(["error" => $e->getMessage()], 400);
}

json_response(["message" => "Request updated", "status" => $action]);
