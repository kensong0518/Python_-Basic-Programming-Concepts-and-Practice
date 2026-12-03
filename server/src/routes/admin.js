import express from 'express';
import ExcelJS from 'exceljs';
import { getPool } from '../db.js';
import { requireAdmin } from '../auth.js';
import { buildExam } from '../bank.js';
import { csvRow, BOM } from '../csv.js';
import { qbank2100 } from '../qbank.js';
import { distribution, QTYPES } from '../qtypes.js';
import { localStamp, excelDate } from '../localtime.js';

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

/**
 * 審核類的更新共用的收尾。
 *
 * 不能只看 affectedRows：MySQL 的 affectedRows 算的是「真的被改到的列」，
 * 一位本來就待審的學生再按一次「重設為待審」，欄位值完全沒變，affectedRows 會是 0，
 * 但人是存在的。所以 0 的時候要再查一次，確定是「查無此人」才回 404。
 */
async function doneOrMissing(pool, res, affectedRows, id) {
  if (affectedRows) return res.json({ ok: true });
  const [rows] = await pool.query("SELECT id FROM users WHERE id = ? AND role = 'student'", [id]);
  if (!rows.length) return res.status(404).json({ error: '找不到這位學生，或對象不是學生帳號' });
  res.json({ ok: true, unchanged: true });   // 人在，只是狀態本來就是這樣
}

// 審核：approve / reject
router.post('/students/:id/approve', async (req, res) => {
  const pool = getPool();
  const [r] = await pool.query(
    `UPDATE users SET approval_status = 'approved', approved_at = NOW(), approved_by = ?
     WHERE id = ? AND role = 'student'`,
    [req.user.id, req.params.id]
  );
  // 原本不論如何都回 ok:true，後台會顯示「已核准」，但資料庫可能根本沒動
  //（id 不存在，或對象不是學生），老師按完看不出差別。
  return doneOrMissing(pool, res, r.affectedRows, req.params.id);
});

router.post('/students/:id/reject', async (req, res) => {
  const pool = getPool();
  const [r] = await pool.query(
    `UPDATE users SET approval_status = 'rejected', approved_at = NOW(), approved_by = ?
     WHERE id = ? AND role = 'student'`,
    [req.user.id, req.params.id]
  );
  return doneOrMissing(pool, res, r.affectedRows, req.params.id);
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
  const [r] = await pool.query(
    `UPDATE users SET approval_status = 'pending', approved_at = NULL, approved_by = NULL
     WHERE id = ? AND role = 'student'`,
    [req.params.id]
  );
  return doneOrMissing(pool, res, r.affectedRows, req.params.id);
});

// 所有學生成績（admin 專用總覽）
/* ===== 老師出考卷（僅管理員）=====
   跟學生考試走同一個題庫，但這裡直接把答案與詳解一起回傳，方便印製答案卷。
   學生端永遠拿不到這個路由（router.use(requireAdmin) 擋在最前面）。 */
/* 第二套題庫：2100 題人工題庫，已去除重複題幹（2100 → 1514）、
   Python 版程式碼在建檔時就轉好存著，所以不會有兩套轉換器漂移的問題。 */
/** '2,3,5' → [2,3,5]；空字串或無效值一律當成「全部」 */
const parseList = v => String(v || '').split(',').map(Number).filter(n => Number.isInteger(n) && n > 0);


const shuffle = a => { const b = a.slice();
  for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; }
  return b; };

/** 真題：從人工題庫抽；章節與難度都可複選，不選就是全部 */
function pickReal({ lang, chapters, diffs, count }) {
  let pool = qbank2100();
  // 第 6 章在 C 是指標、在 Python 是參考語意，兩邊教的不是同一件事，
  // 所以有一批題目標了 pyOnly：只在 Python 模式出，C 模式看不到。
  if (lang === 'python') pool = pool.filter(q => !q.cppOnly && (!q.code || q.pyCode));
  else                   pool = pool.filter(q => !q.pyOnly);
  if (chapters.length) pool = pool.filter(q => chapters.includes(q.ch));
  let relaxed = false;
  if (diffs.length) {
    const hit = pool.filter(q => diffs.includes(q.diff));
    if (hit.length >= count) pool = hit;
    else { relaxed = true; pool = hit.concat(pool.filter(q => !diffs.includes(q.diff))); }
  }
  const picked = shuffle(pool).slice(0, count);
  if (!picked.length) return null;
  return { relaxed, qs: picked.map(q => ({
    ch: q.ch, q: q.q,
    code: lang === 'python' ? (q.pyCode ?? null) : (q.code ?? null),
    opts: q.opts, a: q.a, exp: q.exp ?? '', detailedExp: '', src: '真題',
  })) };
}

