import { OAuth2Client } from 'google-auth-library';
import jwt from 'jsonwebtoken';
import { getPool } from './db.js';

const googleClient = new OAuth2Client(process.env.GOOGLE_CLIENT_ID);

const SESSION_COOKIE = 'session';
const SESSION_TTL_SEC = 7 * 24 * 60 * 60; // 7 天

/** 驗證前端送來的 Google ID Token，回傳 {sub, email, name, picture} */
export async function verifyGoogleIdToken(idToken) {
  const ticket = await googleClient.verifyIdToken({
    idToken,
    audience: process.env.GOOGLE_CLIENT_ID,
  });
  const payload = ticket.getPayload();
  if (!payload || !payload.email_verified) {
    throw new Error('Google 帳號信箱未驗證，拒絕登入');
  }
  return {
    sub: payload.sub,
    email: payload.email,
    name: payload.name || payload.email,
    picture: payload.picture || null,
  };
}

/** ADMIN_EMAILS 白名單（逗號分隔，不分大小寫） */
function adminList() {
  return (process.env.ADMIN_EMAILS || '')
    .split(',')
    .map(s => s.trim().toLowerCase())
    .filter(Boolean);
}
function isAdminEmail(email) {
  return adminList().includes(String(email || '').toLowerCase());
}

