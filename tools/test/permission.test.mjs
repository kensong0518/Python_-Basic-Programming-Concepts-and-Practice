import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'path';
import { createRequire } from 'module';
import { fileURLToPath } from 'url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const req = createRequire(path.join(ROOT, 'server', 'package.json'));
const express = req('express');
process.env.JWT_SECRET ||= 'test-secret-not-used-for-anything-real';

const { requireAdmin, requireApproved, requireLogin } =
  await import(path.join(ROOT, 'server/src/auth.js'));

const run = (mw, user) => {
  let status = 0, nexted = false;
  const res = { status(c) { status = c; return this; }, json() { return this; } };
  mw({ user }, res, () => { nexted = true; });
  return { status, nexted };
};

const 未登入 = null;
const 待審核 = { id: 1, role: 'student', approval_status: 'pending' };
const 已核准 = { id: 2, role: 'student', approval_status: 'approved' };
const 管理員 = { id: 3, role: 'admin', approval_status: 'approved' };

test('requireAdmin：只有管理員過得去', () => {
  assert.equal(run(requireAdmin, 未登入).status, 401, '未登入要 401');
  assert.equal(run(requireAdmin, 待審核).status, 403, '待審核學生要 403');
  assert.equal(run(requireAdmin, 已核准).status, 403, '已核准學生也要 403');
  assert.equal(run(requireAdmin, 管理員).nexted, true, '管理員要放行');
});

test('requireApproved：待審核學生進不去考試與教材', () => {
  assert.equal(run(requireApproved, 未登入).status, 401);
  assert.equal(run(requireApproved, 待審核).status, 403);
  assert.equal(run(requireApproved, 已核准).nexted, true);
  assert.equal(run(requireApproved, 管理員).nexted, true);
});

test('requireLogin：登入就好，不看審核狀態', () => {
  assert.equal(run(requireLogin, 未登入).status, 401);
  assert.equal(run(requireLogin, 待審核).nexted, true);
});

test('後台路由全部掛在 requireAdmin 之後', async () => {
  const src = (await import('fs')).readFileSync(path.join(ROOT, 'server/src/routes/admin.js'), 'utf8');
  const guard = src.indexOf('router.use(requireAdmin)');
  assert.ok(guard > 0, '找不到 requireAdmin 守衛');
  const firstRoute = src.search(/router\.(get|post|put|delete)\(/);
  assert.ok(guard < firstRoute, '守衛必須排在所有路由之前，否則前面的路由沒有保護');
});

test('備份端點：沒設 BACKUP_TOKEN 時一律 404', async () => {
  delete process.env.BACKUP_TOKEN;
  const backupRoutes = (await import(path.join(ROOT, 'server/src/routes/backup.js'))).default;
  const app = express();
  app.use('/api/backup', backupRoutes);
  const srv = app.listen(0);
  const port = srv.address().port;
  const r = await fetch(`http://127.0.0.1:${port}/api/backup/scores.csv`);
  srv.close();
  assert.equal(r.status, 404);
});