/* ===== 學生意見回饋 ===== */

router.get('/feedback', async (req, res) => {
  // 不撈 shot 本身，只回「有沒有圖」。一次列出幾十筆、每筆夾一張圖會很慢，
  // 圖另外用 /feedback/:id/shot 取。
  const [rows] = await getPool().query(`
    SELECT f.id, f.kind, f.message, f.page, f.ua, f.resolved, f.created_at,
           (f.shot IS NOT NULL) AS has_shot,
           u.name, u.email, u.school, u.class_name
    FROM feedback f JOIN users u ON u.id = f.user_id
    ORDER BY f.resolved ASC, f.created_at DESC
    LIMIT 200`);
  res.json(rows);
});

router.get('/feedback/:id/shot', async (req, res) => {
  const [rows] = await getPool().query('SELECT shot, shot_mime FROM feedback WHERE id = ?', [req.params.id]);
  const r = rows[0];
  if (!r || !r.shot) return res.status(404).send('沒有截圖');
  // 只送回當初存進去時驗證過的三種型別，並且明確禁止瀏覽器自行猜測型別
  const mime = ['image/png', 'image/jpeg', 'image/webp'].includes(r.shot_mime) ? r.shot_mime : 'application/octet-stream';
  res.set('Content-Type', mime);
  res.set('X-Content-Type-Options', 'nosniff');
  res.set('Content-Disposition', 'inline');
  res.set('Cache-Control', 'private, max-age=600');
  res.send(r.shot);
});

router.post('/feedback/:id/resolve', async (req, res) => {
  const [r] = await getPool().query('UPDATE feedback SET resolved = 1 WHERE id = ?', [req.params.id]);
  if (!r.affectedRows) {
    const [chk] = await getPool().query('SELECT id FROM feedback WHERE id = ?', [req.params.id]);
    if (!chk.length) return res.status(404).json({ error: '找不到這筆意見' });
  }
  res.json({ ok: true });
});

/**
 * 題型總覽：這套系統涵蓋哪些題型、各佔多少，以及學生實際抽到的卷長什麼樣。
 *
 * 兩個數字要分開看：
 *   題庫分布   = 人工題庫 2,235 題本身的組成
 *   實際出卷   = 學生按下「開始測驗」真正會拿到的分布（人工題庫與產生器各半）
 * 兩者不一樣是正常的——產生器偏重追程式碼，混進來之後會把比例往那邊拉。
 *
 * 實際出卷的部分要真的出幾份卷來統計，成本不低，所以存一份快取。
 */
let QTYPE_CACHE = null;
router.get('/qtypes', (req, res) => {
  const TTL = 10 * 60 * 1000;
  if (QTYPE_CACHE && Date.now() - QTYPE_CACHE.at < TTL) return res.json(QTYPE_CACHE.data);

  const bank = qbank2100();
  const byChapter = {};
  for (const ch of [...new Set(bank.map(q => q.ch))].sort((a, b) => a - b)) {
    byChapter[ch] = distribution(bank.filter(q => q.ch === ch)).slice(0, 6);
  }

  // 實際抽幾份卷來看學生拿到什麼
  const sample = [];
  for (let i = 0; i < 8; i++) {
    const r = buildExam({ lang: 'cpp', chapter: null, count: 25, diff: 2 });
    if (r) sample.push(...r.qs);
  }
  const realCount = sample.filter(q => q.gen === 'real').length;

  const data = {
    題型清單: QTYPES.map(t => ({ name: t.name, desc: t.desc })),
    題庫總數: bank.length,
    題庫分布: distribution(bank),
    各章節: byChapter,
    實際出卷: {
      樣本數: sample.length,
      人工題庫佔比: sample.length ? Math.round(realCount / sample.length * 1000) / 10 : 0,
      分布: distribution(sample),
    },
  };
  QTYPE_CACHE = { at: Date.now(), data };
  res.json(data);
});

