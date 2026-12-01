-- ============================================================
-- TiDB Cloud Starter（免費版）資料庫結構
-- 請在 TiDB Cloud 建立 Starter cluster 後，用其連線資訊
-- （mysql -h <host> -P 4000 -u <user> -p --ssl-mode=VERIFY_IDENTITY）
-- 執行本檔建立資料表。
-- ============================================================

CREATE DATABASE IF NOT EXISTS quizapp
  CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

USE quizapp;

-- 使用者表：Google 登入後建立/查詢。
-- role:            'admin' | 'student'
-- approval_status: 'pending' | 'approved' | 'rejected'
-- 管理員帳號（你自己的 Google 帳號）在首次登入時由環境變數 ADMIN_EMAILS
-- 自動設為 role='admin'、approval_status='approved'；其餘一律從 pending 開始。
CREATE TABLE IF NOT EXISTS users (
  id              BIGINT AUTO_RANDOM PRIMARY KEY,
  google_sub      VARCHAR(64)  NOT NULL,      -- Google ID Token 的 sub（唯一使用者 ID）
  email           VARCHAR(255) NOT NULL,
  name            VARCHAR(255) NOT NULL,
  school          VARCHAR(255) NULL,          -- 就讀學校，登入後由使用者自行填寫，供管理員審核時篩選
  class_name      VARCHAR(64)  NULL,          -- 班級，與學校一起作為審核與分組的依據
  groq_key_enc    VARCHAR(512) NULL,          -- 學生自己的 Groq 金鑰，AES-256-GCM 加密後儲存
  picture         VARCHAR(512) NULL,
  role            VARCHAR(16)  NOT NULL DEFAULT 'student',
  approval_status VARCHAR(16)  NOT NULL DEFAULT 'pending',
  created_at      TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  approved_at     TIMESTAMP NULL,
  approved_by     BIGINT NULL,
  UNIQUE KEY uk_google_sub (google_sub),
  KEY idx_email (email),
  KEY idx_approval_status (approval_status)
);

-- 測驗結果表：每次交卷寫入一筆。
CREATE TABLE IF NOT EXISTS exam_results (
  id              BIGINT AUTO_RANDOM PRIMARY KEY,
  user_id         BIGINT NOT NULL,
  lang            VARCHAR(16)  NOT NULL,       -- 'cpp' | 'python'
  chapter         VARCHAR(32)  NULL,           -- null 代表混合章節
  total_questions INT NOT NULL,
  correct_count   INT NOT NULL,
  score           DECIMAL(5,2) NOT NULL,       -- 百分比，例如 86.67
  duration_sec    INT NULL,
  detail_json     JSON NULL,                   -- 逐題作答紀錄（選填，供日後複查）
  submitted_at    TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_user_id (user_id),
  KEY idx_submitted_at (submitted_at)
);

-- APCS 教材存取紀錄（稽核用，非必要但有助於掌握誰看過）。
CREATE TABLE IF NOT EXISTS apcs_access_log (
  id          BIGINT AUTO_RANDOM PRIMARY KEY,
  user_id     BIGINT NOT NULL,
  accessed_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  ip          VARCHAR(64) NULL,
  KEY idx_user_id (user_id)
);
