-- IDURAR CRM/ERP MySQL Schema
-- This file contains all the table definitions needed for the application

-- Drop tables if they exist (in reverse order of dependencies)
SET FOREIGN_KEY_CHECKS = 0;
DROP TABLE IF EXISTS invoice_items;
DROP TABLE IF EXISTS quote_items;
DROP TABLE IF EXISTS payments;
DROP TABLE IF EXISTS invoices;
DROP TABLE IF EXISTS quotes;
DROP TABLE IF EXISTS booking_logs;
DROP TABLE IF EXISTS bookings;
DROP TABLE IF EXISTS units;
DROP TABLE IF EXISTS projects;
DROP TABLE IF EXISTS lead_dispo_logs;
DROP TABLE IF EXISTS lead_pipeline_logs;
DROP TABLE IF EXISTS leads;
DROP TABLE IF EXISTS customers;
DROP TABLE IF EXISTS employees;
DROP TABLE IF EXISTS orders;
DROP TABLE IF EXISTS inventory;
DROP TABLE IF EXISTS taxes;
DROP TABLE IF EXISTS currencies;
DROP TABLE IF EXISTS payment_modes;
DROP TABLE IF EXISTS settings;
DROP TABLE IF EXISTS admins;
SET FOREIGN_KEY_CHECKS = 1;

-- Admins table (users who can login to the system)
CREATE TABLE admins (
    id INT PRIMARY KEY AUTO_INCREMENT,
    name VARCHAR(100) NOT NULL,
    surname VARCHAR(100) NOT NULL,
    email VARCHAR(255) NOT NULL UNIQUE,
    phone VARCHAR(20) NULL UNIQUE,
    google_id VARCHAR(255) NULL UNIQUE,
    password VARCHAR(255) NOT NULL,
    photo VARCHAR(500),
    role ENUM('owner', 'admin', 'manager', 'employee', 'create_only', 'read_only') DEFAULT 'employee',
    salesperson_code VARCHAR(12) NULL UNIQUE COMMENT 'Unique ID for salesperson accounts (role=employee), e.g. SP-001',
    enabled BOOLEAN DEFAULT TRUE,
    email_verified BOOLEAN DEFAULT FALSE,
    email_token VARCHAR(255),
    reset_token VARCHAR(255),
    reset_token_expires DATETIME,
    last_login DATETIME,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    removed BOOLEAN DEFAULT FALSE,
    INDEX idx_email (email),
    INDEX idx_role (role),
    INDEX idx_enabled (enabled)
);

-- Customers (clients) table
CREATE TABLE customers (
    id INT PRIMARY KEY AUTO_INCREMENT,
    company VARCHAR(255) NOT NULL,
    managerName VARCHAR(100) NOT NULL,
    managerSurname VARCHAR(100) NOT NULL,
    email VARCHAR(255) NOT NULL,
    phone VARCHAR(50) NOT NULL,
    address TEXT,
    city VARCHAR(100),
    state VARCHAR(100),
    country VARCHAR(100),
    postal_code VARCHAR(20),
    website VARCHAR(255),
    notes TEXT,
    source VARCHAR(255),
    service VARCHAR(255),
    remarks TEXT,
    enabled BOOLEAN DEFAULT TRUE,
    created_by INT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    removed BOOLEAN DEFAULT FALSE,
    FOREIGN KEY (created_by) REFERENCES admins(id) ON DELETE SET NULL,
    INDEX idx_company (company),
    INDEX idx_email (email)
);

