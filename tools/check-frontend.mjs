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
// 畫面的標籤在 index.html，函式定義在 app.js：兩邊都要讀，否則「呼叫了但沒定義」
// 這項檢查會把每一個函式都當成不存在。
const js = fs.readFileSync(path.join(ROOT, 'public/app.js'), 'utf8');
const problems = [];

const open = (h.match(/<div\b/g) || []).length, close = (h.match(/<\/div>/g) || []).length;
if (open !== close) problems.push(`div 標籤不平衡：${open} 開、${close} 關`);

const ids = [...h.matchAll(/\sid="([^"]+)"/g)].map(m => m[1]);
const dup = [...new Set(ids.filter((x, i) => ids.indexOf(x) !== i))];
if (dup.length) problems.push(`重複的 id：${dup.join(', ')}`);

const defs = new Set();
for (const src of [h, js]) {
  for (const m of src.matchAll(/function\s+([A-Za-z_]\w*)\s*\(/g)) defs.add(m[1]);
  for (const m of src.matchAll(/(?:const|let|var)\s+([A-Za-z_]\w*)\s*=\s*(?:async\s*)?(?:function|\()/g)) defs.add(m[1]);
}
// 處理常式可能寫成 if(...)fn() 或 a(); b()，所以抓整段屬性內容再挑出所有被呼叫的名字
const KEYWORD = new Set(['if', 'for', 'while', 'switch', 'return', 'typeof', 'catch', 'function', 'new']);
const calls = new Set();
for (const src of [h, js])
for (const m of src.matchAll(/on(?:click|change|input|submit|keyup|keydown)="([^"]*)"/g)) {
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
// 事件委派：畫面上每個 data-act 都要在 app.js 的 ACTIONS 表裡，否則按了沒反應。
// 這是行內 onclick 消失後接手的同一道防線。
const reg = js.match(/const ACTIONS = \{([\s\S]*?)\n\};/);
if (!reg) {
  problems.push('app.js 裡找不到 ACTIONS 表：事件委派靠它查動作');
} else {
  const registered = new Set(
    reg[1].split(/[,\n]/).map(x => x.split(':')[0].trim()).filter(Boolean));
  const used = new Set();
  for (const src of [h, js])
    for (const m of src.matchAll(/data-act="([^"]+)"/g)) used.add(m[1]);
  const missing = [...used].filter(a => !registered.has(a));
  if (missing.length) problems.push(`data-act 沒有登記在 ACTIONS 表裡：${missing.join(', ')}`);
  const defined = new Set([...registered].filter(a => defs.has(a)));
  const ghost = [...registered].filter(a => !defs.has(a));
  if (ghost.length) problems.push(`ACTIONS 表裡的名字找不到對應函式：${ghost.join(', ')}`);
  console.log(`事件委派：${used.size} 種動作、${registered.size} 個已登記、${defined.size} 個有定義`);
}
// 行內處理常式會逼 CSP 開 unsafe-inline，改成委派之後不該再出現
for (const [name, src] of [['index.html', h], ['app.js', js]]) {
  const inline = [...src.matchAll(/on(?:click|change|input|submit|keyup|keydown)="[^"]*"/g)];
  if (inline.length) problems.push(`${name} 還有 ${inline.length} 個行內處理常式（CSP 會需要 unsafe-inline）：${inline[0][0].slice(0, 50)}`);
}

if (!/<script id="bank-core"[^>]*src="\/app\.js"/.test(h))
  problems.push('index.html 沒有載入 /app.js：題庫與介面都在那個檔案裡');
if (!/const CHS\s*=/.test(js))
  problems.push('app.js 裡找不到 CHS：伺服器讀這個檔取得題庫，內容不對會啟動失敗');
if (!/<link rel="stylesheet" href="\/app\.css">/.test(h))
  problems.push('index.html 沒有載入 /app.css：畫面會沒有樣式');

console.log(`前端檢查：${ids.length} 個 id、${calls.size} 種事件呼叫、${defs.size} 個函式定義`);
if (problems.length) { problems.forEach(p => console.log('  ✗ ' + p)); process.exit(1); }
console.log('  ✓ 沒有問題');
