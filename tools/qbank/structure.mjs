/**
 * 題庫結構檢查：不碰答案對錯，只看題目本身有沒有壞掉。
 *
 * 會擋下來的問題：選項不是四個、選項重複、答案索引越界、缺題幹或詳解、
 * 整題重複、跨題依賴（「承上題」在打散出卷時會失效）、選項過長、
 * 有 C++ 程式碼卻沒有 Python 版（Python 模式會出不了這題）。
 *
 * 用法：node tools/qbank/structure.mjs
 * 回傳碼 0 = 沒有問題；1 = 有。
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const Q = JSON.parse(fs.readFileSync(path.join(ROOT, 'server/src/qbank2100.json'), 'utf8'));
const clean = t => String(t ?? '').replace(/<[^>]+>/g, '');

const hard = {}, soft = {};
const hit = (bag, k, q) => { (bag[k] = bag[k] || []).push(q.id); };

const seen = new Map();
for (const q of Q) {
  const s = clean(q.q);
  if (!Array.isArray(q.opts) || q.opts.length !== 4) hit(hard, '選項不是四個', q);
  else if (new Set(q.opts.map(String)).size !== 4) hit(hard, '選項重複', q);
  if (!Number.isInteger(q.a) || q.a < 0 || q.a > 3) hit(hard, '答案索引越界', q);
  if (!s.trim()) hit(hard, '題幹空白', q);
  if (!q.exp) hit(hard, '缺詳解', q);
  if (![1, 2, 3].includes(q.diff)) hit(hard, '難度不是 1~3', q);
  if (/承上|同上|上題|前題|接上題|如上題|依上題/.test(s)) hit(hard, '依賴上一題', q);
  // 用顯示出來的程式碼當識別：Python 專屬題沒有 code 欄位，只有 pyCode，
  // 只看 code 的話整批同題幹的題目會被誤判成重複。
  const k = (s + '|' + String(q.code ?? q.pyCode ?? '')).replace(/\s+/g, '');
  if (seen.has(k)) hit(hard, '整題重複', q);
  seen.set(k, q.id);

  if (q.opts.some(o => String(o).length > 60)) hit(soft, '選項過長', q);
  if (q.code && !q.pyCode) hit(soft, 'Python 模式出不了這題', q);
  if (/下圖|附圖|如圖|見圖|右圖/.test(s)) hit(soft, '提到圖但題庫沒有圖', q);
}

const byCh = {};
for (const q of Q) {
  byCh[q.ch] = byCh[q.ch] || { n: 0, 1: 0, 2: 0, 3: 0, cpp: 0, py: 0 };
  byCh[q.ch].n++; byCh[q.ch][q.diff]++;
  if (!q.pyOnly) byCh[q.ch].cpp++;
  if (!q.cppOnly && (!q.code || q.pyCode)) byCh[q.ch].py++;
}
console.log(`題庫 ${Q.length} 題`);
console.log('章  總數  基礎  進階  挑戰  C++可用  Python可用');
for (const ch of Object.keys(byCh).sort()) {
  const c = byCh[ch];
  console.log(`${ch}  ${String(c.n).padStart(4)}  ${String(c[1]).padStart(4)}  ${String(c[2]).padStart(4)}  ${String(c[3]).padStart(4)}  ${String(c.cpp).padStart(6)}  ${String(c.py).padStart(8)}`);
}
const show = (bag, label) => {
  const keys = Object.keys(bag);
  if (!keys.length) { console.log(`\n${label}：無`); return; }
  console.log(`\n${label}：`);
  for (const k of keys) console.log(`  ${String(bag[k].length).padStart(4)}  ${k}  例：${bag[k].slice(0, 5).join(', ')}`);
};
show(hard, '必須修正');
show(soft, '可以接受但要知道');
process.exit(Object.keys(hard).length ? 1 : 0);
