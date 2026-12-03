import mysql from 'mysql2/promise';
import fs from 'fs';

let pool = null;

/**
 * 測試用：塞一個假的連線池進來，不必連真的 TiDB。
 * 正式執行時沒有人會呼叫它，pool 仍由 getPool() 自己建立。
 */
export function setPoolForTests(fake) {
  pool = fake;
}

export function getPool() {
  if (pool) return pool;

  const ssl = {};
  // TiDB Cloud 強制要求 TLS。若有提供 CA 檔就用它；否則用 Node 內建信任的 CA
  // （TiDB Cloud 的憑證多由公開 CA 簽發，通常不需自行指定 CA 也能驗證成功）。
  if (process.env.TIDB_CA_PATH) {
    ssl.ca = fs.readFileSync(process.env.TIDB_CA_PATH);
  }
  ssl.minVersion = 'TLSv1.2';

  pool = mysql.createPool({
    host: process.env.TIDB_HOST,
    port: Number(process.env.TIDB_PORT || 4000),
    user: process.env.TIDB_USER,
    password: process.env.TIDB_PASSWORD,
    database: process.env.TIDB_DATABASE || 'quizapp',
    ssl,
    waitForConnections: true,
    connectionLimit: 10,
    maxIdle: 5,
    idleTimeout: 60000,
    enableKeepAlive: true,
    // users.id 等是 BIGINT AUTO_RANDOM，數值遠超過 JS Number 的安全整數範圍；
    // 不轉成字串的話 id 會被四捨五入，之後用它查 WHERE id = ? 永遠查不到人。
    supportBigNumbers: true,
    bigNumberStrings: true,
  });

  return pool;
}

/**
 * 啟動時自動確保 schema 是最新的，避免每次加欄位都要手動連進 TiDB 執行 SQL。
 * 目前的遷移：users.school（就讀學校）、users.class_name（班級），都供管理員審核與分組用。
 */
export async function runMigrations() {
  await addColumn('school', 'VARCHAR(255) NULL', 'name');
  await addColumn('class_name', 'VARCHAR(64) NULL', 'school');
  await dropColumn('groq_key_enc');   // 已移除 AI 出題功能，連同存過的金鑰一併刪除
  await createExamSessions();
  await createQuestionReports();
  await createFeedback();
  await createPapers();
  startRetentionSweep();
}

/**
 * 定期清理只增不減的紀錄表。TiDB 免費方案容量 5 GiB，寫滿會直接拒絕連線，
 * 與其等爆掉，不如留下夠用的區間：教材存取紀錄 180 天、已處理的回報 90 天。
 * 每 12 小時掃一次就夠，失敗只記 log，不影響服務。
 */
/**
 * 老師出的考卷：每份存一個短代碼，用代碼可以把同一份題目與答案卷調回來。
 * 沒有這個的話重新整理就換一份，印壞了或要補印都得重出。
 */
async function createPapers() {
  try {
    await getPool().query(`
      CREATE TABLE IF NOT EXISTS papers (
        code       VARCHAR(12) PRIMARY KEY,
        user_id    BIGINT NOT NULL,
        payload    JSON NOT NULL,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        KEY idx_user (user_id),
        KEY idx_created (created_at)
      )`);
    console.log('[migrate] 已確認 papers 資料表存在');
  } catch (err) {
    console.error('[migrate] 建立 papers 失敗，APP 仍會繼續啟動：', err.message);
  }
}

function startRetentionSweep() {
  const sweep = async () => {
    try {
      const db = getPool();
      const [a] = await db.query('DELETE FROM apcs_access_log WHERE accessed_at < NOW() - INTERVAL 180 DAY');
      const [b] = await db.query('DELETE FROM question_reports WHERE resolved = 1 AND created_at < NOW() - INTERVAL 90 DAY');
      const [c] = await db.query('DELETE FROM papers WHERE created_at < NOW() - INTERVAL 365 DAY');
      // 截圖是這幾張表裡唯一會長大的東西。已處理的意見過 30 天先把圖清掉
      // （文字留著，日後還查得到發生過什麼），整筆過 90 天才刪。
      const [d] = await db.query(
        'UPDATE feedback SET shot = NULL, shot_mime = NULL ' +
        'WHERE resolved = 1 AND shot IS NOT NULL AND created_at < NOW() - INTERVAL 30 DAY');
      const [e] = await db.query('DELETE FROM feedback WHERE resolved = 1 AND created_at < NOW() - INTERVAL 90 DAY');
      if (a.affectedRows || b.affectedRows || c.affectedRows || d.affectedRows || e.affectedRows)
        console.log(`[retention] 清掉教材紀錄 ${a.affectedRows} 筆、已處理回報 ${b.affectedRows} 筆、` +
          `過期考卷 ${c.affectedRows} 份、意見截圖 ${d.affectedRows} 張、過期意見 ${e.affectedRows} 筆`);
    } catch (err) {
      console.error('[retention] 清理失敗，下次再試：', err.message);
    }
  };
  sweep();
  setInterval(sweep, 12 * 60 * 60 * 1000).unref();
}

