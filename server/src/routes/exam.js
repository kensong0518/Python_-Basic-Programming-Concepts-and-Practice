import express from 'express';
import { randomUUID } from 'crypto';
import { getPool } from '../db.js';
import { requireApproved } from '../auth.js';
import { getBank, buildExam, stripAnswers } from '../bank.js';

const router = express.Router();
const LIMIT_MS = 90 * 60 * 1000;      // 考試時間
const GRACE_MS = 3 * 60 * 1000;       // 交卷寬限（網路慢、電腦卡頓）

/** AI 題由學生瀏覽器送上來，必須逐欄檢查，不能原封不動存進資料庫 */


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

    // 題目只由伺服器的內建題庫產生，不接受前端上傳任何題目或答案
    const built = buildExam({ lang, chapter, count, diff });
    if (!built) return res.status(400).json({ error: '題庫不足，請改章節或減少題數' });
    const { qs, relaxed } = built;

    const id = randomUUID();
    await pool.query('INSERT INTO exam_sessions (id, user_id, payload) VALUES (?, ?, ?)',
      [id, req.user.id, JSON.stringify({ qs, lang, chapter, src: 'bank' })]);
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

/**
 * 回報一題有問題。
 * 考卷還在（作答中）就由伺服器自己從 exam_sessions 取題目與正解，學生改不了；
 * 已交卷（session 已刪）才退而採用前端送來的內容，並標記來源以便判讀。
 */
router.post('/report', requireApproved, async (req, res) => {
  try {
    const pool = getPool();
    const examId = String(req.body?.examId || '');
    const idx = Number(req.body?.index);
    const note = String(req.body?.note || '').slice(0, 500);
    let payload = null, trusted = false;

    if (examId && Number.isInteger(idx)) {
      const [rows] = await pool.query(
        'SELECT payload FROM exam_sessions WHERE id = ? AND user_id = ?', [examId, req.user.id]);
      if (rows.length) {
        let p = rows[0].payload;
        if (typeof p === 'string') p = JSON.parse(p);
        const q = (p.qs || [])[idx];
        if (q) { payload = { ...q, lang: p.lang }; trusted = true; }
      }
    }
    if (!payload) {
      const c = req.body?.q;
      if (!c || !c.q) return res.status(400).json({ error: '缺少題目內容' });
      // 前端送來的內容不可信：一律剝成純文字再存。
      // 題庫的題幹本來就含 <code> 這類標籤，後台為了正常顯示會直接渲染，
      // 若原樣存下這裡的輸入，等於讓學生在管理員的瀏覽器裡插入 HTML。
      const txt = (v, max = 2000) => v == null ? null
        : String(v).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
      payload = { q: txt(c.q), code: txt(c.code, 4000), pyCode: txt(c.pyCode, 4000),
                  opts: Array.isArray(c.opts) ? c.opts.slice(0, 8).map(o => txt(o, 300)) : [],
                  a: Number.isInteger(c.a) ? c.a : null, exp: txt(c.exp, 4000),
                  gen: Number.isInteger(c.gen) ? c.gen : null,
                  ch: Number.isInteger(c.ch) ? c.ch : null,
                  lang: c.lang === 'python' ? 'python' : 'cpp' };
    }
    payload.trusted = trusted;

    // 每人每天 30 筆：回報是給老師看的，不是計分資料，共用的速率限制擋不住洗版
    const [[{ n }]] = await pool.query(
      'SELECT COUNT(*) AS n FROM question_reports WHERE user_id = ? AND created_at > NOW() - INTERVAL 1 DAY',
      [req.user.id]);
    if (n >= 30) return res.status(429).json({ error: '今天回報的題目已達上限，請明天再試' });

    // 同一個人回報同一題只留一筆，重覆按不會把清單洗掉
    const [dup] = await pool.query(
      `SELECT id FROM question_reports
        WHERE user_id = ? AND resolved = 0
          AND CAST(payload ->> '$.q' AS CHAR(255)) = CAST(? AS CHAR(255)) LIMIT 1`,
      [req.user.id, String(payload.q ?? '').slice(0, 255)]);
    if (dup.length) {
      if (note) await pool.query('UPDATE question_reports SET note = ? WHERE id = ?', [note, dup[0].id]);
      return res.json({ ok: true, merged: true });
    }

    await pool.query(
      'INSERT INTO question_reports (user_id, lang, gen, ch, payload, note) VALUES (?, ?, ?, ?, ?, ?)',
      [req.user.id, payload.lang ?? null, payload.gen ?? null, payload.ch ?? null,
       JSON.stringify(payload), note || null]);
    res.json({ ok: true });
  } catch (err) {
    console.error('[exam/report]', err.message);
    res.status(500).json({ error: '回報失敗，請稍後再試' });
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
