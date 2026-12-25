-- ============================================================================
-- HỆ THỐNG QUẢN LÝ VÀ ĐẶT SÂN BÓNG ĐÁ TRỰC TUYẾN ĐA NỀN TẢNG
-- FILE CSDL CHUẨN ĐẦY ĐỦ DUY NHẤT: 22 BẢNG (15 bảng lõi + 7 bảng mở rộng)
-- Gộp đồng bộ 100% từ: backend/database/football_booking_db.sql + backend/config/db.js
-- Tương thích: MySQL 8.x / MariaDB 10.4+ (XAMPP, MySQL Workbench, phpMyAdmin, Railway)
-- ============================================================================
-- Lưu ý khi import:
--   * Nếu import vào XAMPP / Local mới tinh: bỏ comment 2 dòng CREATE DATABASE & USE bên dưới.
--   * Nếu import trực tiếp vào Railway MySQL (database `railway`): giữ nguyên như hiện tại.
-- ============================================================================

-- CREATE DATABASE IF NOT EXISTS `football_booking_db` DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
-- USE `football_booking_db`;

SET SQL_MODE = "NO_AUTO_VALUE_ON_ZERO";
SET FOREIGN_KEY_CHECKS = 0;
START TRANSACTION;
SET time_zone = "+07:00";
SET NAMES utf8mb4;

-- ============================================================================
-- PHẦN 1: TÀI KHOẢN, PHÂN QUYỀN & HỘI VIÊN (3 BẢNG)
-- ============================================================================

