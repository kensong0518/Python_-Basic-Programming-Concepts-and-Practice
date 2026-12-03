import 'dotenv/config';
import express from 'express';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import path from 'path';
import { fileURLToPath } from 'url';

import { attachUser } from './auth.js';
import { runMigrations, getPool } from './db.js';
import authRoutes from './routes/auth.js';
import examRoutes from './routes/exam.js';
import adminRoutes from './routes/admin.js';
import apcsRoutes from './routes/apcs.js';
import feedbackRoutes from './routes/feedback.js';
import backupRoutes from './routes/backup.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();

const STARTED_AT = new Date().toISOString();

app.disable('x-powered-by');   // 不必對外宣告用什麼框架

// Render 在前面擺了一層反向代理，應用程式收到的連線一律來自那層代理。
// 不開這個設定的話 req.ip 對每個人都是同一個值，造成兩件事：
//   1. 下面的速率限制會變成「全站共用一個額度」——一個班級同時交卷就會互相擠爆
//   2. apcs_access_log 存的來源 IP 全部一樣，教材外流時追查不到是誰
// 設 1 代表只信任最靠近的那一跳（Render 的代理），不會讓使用者自己偽造
// X-Forwarded-For 來繞過限流。
app.set('trust proxy', 1);

// 安全標頭。沒有裝 helmet，是因為這裡只需要固定這幾個標頭，
// CSP 的來源清單本來就要自己列（Google 登入 + 訪客徽章），多一個相依套件沒有好處。
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Strict-Transport-Security', 'max-age=15552000; includeSubDomains');
  // 教材是整份第三方 HTML，含自己的行內樣式與腳本，套 CSP 會直接壞掉，所以排除這條路由
  if (!req.path.startsWith('/api/apcs/content')) {
    res.setHeader('Content-Security-Policy', [
      "default-src 'self'",
      // script-src 不含 'unsafe-inline'：畫面上的 66 個行內 on* 屬性已改成
      // data-act + 事件委派（app.js 底部的 ACTIONS 表），所以不必再開。
      // 開著的話，萬一哪天有欄位漏了跳脫，注入的腳本就會真的執行。
      "script-src 'self' https://accounts.google.com https://apis.google.com",
      // style-src 仍保留 'unsafe-inline'：畫面大量使用 style="..." 屬性，
      // 而樣式注入的危害遠小於腳本注入，先不動。
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://accounts.google.com",
      "font-src 'self' https://fonts.gstatic.com data:",
      "img-src 'self' data: https:",
      "connect-src 'self' https://accounts.google.com",
      "frame-src https://accounts.google.com",
      "frame-ancestors 'self'",
      "base-uri 'self'",
      "form-action 'self'",
    ].join('; '));
  }
  next();
});

/**
 * 限流的計數單位：有登入就算在「這個人」頭上，沒登入才退回 IP。
 *
 * 為什麼不直接用 IP：一整個班在同一間電腦教室上課，對外是同一個 IP。
 * 照 IP 算的話三十幾個學生共用一份額度，同時開始考試就會集體被擋下來，
 * 而真正要防的濫用（同一個人狂打）反而擋不住。
 */
const byUser = req => (req.user ? 'u:' + req.user.id : 'ip:' + req.ip);

/**
 * 最小可用的速率限制：單一執行個體、記憶體計數。
 * Render 免費方案只有一個執行個體，不需要 Redis；重啟後歸零也可以接受。
 */
function rateLimit({ windowMs, max, key = byUser, message = '操作太頻繁，請稍後再試' }) {
  const hits = new Map();
  setInterval(() => {
    const now = Date.now();
    for (const [k, v] of hits) if (now > v.reset) hits.delete(k);
  }, windowMs).unref();
  return (req, res, next) => {
    const k = key(req);
    const now = Date.now();
    let e = hits.get(k);
    if (!e || now > e.reset) { e = { count: 0, reset: now + windowMs }; hits.set(k, e); }
    e.count++;
    if (e.count > max) {
      res.setHeader('Retry-After', Math.ceil((e.reset - now) / 1000));
      return res.status(429).json({ error: message });
    }
    next();
  };
}

