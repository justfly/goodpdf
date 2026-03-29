-- goodpdf MySQL initialization
-- Auto-executed on first container start

CREATE DATABASE IF NOT EXISTS goodpdf CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE goodpdf;

CREATE TABLE IF NOT EXISTS pdf_jobs (
  id VARCHAR(36) NOT NULL PRIMARY KEY,
  original_name VARCHAR(255) NOT NULL,
  original_path VARCHAR(512) NOT NULL,
  page_count INT NOT NULL DEFAULT 0,
  file_size_bytes BIGINT NOT NULL DEFAULT 0,
  mode ENUM('repair', 'redesign') DEFAULT NULL,
  style ENUM('minimal', 'fresh', 'cute', 'cartoon', 'business') DEFAULT NULL,
  status ENUM('pending', 'processing', 'completed', 'failed') NOT NULL DEFAULT 'pending',
  progress INT NOT NULL DEFAULT 0,
  current_page INT NOT NULL DEFAULT 0,
  output_path VARCHAR(512) DEFAULT NULL,
  output_name VARCHAR(255) DEFAULT NULL,
  download_expires_at DATETIME DEFAULT NULL,
  error_message TEXT DEFAULT NULL,
  retry_count INT NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  started_at DATETIME DEFAULT NULL,
  completed_at DATETIME DEFAULT NULL,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_status (status),
  INDEX idx_created_at (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS pdf_pages (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  job_id VARCHAR(36) NOT NULL,
  page_number INT NOT NULL,
  status VARCHAR(50) NOT NULL DEFAULT 'pending',
  input_image_path VARCHAR(512) DEFAULT NULL,
  output_image_path VARCHAR(512) DEFAULT NULL,
  ai_prompt TEXT DEFAULT NULL,
  ai_model VARCHAR(100) DEFAULT NULL,
  ai_duration_ms INT DEFAULT NULL,
  error_message TEXT DEFAULT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_job_page (job_id, page_number),
  CONSTRAINT fk_pdf_pages_job FOREIGN KEY (job_id) REFERENCES pdf_jobs(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
