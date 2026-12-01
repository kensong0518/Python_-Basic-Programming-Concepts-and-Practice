import express from 'express';
import { verifyGoogleIdToken, findOrCreateUser, issueSessionCookie, clearSessionCookie, updateUserProfile, requireLogin } from '../auth.js';
import { getPool } from '../db.js';
import { encryptSecret, decryptSecret, maskSecret } from '../secret.js';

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
  if (!req.user) return res.status(401).json({ error: '尚未登入' });
  const { id, email, name, school, class_name, picture, role, approval_status, groq_key_enc } = req.user;
  const groq = groq_key_enc ? decryptSecret(groq_key_enc) : null;
  res.json({
    id, email, name, school: school || null, class_name: class_name || null,
    picture, role, approval_status,
    // 金鑰本身不放在這裡，只告訴前端綁了沒；要用的時候另外跟 /api/auth/groq 拿
    groqBound: !!groq, groqMasked: groq ? maskSecret(groq) : null,
  });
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

/* ===== 學生自己的 Groq 金鑰，綁在他的 Google 帳號上 =====
   加密後存進資料庫，換一台電腦登入就會自動帶出來；
   只回傳給本人，管理後台沒有任何地方讀得到別人的金鑰。 */

router.post('/groq', requireLogin, async (req, res) => {
  try {
    const key = String(req.body?.key || '').trim();
    if (!/^gsk_[A-Za-z0-9_-]{20,200}$/.test(key)) {
      return res.status(400).json({ error: '金鑰格式不對，應該是 gsk_ 開頭的那一串' });
    }
    await getPool().query('UPDATE users SET groq_key_enc = ? WHERE id = ?',
      [encryptSecret(key), req.user.id]);
    res.json({ ok: true, groqBound: true, groqMasked: maskSecret(key) });
  } catch (err) {
    console.error('[auth/groq] 儲存失敗：', err.message);
    res.status(500).json({ error: '金鑰儲存失敗，請稍後再試' });
  }
});

// 取回自己的金鑰給瀏覽器呼叫 Groq 用；只給本人，不給任何其他人
router.get('/groq', requireLogin, (req, res) => {
  const key = req.user.groq_key_enc ? decryptSecret(req.user.groq_key_enc) : null;
  if (!key) return res.status(404).json({ error: '尚未綁定金鑰' });
  res.setHeader('Cache-Control', 'no-store');
  res.json({ key });
});

router.delete('/groq', requireLogin, async (req, res) => {
  try {
    await getPool().query('UPDATE users SET groq_key_enc = NULL WHERE id = ?', [req.user.id]);
    res.json({ ok: true, groqBound: false });
  } catch (err) {
    console.error('[auth/groq] 解除綁定失敗：', err.message);
    res.status(500).json({ error: '解除綁定失敗，請稍後再試' });
  }
});

router.post('/logout', (req, res) => {
  clearSessionCookie(res);
  res.json({ ok: true });
});

export default router;