-- Leads table
CREATE TABLE leads (
    id INT PRIMARY KEY AUTO_INCREMENT,
    firstName VARCHAR(100) NOT NULL,
    lastName VARCHAR(100) NOT NULL,
    email VARCHAR(255) NOT NULL,
    phone VARCHAR(50) NOT NULL,
    company VARCHAR(255),
    jobTitle VARCHAR(100),
    address TEXT,
    country VARCHAR(100),
    status ENUM('new', 'reached', 'interested', 'not interested') DEFAULT 'new',
    priority ENUM('low', 'medium', 'high') DEFAULT 'medium',
    pipeline_stage ENUM('New Lead', 'Contacted', 'Qualified', 'Site Visit', 'Negotiation', 'Booked', 'Closed') DEFAULT 'New Lead',
    dispo ENUM(
        'Hot', 'Warm', 'Cold', 'Callback', 'CALL BACK',
        'Not Interested', 'NOT INTRESTED', 'DND', 'Wrong Number',
        'ALREADY PAID', 'BUSY', 'INTRESTED', 'INTRODUCTION', 'LANGUAGE ISSUE',
        'NEED UPDATE', 'NOT PICKUP', 'OTHER', 'SCRAP', 'UNDISPOSED'
    ) DEFAULT NULL,
    notes TEXT,
    source VARCHAR(100),
    assigned_to INT,
    created_by INT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    removed BOOLEAN DEFAULT FALSE,
    FOREIGN KEY (created_by) REFERENCES admins(id) ON DELETE SET NULL,
    FOREIGN KEY (assigned_to) REFERENCES admins(id) ON DELETE SET NULL,
    INDEX idx_status (status),
    INDEX idx_email (email),
    INDEX idx_assigned_to (assigned_to),
    INDEX idx_created_at (created_at),
    INDEX idx_updated_at (updated_at),
    INDEX idx_dispo (dispo),
    INDEX idx_pipeline_stage (pipeline_stage)
);

-- Lead Pipeline Logs
CREATE TABLE lead_pipeline_logs (
    id INT PRIMARY KEY AUTO_INCREMENT,
    lead_id INT NOT NULL,
    old_stage VARCHAR(50),
    new_stage VARCHAR(50) NOT NULL,
    user_id INT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (lead_id) REFERENCES leads(id) ON DELETE CASCADE,
    FOREIGN KEY (user_id) REFERENCES admins(id) ON DELETE SET NULL,
    INDEX idx_lead (lead_id),
    INDEX idx_user (user_id)
);

-- Lead Dispo Logs
CREATE TABLE lead_dispo_logs (
    id INT PRIMARY KEY AUTO_INCREMENT,
    lead_id INT NOT NULL,
    old_dispo VARCHAR(50),
    new_dispo VARCHAR(50) NOT NULL,
    user_id INT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (lead_id) REFERENCES leads(id) ON DELETE CASCADE,
    FOREIGN KEY (user_id) REFERENCES admins(id) ON DELETE SET NULL,
    INDEX idx_lead (lead_id),
    INDEX idx_user (user_id)
);

