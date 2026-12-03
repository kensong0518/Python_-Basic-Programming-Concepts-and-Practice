import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'path';
import { fileURLToPath } from 'url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const { buildExam, stripAnswers } = await import(path.join(ROOT, 'server/src/bank.js'));

test('出卷：答案與詳解不會跟著題目送到前端', () => {
  const built = buildExam({ lang: 'cpp', chapter: 3, count: 10, diff: 2 });
  assert.ok(built && built.qs.length === 10, '應該出得了 10 題');
  for (const q of stripAnswers(built.qs)) {
    assert.equal(q.a, undefined, '送到前端的題目不能帶答案索引');
    assert.equal(q.exp, undefined, '送到前端的題目不能帶詳解');
    assert.equal(q.detailedExp, undefined, '送到前端的題目不能帶完整解析');
    assert.ok(Array.isArray(q.opts) && q.opts.length === 4);
  }
});

test('出卷：gen 要跟著送出去，否則交卷後的回報查不到是哪支產生器', () => {
  // 交卷後考卷 session 就刪了，學生在檢討頁按回報時，伺服器只能採用
  // 前端送上來的內容。前端手上沒有 gen，後台回報清單那一欄就永遠是空的。
  const built = buildExam({ lang: 'cpp', chapter: 3, count: 10, diff: 2 });
  const sent = stripAnswers(built.qs);
  assert.ok(sent.every(q => q.gen != null), '每一題都要帶 gen');
  // 帶了 gen 也不能順便把答案帶出去
  assert.ok(sent.every(q => q.a === undefined && q.exp === undefined));
});

test('出卷：選項順序與索引對得上（打散後答案要跟著走）', () => {
  for (let i = 0; i < 30; i++) {
    const { qs } = buildExam({ lang: 'cpp', chapter: 2 + (i % 6), count: 5, diff: 1 + (i % 3) }) || { qs: [] };
    for (const q of qs) {
      assert.ok(Number.isInteger(q.a) && q.a >= 0 && q.a < q.opts.length, '答案索引必須落在選項範圍內');
      assert.equal(new Set(q.opts.map(String)).size, q.opts.length, '選項不能重複，否則打散後索引會指錯');
    }
  }
});

test('出卷：Python 模式不會出現 C++ 語法', () => {
  const cRe = /printf|cout|#include|\bint\s+\w+\s*=|;\s*$/m;
  for (let i = 0; i < 20; i++) {
    const { qs } = buildExam({ lang: 'python', chapter: 2 + (i % 6), count: 10, diff: 2 }) || { qs: [] };
    for (const q of qs) {
      const shown = q.pyCode ?? q.code;
      if (shown) assert.ok(!cRe.test(shown), `Python 模式出現 C++ 語法：${String(shown).slice(0, 60)}`);
    }
  }
});

test('出卷：題數與章節會被遵守', () => {
  const { qs } = buildExam({ lang: 'cpp', chapter: 5, count: 15, diff: 2 });
  assert.equal(qs.length, 15);
  for (const q of qs) assert.equal(q.ch, 5);
});

// ------------------------------------------------- 學生模擬考要混入人工題庫

test('出卷：學生的模擬考要抽得到人工題庫的題目', () => {
  // 原本 buildExam 只用產生器，那 2,235 題人工題庫只有「老師出考卷」用得到，
  // 學生一題都抽不到。而兩邊的題型分布差很多：產生器有七成是「追程式碼、
  // 說出值」，人工題庫則有四成是觀念題、8% 是執行次數題。
  const all = [];
  for (let i = 0; i < 12; i++) {
    const r = buildExam({ lang: 'cpp', chapter: null, count: 25, diff: 2 });
    assert.ok(r, '出不了卷');
    all.push(...r.qs);
  }
  const real = all.filter(q => q.gen === 'real').length;
  const ratio = real / all.length;
  assert.ok(ratio > 0.3 && ratio < 0.7,
    `人工題庫佔比 ${(ratio * 100).toFixed(1)}%，預期在三成到七成之間（只靠產生器會是 0%）`);
});

test('出卷：同一份考卷裡不會出現重複的題目', () => {
  // 去重的 key 必須連程式碼一起算：產生器的題幹大量重複
  //（「下列 C++ 程式輸出為何？」涵蓋幾十支產生器），只比對題幹會把
  // 不同的題目當成重複砍掉，25 題的卷會變成 21 題。
  for (const lang of ['cpp', 'python']) {
    for (let i = 0; i < 6; i++) {
      const r = buildExam({ lang, chapter: null, count: 25, diff: 2 });
      assert.ok(r, `${lang} 出不了卷`);
      assert.equal(r.qs.length, 25, `${lang} 題數不足：${r.qs.length}`);
      const keys = r.qs.map(q => `${q.q}|${q.code || ''}|${q.pyCode || ''}`);
      assert.equal(new Set(keys).size, 25, `${lang} 同一份卷裡有重複的題目`);
    }
  }
});

test('出卷：每個章節與難度的組合都出得了卷，而且題目都合法', () => {
  const bad = [];
  for (const lang of ['cpp', 'python']) {
    for (const chapter of [null, 2, 3, 4, 5, 6, 7, 8]) {
      for (const diff of [1, 2, 3]) {
        const r = buildExam({ lang, chapter, count: 25, diff });
        const tag = `${lang}/ch${chapter}/d${diff}`;
        if (!r) { bad.push(`${tag} 出不了卷`); continue; }
        if (r.qs.length !== 25) bad.push(`${tag} 只有 ${r.qs.length} 題`);
        for (const q of r.qs) {
          if (!q.q || !q.q.trim()) bad.push(`${tag} 有空題幹`);
          if (!Array.isArray(q.opts) || q.opts.length !== 4) bad.push(`${tag} 選項數不是 4`);
          else if (new Set(q.opts.map(String)).size !== 4) bad.push(`${tag} 選項有重複：${q.q.slice(0, 24)}`);
          if (!Number.isInteger(q.a) || q.a < 0 || q.a > 3) bad.push(`${tag} 答案索引無效 a=${q.a}`);
        }
      }
    }
  }
  assert.deepEqual([...new Set(bad)].slice(0, 10), [], '出卷有問題');
});

test('出卷：Python 卷不會出現 C 的程式碼', () => {
  // 人工題庫裡有些題目只有 C 版的 code、沒有 pyCode，混進 Python 卷
  // 會讓學生在 Python 模式看到 printf 和分號
  let shown = 0, residue = [];
  for (let i = 0; i < 8; i++) {
    const r = buildExam({ lang: 'python', chapter: null, count: 25, diff: 2 });
    for (const q of r.qs) {
      const src = q.pyCode != null ? q.pyCode : q.code;
      if (!src) continue;
      shown++;
      if (/printf|cout|#include|\bint\s+\w+\s*=/.test(src)) residue.push(q.q.slice(0, 30));
    }
  }
  assert.ok(shown > 0, '抽不到任何帶程式碼的題目，測試本身沒跑到');
  assert.deepEqual([...new Set(residue)].slice(0, 5), [], 'Python 卷出現了 C 的程式碼');
});
