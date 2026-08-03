-- OTP sessions for two-factor login via email
CREATE TABLE IF NOT EXISTS login_otps (
    id INT PRIMARY KEY AUTO_INCREMENT,
    admin_id INT NOT NULL,
    session_token VARCHAR(64) NOT NULL UNIQUE,
    otp_hash VARCHAR(255) NOT NULL,
    expires_at DATETIME NOT NULL,
    attempts INT DEFAULT 0,
    resend_count INT DEFAULT 0,
    last_resend_at DATETIME NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (admin_id) REFERENCES admins(id) ON DELETE CASCADE,
    INDEX idx_session (session_token),
    INDEX idx_admin (admin_id),
    INDEX idx_expires (expires_at)
);
