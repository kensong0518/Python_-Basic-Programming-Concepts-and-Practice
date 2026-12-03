import express from 'express';
import { getPool } from '../db.js';

/**
 * 備份端點：排程沒有瀏覽器可以做 Google 登入，所以改用固定權杖。
 *
 * 成績是這套系統裡唯一重做不出來的資料，題庫可以重新產生、學生可以重新註冊，
 * 考過的成績不行。TiDB 免費方案的備份保留條件沒有保證，所以每週自己拉一份。
 *
 * 沒有設定 BACKUP_TOKEN 時這些路由一律 404，等於功能關閉。
 */
const router = express.Router();

router.use((req, res, next) => {
  const want = process.env.BACKUP_TOKEN;
  if (!want) return res.status(404).json({ error: 'Not found' });
  const got = req.get('X-Backup-Token') || '';
  // 長度不同就直接拒絕，避免下面的比較洩漏長度
  if (got.length !== want.length) return res.status(401).json({ error: '權杖不正確' });
  let diff = 0;
  for (let i = 0; i < want.length; i++) diff |= got.charCodeAt(i) ^ want.charCodeAt(i);
  if (diff !== 0) return res.status(401).json({ error: '權杖不正確' });
  next();
});

const csv = rows => {
  if (!rows.length) return '﻿(沒有資料)\r\n';
  const cols = Object.keys(rows[0]);
  const esc = v => {
    const s = v == null ? '' : (v instanceof Date ? v.toISOString() : String(v));
    return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  };
  return '﻿' + [cols.join(','), ...rows.map(r => cols.map(c => esc(r[c])).join(','))].join('\r\n') + '\r\n';
};

const send = (res, name, rows) => {
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${name}.csv"`);
  res.send(csv(rows));
};

router.get('/scores.csv', async (req, res) => {
  try {
    const [rows] = await getPool().query(
      `SELECT r.id, u.email, u.name, u.school, u.class_name,
              r.lang, r.chapter, r.total_questions, r.correct_count, r.score,
              r.duration_sec, r.submitted_at
         FROM exam_results r JOIN users u ON u.id = r.user_id
        ORDER BY r.submitted_at DESC`);
    send(res, 'scores', rows);
  } catch (err) {
    console.error('[backup/scores]', err.message);
    res.status(500).json({ error: '匯出失敗' });
  }
});

router.get('/students.csv', async (req, res) => {
  try {
    const [rows] = await getPool().query(
      `SELECT id, email, name, school, class_name, role, approval_status, created_at
         FROM users ORDER BY created_at`);
    send(res, 'students', rows);
  } catch (err) {
    console.error('[backup/students]', err.message);
    res.status(500).json({ error: '匯出失敗' });
  }
});

export default router;