/** 依 google_sub 查詢或建立使用者；管理員白名單信箱自動核准為 admin */
export async function findOrCreateUser({ sub, email, name, picture }) {
  const pool = getPool();
  const [rows] = await pool.query('SELECT * FROM users WHERE google_sub = ?', [sub]);
  if (rows.length > 0) {
    let user = rows[0];
    // ADMIN_EMAILS 是「誰是管理員」的唯一依據，每次登入都對照一次，兩個方向都會同步：
    //   加進白名單 → 下次登入自動升級（原本只在建立帳號時檢查，舊帳號會一直卡在 student）
    //   從白名單移除 → 下次登入自動降回 student
    // 保險：白名單整個空掉時（忘了設或設錯）一律不降級，免得把自己鎖在外面。
    const whitelist = adminList();
    if (user.role !== 'admin' && whitelist.includes(String(user.email || '').toLowerCase())) {
      await pool.query(
        "UPDATE users SET role = 'admin', approval_status = 'approved', approved_at = COALESCE(approved_at, ?) WHERE id = ?",
        [new Date(), user.id]
      );
      console.log(`[auth] ${user.email} 在白名單內，已升級為管理員`);
      user = { ...user, role: 'admin', approval_status: 'approved' };
    } else if (user.role === 'admin' && whitelist.length > 0 && !whitelist.includes(String(user.email || '').toLowerCase())) {
      // 只改角色，不動 approval_status：他仍是已核准的使用者，只是看不到管理後台。
      await pool.query("UPDATE users SET role = 'student' WHERE id = ?", [user.id]);
      console.log(`[auth] ${user.email} 已不在白名單內，降回學生`);
      user = { ...user, role: 'student' };
    }
    // 只同步頭像；姓名以使用者自己填寫的為準（填過學校代表已確認過姓名），不再被 Google 顯示名稱蓋掉
    if (user.school && user.class_name) {
      await pool.query('UPDATE users SET picture = ? WHERE id = ?', [picture, user.id]);
      return { ...user, picture };
    }
    await pool.query('UPDATE users SET name = ?, picture = ? WHERE id = ?', [name, picture, user.id]);
    return { ...user, name, picture };
  }

  const isAdmin = isAdminEmail(email);

  const [result] = await pool.query(
    `INSERT INTO users (google_sub, email, name, picture, role, approval_status, approved_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [sub, email, name, picture, isAdmin ? 'admin' : 'student', isAdmin ? 'approved' : 'pending', isAdmin ? new Date() : null]
  );
  // 不用 result.insertId 回查：AUTO_RANDOM 的 id 超過 JS 安全整數範圍，insertId 可能已失真
  const [newRows] = await pool.query('SELECT * FROM users WHERE google_sub = ?', [sub]);
  return newRows[0];
}

/**
 * 填寫或修改姓名與學校。
 * 被拒絕（含管理員撤銷核准）的學生改完資料就重新排進待審；
 * 已核准的學生若改了學校也要重審，避免核准後改填別校；只改姓名則維持核准。
 */
export async function updateUserProfile(user, { name, school, className }) {
  const pool = getPool();
  // 學校或班級改了就要重審：管理員是按班級核准的，改了班級等於換了一個審核對象
  const placeChanged = (user.school || '') !== school || (user.class_name || '') !== className;
  const backToPending = user.role !== 'admin' && (
    user.approval_status === 'rejected' || (user.approval_status === 'approved' && placeChanged)
  );
  if (backToPending) {
    await pool.query(
      `UPDATE users SET name = ?, school = ?, class_name = ?, approval_status = 'pending',
                        approved_at = NULL, approved_by = NULL
       WHERE id = ?`, [name, school, className, user.id]);
  } else {
    await pool.query('UPDATE users SET name = ?, school = ?, class_name = ? WHERE id = ?',
      [name, school, className, user.id]);
  }
  const [rows] = await pool.query('SELECT * FROM users WHERE id = ?', [user.id]);
  return rows[0];
}

export function issueSessionCookie(res, user) {
  const token = jwt.sign(
    { uid: String(user.id), email: user.email, role: user.role },
    process.env.JWT_SECRET,
    { expiresIn: SESSION_TTL_SEC }
  );
  res.cookie(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge: SESSION_TTL_SEC * 1000,
  });
}

export function clearSessionCookie(res) {
  res.clearCookie(SESSION_COOKIE);
}

/** Express middleware：解析 session cookie，附上 req.user（未登入則 req.user = null） */
export async function attachUser(req, res, next) {
  const token = req.cookies && req.cookies[SESSION_COOKIE];
  if (!token) {
    req.user = null;
    // 只記錄 API 請求（排除靜態檔），方便之後若又出現「明明登入了卻被當未登入」時，
    // 能判斷究竟是 cookie 根本沒送到，還是驗證/查詢失敗（兩者現在都會留下 log）。
    if (req.path.startsWith('/api/')) {
      console.warn('[attachUser] 沒有 session cookie:', req.method, req.path, 'cookie header=', req.headers.cookie ? '有(但無 session 欄位)' : '完全沒有 Cookie header');
    }
    return next();
  }
  /* 兩種失敗要分開，不能都當成「沒登入」。
     - 簽章錯或過期：這個人真的沒有有效身分，該請他重新登入。
     - 查資料庫失敗：他有有效的 cookie，是系統連不上資料庫。
       TiDB 免費層會休眠，Render 免費方案也會，所以一早第一個人很容易遇到。
       以前兩種都回「未登入」，學生會被丟回登入畫面——而他明明登入著，
       再點一次 Google 登入也一樣失敗（那也要資料庫），完全卡死又沒有說明。
       現在標記 authUnavailable，讓上層回 503 並告訴使用者稍後再試。 */
  let payload;
  try {
    payload = jwt.verify(token, process.env.JWT_SECRET);
  } catch (err) {
    req.user = null;
    return next();               // token 壞了或過期：真的沒登入
  }

  try {
    req.user = await lookupUserWithRetry(payload.uid);
    // 舊版簽出的 cookie 裡 uid 是失真的數字（BIGINT 被轉成 JS Number），用 id 查不到人；
    // 這時改用同一張已驗證過簽章的 token 裡的 email 找回使用者，舊 cookie 不必重新登入。
    if (!req.user && payload.email) {
      const [rows] = await getPool().query('SELECT * FROM users WHERE email = ? LIMIT 1', [payload.email]);
      req.user = rows[0] || null;
      if (!req.user) console.warn('[attachUser] token 有效但查不到使用者:', payload.email);
    }
  } catch (err) {
    console.error('[attachUser] 查使用者失敗（是資料庫問題，不是沒登入）:', err.message);
    req.user = null;
    req.authUnavailable = true;
  }
  next();
}

/** 查使用者，DB 連線第一次失敗（常見於冷啟動剛醒來）時重試一次 */
async function lookupUserWithRetry(uid) {
  const pool = getPool();
  try {
    const [rows] = await pool.query('SELECT * FROM users WHERE id = ?', [uid]);
    return rows[0] || null;
  } catch (err) {
    console.error('[attachUser] 第一次查詢失敗，0.3 秒後重試一次：', err.message);
    await new Promise(r => setTimeout(r, 300));
    const [rows] = await pool.query('SELECT * FROM users WHERE id = ?', [uid]);
    return rows[0] || null;
  }
}

/** 要求已登入 */
export function requireLogin(req, res, next) {
  if (!req.user) return res.status(401).json({ error: '請先登入' });
  next();
}

/** 要求管理員 */
export function requireAdmin(req, res, next) {
  if (req.authUnavailable) return dbUnavailable(req, res);
  // 拆成兩種狀況回不同訊息：未登入（含 session 驗證暫時失敗）回 401「請先登入」，
  // 已登入但角色不是 admin 才回 403「僅限管理員」，避免兩種情況混在一起誤導排查方向。
  if (!req.user) return res.status(401).json({ error: '請先登入' });
  if (req.user.role !== 'admin') return res.status(403).json({ error: '僅限管理員' });
  next();
}

/** 要求已核准的學生，或管理員（管理員永遠視為有權限） */
/** 身分查不到是因為資料庫連不上時，回 503 而不是 401——那不是「沒登入」 */
export function dbUnavailable(req, res) {
  return res.status(503).json({
    error: '系統正在喚醒中，請稍候幾秒再試一次',
    retry: true,
  });
}

export function requireApproved(req, res, next) {
  if (req.authUnavailable) return dbUnavailable(req, res);
  if (!req.user) return res.status(401).json({ error: '請先登入' });
  if (req.user.role === 'admin') return next();
  if (req.user.approval_status !== 'approved') {
    return res.status(403).json({ error: '帳號尚未通過管理員審核', status: req.user.approval_status });
  }
  next();
}
