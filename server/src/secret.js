/**
 * 學生的 Groq 金鑰要存進資料庫，所以一律加密後才落地。
 *
 * 用 AES-256-GCM；加密金鑰由 JWT_SECRET 以 scrypt 衍生，不另外要求你多設一個
 * 環境變數。代價是：JWT_SECRET 換掉之後舊的金鑰就解不開，學生要重新綁定一次
 * （解不開時會視同未綁定，不會讓程式壞掉）。
 */
import crypto from 'crypto';

let _key = null;
function keyOf() {
  if (_key) return _key;
  const base = process.env.JWT_SECRET;
  if (!base) throw new Error('缺少 JWT_SECRET，無法加密金鑰');
  _key = crypto.scryptSync(base, 'groq-key-v1', 32);
  return _key;
}

export function encryptSecret(plain) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', keyOf(), iv);
  const enc = Buffer.concat([c.update(String(plain), 'utf8'), c.final()]);
  return ['v1', iv.toString('base64'), c.getAuthTag().toString('base64'), enc.toString('base64')].join('.');
}

export function decryptSecret(blob) {
  try {
    const [v, iv, tag, data] = String(blob).split('.');
    if (v !== 'v1') return null;
    const d = crypto.createDecipheriv('aes-256-gcm', keyOf(), Buffer.from(iv, 'base64'));
    d.setAuthTag(Buffer.from(tag, 'base64'));
    return Buffer.concat([d.update(Buffer.from(data, 'base64')), d.final()]).toString('utf8');
  } catch (err) {
    return null;   // 解不開就當作沒綁定，請學生重綁
  }
}

/** 顯示用：只露出開頭與末四碼 */
export function maskSecret(plain) {
  const s = String(plain);
  return s.length <= 8 ? 'gsk_****' : s.slice(0, 4) + '****' + s.slice(-4);
}