/** 模板：用線上那套產生器即時生成，可以無限出卷 */
function pickTpl({ lang, chapters, diffs, count }) {
  const chs = chapters.length ? chapters : [null];
  const dfs = diffs.length ? diffs : [null];
  const out = [];
  const seen = new Set();
  // 章節與難度各組合輪流取，取到足量為止
  for (let round = 0; round < 12 && out.length < count; round++) {
    for (const ch of chs) for (const df of dfs) {
      if (out.length >= count) break;
      const built = buildExam({ lang, chapter: ch, count: Math.ceil(count / (chs.length * dfs.length)) + 4, diff: df });
      if (!built) continue;
      for (const q of built.qs) {
        if (out.length >= count) break;
        // 產生器把 C++ 放 code、Python 放 pyCode；依語言取對應那一份，
        // 否則 Python 卷會印出 C++ 程式碼（題幹寫 Python、程式卻是 printf）。
        const code = (lang === 'python' ? q.pyCode : q.code) ?? null;
        if (lang === 'python' && q.code && !q.pyCode) continue;   // 轉不出 Python 的題目不出
        const k = String(q.q) + '###' + String(code ?? '');
        if (seen.has(k)) continue;
        seen.add(k);
        out.push({ ch: q.ch, q: q.q, code, opts: q.opts, a: q.a,
                   exp: q.exp ?? '', detailedExp: q.detailedExp ?? '', src: '模板' });
      }
    }
  }
  return { relaxed: false, qs: shuffle(out).slice(0, count) };
}

/**
 * 模板產生器只涵蓋部分章節（例如第 8 章沒有產生器、第 6 章指標題轉不出 Python），
 * 這些章節若只靠模板會出不滿一張卷，改用真題補足；每題都帶 src 標籤，來源一看就知道。
 */
function topUp(qs, { lang, chapters, diffs, count }, from = 'real') {
  if (qs.length >= count) return { qs: qs.slice(0, count), topped: 0 };
  const seen = new Set(qs.map(q => String(q.q) + '###' + String(q.code ?? '')));
  const need = count - qs.length;
  const fill = from === 'tpl'
    ? pickTpl({ lang, chapters, diffs, count: need * 2 })
    : pickReal({ lang, chapters, diffs, count: need * 4 });
  const extra = (fill ? fill.qs : []).filter(q => {
    const k = String(q.q) + '###' + String(q.code ?? '');
    if (seen.has(k)) return false;
    seen.add(k); return true;
  }).slice(0, count - qs.length);
  return { qs: shuffle(qs.concat(extra)), topped: extra.length };
}

router.get('/paper', async (req, res) => {
  try {
    const lang = req.query.lang === 'python' ? 'python' : 'cpp';
    const count = Math.min(60, Math.max(5, Number(req.query.count) || 25));
    const chapters = parseList(req.query.chapters);
    const diffs = parseList(req.query.diffs);
    const mode = ['real', 'tpl', 'mix'].includes(req.query.mode) ? req.query.mode : 'real';

    let built, topped = 0;
    if (mode === 'real') {
      const r = pickReal({ lang, chapters, diffs, count });
      // 真題不足時（例如第 6 章指標題在 Python 下只有 45 題），用模板補滿
      const u = topUp(r ? r.qs : [], { lang, chapters, diffs, count }, 'tpl');
      topped = u.topped;
      built = u.qs.length ? { relaxed: !!(r && r.relaxed), qs: u.qs } : null;
    }
    else if (mode === 'tpl') {
      const t = pickTpl({ lang, chapters, diffs, count });
      const u = topUp(t ? t.qs : [], { lang, chapters, diffs, count });
      topped = u.topped;
      built = u.qs.length ? { relaxed: false, qs: u.qs } : null;
    } else {
      const half = Math.floor(count / 2);
      const r = pickReal({ lang, chapters, diffs, count: half });
      const t = pickTpl({ lang, chapters, diffs, count: count - half });
      const u = topUp([...(r ? r.qs : []), ...(t ? t.qs : [])], { lang, chapters, diffs, count });
      topped = u.topped;
      built = u.qs.length ? { relaxed: !!(r && r.relaxed), qs: u.qs } : null;
    }
    if (!built) return res.status(400).json({ error: '沒有符合條件的題目，請放寬條件' });

    // 每份考卷存一個短代碼，老師可以用代碼把同一份調回來補印。
    // 去掉 0/O/1/I 這些印出來會看錯的字。
    const AB = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
    const newCode = () => Array.from({ length: 6 }, () => AB[Math.floor(Math.random() * AB.length)]).join('');
    const payload = JSON.stringify({ qs: built.qs, lang, mode, chapters, diffs });

    // 一定要等存檔的結果出來再回應。
    // 原本是 fire-and-forget：寫入失敗只留一行 log，代碼照樣回傳、照樣印在
    // 考卷上，老師日後拿它補印只會得到「找不到這個代碼的考卷」，而那份卷
    // 早就印出去發下去了。寫不進去就不要給代碼，讓前端明說這份調不回來。
    let code = null;
    for (let i = 0; i < 3 && !code; i++) {
      const c = newCode();
      try {
        await getPool().query('INSERT INTO papers (code, user_id, payload) VALUES (?, ?, ?)',
          [c, req.user.id, payload]);
        code = c;
      } catch (err) {
        if (err.code === 'ER_DUP_ENTRY') continue;   // 撞號就換一組，再試
        console.error('[paper/save]', err.message);  // 其他錯誤（多半是連線）不重試
        break;
      }
    }

    res.json({
      lang, mode, chapters, diffs, count: built.qs.length, relaxed: !!built.relaxed, topped,
      short: Math.max(0, count - built.qs.length), code,
      generatedAt: new Date().toISOString(),
      qs: built.qs.map((q, i) => ({
        no: i + 1, ch: q.ch, q: q.q, code: q.code ?? null, opts: q.opts,
        a: q.a, exp: q.exp ?? '', detailedExp: q.detailedExp ?? '', src: q.src ?? '',
      })),
    });
  } catch (err) {
    console.error('[admin/paper]', err.message);
    res.status(500).json({ error: '出考卷失敗，請稍後再試' });
  }
});

