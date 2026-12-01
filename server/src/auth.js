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

/** 依 google_sub 查詢或建立使用者；管理員白名單信箱自動核准為 admin */
export async function findOrCreateUser({ sub, email, name, picture }) {
  const pool = getPool();
  const [rows] = await pool.query('SELECT * FROM users WHERE google_sub = ?', [sub]);
  if (rows.length > 0) {
    // 同步最新的姓名/頭像（使用者可能改過 Google 大頭貼或顯示名稱）
    await pool.query('UPDATE users SET name = ?, picture = ? WHERE id = ?', [name, picture, rows[0].id]);
    return { ...rows[0], name, picture };
  }

  const adminEmails = (process.env.ADMIN_EMAILS || '')
    .split(',')
    .map(s => s.trim().toLowerCase())
    .filter(Boolean);
  const isAdmin = adminEmails.includes(email.toLowerCase());

  const [result] = await pool.query(
    `INSERT INTO users (google_sub, email, name, picture, role, approval_status, approved_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [sub, email, name, picture, isAdmin ? 'admin' : 'student', isAdmin ? 'approved' : 'pending', isAdmin ? new Date() : null]
  );
  const [newRows] = await pool.query('SELECT * FROM users WHERE id = ?', [result.insertId]);
  return newRows[0];
}

export function issueSessionCookie(res, user) {
  const token = jwt.sign(
    { uid: user.id, email: user.email, role: user.role },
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
  if (!token) { req.user = null; return next(); }
  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    const pool = getPool();
    const [rows] = await pool.query('SELECT * FROM users WHERE id = ?', [payload.uid]);
    req.user = rows[0] || null;
  } catch {
    req.user = null;
  }
  next();
}

/** 要求已登入 */
export function requireLogin(req, res, next) {
  if (!req.user) return res.status(401).json({ error: '請先登入' });
  next();
}

/** 要求管理員 */
export function requireAdmin(req, res, next) {
  if (!req.user || req.user.role !== 'admin') return res.status(403).json({ error: '僅限管理員' });
  next();
}

/** 要求已核准的學生，或管理員（管理員永遠視為有權限） */
export function requireApproved(req, res, next) {
  if (!req.user) return res.status(401).json({ error: '請先登入' });
  if (req.user.role === 'admin') return next();
  if (req.user.approval_status !== 'approved') {
    return res.status(403).json({ error: '帳號尚未通過管理員審核', status: req.user.approval_status });
  }
  next();
}
