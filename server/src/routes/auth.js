import express from 'express';
import { verifyGoogleIdToken, findOrCreateUser, issueSessionCookie, clearSessionCookie, updateUserProfile, requireLogin, dbUnavailable } from '../auth.js';

const router = express.Router();

// 前端用 Google Identity Services 取得 id_token 後，POST 到這裡換取自家 session cookie
router.post('/google', async (req, res) => {
  try {
    const { credential } = req.body; // Google Identity Services 回傳欄位名為 credential
    if (!credential) return res.status(400).json({ error: '缺少 Google 憑證' });

    const profile = await verifyGoogleIdToken(credential);
    const user = await findOrCreateUser(profile);
    issueSessionCookie(res, user);

    res.json({
      id: user.id,
      email: user.email,
      name: user.name,
      school: user.school || null,
      class_name: user.class_name || null,
      picture: user.picture,
      role: user.role,
      approval_status: user.approval_status,
    });
  } catch (err) {
    console.error('[auth/google]', err.message);
    res.status(401).json({ error: 'Google 登入驗證失敗' });
  }
});

router.get('/me', (req, res) => {
  // 503 與 401 要分開：前者是系統連不上資料庫，後者才是真的沒登入。
  // 前端靠這個區別決定要顯示「稍候再試」還是登入畫面。
  if (req.authUnavailable) return dbUnavailable(req, res);
  if (!req.user) return res.status(401).json({ error: '尚未登入' });
  const { id, email, name, school, class_name, picture, role, approval_status } = req.user;
  res.json({ id, email, name, school: school || null, class_name: class_name || null, picture, role, approval_status });
});

// 首次登入（或姓名/學校尚未填寫）時，由使用者送出姓名與學校
router.post('/profile', requireLogin, async (req, res) => {
  try {
    const name = String(req.body?.name || '').trim().slice(0, 100);
    const school = String(req.body?.school || '').trim().slice(0, 100);
    const className = String(req.body?.className || '').trim().slice(0, 50);
    if (!name) return res.status(400).json({ error: '請填寫姓名' });
    if (!school) return res.status(400).json({ error: '請填寫學校' });
    if (!className) return res.status(400).json({ error: '請填寫班級' });

    const user = await updateUserProfile(req.user, { name, school, className });
    res.json({
      id: user.id,
      email: user.email,
      name: user.name,
      school: user.school || null,
      class_name: user.class_name || null,
      picture: user.picture,
      role: user.role,
      approval_status: user.approval_status,
    });
  } catch (err) {
    console.error('[auth/profile]', err.message);
    res.status(500).json({ error: '更新資料失敗，請稍後再試' });
  }
});

router.post('/logout', (req, res) => {
  clearSessionCookie(res);
  res.json({ ok: true });
});

export default router;