/**
 * 這個條件組合有多少題可出。
 * 人工題庫各章各難度的題數相差很大（例如第 5 章基礎只有 17 題、第 8 章進階只有 36 題），
 * 老師選了之後才發現出不滿很惱人，所以設定階段就先算給他看。
 */
router.get('/paper/availability', (req, res) => {
  try {
    const lang = req.query.lang === 'python' ? 'python' : 'cpp';
    const chapters = parseList(req.query.chapters);
    const diffs = parseList(req.query.diffs);
    const bank = qbank2100();
    const hit = bank.filter(q =>
      (!chapters.length || chapters.includes(q.ch)) &&
      (!diffs.length || diffs.includes(q.diff)) &&
      (lang !== 'python' || !q.code || q.pyCode));
    // 模板可出多少不是固定值（產生器即時生成），回報有幾個章節有產生器就好
    const tplChs = (chapters.length ? chapters : [2, 3, 4, 5, 6, 7, 8])
      .filter(ch => { const r = buildExam({ lang, chapter: ch, count: 1, diff: null }); return r && r.qs.length; });
    res.json({ real: hit.length, tplChapters: tplChs, unlimited: tplChs.length > 0 });
  } catch (err) {
    console.error('[admin/paper/availability]', err.message);
    res.status(500).json({ error: '計算失敗' });
  }
});

/** 用代碼把先前出過的考卷原樣調回來（補印、對答案都用得到） */
router.get('/paper/:code', async (req, res) => {
  try {
    const code = String(req.params.code || '').toUpperCase().replace(/[^0-9A-Z]/g, '').slice(0, 12);
    if (!code) return res.status(400).json({ error: '代碼格式不對' });
    const [rows] = await getPool().query(
      'SELECT payload, created_at FROM papers WHERE code = ?', [code]);
    if (!rows.length) return res.status(404).json({ error: '找不到這個代碼的考卷' });
    let p = rows[0].payload;
    if (typeof p === 'string') p = JSON.parse(p);
    res.json({ ...p, code, createdAt: rows[0].created_at, count: (p.qs || []).length });
  } catch (err) {
    console.error('[admin/paper/:code]', err.message);
    res.status(500).json({ error: '調閱失敗' });
  }
});

/** 題目回報清單（最新在前），管理員看得到學生按了哪一題有問題 */
router.get('/reports', async (req, res) => {
  try {
    const [rows] = await getPool().query(
      `SELECT r.id, r.lang, r.gen, r.ch, r.payload, r.note, r.resolved, r.created_at,
              u.name, u.email
         FROM question_reports r JOIN users u ON u.id = r.user_id
        ORDER BY r.resolved ASC, r.created_at DESC LIMIT 300`);
    res.json(rows.map(r => ({
      ...r, payload: typeof r.payload === 'string' ? JSON.parse(r.payload) : r.payload,
    })));
  } catch (err) {
    console.error('[admin/reports]', err.message);
    res.status(500).json({ error: '讀取回報失敗' });
  }
});

