-- ============================================
-- UniBite Database Schema
-- ============================================

CREATE DATABASE IF NOT EXISTS unibite CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE unibite;

-- ============================================
-- USERS
-- role: 'cook_consumer' (every student can both cook and consume), or 'admin'
-- We keep ONE role field for account type (student/admin) — a student can
-- act as both cook and consumer, since the spec allows anyone to cook or eat.
-- ============================================
CREATE TABLE users (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    email VARCHAR(150) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    role ENUM('student', 'admin') NOT NULL DEFAULT 'student',
    credits INT NOT NULL DEFAULT 5,           -- new users start with 5 credits (Γ2)
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- ============================================
-- LISTINGS (food postings created by a "cook")
-- status is computed dynamically (active / inactive / deleted) based on
-- created_at + 48h and portions_available, but we also store a soft-delete
-- flag so cooks can manually remove a listing.
-- ============================================
CREATE TABLE listings (
    id INT AUTO_INCREMENT PRIMARY KEY,
    cook_id INT NOT NULL,
    title VARCHAR(150) NOT NULL,
    notes TEXT,
    photo_url VARCHAR(255) DEFAULT NULL,
    allergens VARCHAR(255) DEFAULT NULL,       -- comma-separated list, e.g. "gluten,nuts"
    portions_total INT NOT NULL,
    portions_available INT NOT NULL,
    pickup_location VARCHAR(255) NOT NULL,
    pickup_time DATETIME NOT NULL,
    latitude DECIMAL(10,7) DEFAULT NULL,
    longitude DECIMAL(10,7) DEFAULT NULL,
    is_deleted TINYINT(1) NOT NULL DEFAULT 0,  -- manual delete by cook
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (cook_id) REFERENCES users(id) ON DELETE CASCADE
);

-- ============================================
-- REQUESTS (a consumer requesting a portion from a listing)
-- status flow: pending -> approved -> picked_up
--                       -> rejected
--              approved -> no_show (cook marks consumer didn't collect)
-- ============================================
CREATE TABLE requests (
    id INT AUTO_INCREMENT PRIMARY KEY,
    listing_id INT NOT NULL,
    consumer_id INT NOT NULL,
    status ENUM('pending', 'approved', 'rejected', 'picked_up', 'no_show') NOT NULL DEFAULT 'pending',
    requested_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    responded_at TIMESTAMP NULL,               -- when cook approved/rejected
    picked_up_at TIMESTAMP NULL,                -- when cook confirmed pickup
    late_rating_penalty_applied TINYINT(1) NOT NULL DEFAULT 0, -- prevents double-penalizing (Γ3)
    FOREIGN KEY (listing_id) REFERENCES listings(id) ON DELETE CASCADE,
    FOREIGN KEY (consumer_id) REFERENCES users(id) ON DELETE CASCADE
);

-- ============================================
-- RATINGS (consumer rates a picked-up request, 1-5 stars)
-- Must be created within 48h of picked_up_at, or a point is deducted (Γ3).
-- ============================================
CREATE TABLE ratings (
    id INT AUTO_INCREMENT PRIMARY KEY,
    request_id INT NOT NULL UNIQUE,
    stars TINYINT NOT NULL CHECK (stars BETWEEN 1 AND 5),
    comment TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (request_id) REFERENCES requests(id) ON DELETE CASCADE
);

-- ============================================
-- Helpful indexes
-- ============================================
CREATE INDEX idx_listings_cook ON listings(cook_id);
CREATE INDEX idx_listings_created ON listings(created_at);
CREATE INDEX idx_requests_listing ON requests(listing_id);
CREATE INDEX idx_requests_consumer ON requests(consumer_id);

-- ============================================
-- Seed data (for development/testing)
-- password for all test users below is: "password123"
-- (hash generated with PHP password_hash, bcrypt)
-- ============================================
INSERT INTO users (name, email, password_hash, role, credits) VALUES
('Admin User', 'admin@unibite.gr', '$2y$10$NW6eQt7nEEge8XpqtgwvVe8x6.W//MpsnCL69S6DMwv5fXVkmf8pm', 'admin', 0),
('Maria Papadopoulou', 'maria@uni.gr', '$2y$10$NW6eQt7nEEge8XpqtgwvVe8x6.W//MpsnCL69S6DMwv5fXVkmf8pm', 'student', 5),
('Nikos Georgiou', 'nikos@uni.gr', '$2y$10$NW6eQt7nEEge8XpqtgwvVe8x6.W//MpsnCL69S6DMwv5fXVkmf8pm', 'student', 5),
('Elena Konstantinou', 'elena@uni.gr', '$2y$10$NW6eQt7nEEge8XpqtgwvVe8x6.W//MpsnCL69S6DMwv5fXVkmf8pm', 'student', 5);
