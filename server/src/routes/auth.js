import express from 'express';
import { verifyGoogleIdToken, findOrCreateUser, issueSessionCookie, clearSessionCookie } from '../auth.js';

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
  if (!req.user) return res.status(401).json({ error: '尚未登入' });
  const { id, email, name, picture, role, approval_status } = req.user;
  res.json({ id, email, name, picture, role, approval_status });
});

router.post('/logout', (req, res) => {
  clearSessionCookie(res);
  res.json({ ok: true });
});

export default router;
