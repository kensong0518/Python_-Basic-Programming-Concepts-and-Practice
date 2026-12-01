import express from 'express';
import { randomUUID } from 'crypto';
import { getPool } from '../db.js';
import { requireApproved } from '../auth.js';
import { getBank, buildExam, stripAnswers } from '../bank.js';

const router = express.Router();
const LIMIT_MS = 90 * 60 * 1000;      // 考試時間
const GRACE_MS = 3 * 60 * 1000;       // 交卷寬限（網路慢、電腦卡頓）

/** AI 題由學生瀏覽器送上來，必須逐欄檢查，不能原封不動存進資料庫 */
function sanitizeClientQs(raw) {
  if (!Array.isArray(raw)) return [];
  const str = (v, n) => String(v ?? '').slice(0, n);
  return raw.slice(0, 50).map((q, i) => {
    const opts = Array.isArray(q?.opts) ? q.opts.slice(0, 4).map(o => str(o, 300)) : [];
    const a = Number(q?.a);
    if (opts.length !== 4 || !Number.isInteger(a) || a < 0 || a > 3) return null;
    if (new Set(opts.map(o => o.trim())).size !== 4) return null;
    return {
      id: 'A' + (i + 1),
      ch: Number(q?.ch) || 2,
      q: str(q?.q, 4000),
      code: q?.code ? str(q.code, 4000) : null,
      pyCode: q?.pyCode ? str(q.pyCode, 4000) : null,
      opts, a,
      exp: str(q?.exp, 4000),
      detailedExp: str(q?.detailedExp, 8000),
      lang: q?.lang === 'python' ? 'python' : 'cpp',
      ai: true,
      verified: !!q?.verified,
    };
  }).filter(Boolean);
}

/**
 * 開始考試：由伺服器出卷並保管答案，回給前端的題目不含答案與詳解。
 * 這是「成績不能偽造」的關鍵——前端沒有答案，分數也不是前端算的。
 */
router.post('/start', requireApproved, async (req, res) => {
  try {
    const pool = getPool();
    const lang = req.body?.lang === 'python' ? 'python' : 'cpp';
    const count = Math.min(50, Math.max(5, Number(req.body?.count) || 25));
    const diff = [1, 2, 3].includes(Number(req.body?.diff)) ? Number(req.body.diff) : 2;
    let chapter = req.body?.chapter == null ? null : Number(req.body.chapter);
    if (chapter != null && !getBank().CHS.some(c => c.id === chapter)) chapter = null;

    let qs, relaxed = false, src = 'bank';
    if (req.body?.mode === 'ai') {
      // AI 題在學生自己的瀏覽器用他自己的金鑰產生，伺服器只負責保管答案與計分
      qs = sanitizeClientQs(req.body?.qs);
      if (!qs.length) return res.status(400).json({ error: '沒有可用的 AI 題目' });
      src = 'ai';
    } else {
      const built = buildExam({ lang, chapter, count, diff });
      if (!built) return res.status(400).json({ error: '題庫不足，請改章節或減少題數' });
      qs = built.qs;
      relaxed = built.relaxed;
    }

    const id = randomUUID();
    await pool.query('INSERT INTO exam_sessions (id, user_id, payload) VALUES (?, ?, ?)',
      [id, req.user.id, JSON.stringify({ qs, lang, chapter, src })]);
    // 順手清掉過期的考卷，不用另外排程
    pool.query('DELETE FROM exam_sessions WHERE created_at < NOW() - INTERVAL 6 HOUR').catch(() => {});

    res.json({ examId: id, limitMs: LIMIT_MS, relaxed, qs: stripAnswers(qs) });
  } catch (err) {
    console.error('[exam/start]', err.message);
    res.status(500).json({ error: '出卷失敗，請稍後再試' });
  }
});

/** 交卷：答案留在伺服器，這裡重新計分後才寫入成績 */
router.post('/submit', requireApproved, async (req, res) => {
  try {
    const pool = getPool();
    const examId = String(req.body?.examId || '');
    if (!examId) return res.status(400).json({ error: '缺少考卷編號，請重新開始考試' });

    const [rows] = await pool.query(
      'SELECT payload, created_at FROM exam_sessions WHERE id = ? AND user_id = ?',
      [examId, req.user.id]);
    if (!rows.length) return res.status(404).json({ error: '找不到這份考卷，可能已經交過或已逾時' });

    let payload = rows[0].payload;
    if (typeof payload === 'string') payload = JSON.parse(payload);
    const qs = payload.qs || [];
    const startedAt = new Date(rows[0].created_at).getTime();
    const elapsedSec = Math.round((Date.now() - startedAt) / 1000);
    if (Date.now() - startedAt > LIMIT_MS + GRACE_MS) {
      await pool.query('DELETE FROM exam_sessions WHERE id = ?', [examId]);
      return res.status(410).json({ error: '這份考卷已經逾時' });
    }

    const answers = Array.isArray(req.body?.answers) ? req.body.answers : [];
    let ok = 0;
    const detail = qs.map((q, i) => {
      const picked = Number.isInteger(answers[i]) ? answers[i] : -1;
      const right = picked === q.a;
      if (right) ok++;
      return { ch: q.ch, gen: q.gen ?? null, ai: !!q.ai, picked, correct: q.a, ok: right };
    });
    const score = Math.round((ok / qs.length) * 10000) / 100;

    const chapters = [...new Set(qs.map(q => q.ch))];
    await pool.query(
      `INSERT INTO exam_results (user_id, lang, chapter, total_questions, correct_count, score, duration_sec, detail_json)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [req.user.id, payload.lang || 'cpp', chapters.length === 1 ? String(chapters[0]) : null,
       qs.length, ok, score, Math.min(elapsedSec, LIMIT_MS / 1000), JSON.stringify(detail)]);
    await pool.query('DELETE FROM exam_sessions WHERE id = ?', [examId]);

    // 交卷之後才把答案與詳解送回去，讓學生看解析
    res.json({
      ok: true, score, correctCount: ok, total: qs.length,
      key: qs.map(q => ({ a: q.a, exp: q.exp, detailedExp: q.detailedExp })),
    });
  } catch (err) {
    console.error('[exam/submit]', err.message);
    res.status(500).json({ error: '交卷失敗，請稍後再試' });
  }
});

// 查詢自己的歷史成績
router.get('/mine', requireApproved, async (req, res) => {
  const pool = getPool();
  const [rows] = await pool.query(
    `SELECT id, lang, chapter, total_questions, correct_count, score, duration_sec, detail_json, submitted_at
     FROM exam_results WHERE user_id = ? ORDER BY submitted_at DESC LIMIT 100`,
    [req.user.id]
  );
  res.json(rows);
});

export default router;
