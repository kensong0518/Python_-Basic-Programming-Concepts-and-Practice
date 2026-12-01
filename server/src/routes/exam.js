import express from 'express';
import { getPool } from '../db.js';
import { requireApproved } from '../auth.js';

const router = express.Router();

// 交卷：寫入一筆測驗結果
router.post('/submit', requireApproved, async (req, res) => {
  try {
    const { lang, chapter, totalQuestions, correctCount, durationSec, detail } = req.body;

    if (!lang || !Number.isFinite(totalQuestions) || !Number.isFinite(correctCount)) {
      return res.status(400).json({ error: '缺少必要欄位' });
    }
    if (totalQuestions <= 0 || correctCount < 0 || correctCount > totalQuestions) {
      return res.status(400).json({ error: '成績資料不合理' });
    }

    const score = Math.round((correctCount / totalQuestions) * 10000) / 100;
    const pool = getPool();
    await pool.query(
      `INSERT INTO exam_results (user_id, lang, chapter, total_questions, correct_count, score, duration_sec, detail_json)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        req.user.id,
        lang,
        chapter || null,
        totalQuestions,
        correctCount,
        score,
        Number.isFinite(durationSec) ? durationSec : null,
        detail ? JSON.stringify(detail) : null,
      ]
    );

    res.json({ ok: true, score });
  } catch (err) {
    console.error('[exam/submit]', err.message);
    res.status(500).json({ error: '成績上傳失敗，請稍後再試' });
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