/** 把一筆回報標記為已處理 */
router.post('/reports/:id/resolve', async (req, res) => {
  try {
    await getPool().query('UPDATE question_reports SET resolved = 1 WHERE id = ?', [req.params.id]);
    res.json({ ok: true });
  } catch (err) { res.status(500).json({ error: '更新失敗' }); }
});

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

// 刪除單筆成績
router.delete('/scores/:id', async (req, res) => {
  const pool = getPool();
  const [r] = await pool.query('DELETE FROM exam_results WHERE id = ?', [req.params.id]);
  res.json({ ok: true, deleted: r.affectedRows });
});

// 清除成績：預設只清某位學生的，帶 all=1 才清全部。兩者都要帶 confirm=yes，避免誤觸。
router.delete('/scores', async (req, res) => {
  if (req.query.confirm !== 'yes') return res.status(400).json({ error: '缺少確認參數' });
  const pool = getPool();
  if (req.query.all === '1') {
    const [r] = await pool.query('DELETE FROM exam_results');
    console.log(`[admin] ${req.user.email} 清除全部成績，共 ${r.affectedRows} 筆`);
    return res.json({ ok: true, deleted: r.affectedRows });
  }
  const userId = String(req.query.userId || '');
  if (!/^\d+$/.test(userId)) return res.status(400).json({ error: '缺少學生' });
  const [r] = await pool.query('DELETE FROM exam_results WHERE user_id = ?', [userId]);
  console.log(`[admin] ${req.user.email} 清除學生 ${userId} 的成績，共 ${r.affectedRows} 筆`);
  res.json({ ok: true, deleted: r.affectedRows });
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

  const header = ['姓名', '學校', '班級', 'Email', '語言', '章節', '題數', '答對數', '分數', '用時(秒)', '繳交時間'];
  const lines = [header.join(',')];
  for (const r of rows) {
    lines.push(csvRow([r.name, r.school ?? '', r.class_name ?? '', r.email, r.lang, r.chapter ?? '混合',
      r.total_questions, r.correct_count, r.score, r.duration_sec ?? '',
      localStamp(r.submitted_at)]));
  }
  const csv = BOM + lines.join('\r\n'); // BOM 讓 Excel 正確顯示中文

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="scores.csv"');
  res.send(csv);
});

/**
 * Excel 匯出：三張工作表
 *   成績明細 — 每次考試一列
 *   學生統整 — 每位學生一列（次數、最高、平均、最低、最近一次）
 *   班級統整 — 每個班級一列（人數、次數、平均、最高）
 */
