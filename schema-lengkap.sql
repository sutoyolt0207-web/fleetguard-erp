-- ============================================================
-- FLEETGUARD ERP - Database Schema LENGKAP
-- Mencakup: Armada, BBM, Administratif, Mutasi, Approval, Audit
-- ============================================================

CREATE TABLE IF NOT EXISTS armada (
    id INT AUTO_INCREMENT PRIMARY KEY,
    depo VARCHAR(50) NOT NULL,
    no_lambung VARCHAR(20) NOT NULL,
    plat_no VARCHAR(15) NOT NULL,
    merk VARCHAR(50),
    tipe VARCHAR(50),
    tahun INT,
    sopir VARCHAR(100),
    telpon VARCHAR(20),
    status ENUM('aktif','nonaktif','mutasi') NOT NULL DEFAULT 'aktif',
    keterangan TEXT,
    created_by VARCHAR(100),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_by VARCHAR(100),
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_depo (depo),
    INDEX idx_status (status),
    INDEX idx_lambung (no_lambung)
);

CREATE TABLE IF NOT EXISTS bbm_entries (
    id INT AUTO_INCREMENT PRIMARY KEY,
    depo VARCHAR(50) NOT NULL,
    armada_id INT,
    no_lambung VARCHAR(20),
    plat_no VARCHAR(15),
    odo DECIMAL(12,2) DEFAULT 0,
    liter DECIMAL(10,2) DEFAULT 0,
    harga_per_liter DECIMAL(12,2) DEFAULT 0,
    total_harga DECIMAL(15,2) NOT NULL DEFAULT 0,
    tujuan VARCHAR(200),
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
    FOREIGN KEY (armada_id) REFERENCES armada(id) ON DELETE SET NULL,
    INDEX idx_status (status),
    INDEX idx_depo (depo),
    INDEX idx_created_at (created_at),
    INDEX idx_armada (armada_id)
);

CREATE TABLE IF NOT EXISTS administratif (
    id INT AUTO_INCREMENT PRIMARY KEY,
    depo VARCHAR(50) NOT NULL,
    armada_id INT,
    no_lambung VARCHAR(20),
    plat_no VARCHAR(15),
    jenis ENUM('KIR','Pajak','STNK','Asuransi','Lainnya') NOT NULL,
    nomor_dokumen VARCHAR(100),
    berlaku_mulai DATE,
    berlaku_sampai DATE,
    biaya DECIMAL(15,2) DEFAULT 0,
    status ENUM('active','expired','pending') DEFAULT 'active',
    keterangan TEXT,
    created_by VARCHAR(100),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_by VARCHAR(100),
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (armada_id) REFERENCES armada(id) ON DELETE SET NULL,
    INDEX idx_depo (depo),
    INDEX idx_armada (armada_id),
    INDEX idx_jenis (jenis),
    INDEX idx_status (status)
);

CREATE TABLE IF NOT EXISTS mutasi (
    id INT AUTO_INCREMENT PRIMARY KEY,
    armada_id INT NOT NULL,
    no_lambung VARCHAR(20),
    plat_no VARCHAR(15),
    depo_asal VARCHAR(50) NOT NULL,
    depo_tujuan VARCHAR(50) NOT NULL,
    tgl_mutasi DATE NOT NULL,
    alasan TEXT,
    status ENUM('pending', 'approved', 'rejected', 'selesai') NOT NULL DEFAULT 'pending',
    created_by VARCHAR(100) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    approved_by VARCHAR(100),
    approved_at TIMESTAMP NULL,
    rejected_by VARCHAR(100),
    rejected_at TIMESTAMP NULL,
    alasan_reject TEXT,
    FOREIGN KEY (armada_id) REFERENCES armada(id) ON DELETE CASCADE,
    INDEX idx_asal (depo_asal),
    INDEX idx_tujuan (depo_tujuan),
    INDEX idx_status (status)
);

