import express from 'express';
import { getPool } from '../db.js';
import { requireAdmin } from '../auth.js';

const router = express.Router();
router.use(requireAdmin);

// 學生列表（含審核狀態），可用 ?status=pending、?school=關鍵字、?q=姓名或信箱關鍵字 篩選
router.get('/students', async (req, res) => {
  const pool = getPool();
  const { status } = req.query;
  const school = String(req.query.school || '').trim();
  const klass = String(req.query.class || '').trim();
  const q = String(req.query.q || '').trim();
  const like = v => '%' + v.replace(/[\\%_]/g, '\\$&') + '%';
  let sql = `SELECT id, email, name, school, class_name, picture, role, approval_status, created_at, approved_at
             FROM users WHERE role = 'student'`;
  const params = [];
  if (status) { sql += ' AND approval_status = ?'; params.push(status); }
  if (school) { sql += ' AND school LIKE ?'; params.push(like(school)); }
  if (klass) { sql += ' AND class_name LIKE ?'; params.push(like(klass)); }
  if (q) { sql += ' AND (name LIKE ? OR email LIKE ?)'; params.push(like(q), like(q)); }
  sql += ' ORDER BY school IS NULL, school, class_name IS NULL, class_name, created_at DESC';
  const [rows] = await pool.query(sql, params);
  res.json(rows);
});

// 已填寫過的學校與班級清單（含人數），給篩選下拉選單用
router.get('/schools', async (req, res) => {
  const pool = getPool();
  const [rows] = await pool.query(
    `SELECT school, class_name, COUNT(*) AS total,
            SUM(approval_status = 'pending') AS pending
     FROM users WHERE role = 'student' AND school IS NOT NULL AND school <> ''
     GROUP BY school, class_name ORDER BY school, class_name`
  );
  res.json(rows.map(r => ({
    school: r.school, class_name: r.class_name || '',
    total: Number(r.total), pending: Number(r.pending),
  })));
});

// 審核：approve / reject
router.post('/students/:id/approve', async (req, res) => {
  const pool = getPool();
  await pool.query(
    `UPDATE users SET approval_status = 'approved', approved_at = NOW(), approved_by = ?
     WHERE id = ? AND role = 'student'`,
    [req.user.id, req.params.id]
  );
  res.json({ ok: true });
});

router.post('/students/:id/reject', async (req, res) => {
  const pool = getPool();
  await pool.query(
    `UPDATE users SET approval_status = 'rejected', approved_at = NOW(), approved_by = ?
     WHERE id = ? AND role = 'student'`,
    [req.user.id, req.params.id]
  );
  res.json({ ok: true });
});

// 批次審核：一次通過或拒絕多位學生（例如同一所學校整批處理）
router.post('/students/batch', async (req, res) => {
  const ids = Array.isArray(req.body?.ids) ? req.body.ids.map(String).filter(v => /^\d+$/.test(v)).slice(0, 500) : [];
  const action = req.body?.action;
  if (!ids.length) return res.status(400).json({ error: '沒有選取任何學生' });
  if (action !== 'approve' && action !== 'reject') return res.status(400).json({ error: '不支援的操作' });
  const pool = getPool();
  const [result] = await pool.query(
    `UPDATE users SET approval_status = ?, approved_at = NOW(), approved_by = ?
     WHERE role = 'student' AND id IN (${ids.map(() => '?').join(',')})`,
    [action === 'approve' ? 'approved' : 'rejected', req.user.id, ...ids]
  );
  res.json({ ok: true, updated: result.affectedRows });
});

// 回到待審核狀態（若誤按核准/拒絕想復原）
router.post('/students/:id/reset', async (req, res) => {
  const pool = getPool();
  await pool.query(
    `UPDATE users SET approval_status = 'pending', approved_at = NULL, approved_by = NULL
     WHERE id = ? AND role = 'student'`,
    [req.params.id]
  );
  res.json({ ok: true });
});

// 所有學生成績（admin 專用總覽）
router.get('/scores', async (req, res) => {
  const pool = getPool();
  const [rows] = await pool.query(
    `SELECT e.id, e.user_id, u.name, u.school, u.class_name, u.email, e.lang, e.chapter,
            e.total_questions, e.correct_count, e.score, e.duration_sec, e.submitted_at
     FROM exam_results e JOIN users u ON u.id = e.user_id
     ORDER BY e.submitted_at DESC LIMIT 2000`
  );
  res.json(rows);
});

// CSV 匯出
router.get('/scores.csv', async (req, res) => {
  const pool = getPool();
  const [rows] = await pool.query(
    `SELECT u.name, u.school, u.class_name, u.email, e.lang, e.chapter, e.total_questions, e.correct_count,
            e.score, e.duration_sec, e.submitted_at
     FROM exam_results e JOIN users u ON u.id = e.user_id
     ORDER BY e.submitted_at DESC LIMIT 5000`
  );

  const esc = v => {
    if (v === null || v === undefined) return '';
    const s = String(v);
    return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  };
  const header = ['姓名', '學校', '班級', 'Email', '語言', '章節', '題數', '答對數', '分數', '用時(秒)', '繳交時間'];
  const lines = [header.join(',')];
  for (const r of rows) {
    lines.push([r.name, r.school ?? '', r.class_name ?? '', r.email, r.lang, r.chapter ?? '混合', r.total_questions, r.correct_count, r.score, r.duration_sec ?? '', r.submitted_at.toISOString?.() ?? r.submitted_at].map(esc).join(','));
  }
  const csv = '﻿' + lines.join('\r\n'); // BOM 讓 Excel 正確顯示中文

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="scores.csv"');
  res.send(csv);
});

export default router;