// 前後端是同一個網域，所以正常情況下根本不需要 CORS。
// 原本的預設值是 `|| true`，意思是「反射任何來源」，再配上 credentials: true，
// 等於哪天 FRONTEND_ORIGIN 被刪掉或打錯，任何網站都能帶著使用者的 cookie 來讀 API。
// 現在改成：有設就只放行那一個來源，沒設就完全不發 CORS 標頭（同源照常運作）。
const FRONTEND_ORIGIN = process.env.FRONTEND_ORIGIN;
if (FRONTEND_ORIGIN) {
  app.use(cors({ origin: FRONTEND_ORIGIN, credentials: true }));
} else {
  console.log('[cors] 未設定 FRONTEND_ORIGIN，只允許同源請求');
}
app.use(express.json({ limit: '1mb' }));
app.use(cookieParser());
app.use(attachUser);

// 登入與交卷是最該限流的兩條路：前者會打到 Google 驗證，後者會寫資料庫。
// 額度是按「一間電腦教室四十人同時操作」抓的，不是按單人瀏覽抓的。
//
// /api/auth 只能照 IP 算（還沒登入，認不出是誰），所以額度要容得下整班同時登入：
// 每人登入前後大約 3 個請求，四十人就是 120。登入本身要有 Google 簽發的
// 有效 id_token 才過得了，猜不出來，所以這條路的限流本來就不是主要防線。
app.use('/api/auth', rateLimit({ windowMs: 60_000, max: 150, key: req => 'ip:' + req.ip, message: '登入嘗試太頻繁，請稍候再試' }), authRoutes);
app.use('/api/exam', rateLimit({ windowMs: 60_000, max: 60 }), examRoutes);
app.use('/api/admin', rateLimit({ windowMs: 60_000, max: 240 }), adminRoutes);
app.use('/api/apcs', rateLimit({ windowMs: 60_000, max: 20, message: '教材載入太頻繁，請稍候再試' }), apcsRoutes);
// 附截圖的請求比較重，而且正常使用一分鐘不會送好幾次
app.use('/api/feedback', rateLimit({ windowMs: 60_000, max: 6, message: '送太快了，請稍候再試' }), feedbackRoutes);
// 備份由排程呼叫，走固定權杖而非 Google 登入；沒設 BACKUP_TOKEN 時一律 404
app.use('/api/backup', rateLimit({ windowMs: 60_000, max: 6 }), backupRoutes);

// 回傳目前跑的是哪一版，部署後用它確認新版真的上線了（手動部署曾經點擊落空而沒人發現）。
// RENDER_GIT_COMMIT 由 Render 自動注入；本機跑沒有這個變數，回 'dev'。
app.get('/api/health', (req, res) => res.json({
  ok: true,
  commit: process.env.RENDER_GIT_COMMIT || 'dev',
  startedAt: STARTED_AT,
}));

// 深層健康檢查：連得到資料庫才算健康，供外部監控判斷
app.get('/api/health/deep', rateLimit({ windowMs: 60_000, max: 30, key: req => 'ip:' + req.ip }), async (req, res) => {
  try {
    await getPool().query('SELECT 1');
    res.json({ ok: true, db: 'up' });
  } catch (err) {
    console.error('[health/deep]', err.message);
    res.status(503).json({ ok: false, db: 'down' });
  }
});

// 靜態網站（原本的題庫 app）
const PUBLIC_DIR = path.join(__dirname, '..', '..', 'public');
app.use(express.static(PUBLIC_DIR));

app.use((req, res) => res.status(404).json({ error: 'Not found' }));

// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  console.error('[unhandled]', err);
  res.status(500).json({ error: '伺服器內部錯誤' });
});

const PORT = process.env.PORT || 3000;
runMigrations()
  .catch(err => console.error('[migrate] 執行遷移時發生未預期錯誤：', err.message))
  .finally(() => {
    app.listen(PORT, () => {
      console.log(`後端已啟動：http://localhost:${PORT}`);
    });
  });