CREATE TABLE IF NOT EXISTS bbm_approval_history (
    id INT AUTO_INCREMENT PRIMARY KEY,
    bbm_entry_id INT,
    mutasi_id INT,
    action ENUM('created', 'updated', 'approved', 'rejected', 'deleted', 'mutasi_created', 'mutasi_approved', 'mutasi_rejected') NOT NULL,
    action_by VARCHAR(100) NOT NULL,
    action_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    depo VARCHAR(50),
    nominal DECIMAL(15,2),
    status_sebelum VARCHAR(20),
    status_sesudah VARCHAR(20),
    keterangan TEXT,
    IP_address VARCHAR(45),
    INDEX idx_action_at (action_at),
    INDEX idx_depo (depo)
);

CREATE TABLE IF NOT EXISTS audit_trail (
    id INT AUTO_INCREMENT PRIMARY KEY,
    table_name VARCHAR(50) NOT NULL,
    record_id INT,
    field_changed VARCHAR(50) NOT NULL,
    old_value TEXT,
    new_value TEXT,
    changed_by VARCHAR(100) NOT NULL,
    changed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    depo VARCHAR(50),
    action_type VARCHAR(20),
    INDEX idx_table (table_name, record_id),
    INDEX idx_changed_at (changed_at)
);

CREATE TABLE IF NOT EXISTS users (
    id INT AUTO_INCREMENT PRIMARY KEY,
    username VARCHAR(50) NOT NULL UNIQUE,
    password VARCHAR(255) NOT NULL,
    depo VARCHAR(50) NOT NULL,
    role ENUM('depo_user', 'admin_master') NOT NULL DEFAULT 'depo_user',
    nama VARCHAR(100),
    aktif BOOLEAN DEFAULT TRUE,
    last_login TIMESTAMP NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_depo (depo),
    INDEX idx_role (role)
);

-- Default users (password: admin123 / depo123 - will be hashed in production)
INSERT INTO users (username, password, depo, role, nama) VALUES
('admin', '$2b$10$8K1p/a0dL1LXMIgoEDFrwOfMQkfAjkMBcGmC0mfFJmGjJmGjJmGjO', 'Pusat', 'admin_master', 'Admin Master')
ON DUPLICATE KEY UPDATE username=username;

INSERT INTO users (username, password, depo, role, nama) VALUES
('depo_bjm', '$2b$10$8K1p/a0dL1LXMIgoEDFrwOfMQkfAjkMBcGmC0mfFJmGjJmGjJmGjO', 'Banjarmasin', 'depo_user', 'User Banjarmasin'),
('depo_brb', '$2b$10$8K1p/a0dL1LXMIgoEDFrwOfMQkfAjkMBcGmC0mfFJmGjJmGjJmGjO', 'Barabai', 'depo_user', 'User Barabai'),
('depo_btc', '$2b$10$8K1p/a0dL1LXMIgoEDFrwOfMQkfAjkMBcGmC0mfFJmGjJmGjJmGjO', 'Batulicin', 'depo_user', 'User Batulicin'),
('depo_tjg', '$2b$10$8K1p/a0dL1LXMIgoEDFrwOfMQkfAjkMBcGmC0mfFJmGjJmGjJmGjO', 'Tanjung', 'depo_user', 'User Tanjung')
ON DUPLICATE KEY UPDATE username=username;

-- VIEWS
CREATE OR REPLACE VIEW v_bbm_ringkasan_depo AS
SELECT
    depo,
    COUNT(*) AS total_entry,
    SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) AS pending_count,
    SUM(CASE WHEN status = 'approved' THEN 1 ELSE 0 END) AS approved_count,
    SUM(CASE WHEN status = 'rejected' THEN 1 ELSE 0 END) AS rejected_count,
    COALESCE(SUM(CASE WHEN status = 'approved' THEN total_harga ELSE 0 END), 0) AS total_approved_nominal
FROM bbm_entries
GROUP BY depo;

CREATE OR REPLACE VIEW v_bbm_ringkasan_all AS
SELECT
    COALESCE(SUM(CASE WHEN status = 'approved' THEN total_harga ELSE 0 END), 0) AS total_keseluruhan,
    COUNT(*) AS total_entry,
    SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) AS total_pending,
    SUM(CASE WHEN status = 'approved' THEN 1 ELSE 0 END) AS total_approved,
    SUM(CASE WHEN status = 'rejected' THEN 1 ELSE 0 END) AS total_rejected
FROM bbm_entries;
