/**
 * 盲測基準比對。
 *
 * tools/qbank/blind/baseline.json 存的是獨立解題者在「看不到答案」的情況下
 * 自己解出來的結果，當時 583 題全數與題庫一致。這支工具做兩件事：
 *   1. 題庫現在的標答若與基準不同 → 有人改了答案，列出來讓人確認
 *   2. 題目內容改過（指紋不同）→ 基準失效，該題要重新盲測
 *
 * 用法：node tools/qbank/check-blind.mjs
 * 回傳碼 0 = 沒有答案衝突；1 = 有。
 */
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(HERE, '..', '..');
const Q = JSON.parse(fs.readFileSync(path.join(ROOT, 'server/src/qbank2100.json'), 'utf8'));
const basePath = path.join(HERE, 'blind', 'baseline.json');
if (!fs.existsSync(basePath)) { console.log('沒有盲測基準，略過'); process.exit(0); }
const base = JSON.parse(fs.readFileSync(basePath, 'utf8'));

const clean = t => String(t ?? '').replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>');
const fp = q => crypto.createHash('sha1')
  .update(clean(q.q) + '|' + String(q.code ?? '') + '|' + q.opts.map(String).join('|'))
  .digest('hex').slice(0, 12);

const byId = new Map(Q.map(q => [String(q.id), q]));
const conflict = [], stale = [], gone = [];
for (const [id, b] of Object.entries(base)) {
  const q = byId.get(id);
  if (!q) { gone.push(id); continue; }
  if (fp(q) !== b.fp) { stale.push(id); continue; }   // 題目改了，基準不再適用
  if (q.a !== b.pick) conflict.push({ id, now: q.a, blind: b.pick, conf: b.conf, q: clean(q.q).slice(0, 50) });
}
console.log(`盲測基準 ${Object.keys(base).length} 題：答案衝突 ${conflict.length}｜題目已改需重測 ${stale.length}｜題目已刪 ${gone.length}`);
if (stale.length) console.log('  需重測:', stale.slice(0, 20).join(', ') + (stale.length > 20 ? ' …' : ''));
if (conflict.length) {
  console.log('\n答案與獨立解題者當時的結論不同，請確認是刻意修正還是改錯：');
  conflict.forEach(c => console.log(`  • #${c.id} 現在[${c.now}] vs 盲測[${c.blind}]（信心 ${c.conf}）｜${c.q}`));
}
process.exit(conflict.length ? 1 : 0);
