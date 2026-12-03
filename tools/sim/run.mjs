/**
 * 以使用者的角度，用真的瀏覽器把整個網站走十趟。
 * 跑的是真正的 Express 伺服器（接記憶體假資料庫），不是前端的假 API，
 * 所以前後端的問題都抓得到。
 */
import path from 'path'; import { fileURLToPath } from 'url';
import { createRequire } from 'module';
import { makeMemDB } from './memdb.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const req = createRequire(path.join(ROOT, 'server', 'package.json'));
const { chromium } = req('playwright');
const jwt = req('jsonwebtoken');

process.env.JWT_SECRET = 'sim-secret-for-local-simulation-only';
process.env.ADMIN_EMAILS = 'teacher@example.com';
process.env.PORT = '0';
process.env.NODE_ENV = 'test';

const db = makeMemDB();
const { setPoolForTests } = await import(path.join(ROOT, 'server/src/db.js'));
setPoolForTests(db);

// 先放兩個人進去：一位已核准的學生、一位老師
db.tables.users.push(
  { id: 1, google_sub: 'g1', email: 'student@example.com', name: '陳小明', picture: null,
    role: 'student', approval_status: 'approved', school: '興安國中', class_name: '七年一班',
    created_at: new Date(), approved_at: new Date() },
  { id: 2, google_sub: 'g2', email: 'teacher@example.com', name: 'Ken', picture: null,
    role: 'admin', approval_status: 'approved', school: null, class_name: null,
    created_at: new Date(), approved_at: new Date() },
  { id: 3, google_sub: 'g3', email: 'newbie@example.com', name: '王小美', picture: null,
    role: 'student', approval_status: 'pending', school: null, class_name: null,
    created_at: new Date(), approved_at: null },
);

const app = (await import(path.join(ROOT, 'server/src/app.js'))).default;
const srv = app.listen(0);
await new Promise(r => srv.once('listening', r));
const BASE = `http://localhost:${srv.address().port}`;

const session = u => jwt.sign({ uid: String(u.id), email: u.email, role: u.role },
  process.env.JWT_SECRET, { expiresIn: 3600 });

/* ---------- 問題收集 ---------- */
const found = [];
const note = (journey, what, detail='') => {
  found.push({ journey, what, detail });
  console.log(`  ⚠ ${what}${detail ? ' — ' + detail : ''}`);
};

const NOISE = /ERR_|TUNNEL|GSI_LOGGER|accounts\.google\.com|gstatic|googleapis|Failed to load resource|favicon/i;

async function newPage(browser, who, { mobile = false } = {}) {
  const ctx = await browser.newContext({
    viewport: mobile ? { width: 390, height: 844 } : { width: 1280, height: 900 },
    isMobile: mobile, hasTouch: mobile,
  });
  await ctx.addCookies([{ name: 'session', value: session(who), url: BASE, httpOnly: true }]);
  const pg = await ctx.newPage();
  const errs = [], bad = [];
  pg.on('pageerror', e => errs.push(e.message));
  pg.on('console', m => { if (m.type() === 'error' && !NOISE.test(m.text())) errs.push('console: ' + m.text()); });
  pg.on('response', r => {
    if (r.url().includes('/api/') && r.status() >= 400) bad.push(`${r.status()} ${new URL(r.url()).pathname}`);
  });
  return { ctx, pg, errs, bad };
}

const students = [
  { id: 1, email: 'student@example.com', role: 'student' },
];
const teacher = { id: 2, email: 'teacher@example.com', role: 'admin' };
const pending = { id: 3, email: 'newbie@example.com', role: 'student' };

export { BASE, db, srv, newPage, note, found, students, teacher, pending };
