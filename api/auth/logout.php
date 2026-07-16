<?php
require_once __DIR__ . '/../config.php';
require_once __DIR__ . '/../helpers.php';

session_unset();
session_destroy();

json_response(["message" => "Logged out"]);
