import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'path';
import { createRequire } from 'module';
import { fileURLToPath } from 'url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
// 相依套件裝在 server/ 底下，測試檔在 tools/test/，要從 server 的角度解析
const req = createRequire(path.join(ROOT, 'server', 'package.json'));
const express = req('express');
process.env.JWT_SECRET ||= 'test-secret-not-used-for-anything-real';
const { setPoolForTests } = await import(path.join(ROOT, 'server/src/db.js'));

/** 假的連線池：只回應這幾支測試會用到的查詢 */
function fakePool({ qs, createdAt = new Date() }) {
  const inserted = [];
  return {
    inserted,
    async query(sql, params) {
      if (/SELECT payload, created_at FROM exam_sessions/.test(sql))
        return [[{ payload: JSON.stringify({ qs, lang: 'cpp' }), created_at: createdAt }]];
      if (/INSERT INTO exam_results/.test(sql)) { inserted.push(params); return [{ affectedRows: 1 }]; }
      if (/SELECT COUNT\(\*\) AS n FROM question_reports/.test(sql)) return [[{ n: 0 }]];
      if (/FROM question_reports/.test(sql)) return [[]];
      return [[]];
    },
  };
}

async function appWithUser(user) {
  const examRoutes = (await import(path.join(ROOT, 'server/src/routes/exam.js'))).default;
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => { req.user = user; next(); });
  app.use('/api/exam', examRoutes);
  return app;
}

const post = (app, url, body) => new Promise(resolve => {
  const srv = app.listen(0, async () => {
    const r = await fetch(`http://127.0.0.1:${srv.address().port}${url}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    });
    const text = await r.text();
    srv.close();
    resolve({ status: r.status, body: (() => { try { return JSON.parse(text); } catch { return text; } })() });
  });
});

const QS = [
  { ch: 2, a: 0, opts: ['對', 'x', 'y', 'z'], exp: '' },
  { ch: 2, a: 3, opts: ['x', 'y', 'z', '對'], exp: '' },
  { ch: 3, a: 1, opts: ['x', '對', 'y', 'z'], exp: '' },
  { ch: 3, a: 2, opts: ['x', 'y', '對', 'z'], exp: '' },
];
const USER = { id: 1, role: 'student', approval_status: 'approved' };

test('計分：分數由伺服器自己算，不看前端送的分數', async () => {
  setPoolForTests(fakePool({ qs: QS }));
  const app = await appWithUser(USER);
  const r = await post(app, '/api/exam/submit',
    { examId: 'x', answers: [0, 3, 1, 0], score: 100, correctCount: 4 });
  assert.equal(r.status, 200);
  assert.equal(r.body.correctCount, 3, '第四題答錯，只能算 3 題對');
  assert.equal(r.body.score, 75);
});

test('計分：前端自備題目與答案無效，只認伺服器存的那一份', async () => {
  setPoolForTests(fakePool({ qs: QS }));
  const app = await appWithUser(USER);
  const r = await post(app, '/api/exam/submit', {
    examId: 'x', answers: [0, 0, 0, 0],
    questions: [{ a: 0 }, { a: 0 }, { a: 0 }, { a: 0 }],   // 想把答案全改成 0
  });
  assert.equal(r.body.correctCount, 1, '只有第一題的正解真的是 0');
});

test('計分：沒作答與超出範圍的作答都算錯，不會當機', async () => {
  setPoolForTests(fakePool({ qs: QS }));
  const app = await appWithUser(USER);
  const r = await post(app, '/api/exam/submit', { examId: 'x', answers: [null, 99, -1] });
  assert.equal(r.status, 200);
  assert.equal(r.body.correctCount, 0);
  assert.equal(r.body.total, 4);
});

test('計分：逾時的考卷不收', async () => {
  const old = new Date(Date.now() - 1000 * 60 * 60 * 3);   // 3 小時前，超過 90 分鐘上限
  setPoolForTests(fakePool({ qs: QS, createdAt: old }));
  const app = await appWithUser(USER);
  const r = await post(app, '/api/exam/submit', { examId: 'x', answers: [0, 3, 1, 2] });
  assert.equal(r.status, 410);
});

test('計分：交卷後才把答案與詳解送回去', async () => {
  setPoolForTests(fakePool({ qs: QS }));
  const app = await appWithUser(USER);
  const r = await post(app, '/api/exam/submit', { examId: 'x', answers: [0, 3, 1, 2] });
  assert.equal(r.body.key.length, 4);
  assert.deepEqual(r.body.key.map(k => k.a), [0, 3, 1, 2]);
});
