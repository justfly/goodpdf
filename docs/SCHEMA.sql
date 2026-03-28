-- goodpdf Database Schema
-- MySQL 8.0+
-- Created: 2026-03-28

CREATE DATABASE IF NOT EXISTS goodpdf CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE goodpdf;

-- pdf_jobs: 儲存每個 PDF 優化任務
CREATE TABLE pdf_jobs (
  id              CHAR(36)        NOT NULL DEFAULT (UUID()),
  
  -- 原始檔案資訊
  original_name   VARCHAR(255)    NOT NULL,
  original_path   VARCHAR(512)    NOT NULL,  -- 伺服器儲存路徑
  page_count      INT UNSIGNED    NOT NULL DEFAULT 0,
  file_size_bytes BIGINT UNSIGNED NOT NULL DEFAULT 0,
  
  -- 任務設定
  mode            ENUM('repair','redesign') NULL,   -- NULL = 尚未觸發 optimize
  style           ENUM('minimal','fresh','cute','cartoon','business') NULL,
  
  -- 狀態機
  status          ENUM('pending','processing','completed','failed') NOT NULL DEFAULT 'pending',
  progress        TINYINT UNSIGNED NOT NULL DEFAULT 0,  -- 0~100 (%)
  current_page    INT UNSIGNED    NOT NULL DEFAULT 0,
  
  -- 輸出
  output_path     VARCHAR(512)    NULL,    -- 完成後設定
  output_name     VARCHAR(255)    NULL,    -- e.g. optimized_report_20260328.pdf
  download_expires_at DATETIME    NULL,    -- 上傳後 24 小時
  
  -- 錯誤
  error_message   TEXT            NULL,
  retry_count     TINYINT UNSIGNED NOT NULL DEFAULT 0,
  
  -- 時間戳
  created_at      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  started_at      DATETIME        NULL,
  completed_at    DATETIME        NULL,
  updated_at      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  
  PRIMARY KEY (id),
  INDEX idx_status (status),
  INDEX idx_created_at (created_at),
  INDEX idx_download_expires (download_expires_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;


-- pdf_pages: 逐頁處理進度（可選，供 debug 用）
CREATE TABLE pdf_pages (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  job_id          CHAR(36)        NOT NULL,
  page_number     INT UNSIGNED    NOT NULL,
  
  -- 狀態
  status          ENUM('pending','processing','completed','failed') NOT NULL DEFAULT 'pending',
  
  -- 路徑
  input_image_path  VARCHAR(512)  NULL,  -- 轉圖後的原始頁
  output_image_path VARCHAR(512)  NULL,  -- AI 優化後的頁
  
  -- AI 處理資訊
  ai_prompt       TEXT            NULL,
  ai_model        VARCHAR(64)     NULL DEFAULT 'gemini-flash-image',
  ai_duration_ms  INT UNSIGNED    NULL,
  error_message   TEXT            NULL,
  
  created_at      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  
  PRIMARY KEY (id),
  UNIQUE KEY uk_job_page (job_id, page_number),
  CONSTRAINT fk_pages_job FOREIGN KEY (job_id) REFERENCES pdf_jobs(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;


-- 範例：狀態機 UPDATE 語句

-- pending → processing（worker 取出任務時）
-- UPDATE pdf_jobs SET status='processing', started_at=NOW() WHERE id=? AND status='pending'

-- 更新進度（每頁完成後）
-- UPDATE pdf_jobs SET current_page=?, progress=ROUND(current_page/page_count*100) WHERE id=?

-- processing → completed
-- UPDATE pdf_jobs SET status='completed', completed_at=NOW(),
--   output_path=?, output_name=?, download_expires_at=DATE_ADD(NOW(), INTERVAL 24 HOUR) WHERE id=?

-- processing → failed
-- UPDATE pdf_jobs SET status='failed', error_message=?, retry_count=retry_count+1 WHERE id=?

