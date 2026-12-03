/**
 * 學生的意見回饋，可附一張截圖。
 *
 * 與 /api/exam/report 的分工：那條是「這一題怪怪的」，綁著題目與產生器編號；
 * 這條是「用起來有狀況」——畫面破掉、按了沒反應、想建議什麼，不一定跟題目有關。
 */
import { Router } from 'express';
import { getPool } from '../db.js';
import { requireApproved } from '../auth.js';

const router = Router();

const KINDS = ['bug', 'question', 'suggestion', 'other'];
const MAX_SHOT = 400 * 1024;        // 單張截圖上限；前端會先壓過，這裡是最後一道
const MAX_MSG = 2000;

/**
 * 只認這三種圖片，而且用檔頭位元組判斷，不看前端宣告的 MIME。
 *
 * 宣告是可以亂填的。若放任一個其實是 HTML 的檔案進來、之後又原樣送回瀏覽器，
 * 就等於在自己的網域上託管了一頁別人寫的內容。雖然回應有 nosniff 擋著，
 * 但擋在入口比擋在出口可靠。
 */
function sniffImage(buf) {
  if (buf.length < 12) return null;
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4E && buf[3] === 0x47) return 'image/png';
  if (buf[0] === 0xFF && buf[1] === 0xD8 && buf[2] === 0xFF) return 'image/jpeg';
  if (buf.subarray(0, 4).toString('latin1') === 'RIFF' &&
      buf.subarray(8, 12).toString('latin1') === 'WEBP') return 'image/webp';
  return null;
}

/** data:image/...;base64,xxxx → Buffer；格式不對就回 null */
function decodeShot(dataUrl) {
  if (typeof dataUrl !== 'string') return null;
  const m = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl.trim());
  if (!m) return null;
  let buf;
  try { buf = Buffer.from(m[2], 'base64'); } catch { return null; }
  if (!buf.length || buf.length > MAX_SHOT) return null;
  const mime = sniffImage(buf);
  // 宣告與實際內容要一致，否則不收
  return mime && mime === `image/${m[1] === 'jpeg' ? 'jpeg' : m[1]}` ? { buf, mime } : null;
}

router.post('/', requireApproved, async (req, res) => {
  try {
    const kind = KINDS.includes(req.body?.kind) ? req.body.kind : 'other';
    const message = String(req.body?.message ?? '').trim().slice(0, MAX_MSG);
    if (message.length < 4) return res.status(400).json({ error: '請多寫一點，至少四個字' });

    const page = String(req.body?.page ?? '').trim().slice(0, 64) || null;
    // 瀏覽器字串只用來排查「只有某個瀏覽器會壞」這類問題
    const ua = String(req.headers['user-agent'] ?? '').slice(0, 255) || null;

    let shot = null;
    if (req.body?.shot) {
      shot = decodeShot(req.body.shot);
      if (!shot) return res.status(400).json({
        error: '截圖讀不出來。請用 PNG、JPG 或 WebP，大小 400KB 以內（網頁會自動壓縮，若仍過大請改截小一點的範圍）',
      });
    }

    await getPool().query(
      'INSERT INTO feedback (user_id, kind, message, page, ua, shot_mime, shot) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [req.user.id, kind, message, page, ua, shot?.mime ?? null, shot?.buf ?? null]
    );
    res.json({ ok: true });
  } catch (err) {
    console.error('[feedback]', err.message);
    res.status(500).json({ error: '送出失敗，請稍後再試' });
  }
});

export default router;
