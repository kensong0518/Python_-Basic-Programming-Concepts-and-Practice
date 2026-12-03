/**
 * 前端靜態檢查：標籤平衡、id 不重複、畫面上每個事件呼叫的函式都存在。
 *
 * 最後那一項是有來歷的：2026-12-02 移除 AI 出題時，一刀從註解切到初始化，
 * 把中間的 pickLang 與 pickDiff 一起刪掉，學生端的語言與難度按鈕整天沒反應，
 * 連續七次部署都沒發現。這支工具就是為了不要再發生一次。
 *
 * 用法：node tools/check-frontend.mjs
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const h = fs.readFileSync(path.join(ROOT, 'public/index.html'), 'utf8');
const problems = [];

const open = (h.match(/<div\b/g) || []).length, close = (h.match(/<\/div>/g) || []).length;
if (open !== close) problems.push(`div 標籤不平衡：${open} 開、${close} 關`);

const ids = [...h.matchAll(/\sid="([^"]+)"/g)].map(m => m[1]);
const dup = [...new Set(ids.filter((x, i) => ids.indexOf(x) !== i))];
if (dup.length) problems.push(`重複的 id：${dup.join(', ')}`);

const defs = new Set([...h.matchAll(/function\s+([A-Za-z_]\w*)\s*\(/g)].map(m => m[1]));
for (const m of h.matchAll(/(?:const|let|var)\s+([A-Za-z_]\w*)\s*=\s*(?:async\s*)?(?:function|\()/g)) defs.add(m[1]);
// 處理常式可能寫成 if(...)fn() 或 a(); b()，所以抓整段屬性內容再挑出所有被呼叫的名字
const KEYWORD = new Set(['if', 'for', 'while', 'switch', 'return', 'typeof', 'catch', 'function', 'new']);
const calls = new Set();
for (const m of h.matchAll(/on(?:click|change|input|submit|keyup|keydown)="([^"]*)"/g)) {
  // 參數可能是 ${...} 代進去的，但函式名本身是靜態的，照樣要檢查。
  // 整個屬性就是一個 ${...} 運算式（例如 onclick="${opts.onclick}"）才跳過。
  const attr = m[1];
  if (/^\s*\$\{/.test(attr)) continue;
  const body = attr.replace(/\$\{[^}]*\}/g, '0');
  for (const c of body.matchAll(/([A-Za-z_]\w*)\s*\(/g)) {
    const name = c[1];
    if (!KEYWORD.has(name) && !/\.\s*$/.test(body.slice(0, c.index))) calls.add(name);
  }
}
const missing = [...calls].filter(f => !defs.has(f));
if (missing.length) problems.push(`畫面上呼叫了但沒有定義的函式：${missing.join(', ')}`);

// 有些處理常式是在 JS 裡組字串傳進渲染函式的，例如 onclick:'examPick('+i+',IDX)'
for (const m of h.matchAll(/onclick\s*:\s*['"`]([A-Za-z_]\w*)\s*\(/g)) calls.add(m[1]);
// 以及 addEventListener('click', fnName)
for (const m of h.matchAll(/addEventListener\(\s*['"][a-z]+['"]\s*,\s*([A-Za-z_]\w*)\s*[,)]/g)) calls.add(m[1]);

// 伺服器靠這個 id 找到題庫與產生器（server/src/bank.js）。拿掉就會啟動失敗。
if (!/<script id="bank-core">/.test(h))
  problems.push('找不到 <script id="bank-core">：伺服器靠這個 id 讀題庫，少了它會啟動失敗');

console.log(`前端檢查：${ids.length} 個 id、${calls.size} 種事件呼叫、${defs.size} 個函式定義`);
if (problems.length) { problems.forEach(p => console.log('  ✗ ' + p)); process.exit(1); }
console.log('  ✓ 沒有問題');