/**
 * 考卷暫存：出卷時把答案留在伺服器，交卷時由伺服器計分，
 * 前端拿不到答案，也就無法自己改分數。交完或逾時就刪掉。
 */
async function createExamSessions() {
  try {
    await getPool().query(`
      CREATE TABLE IF NOT EXISTS exam_sessions (
        id         CHAR(36) PRIMARY KEY,
        user_id    BIGINT NOT NULL,
        payload    JSON NOT NULL,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        KEY idx_user (user_id),
        KEY idx_created (created_at)
      )`);
    console.log('[migrate] 已確認 exam_sessions 資料表存在');
  } catch (err) {
    console.error('[migrate] 建立 exam_sessions 失敗，APP 仍會繼續啟動：', err.message);
  }
}

/**
 * 題目回報：學生或老師看到有問題的題目時按一下就留下紀錄，
 * 連同題幹、程式碼、四個選項與系統判定的答案一起存，方便事後重現與修正。
 */
async function createQuestionReports() {
  try {
    await getPool().query(`
      CREATE TABLE IF NOT EXISTS question_reports (
        id         BIGINT AUTO_INCREMENT PRIMARY KEY,
        user_id    BIGINT NOT NULL,
        lang       VARCHAR(8)  NULL,
        gen        INT         NULL,
        ch         INT         NULL,
        payload    JSON NOT NULL,
        note       VARCHAR(500) NULL,
        resolved   TINYINT(1) NOT NULL DEFAULT 0,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        KEY idx_created (created_at),
        KEY idx_resolved (resolved)
      )`);
    console.log('[migrate] 已確認 question_reports 資料表存在');
  } catch (err) {
    console.error('[migrate] 建立 question_reports 失敗，APP 仍會繼續啟動：', err.message);
  }
}

/**
 * 學生的意見回饋，可以附一張截圖。
 *
 * 跟 question_reports 分開：那張表是「某一題有問題」，綁著題目內容與產生器編號；
 * 這張是「用起來有狀況」——畫面壞掉、操作卡住、建議，不一定跟題目有關。
 *
 * 截圖存 MEDIUMBLOB。TiDB 免費方案只有 5 GiB，寫滿會直接拒絕連線，所以
 * 伺服器端把單張壓在 400KB 以內，並在清理排程裡先砍圖、後砍整筆（見下方）。
 */
async function createFeedback() {
  try {
    await getPool().query(`
      CREATE TABLE IF NOT EXISTS feedback (
        id         BIGINT AUTO_INCREMENT PRIMARY KEY,
        user_id    BIGINT NOT NULL,
        kind       VARCHAR(16)  NOT NULL,
        message    VARCHAR(2000) NOT NULL,
        page       VARCHAR(64)  NULL,
        ua         VARCHAR(255) NULL,
        shot_mime  VARCHAR(32)  NULL,
        shot       MEDIUMBLOB   NULL,
        resolved   TINYINT(1) NOT NULL DEFAULT 0,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        KEY idx_created (created_at),
        KEY idx_resolved (resolved)
      )`);
    console.log('[migrate] 已確認 feedback 資料表存在');
  } catch (err) {
    console.error('[migrate] 建立 feedback 失敗，APP 仍會繼續啟動：', err.message);
  }
}

/** 補上一個欄位；已存在就略過。相容不支援 ADD COLUMN IF NOT EXISTS 的舊版 TiDB。 */
async function addColumn(name, type, after) {
  const db = getPool();
  try {
    await db.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS ${name} ${type} AFTER ${after}`);
    console.log(`[migrate] 已確認 users.${name} 欄位存在`);
    return;
  } catch (err) {
    if (err.code === 'ER_DUP_FIELDNAME') {
      console.log(`[migrate] users.${name} 欄位已存在，略過`);
      return;
    }
    console.warn(`[migrate] ADD COLUMN IF NOT EXISTS ${name} 失敗，改用相容做法：`, err.message);
  }
  try {
    const [cols] = await db.query(
      `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = ?`, [name]
    );
    if (cols.length === 0) {
      await db.query(`ALTER TABLE users ADD COLUMN ${name} ${type} AFTER ${after}`);
      console.log(`[migrate] 已新增 users.${name} 欄位`);
    } else {
      console.log(`[migrate] users.${name} 欄位已存在，略過`);
    }
  } catch (err2) {
    console.error(`[migrate] 新增 users.${name} 欄位失敗，APP 仍會繼續啟動：`, err2.message);
  }
}

/** 刪掉不再使用的欄位；不存在就當作已完成。欄位裡的資料會一起消失，這是刻意的。 */
async function dropColumn(name) {
  const db = getPool();
  try {
    const [cols] = await db.query(
      `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = ?`, [name]
    );
    if (cols.length === 0) return;
    await db.query(`ALTER TABLE users DROP COLUMN ${name}`);
    console.log(`[migrate] 已刪除 users.${name} 欄位`);
  } catch (err) {
    console.error(`[migrate] 刪除 users.${name} 欄位失敗，APP 仍會繼續啟動：`, err.message);
  }
}
