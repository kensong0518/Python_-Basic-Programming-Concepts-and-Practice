import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

/**
 * 題目回報出過一個儲存型 XSS：已交卷後的回報由前端提供內容，後台顯示題幹時
 * 直接放進 innerHTML。這組測試盯住兩邊的修正不要被改回去。
 */

// 與 exam.js 裡的淨化函式同一套規則
const txt = (v, max = 2000) => v == null ? null
  : String(v).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);

test('回報淨化：常見的注入字串都被剝成純文字', () => {
  const attacks = [
    '<img src=x onerror=alert(document.cookie)>',
    '<script>fetch("/api/admin/students/1/approve",{method:"POST"})</script>',
    '<svg/onload=alert(1)>',
    '<iframe src=javascript:alert(1)>',
    '<a href="#" onclick="alert(1)">點我</a>',
  ];
  for (const a of attacks) {
    const out = txt(a);
    assert.ok(!/[<>]/.test(out), `淨化後仍有角括號：${out}`);
  }
});

test('回報淨化：正常題幹的文字會留下來', () => {
  assert.equal(txt('下列 <code>int x = 1;</code> 的輸出？'), '下列 int x = 1; 的輸出？');
});

test('後端真的有做淨化（不是只有測試自己做）', () => {
  const src = fs.readFileSync(path.join(ROOT, 'server/src/routes/exam.js'), 'utf8');
  assert.match(src, /replace\(\/<\[\^>\]\*>\/g/, 'exam.js 的回報路由必須剝除標籤');
});

test('後台顯示未受信任的回報時有跳脫', () => {
  // 後台的渲染程式在 app.js（原本內嵌在 index.html，已拆成獨立檔案）
  const src = fs.readFileSync(path.join(ROOT, 'public/app.js'), 'utf8');
  assert.match(src, /p\.trusted \? \(p\.q\|\|''\) : escapeHtml/,
    '後台只能對「伺服器取題」的回報原樣渲染題幹');
});
