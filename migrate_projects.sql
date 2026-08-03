-- Migration: Add projects, units tables and unit_id on bookings
-- Run against an existing database that already has bookings

SET FOREIGN_KEY_CHECKS = 0;

CREATE TABLE IF NOT EXISTS projects (
    id INT PRIMARY KEY AUTO_INCREMENT,
    name VARCHAR(255) NOT NULL,
    location VARCHAR(255),
    status ENUM('planning', 'active', 'completed', 'on_hold') DEFAULT 'active',
    description TEXT,
    created_by INT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    removed BOOLEAN DEFAULT FALSE,
    FOREIGN KEY (created_by) REFERENCES admins(id) ON DELETE SET NULL,
    INDEX idx_name (name),
    INDEX idx_status (status)
);

CREATE TABLE IF NOT EXISTS units (
    id INT PRIMARY KEY AUTO_INCREMENT,
    project_id INT NOT NULL,
    unit_number VARCHAR(100) NOT NULL,
    floor VARCHAR(50),
    unit_type VARCHAR(100),
    area_sqft DECIMAL(10,2),
    price DECIMAL(15,2) NOT NULL DEFAULT 0,
    status ENUM('available', 'hold', 'booked', 'sold') DEFAULT 'available',
    created_by INT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    removed BOOLEAN DEFAULT FALSE,
    FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
    FOREIGN KEY (created_by) REFERENCES admins(id) ON DELETE SET NULL,
    UNIQUE KEY uk_project_unit (project_id, unit_number),
    INDEX idx_status (status),
    INDEX idx_project (project_id)
);

-- Add unit_id column to bookings if missing
SET @col_exists = (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bookings' AND COLUMN_NAME = 'unit_id'
);
SET @sql = IF(@col_exists = 0,
  'ALTER TABLE bookings ADD COLUMN unit_id INT NULL AFTER lead_id, ADD INDEX idx_unit_id (unit_id), ADD CONSTRAINT fk_bookings_unit FOREIGN KEY (unit_id) REFERENCES units(id) ON DELETE SET NULL',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET FOREIGN_KEY_CHECKS = 1;