router.get('/scores.xlsx', async (req, res) => {
  try {
    const pool = getPool();
    const [rows] = await pool.query(
      `SELECT u.id AS user_id, u.name, u.school, u.class_name, u.email,
              e.lang, e.chapter, e.total_questions, e.correct_count, e.score,
              e.duration_sec, e.submitted_at
       FROM exam_results e JOIN users u ON u.id = e.user_id
       ORDER BY u.school, u.class_name, u.name, e.submitted_at DESC
       LIMIT 20000`
    );

    const wb = new ExcelJS.Workbook();
    wb.creator = '程式能力自我檢測';
    wb.created = new Date();

    const head = (sheet, cols) => {
      sheet.columns = cols;
      const r = sheet.getRow(1);
      r.font = { bold: true, color: { argb: 'FFFFFFFF' } };
      r.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1D5C3A' } };
      r.alignment = { vertical: 'middle' };
      r.height = 22;
      sheet.views = [{ state: 'frozen', ySplit: 1 }];
      sheet.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: cols.length } };
    };
    const tw = v => (v == null ? '' : v);

    // 1. 成績明細
    const s1 = wb.addWorksheet('成績明細');
    head(s1, [
      { header: '姓名', key: 'name', width: 12 },
      { header: '學校', key: 'school', width: 20 },
      { header: '班級', key: 'klass', width: 12 },
      { header: 'Gmail', key: 'email', width: 28 },
      { header: '語言', key: 'lang', width: 9 },
      { header: '章節', key: 'chapter', width: 9 },
      { header: '題數', key: 'total', width: 8 },
      { header: '答對', key: 'ok', width: 8 },
      { header: '分數', key: 'score', width: 9 },
      { header: '用時(分)', key: 'mins', width: 10 },
      { header: '繳交時間', key: 'at', width: 20 },
    ]);
    for (const r of rows) {
      s1.addRow({
        name: tw(r.name), school: tw(r.school), klass: tw(r.class_name), email: tw(r.email),
        lang: r.lang === 'python' ? 'Python' : 'C++',
        chapter: r.chapter ? ('第' + r.chapter + '章') : '混合',
        total: r.total_questions, ok: r.correct_count, score: Number(r.score),
        mins: r.duration_sec == null ? '' : Math.round(r.duration_sec / 60),
        at: excelDate(r.submitted_at),
      });
    }
    s1.getColumn('at').numFmt = 'yyyy/mm/dd hh:mm';
    s1.getColumn('score').numFmt = '0.00';

    // 2. 學生統整
    const byUser = new Map();
    for (const r of rows) {
      const k = String(r.user_id);
      if (!byUser.has(k)) byUser.set(k, { name: r.name, school: r.school, klass: r.class_name, email: r.email, scores: [], last: null });
      const u = byUser.get(k);
      u.scores.push(Number(r.score));
      const t = new Date(r.submitted_at);
      if (!u.last || t > u.last) u.last = t;   // 比大小用真正的時刻，寫進 Excel 時才平移
    }
    const s2 = wb.addWorksheet('學生統整');
    head(s2, [
      { header: '姓名', key: 'name', width: 12 },
      { header: '學校', key: 'school', width: 20 },
      { header: '班級', key: 'klass', width: 12 },
      { header: 'Gmail', key: 'email', width: 28 },
      { header: '考試次數', key: 'n', width: 10 },
      { header: '最高分', key: 'max', width: 9 },
      { header: '平均分', key: 'avg', width: 9 },
      { header: '最低分', key: 'min', width: 9 },
      { header: '最近一次', key: 'last', width: 20 },
    ]);
    for (const u of byUser.values()) {
      s2.addRow({
        name: tw(u.name), school: tw(u.school), klass: tw(u.klass), email: tw(u.email),
        n: u.scores.length,
        max: Math.max(...u.scores),
        avg: Math.round((u.scores.reduce((a, b) => a + b, 0) / u.scores.length) * 100) / 100,
        min: Math.min(...u.scores),
        last: excelDate(u.last),
      });
    }
    s2.getColumn('last').numFmt = 'yyyy/mm/dd hh:mm';
    ['max', 'avg', 'min'].forEach(c => { s2.getColumn(c).numFmt = '0.00'; });

    // 3. 班級統整
    const byClass = new Map();
    for (const u of byUser.values()) {
      const k = (u.school || '未填') + '\u0000' + (u.klass || '未填');
      if (!byClass.has(k)) byClass.set(k, { school: u.school || '未填', klass: u.klass || '未填', students: 0, exams: 0, scores: [] });
      const c = byClass.get(k);
      c.students++;
      c.exams += u.scores.length;
      c.scores.push(...u.scores);
    }
    const s3 = wb.addWorksheet('班級統整');
    head(s3, [
      { header: '學校', key: 'school', width: 22 },
      { header: '班級', key: 'klass', width: 14 },
      { header: '人數', key: 'students', width: 9 },
      { header: '考試次數', key: 'exams', width: 10 },
      { header: '平均分', key: 'avg', width: 10 },
      { header: '最高分', key: 'max', width: 10 },
    ]);
    for (const c of byClass.values()) {
      s3.addRow({
        school: c.school, klass: c.klass, students: c.students, exams: c.exams,
        avg: c.scores.length ? Math.round((c.scores.reduce((a, b) => a + b, 0) / c.scores.length) * 100) / 100 : '',
        max: c.scores.length ? Math.max(...c.scores) : '',
      });
    }
    ['avg', 'max'].forEach(c => { s3.getColumn(c).numFmt = '0.00'; });

    const stamp = localStamp(new Date()).slice(0, 10);   // 當地日期，不然台灣早上匯出會標成前一天
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="scores-${stamp}.xlsx"`);
    await wb.xlsx.write(res);
    res.end();
  } catch (err) {
    console.error('[admin/scores.xlsx]', err.message);
    res.status(500).json({ error: 'Excel 匯出失敗' });
  }
});

export default router;
