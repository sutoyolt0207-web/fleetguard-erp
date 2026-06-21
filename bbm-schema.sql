-- ============================================================
-- BBM (Bahan Bakar Minyak) Management System
-- Tambahan tabel untuk sistem approval BBM
-- ============================================================

CREATE TABLE IF NOT EXISTS bbm_entries (
    id INT AUTO_INCREMENT PRIMARY KEY,
    depo VARCHAR(50) NOT NULL,
    nominal DECIMAL(15,2) NOT NULL DEFAULT 0,
    keterangan TEXT,
    status ENUM('pending', 'approved', 'rejected') NOT NULL DEFAULT 'pending',
    created_by VARCHAR(100) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_by VARCHAR(100),
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    approved_by VARCHAR(100),
    approved_at TIMESTAMP NULL,
    rejected_by VARCHAR(100),
    rejected_at TIMESTAMP NULL,
    alasan_reject TEXT,
    INDEX idx_status (status),
    INDEX idx_depo (depo),
    INDEX idx_created_at (created_at)
);

CREATE TABLE IF NOT EXISTS bbm_approval_history (
    id INT AUTO_INCREMENT PRIMARY KEY,
    bbm_entry_id INT NOT NULL,
    action ENUM('created', 'updated', 'approved', 'rejected', 'deleted') NOT NULL,
    action_by VARCHAR(100) NOT NULL,
    action_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    depo VARCHAR(50),
    nominal DECIMAL(15,2),
    status_sebelum VARCHAR(20),
    status_sesudah VARCHAR(20),
    keterangan TEXT,
    IP_address VARCHAR(45),
    FOREIGN KEY (bbm_entry_id) REFERENCES bbm_entries(id) ON DELETE CASCADE,
    INDEX idx_entry (bbm_entry_id),
    INDEX idx_action_at (action_at),
    INDEX idx_depo (depo)
);

CREATE TABLE IF NOT EXISTS bbm_audit_trail (
    id INT AUTO_INCREMENT PRIMARY KEY,
    bbm_entry_id INT NOT NULL,
    field_changed VARCHAR(50) NOT NULL,
    old_value TEXT,
    new_value TEXT,
    changed_by VARCHAR(100) NOT NULL,
    changed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    depo VARCHAR(50),
    action_type VARCHAR(20),
    FOREIGN KEY (bbm_entry_id) REFERENCES bbm_entries(id) ON DELETE CASCADE,
    INDEX idx_entry (bbm_entry_id),
    INDEX idx_changed_at (changed_at)
);

CREATE TABLE IF NOT EXISTS bbm_depo_users (
    id INT AUTO_INCREMENT PRIMARY KEY,
    username VARCHAR(50) NOT NULL UNIQUE,
    password VARCHAR(255) NOT NULL,
    depo VARCHAR(50) NOT NULL,
    role ENUM('depo_user', 'admin_master') NOT NULL DEFAULT 'depo_user',
    nama_lengkap VARCHAR(100),
    aktif BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_depo (depo),
    INDEX idx_role (role)
);

-- Insert default admin master (password: admin123)
INSERT INTO bbm_depo_users (username, password, depo, role, nama_lengkap) VALUES
('admin', 'admin123', 'Pusat', 'admin_master', 'Admin Master')
ON DUPLICATE KEY UPDATE username=username;

-- Insert default depo users (password: depo123)
INSERT INTO bbm_depo_users (username, password, depo, role, nama_lengkap) VALUES
('depo_bjm', 'depo123', 'Banjarmasin', 'depo_user', 'User Banjarmasin'),
('depo_brb', 'depo123', 'Barabai', 'depo_user', 'User Barabai'),
('depo_btc', 'depo123', 'Batulicin', 'depo_user', 'User Batulicin'),
('depo_tjg', 'depo123', 'Tanjung', 'depo_user', 'User Tanjung')
ON DUPLICATE KEY UPDATE username=username;

-- View ringkasan BBM per depo
CREATE OR REPLACE VIEW v_bbm_ringkasan_depo AS
SELECT
    depo,
    COUNT(*) AS total_entry,
    SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) AS pending_count,
    SUM(CASE WHEN status = 'approved' THEN 1 ELSE 0 END) AS approved_count,
    SUM(CASE WHEN status = 'rejected' THEN 1 ELSE 0 END) AS rejected_count,
    COALESCE(SUM(CASE WHEN status = 'approved' THEN nominal ELSE 0 END), 0) AS total_approved_nominal
FROM bbm_entries
GROUP BY depo;

-- View ringkasan BBM keseluruhan
CREATE OR REPLACE VIEW v_bbm_ringkasan_all AS
SELECT
    COALESCE(SUM(CASE WHEN status = 'approved' THEN nominal ELSE 0 END), 0) AS total_keseluruhan,
    COUNT(*) AS total_entry,
    SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) AS total_pending,
    SUM(CASE WHEN status = 'approved' THEN 1 ELSE 0 END) AS total_approved,
    SUM(CASE WHEN status = 'rejected' THEN 1 ELSE 0 END) AS total_rejected
FROM bbm_entries;