-- Projects (real estate developments)
CREATE TABLE projects (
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

-- Units (inventory within a project)
CREATE TABLE units (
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

-- Bookings table
CREATE TABLE bookings (
    id INT PRIMARY KEY AUTO_INCREMENT,
    lead_id INT NOT NULL,
    unit_id INT,
    unit_number VARCHAR(100) NOT NULL,
    price DECIMAL(15,2) NOT NULL,
    status ENUM('pending', 'approved', 'rejected') DEFAULT 'pending',
    assigned_to INT,
    created_by INT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    removed BOOLEAN DEFAULT FALSE,
    FOREIGN KEY (lead_id) REFERENCES leads(id) ON DELETE CASCADE,
    FOREIGN KEY (unit_id) REFERENCES units(id) ON DELETE SET NULL,
    FOREIGN KEY (assigned_to) REFERENCES admins(id) ON DELETE SET NULL,
    FOREIGN KEY (created_by) REFERENCES admins(id) ON DELETE SET NULL,
    INDEX idx_unit_id (unit_id)
);

-- Booking Logs
CREATE TABLE booking_logs (
    id INT PRIMARY KEY AUTO_INCREMENT,
    booking_id INT NOT NULL,
    action VARCHAR(255) NOT NULL,
    user_id INT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (booking_id) REFERENCES bookings(id) ON DELETE CASCADE,
    FOREIGN KEY (user_id) REFERENCES admins(id) ON DELETE SET NULL
);

-- Employees table
CREATE TABLE employees (
    id INT PRIMARY KEY AUTO_INCREMENT,
    name VARCHAR(100) NOT NULL,
    surname VARCHAR(100) NOT NULL,
    birthday DATE NOT NULL,
    birthplace VARCHAR(255) NOT NULL,
    gender ENUM('men', 'women') NOT NULL,
    email VARCHAR(255) NOT NULL,
    phone VARCHAR(50) NOT NULL,
    department VARCHAR(100) NOT NULL,
    position VARCHAR(100) NOT NULL,
    address TEXT NOT NULL,
    state VARCHAR(100) NOT NULL,
    photo VARCHAR(500),
    enabled BOOLEAN DEFAULT TRUE,
    created_by INT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    removed BOOLEAN DEFAULT FALSE,
    FOREIGN KEY (created_by) REFERENCES admins(id) ON DELETE SET NULL,
    INDEX idx_department (department),
    INDEX idx_email (email)
);

-- Taxes table
CREATE TABLE taxes (
    id INT PRIMARY KEY AUTO_INCREMENT,
    taxName VARCHAR(100) NOT NULL,
    taxValue DECIMAL(5, 2) NOT NULL,
    isDefault BOOLEAN DEFAULT FALSE,
    enabled BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    removed BOOLEAN DEFAULT FALSE,
    INDEX idx_default (isDefault)
);

-- Currencies table
CREATE TABLE currencies (
    id INT PRIMARY KEY AUTO_INCREMENT,
    name VARCHAR(100) NOT NULL,
    symbol VARCHAR(10) NOT NULL,
    decimal_separator VARCHAR(5) DEFAULT '.',
    thousand_separator VARCHAR(5) DEFAULT ',',
    isDefault BOOLEAN DEFAULT FALSE,
    enabled BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    removed BOOLEAN DEFAULT FALSE,
    INDEX idx_default (isDefault)
);

-- Payment Modes table
CREATE TABLE payment_modes (
    id INT PRIMARY KEY AUTO_INCREMENT,
    name VARCHAR(100) NOT NULL,
    description TEXT,
    isDefault BOOLEAN DEFAULT FALSE,
    enabled BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    removed BOOLEAN DEFAULT FALSE,
    INDEX idx_default (isDefault)
);

-- Invoices table
CREATE TABLE invoices (
    id INT PRIMARY KEY AUTO_INCREMENT,
    number INT NOT NULL,
    year INT NOT NULL,
    date DATE NOT NULL,
    expiredDate DATE NOT NULL,
    client_id INT NOT NULL,
    status ENUM('draft', 'pending', 'sent', 'paid', 'unpaid', 'partially', 'overdue', 'cancelled') DEFAULT 'draft',
    notes TEXT,
    taxRate DECIMAL(5, 2) DEFAULT 0,
    subTotal DECIMAL(15, 2) DEFAULT 0,
    taxTotal DECIMAL(15, 2) DEFAULT 0,
    total DECIMAL(15, 2) DEFAULT 0,
    discount DECIMAL(15, 2) DEFAULT 0,
    credit DECIMAL(15, 2) DEFAULT 0,
    pdfPath VARCHAR(500),
    created_by INT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    removed BOOLEAN DEFAULT FALSE,
    FOREIGN KEY (client_id) REFERENCES customers(id) ON DELETE CASCADE,
    FOREIGN KEY (created_by) REFERENCES admins(id) ON DELETE SET NULL,
    UNIQUE KEY unique_invoice_number (number, year),
    INDEX idx_status (status),
    INDEX idx_client (client_id),
    INDEX idx_date (date)
);

-- Invoice Items table
CREATE TABLE invoice_items (
    id INT PRIMARY KEY AUTO_INCREMENT,
    invoice_id INT NOT NULL,
    itemName VARCHAR(255) NOT NULL,
    description TEXT,
    quantity DECIMAL(10, 2) DEFAULT 1,
    price DECIMAL(15, 2) DEFAULT 0,
    total DECIMAL(15, 2) DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (invoice_id) REFERENCES invoices(id) ON DELETE CASCADE,
    INDEX idx_invoice (invoice_id)
);

-- Quotes table
CREATE TABLE quotes (
    id INT PRIMARY KEY AUTO_INCREMENT,
    number INT NOT NULL,
    year INT NOT NULL,
    date DATE NOT NULL,
    expiredDate DATE NOT NULL,
    client_id INT NOT NULL,
    status ENUM('draft', 'pending', 'sent', 'accepted', 'declined', 'expired') DEFAULT 'draft',
    notes TEXT,
    taxRate DECIMAL(5, 2) DEFAULT 0,
    subTotal DECIMAL(15, 2) DEFAULT 0,
    taxTotal DECIMAL(15, 2) DEFAULT 0,
    total DECIMAL(15, 2) DEFAULT 0,
    discount DECIMAL(15, 2) DEFAULT 0,
    converted_to_invoice BOOLEAN DEFAULT FALSE,
    invoice_id INT,
    pdfPath VARCHAR(500),
    created_by INT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    removed BOOLEAN DEFAULT FALSE,
    FOREIGN KEY (client_id) REFERENCES customers(id) ON DELETE CASCADE,
    FOREIGN KEY (invoice_id) REFERENCES invoices(id) ON DELETE SET NULL,
    FOREIGN KEY (created_by) REFERENCES admins(id) ON DELETE SET NULL,
    UNIQUE KEY unique_quote_number (number, year),
    INDEX idx_status (status),
    INDEX idx_client (client_id),
    INDEX idx_date (date)
);

-- Quote Items table
CREATE TABLE quote_items (
    id INT PRIMARY KEY AUTO_INCREMENT,
    quote_id INT NOT NULL,
    itemName VARCHAR(255) NOT NULL,
    description TEXT,
    quantity DECIMAL(10, 2) DEFAULT 1,
    price DECIMAL(15, 2) DEFAULT 0,
    total DECIMAL(15, 2) DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (quote_id) REFERENCES quotes(id) ON DELETE CASCADE,
    INDEX idx_quote (quote_id)
);

-- Payments table
CREATE TABLE payments (
    id INT PRIMARY KEY AUTO_INCREMENT,
    invoice_id INT NOT NULL,
    number INT NOT NULL,
    date DATE NOT NULL,
    amount DECIMAL(15, 2) NOT NULL,
    paymentMode_id INT,
    ref VARCHAR(255),
    description TEXT,
    created_by INT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    removed BOOLEAN DEFAULT FALSE,
    FOREIGN KEY (invoice_id) REFERENCES invoices(id) ON DELETE CASCADE,
    FOREIGN KEY (paymentMode_id) REFERENCES payment_modes(id) ON DELETE SET NULL,
    FOREIGN KEY (created_by) REFERENCES admins(id) ON DELETE SET NULL,
    INDEX idx_invoice (invoice_id),
    INDEX idx_date (date)
);

-- Orders table
CREATE TABLE orders (
    id INT PRIMARY KEY AUTO_INCREMENT,
    orderId VARCHAR(100) NOT NULL,
    products TEXT NOT NULL,
    quantity INT NOT NULL,
    price DECIMAL(15, 2) NOT NULL,
    status ENUM('pending', 'shipped', 'delivered', 'cancelled') DEFAULT 'pending',
    notes TEXT,
    created_by INT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    removed BOOLEAN DEFAULT FALSE,
    FOREIGN KEY (created_by) REFERENCES admins(id) ON DELETE SET NULL,
    INDEX idx_status (status),
    INDEX idx_orderId (orderId)
);

-- Inventory table
CREATE TABLE inventory (
    id INT PRIMARY KEY AUTO_INCREMENT,
    product VARCHAR(255) NOT NULL,
    quantity INT NOT NULL DEFAULT 0,
    unitPrice DECIMAL(15, 2) NOT NULL DEFAULT 0,
    totalValue DECIMAL(15, 2) GENERATED ALWAYS AS (quantity * unitPrice) STORED,
    created_by INT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    removed BOOLEAN DEFAULT FALSE,
    FOREIGN KEY (created_by) REFERENCES admins(id) ON DELETE SET NULL,
    INDEX idx_product (product)
);

-- Settings table
CREATE TABLE settings (
    id INT PRIMARY KEY AUTO_INCREMENT,
    settingCategory VARCHAR(100) NOT NULL,
    settingKey VARCHAR(100) NOT NULL UNIQUE,
    settingValue TEXT,
    settingType ENUM('text', 'number', 'date', 'select', 'file', 'boolean') DEFAULT 'text',
    isCoreSetting BOOLEAN DEFAULT FALSE,
    enabled BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    removed BOOLEAN DEFAULT FALSE,
    INDEX idx_category (settingCategory),
    INDEX idx_key (settingKey)
);

-- Insert default data

-- Default admin user (password: admin123)
INSERT INTO admins (name, surname, email, phone, password, role, enabled, email_verified) VALUES
('Admin', 'User', 'admin@Propiox.com', '9876543210', '$2a$10$HdxI9QOjL9GIxVWJ/3k4DOsOxLz5VCJyFJXcCsXZ8RpT2j8ZLKQJK', 'owner', TRUE, TRUE);

-- Default currencies
INSERT INTO currencies (name, symbol, decimal_separator, thousand_separator, isDefault) VALUES
('US Dollar', '$', '.', ',', TRUE),
('Euro', '€', ',', '.', FALSE),
('British Pound', '£', '.', ',', FALSE);

-- Default taxes
INSERT INTO taxes (taxName, taxValue, isDefault, enabled) VALUES
('No Tax', 0.00, TRUE, TRUE),
('VAT 10%', 10.00, FALSE, TRUE),
('VAT 20%', 20.00, FALSE, TRUE);

-- Default payment modes
INSERT INTO payment_modes (name, description, isDefault, enabled) VALUES
('Cash', 'Cash payment', TRUE, TRUE),
('Bank Transfer', 'Bank wire transfer', FALSE, TRUE),
('Credit Card', 'Credit/Debit card payment', FALSE, TRUE),
('PayPal', 'PayPal payment', FALSE, TRUE);

-- Default settings
INSERT INTO settings (settingCategory, settingKey, settingValue, settingType, isCoreSetting) VALUES
-- App Settings
('app_settings', 'propix_app_date_format', 'DD/MM/YYYY', 'text', TRUE),
('app_settings', 'propix_app_company_email', 'company@example.com', 'text', TRUE),
('app_settings', 'propix_app_company_name', 'My Company', 'text', TRUE),
('app_settings', 'propix_app_company_logo', '', 'file', TRUE),
-- Finance Settings
('finance_settings', 'last_invoice_number', '0', 'number', TRUE),
('finance_settings', 'last_quote_number', '0', 'number', TRUE),
('finance_settings', 'last_payment_number', '0', 'number', TRUE),
-- Money Format Settings
('money_format_settings', 'currency_symbol', '₹', 'text', TRUE),
('money_format_settings', 'currency_code', 'INR', 'text', TRUE),
('money_format_settings', 'currency_position', 'before', 'text', TRUE),
('money_format_settings', 'decimal_separator', '.', 'text', TRUE),
('money_format_settings', 'thousand_separator', ',', 'text', TRUE),
('money_format_settings', 'cent_precision', '2', 'number', TRUE),
('money_format_settings', 'zero_format', 'false', 'text', TRUE),
-- Company Settings
('company_settings', 'company_name', 'My Company', 'text', TRUE),
('company_settings', 'company_address', '', 'text', TRUE),
('company_settings', 'company_phone', '', 'text', TRUE),
('company_settings', 'company_email', '', 'text', TRUE),
('company_settings', 'company_website', '', 'text', TRUE),
('company_settings', 'company_tax_number', '', 'text', TRUE),
('company_settings', 'company_reg_number', '', 'text', TRUE);