-- 1. Bảng `customers` (Khách hàng + Hạng hội viên 4 bậc + Điểm uy tín)
DROP TABLE IF EXISTS `customers`;
CREATE TABLE `customers` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `phone` varchar(15) NOT NULL,
  `password` varchar(255) NOT NULL,
  `full_name` varchar(100) NOT NULL,
  `avatar_url` longtext DEFAULT NULL,
  `is_active` tinyint(1) DEFAULT 1,
  `membership_tier` varchar(30) NOT NULL DEFAULT 'standard',
  `tier_started_at` datetime DEFAULT NULL,
  `tier_expires_at` datetime DEFAULT NULL,
  `reputation_score` int(11) NOT NULL DEFAULT 100,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `phone` (`phone`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2. Bảng `users` (Quản trị viên & Nhân viên trực sân)
DROP TABLE IF EXISTS `users`;
CREATE TABLE `users` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `username` varchar(50) NOT NULL,
  `password` varchar(255) NOT NULL,
  `full_name` varchar(100) NOT NULL,
  `role` enum('admin','staff') NOT NULL DEFAULT 'staff',
  `is_active` tinyint(1) DEFAULT 1,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `shift_assigned` varchar(255) DEFAULT 'Vắng mặt / Nghỉ',
  PRIMARY KEY (`id`),
  UNIQUE KEY `username` (`username`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO `users` (`username`, `password`, `full_name`, `role`, `is_active`, `shift_assigned`) VALUES
('admin', '$2a$10$uGa9B4LsTfHS2NHi6IK62e46jhUPxKCgLQyA.PJ/8fivqyHzsliiK', 'Chủ Sân Quản Lý', 'admin', 1, 'Ca Sáng (05:00 - 11:00)');

-- 3. Bảng `membership_tiers` (Quy tắc Hội viên 4 bậc theo chi tiêu & chu kỳ)
DROP TABLE IF EXISTS `membership_tiers`;
CREATE TABLE `membership_tiers` (
  `tier_key` varchar(30) NOT NULL,
  `display_name` varchar(100) NOT NULL,
  `min_matches` int(11) NOT NULL DEFAULT 0,
  `min_spend` decimal(12,2) NOT NULL DEFAULT 0.00,
  `retain_spend` decimal(12,2) NOT NULL DEFAULT 0.00,
  `duration_days` int(11) NOT NULL DEFAULT 90,
  `discount_percent` decimal(5,2) NOT NULL DEFAULT 0.00,
  `sort_order` int(11) NOT NULL DEFAULT 0,
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`tier_key`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO `membership_tiers` (`tier_key`, `display_name`, `min_matches`, `min_spend`, `retain_spend`, `duration_days`, `discount_percent`, `sort_order`) VALUES
('standard', 'Thành viên Thường', 0, 0.00, 0.00, 0, 0.00, 1),
('silver', 'Hội viên Bạc', 5, 1500000.00, 1000000.00, 90, 5.00, 2),
('gold', 'Hội viên Vàng', 15, 4000000.00, 2500000.00, 90, 10.00, 3),
('vip', 'Hội viên VIP', 30, 8000000.00, 5000000.00, 90, 15.00, 4);

-- ============================================================================
-- PHẦN 2: SÂN BÓNG, HÌNH ẢNH, SÂN GỘP & BẢNG GIÁ (6 BẢNG)
-- ============================================================================

-- 4. Bảng `pitches` (Danh sách sân bóng + 4 thông số kỹ thuật)
DROP TABLE IF EXISTS `pitches`;
CREATE TABLE `pitches` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `name` varchar(100) NOT NULL,
  `type` varchar(20) NOT NULL,
  `price_default` decimal(10,0) NOT NULL,
  `status` varchar(20) DEFAULT 'active',
  `avatar_url` longtext DEFAULT NULL,
  `spec_size` varchar(100) DEFAULT NULL,
  `spec_grass` varchar(150) DEFAULT NULL,
  `spec_lighting` varchar(150) DEFAULT NULL,
  `spec_netting` varchar(150) DEFAULT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 5. Bảng `pitch_images` (Thư viện ảnh chi tiết từng sân)
DROP TABLE IF EXISTS `pitch_images`;
CREATE TABLE `pitch_images` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `pitch_id` int(11) NOT NULL,
  `image_url` longtext NOT NULL,
  `caption` varchar(255) DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `pitch_id` (`pitch_id`),
  CONSTRAINT `pitch_images_ibfk_1` FOREIGN KEY (`pitch_id`) REFERENCES `pitches` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 6. Bảng `pitch_links` (Quan hệ Sân Gộp / Sân Liên Kết 2 chiều)
DROP TABLE IF EXISTS `pitch_links`;
CREATE TABLE `pitch_links` (
  `parent_pitch_id` int(11) NOT NULL,
  `child_pitch_id` int(11) NOT NULL,
  PRIMARY KEY (`parent_pitch_id`, `child_pitch_id`),
  CONSTRAINT `fk_pitch_links_parent` FOREIGN KEY (`parent_pitch_id`) REFERENCES `pitches` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_pitch_links_child` FOREIGN KEY (`child_pitch_id`) REFERENCES `pitches` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 7. Bảng `time_slots` (Danh sách khung giờ chuẩn & hệ số giá)
DROP TABLE IF EXISTS `time_slots`;
CREATE TABLE `time_slots` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `start_time` time NOT NULL,
  `end_time` time NOT NULL,
  `price_multiplier` decimal(3,2) DEFAULT 1.00,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO `time_slots` (`start_time`, `end_time`, `price_multiplier`) VALUES
('06:00:00', '07:30:00', 1.00),
('07:30:00', '09:00:00', 1.00),
('16:00:00', '17:30:00', 1.20),
('17:30:00', '19:00:00', 1.40),
('19:00:00', '20:30:00', 1.40),
('20:30:00', '22:00:00', 1.20);

-- 8. Bảng `time_slot_rules` (Quy tắc phân ca & hệ số giá ngày thường / cuối tuần)
DROP TABLE IF EXISTS `time_slot_rules`;
CREATE TABLE `time_slot_rules` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `shift_name` varchar(50) NOT NULL,
  `start_time` time NOT NULL,
  `end_time` time NOT NULL,
  `price_multiplier` decimal(3,2) DEFAULT 1.00,
  `weekend_multiplier` decimal(3,2) DEFAULT 1.20,
  `note` varchar(255) DEFAULT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO `time_slot_rules` (`shift_name`, `start_time`, `end_time`, `price_multiplier`, `weekend_multiplier`, `note`) VALUES
('Ca Sáng', '05:00:00', '11:00:00', 1.00, 1.50, 'Mát mẻ, thích hợp HSSV và người lớn tuổi'),
('Ca Chiều', '14:00:00', '18:00:00', 1.50, 2.00, 'Thời tiết mát dần từ 16h'),
('Ca Tối (Giờ Vàng)', '18:00:00', '22:00:00', 2.20, 2.70, 'Khung giờ cao điểm nhất trong ngày'),
('Ca Đêm Muộn', '22:00:00', '23:00:00', 1.50, 1.70, 'Dành cho các kèo đấu muộn');

-- 9. Bảng `pricing_rules` (Quy tắc đơn giá theo loại sân, khung giờ và ngày)
DROP TABLE IF EXISTS `pricing_rules`;
CREATE TABLE `pricing_rules` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `day_type` enum('weekday','weekend') NOT NULL,
  `start_time` time NOT NULL,
  `end_time` time NOT NULL,
  `pitch_type` varchar(50) NOT NULL,
  `hourly_rate` decimal(10,0) NOT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO `pricing_rules` (`day_type`, `start_time`, `end_time`, `pitch_type`, `hourly_rate`) VALUES
('weekday', '05:30:00', '16:30:00', 'Sân 5', 150000),
('weekday', '05:30:00', '16:30:00', 'Sân 6', 200000),
('weekday', '05:30:00', '16:30:00', 'Sân 7', 220000),
('weekday', '05:30:00', '16:30:00', 'Sân 11', 1100000),
('weekday', '16:30:00', '17:30:00', 'Sân 5', 270000),
('weekday', '16:30:00', '17:30:00', 'Sân 6', 300000),
('weekday', '16:30:00', '17:30:00', 'Sân 7', 320000),
('weekday', '16:30:00', '17:30:00', 'Sân 11', 1500000),
('weekday', '17:30:00', '19:30:00', 'Sân 5', 350000),
('weekday', '17:30:00', '19:30:00', 'Sân 6', 370000),
('weekday', '17:30:00', '19:30:00', 'Sân 7', 400000),
('weekday', '17:30:00', '19:30:00', 'Sân 11', 1500000),
('weekday', '19:30:00', '20:30:00', 'Sân 5', 270000),
('weekday', '19:30:00', '20:30:00', 'Sân 6', 370000),
('weekday', '19:30:00', '20:30:00', 'Sân 7', 320000),
('weekday', '19:30:00', '20:30:00', 'Sân 11', 1500000),
('weekday', '20:30:00', '22:30:00', 'Sân 5', 270000),
('weekday', '20:30:00', '22:30:00', 'Sân 6', 300000),
('weekday', '20:30:00', '22:30:00', 'Sân 7', 320000),
('weekday', '20:30:00', '22:30:00', 'Sân 11', 1100000),
('weekend', '05:30:00', '16:30:00', 'Sân 5', 200000),
('weekend', '05:30:00', '16:30:00', 'Sân 6', 240000),
('weekend', '05:30:00', '16:30:00', 'Sân 7', 250000),
('weekend', '05:30:00', '16:30:00', 'Sân 11', 1300000),
('weekend', '16:30:00', '17:30:00', 'Sân 5', 270000),
('weekend', '16:30:00', '17:30:00', 'Sân 6', 370000),
('weekend', '16:30:00', '17:30:00', 'Sân 7', 400000),
('weekend', '16:30:00', '17:30:00', 'Sân 11', 1600000),
('weekend', '17:30:00', '19:30:00', 'Sân 5', 350000),
('weekend', '17:30:00', '19:30:00', 'Sân 6', 370000),
('weekend', '17:30:00', '19:30:00', 'Sân 7', 400000),
('weekend', '17:30:00', '19:30:00', 'Sân 11', 1600000),
('weekend', '19:30:00', '20:30:00', 'Sân 5', 270000),
('weekend', '19:30:00', '20:30:00', 'Sân 6', 300000),
('weekend', '19:30:00', '20:30:00', 'Sân 7', 320000),
('weekend', '19:30:00', '20:30:00', 'Sân 11', 1600000),
('weekend', '20:30:00', '22:30:00', 'Sân 5', 270000),
('weekend', '20:30:00', '22:30:00', 'Sân 6', 300000),
('weekend', '20:30:00', '22:30:00', 'Sân 7', 320000),
('weekend', '20:30:00', '22:30:00', 'Sân 11', 1300000);

-- ============================================================================
-- PHẦN 3: ĐẶT SÂN, DỊCH VỤ TIỆN ÍCH & KHUYẾN MÃI (4 BẢNG)
-- ============================================================================

-- 10. Bảng `promotions` (Chương trình & mã khuyến mãi)
DROP TABLE IF EXISTS `promotions`;
CREATE TABLE `promotions` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `title` varchar(150) NOT NULL,
  `code` varchar(50) DEFAULT NULL,
  `discount_type` enum('percentage','fixed_amount') NOT NULL DEFAULT 'percentage',
  `discount_value` decimal(10,0) NOT NULL,
  `min_order_amount` decimal(10,0) DEFAULT 0,
  `start_date` date NOT NULL,
  `end_date` date NOT NULL,
  `is_active` tinyint(1) DEFAULT 1,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `code` (`code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 11. Bảng `bookings` (Bảng trung tâm đơn đặt sân)
DROP TABLE IF EXISTS `bookings`;
CREATE TABLE `bookings` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `customer_id` int(11) DEFAULT NULL,
  `pitch_id` int(11) NOT NULL,
  `start_time` time NOT NULL,
  `end_time` time NOT NULL,
  `booking_date` date NOT NULL,
  `customer_name` varchar(100) NOT NULL,
  `customer_phone` varchar(15) NOT NULL,
  `total_price` decimal(10,0) NOT NULL,
  `promotion_id` int(11) DEFAULT NULL,
  `discount_amount` decimal(10,0) DEFAULT 0,
  `status` enum('pending','confirmed','checked_in','completed','cancelled') DEFAULT 'pending',
  `payment_status` enum('unpaid','deposited','paid') DEFAULT 'unpaid',
  `created_by_user_id` int(11) DEFAULT NULL,
  `note` text DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `customer_id` (`customer_id`),
  KEY `pitch_id` (`pitch_id`),
  KEY `promotion_id` (`promotion_id`),
  KEY `created_by_user_id` (`created_by_user_id`),
  KEY `idx_booking_date_status` (`booking_date`, `status`),
  KEY `idx_pitch_date_status` (`pitch_id`, `booking_date`, `status`, `start_time`, `end_time`),
  CONSTRAINT `bookings_ibfk_1` FOREIGN KEY (`customer_id`) REFERENCES `customers` (`id`) ON DELETE SET NULL,
  CONSTRAINT `bookings_ibfk_2` FOREIGN KEY (`pitch_id`) REFERENCES `pitches` (`id`) ON DELETE CASCADE,
  CONSTRAINT `bookings_ibfk_3` FOREIGN KEY (`promotion_id`) REFERENCES `promotions` (`id`) ON DELETE SET NULL,
  CONSTRAINT `bookings_ibfk_4` FOREIGN KEY (`created_by_user_id`) REFERENCES `users` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 12. Bảng `services` (Danh mục dịch vụ tiện ích)
DROP TABLE IF EXISTS `services`;
CREATE TABLE `services` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `name` varchar(100) NOT NULL,
  `category` varchar(50) DEFAULT 'drink',
  `price` decimal(10,0) NOT NULL,
  `unit` varchar(20) NOT NULL,
  `is_active` tinyint(1) DEFAULT 1,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 13. Bảng `booking_services` (Chi tiết dịch vụ đi kèm theo đơn đặt sân)
DROP TABLE IF EXISTS `booking_services`;
CREATE TABLE `booking_services` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `booking_id` int(11) NOT NULL,
  `service_id` int(11) NOT NULL,
  `quantity` int(11) NOT NULL DEFAULT 1,
  `unit_price` decimal(10,0) NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `booking_id` (`booking_id`),
  KEY `service_id` (`service_id`),
  CONSTRAINT `booking_services_ibfk_1` FOREIGN KEY (`booking_id`) REFERENCES `bookings` (`id`) ON DELETE CASCADE,
  CONSTRAINT `booking_services_ibfk_2` FOREIGN KEY (`service_id`) REFERENCES `services` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- PHẦN 4: SÀN GHÉP TRẬN GIAO HỮU & ĐÁNH GIÁ SÂN (5 BẢNG)
-- ============================================================================

-- 14. Bảng `match_requests` (Tin tìm đối thủ gắn trực tiếp với đơn đặt sân)
DROP TABLE IF EXISTS `match_requests`;
CREATE TABLE `match_requests` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `booking_id` int(11) NOT NULL,
  `host_name` varchar(100) NOT NULL,
  `host_phone` varchar(15) NOT NULL,
  `skill_level` varchar(50) DEFAULT 'Giao lưu vui vẻ',
  `split_cost` enum('50-50','thua_tra_het','host_bao') DEFAULT '50-50',
  `description` text DEFAULT NULL,
  `status` enum('open','matched','cancelled') DEFAULT 'open',
  `challenger_name` varchar(100) DEFAULT NULL,
  `challenger_phone` varchar(15) DEFAULT NULL,
  `matched_at` datetime DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `booking_id` (`booking_id`),
  CONSTRAINT `match_requests_ibfk_1` FOREIGN KEY (`booking_id`) REFERENCES `bookings` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 15. Bảng `match_posts` (Sàn ghép trận & tuyển người trên bản đồ số)
DROP TABLE IF EXISTS `match_posts`;
CREATE TABLE `match_posts` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `customer_id` int(11) DEFAULT NULL,
  `booking_id` int(11) DEFAULT NULL,
  `pitch_id` int(11) DEFAULT NULL,
  `pitch_type` varchar(20) DEFAULT 'Sân 5',
  `post_type` enum('team_vs_team','need_players') NOT NULL DEFAULT 'team_vs_team',
  `title` varchar(255) DEFAULT NULL,
  `match_date` date DEFAULT NULL,
  `start_time` time DEFAULT NULL,
  `end_time` time DEFAULT NULL,
  `pitch_name` varchar(150) NOT NULL,
  `pitch_address` varchar(255) DEFAULT NULL,
  `google_maps_url` varchar(500) DEFAULT NULL,
  `latitude` decimal(10,8) DEFAULT NULL,
  `longitude` decimal(11,8) DEFAULT NULL,
  `price_share_type` varchar(50) NOT NULL DEFAULT '50_50',
  `skill_level` varchar(50) NOT NULL DEFAULT 'medium',
  `positions_needed` varchar(150) DEFAULT NULL,
  `contact_name` varchar(100) NOT NULL,
  `contact_phone` varchar(15) NOT NULL,
  `zalo_link` varchar(255) DEFAULT NULL,
  `facebook_link` varchar(255) DEFAULT NULL,
  `description` text DEFAULT NULL,
  `slots_needed` int(11) NOT NULL DEFAULT 1,
  `deposit_amount` decimal(12,0) NOT NULL DEFAULT 0,
  `deposit_info` varchar(255) DEFAULT NULL,
  `status` enum('open','matched','expired','closed') NOT NULL DEFAULT 'open',
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `idx_match_date` (`match_date`),
  KEY `idx_status` (`status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 16. Bảng `match_participants` (Người tham gia kèo, trạng thái cọc & điểm uy tín)
DROP TABLE IF EXISTS `match_participants`;
CREATE TABLE `match_participants` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `post_id` int(11) NOT NULL,
  `customer_id` int(11) NOT NULL,
  `participant_name` varchar(100) NOT NULL,
  `participant_phone` varchar(20) NOT NULL,
  `note` varchar(255) DEFAULT NULL,
  `deposit_status` enum('none','pending','submitted','confirmed') NOT NULL DEFAULT 'none',
  `status` enum('joined','cancelled','no_show','completed') NOT NULL DEFAULT 'joined',
  `reputation_delta` int(11) NOT NULL DEFAULT 0,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_match_post_customer` (`post_id`, `customer_id`),
  KEY `idx_mp_post_status` (`post_id`, `status`),
  CONSTRAINT `fk_mp_post` FOREIGN KEY (`post_id`) REFERENCES `match_posts` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 17. Bảng `reviews` (Đánh giá chất lượng sân theo từng đơn đặt)
DROP TABLE IF EXISTS `reviews`;
CREATE TABLE `reviews` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `booking_id` int(11) NOT NULL,
  `pitch_id` int(11) NOT NULL,
  `customer_name` varchar(100) NOT NULL,
  `customer_phone` varchar(15) NOT NULL,
  `rating` tinyint(4) NOT NULL CHECK (`rating` >= 1 and `rating` <= 5),
  `comment` text DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `booking_id` (`booking_id`),
  KEY `pitch_id` (`pitch_id`),
  CONSTRAINT `reviews_ibfk_1` FOREIGN KEY (`booking_id`) REFERENCES `bookings` (`id`) ON DELETE CASCADE,
  CONSTRAINT `reviews_ibfk_2` FOREIGN KEY (`pitch_id`) REFERENCES `pitches` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 18. Bảng `pitch_reviews` (Nhận xét đánh giá công khai theo sân)
DROP TABLE IF EXISTS `pitch_reviews`;
CREATE TABLE `pitch_reviews` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `pitch_id` int(11) NOT NULL,
  `customer_name` varchar(100) NOT NULL,
  `customer_phone` varchar(20) DEFAULT NULL,
  `rating` int(11) NOT NULL DEFAULT 5,
  `comment` text DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `pitch_id` (`pitch_id`),
  CONSTRAINT `pitch_reviews_ibfk_1` FOREIGN KEY (`pitch_id`) REFERENCES `pitches` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- PHẦN 5: THÔNG BÁO, SỰ KIỆN & CẤU HÌNH HỆ THỐNG (4 BẢNG)
-- ============================================================================

-- 19. Bảng `notifications` (Thông báo thời gian thực gửi tới khách / nhân viên)
DROP TABLE IF EXISTS `notifications`;
CREATE TABLE `notifications` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `recipient_type` enum('customer','admin_staff') NOT NULL DEFAULT 'customer',
  `phone_number` varchar(15) DEFAULT NULL,
  `title` varchar(150) NOT NULL,
  `message` text NOT NULL,
  `type` varchar(50) NOT NULL DEFAULT 'booking_rescheduled',
  `reference_id` int(11) DEFAULT NULL,
  `is_read` tinyint(1) NOT NULL DEFAULT 0,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `idx_notif_phone_read` (`phone_number`, `is_read`),
  KEY `idx_notif_ref` (`reference_id`),
  KEY `idx_notif_recipient_read` (`recipient_type`, `is_read`, `created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 20. Bảng `events` (Thông báo sự kiện / giải đấu / khuyến mãi / bảo trì đa nền tảng)
DROP TABLE IF EXISTS `events`;
CREATE TABLE `events` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `title` varchar(200) NOT NULL,
  `content` text NOT NULL,
  `event_type` enum('event','tournament','promotion','maintenance','notice') NOT NULL DEFAULT 'event',
  `image_url` longtext DEFAULT NULL,
  `start_date` date DEFAULT NULL,
  `end_date` date DEFAULT NULL,
  `is_pinned` tinyint(1) NOT NULL DEFAULT 0,
  `is_active` tinyint(1) NOT NULL DEFAULT 1,
  `created_by` int(11) DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `idx_events_active_pinned` (`is_active`, `is_pinned`, `end_date`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 21. Bảng `payment_settings` (Cấu hình tài khoản nhận tiền & ảnh QR của chủ sân)
DROP TABLE IF EXISTS `payment_settings`;
CREATE TABLE `payment_settings` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `account_name` varchar(150) NOT NULL DEFAULT 'UNILAND SPORT PARK',
  `account_number` varchar(50) NOT NULL DEFAULT '0987654321',
  `bank_code` varchar(20) DEFAULT 'MB',
  `qr_image_url` longtext DEFAULT NULL,
  `instructions` text DEFAULT NULL,
  `content_template` varchar(100) DEFAULT '{phone}',
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO `payment_settings` (`account_name`, `account_number`, `bank_code`, `instructions`, `content_template`) VALUES
('UNILAND SPORT PARK', '0987654321', 'MB', 'Mở ứng dụng Ngân hàng hoặc Ví điện tử quét mã QR của chủ sân và ghi số điện thoại đặt sân vào nội dung chuyển khoản.', '{phone}');

-- 22. Bảng `venue_settings` (Cấu hình tên cụm sân, địa chỉ, Google Maps & giờ hoạt động)
DROP TABLE IF EXISTS `venue_settings`;
CREATE TABLE `venue_settings` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `venue_name` varchar(150) NOT NULL DEFAULT 'Uniland Sport Park',
  `address` varchar(300) NOT NULL DEFAULT '98 Cách Mạng Tháng 8, Cẩm Lệ, Đà Nẵng',
  `google_maps_url` varchar(500) DEFAULT 'https://www.google.com/maps?q=16.0185,108.2104',
  `open_time` varchar(5) NOT NULL DEFAULT '05:00',
  `close_time` varchar(5) NOT NULL DEFAULT '23:00',
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO `venue_settings` (`venue_name`, `address`, `google_maps_url`, `open_time`, `close_time`) VALUES
('Uniland Sport Park', '98 Cách Mạng Tháng 8, Cẩm Lệ, Đà Nẵng', 'https://www.google.com/maps?q=16.0185,108.2104', '05:00', '23:00');

SET FOREIGN_KEY_CHECKS = 1;
COMMIT;
