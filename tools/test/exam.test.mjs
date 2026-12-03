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
