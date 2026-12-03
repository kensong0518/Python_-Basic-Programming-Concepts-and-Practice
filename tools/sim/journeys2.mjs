import { BASE, db, srv, newPage, note, found, teacher } from './run.mjs';
import { createRequire } from 'module';
import path from 'path'; import { fileURLToPath } from 'url';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const { chromium } = createRequire(path.join(ROOT, 'server', 'package.json'))('playwright');
const student = { id: 1, email: 'student@example.com', role: 'student' };
const browser = await chromium.launch();
const wait = ms => new Promise(r => setTimeout(r, ms));
const steps = [];
const trace = (j, w) => steps.push(`${j}｜${w}`);
const NOISE = /ERR_|TUNNEL|GSI_LOGGER|accounts\.google|gstatic|googleapis|Failed to load resource|favicon|net::/i;
function drain(j, errs, bad, allow = []) {
  for (const e of [...new Set(errs)]) if (!NOISE.test(e)) note(j, '執行期錯誤', e.slice(0, 130));
  for (const b of [...new Set(bad)]) if (!allow.some(a => b.includes(a))) note(j, 'API 回了錯誤', b);
  errs.length = 0; bad.length = 0;
}
async function startAndAnswer(pg, k = 5) {
  await pg.locator('[data-act="startExam"]').first().click(); await wait(1500);
  for (let i = 0; i < k; i++) {
    await pg.locator(`[data-act="jumpExam"][data-args='[${i}]']`).click(); await wait(100);
    await pg.locator('#exam-qwrap .opt[data-act="examPick"]').first().click(); await wait(60);
  }
}

/* ===== 11. 交卷時網路斷掉 ===== */
{
  const J = '⑪ 交卷時網路斷掉';
  const { ctx, pg, errs, bad } = await newPage(browser, student);
  await pg.goto(BASE, { waitUntil: 'networkidle' }); await wait(700);
  await startAndAnswer(pg, 25);
  await ctx.setOffline(true);
  await pg.locator('[data-act="askSubmit"]').first().click(); await wait(300);
  await pg.locator('[data-act="submitExam"]').first().click(); await wait(2500);
  const saved = await pg.evaluate(() => localStorage.getItem('hs_prog_exam_v1'));
  if (!saved) note(J, '交卷失敗後作答從瀏覽器消失了（關掉分頁就沒了）');
  const body = await pg.locator('body').innerText();
  if (!/失敗|保留|稍後/.test(body)) note(J, '交卷失敗卻沒有告訴學生', body.slice(0, 80));
  await ctx.setOffline(false);
  await pg.locator('[data-act="askSubmit"]').first().click(); await wait(300);
  await pg.locator('[data-act="submitExam"]').first().click(); await wait(2200);
  if (!/分|答對/.test(await pg.locator('body').innerText())) note(J, '網路回來之後重試交卷仍然失敗');
  trace(J, `斷線後進度有保留=${!!saved}，恢復後重試成功=${/分|答對/.test(await pg.locator('body').innerText())}`);
  drain(J, errs, bad, ['/api/exam/submit']);
  await ctx.close();
}

/* ===== 12. 考卷在伺服器上過期了才交卷 ===== */
{
  const J = '⑫ 考卷過期才交卷';
  const { ctx, pg, errs, bad } = await newPage(browser, student);
  await pg.goto(BASE, { waitUntil: 'networkidle' }); await wait(700);
  await startAndAnswer(pg, 3);
  db.tables.exam_sessions.length = 0;              // 模擬伺服器端已清掉
  await pg.locator('[data-act="askSubmit"]').first().click(); await wait(300);
  await pg.locator('[data-act="submitExam"]').first().click(); await wait(2200);
  const t = await pg.locator('body').innerText();
  if (!/逾時|不存在|重新|過期/.test(t)) note(J, '考卷不存在時沒有給清楚的說明', t.slice(0, 90));
  const stuck = await pg.locator('[data-act="submitExam"]').isVisible().catch(() => false);
  if (stuck) note(J, '考卷已失效卻還停在交卷畫面，學生會一直按');
  trace(J, '提示：' + (t.match(/.{0,40}(逾時|不存在|過期).{0,20}/) || ['(無)'])[0]);
  drain(J, errs, bad, ['/api/exam/submit']);
  await ctx.close();
}

/* ===== 13. 考到一半登出 ===== */
{
  const J = '⑬ 考到一半登出';
  const { ctx, pg, errs, bad } = await newPage(browser, student);
  await pg.goto(BASE, { waitUntil: 'networkidle' }); await wait(700);
  await startAndAnswer(pg, 3);
  pg.on('dialog', d => d.accept());
  await pg.locator('[data-act="doLogout"]').last().click(); await wait(1500);
  const after = await pg.evaluate(() => localStorage.getItem('hs_prog_exam_v1'));
  if (after) note(J, '登出後別人的作答進度還留在這台電腦上（電腦教室共用機器會外洩）');
  trace(J, '登出後殘留進度=' + !!after);
  drain(J, errs, bad, ['/api/exam', '/api/auth/me']);
  await ctx.close();
}

/* ===== 14. 身分過期後還在操作 ===== */
{
  const J = '⑭ 登入過期後繼續操作';
  const { ctx, pg, errs, bad } = await newPage(browser, student);
  await pg.goto(BASE, { waitUntil: 'networkidle' }); await wait(700);
  await startAndAnswer(pg, 3);
  await ctx.clearCookies();
  await pg.locator('[data-act="askSubmit"]').first().click(); await wait(300);
  await pg.locator('[data-act="submitExam"]').first().click(); await wait(2000);
  const t = await pg.locator('body').innerText();
  if (!/登入|逾時|重新/.test(t)) note(J, '登入過期時沒有提示重新登入', t.slice(0, 90));
  trace(J, '提示：' + (t.match(/.{0,36}(登入|逾時).{0,20}/) || ['(無)'])[0]);
  drain(J, errs, bad, ['/api/exam/submit', '/api/auth/me', '/api/exam/mine']);
  await ctx.close();
}

/* ===== 15. 學校班級填入 HTML（後台會不會被插入） ===== */
{
  const J = '⑮ 資料欄位塞 HTML';
  const EVIL = '<img src=x onerror=window.__pwned=1>';
  db.tables.users[0].school = EVIL;
  db.tables.users[0].class_name = '<b>七年一班</b>';
  const { ctx, pg, errs, bad } = await newPage(browser, teacher);
  await pg.goto(BASE, { waitUntil: 'networkidle' }); await wait(700);
  await pg.locator('#nav-admin').click(); await wait(400);
  for (const tab of ['list', 'scores', 'feedback']) {
    await pg.locator('#admin-tab-' + tab).click(); await wait(900);
    const pwned = await pg.evaluate(() => window.__pwned === 1);
    if (pwned) note(J, `${tab} 分頁把學生填的 HTML 當成程式執行了`);
    const shown = await pg.locator('#admin-pane-' + tab).innerText();
    if (tab === 'list' && !shown.includes('<img')) note(J, 'list 分頁沒有原樣顯示學生填的字串（可能被吃掉或被解析）');
  }
  trace(J, '學校欄位填 HTML 後後台未被插入');
  db.tables.users[0].school = '興安國中'; db.tables.users[0].class_name = '七年一班';
  drain(J, errs, bad);
  await ctx.close();
}

/* ===== 16. 還沒考過的學生看成績頁 ===== */
{
  const J = '⑯ 沒有成績時的畫面';
  const keep = db.tables.exam_results.splice(0);
  const { ctx, pg, errs, bad } = await newPage(browser, student);
  await pg.goto(BASE, { waitUntil: 'networkidle' }); await wait(700);
  await pg.locator('#nav-stats').click(); await wait(1200);
  const t = await pg.locator('#page-stats').innerText();
  if (/NaN|undefined|null/.test(t)) note(J, '沒有成績時畫面出現未處理的值', t.match(/NaN|undefined|null/)[0]);
  if (!t.trim()) note(J, '成績頁整片空白，沒有任何說明');
  trace(J, '空成績頁文字：' + t.replace(/\s+/g, ' ').trim().slice(0, 60));
  db.tables.exam_results.push(...keep);
  drain(J, errs, bad);
  await ctx.close();
}

/* ===== 17. 鍵盤操作（只用 Tab 與 Enter 能不能作答） ===== */
{
  const J = '⑰ 只用鍵盤操作';
  const { ctx, pg, errs, bad } = await newPage(browser, student);
  await pg.goto(BASE, { waitUntil: 'networkidle' }); await wait(700);
  await pg.locator('[data-act="startExam"]').first().click(); await wait(1500);
  const reach = await pg.evaluate(() => {
    const opt = document.querySelector('#exam-qwrap .opt[data-act="examPick"]');
    if (!opt) return { 有選項: false };
    return { 有選項: true, 可被聚焦: opt.tabIndex >= 0,
             標籤: opt.tagName, role: opt.getAttribute('role') || '(無)' };
  });
  if (reach.有選項 && !reach.可被聚焦)
    note(J, '選項用 div 做的，Tab 跳不到、Enter 也選不了', `tag=${reach.標籤} role=${reach.role}`);
  trace(J, JSON.stringify(reach));
  drain(J, errs, bad);
  await ctx.close();
}

/* ===== 18. 兩個分頁同時考試 ===== */
{
  const J = '⑱ 同時開兩個分頁考試';
  const { ctx, pg, errs, bad } = await newPage(browser, student);
  await pg.goto(BASE, { waitUntil: 'networkidle' }); await wait(700);
  await startAndAnswer(pg, 3);
  const pg2 = await ctx.newPage();
  await pg2.goto(BASE, { waitUntil: 'networkidle' }); await wait(900);
  const t2 = await pg2.locator('body').innerText();
  const before = db.tables.exam_results.length;
  await pg2.locator('[data-act="startExam"]').first().click(); await wait(1600);
  // 回到第一個分頁交卷
  await pg.bringToFront();
  await pg.locator('[data-act="askSubmit"]').first().click(); await wait(300);
  await pg.locator('[data-act="submitExam"]').first().click(); await wait(2000);
  const got = db.tables.exam_results.length - before;
  trace(J, `第二個分頁有續考提示=${/續考|接著|未完成/.test(t2)}；第一個分頁交卷後新增 ${got} 筆`);
  if (got === 0) note(J, '在另一個分頁開新考卷之後，原本那份就交不出去了（作答白費）');
  drain(J, errs, bad, ['/api/exam/submit']);
  await pg2.close(); await ctx.close();
}

/* ===== 19. 題數與章節的極端設定 ===== */
{
  const J = '⑲ 極端的出卷設定';
  const { ctx, pg, errs, bad } = await newPage(browser, student);
  await pg.goto(BASE, { waitUntil: 'networkidle' }); await wait(700);
  for (const body of [
    { count: 0 }, { count: 999 }, { count: -5 }, { count: 'abc' },
    { chapter: 99 }, { chapter: -1 }, { diff: 9 }, { lang: 'rust' },
  ]) {
    const r = await pg.evaluate(async b => {
      const res = await fetch('/api/exam/start', { method: 'POST',
        headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) });
      const j = await res.json().catch(() => ({}));
      return { s: res.status, n: j.qs ? j.qs.length : null, e: j.error || null };
    }, body);
    if (r.s === 500) note(J, '異常參數讓伺服器 500', JSON.stringify(body) + ' → ' + r.e);
    if (r.s === 200 && (r.n === 0 || r.n > 50)) note(J, '題數沒有被限制住', JSON.stringify(body) + ' → ' + r.n + ' 題');
  }
  trace(J, '八種異常參數都試過');
  drain(J, errs, bad, ['/api/exam/start']);
  await ctx.close();
}

/* ===== 20. 老師出一份極端的考卷 ===== */
{
  const J = '⑳ 老師出極端考卷';
  const { ctx, pg, errs, bad } = await newPage(browser, teacher);
  await pg.goto(BASE, { waitUntil: 'networkidle' }); await wait(700);
  for (const qs of ['count=200', 'count=0', 'count=abc', 'chapters=99', 'diffs=9', 'lang=rust&count=10']) {
    const r = await pg.evaluate(async q => {
      const res = await fetch('/api/admin/paper?' + q);
      const j = await res.json().catch(() => ({}));
      return { s: res.status, n: j.qs ? j.qs.length : null, e: j.error || null };
    }, qs);
    if (r.s >= 500) note(J, '出考卷遇到異常參數就 500', qs + ' → ' + r.e);
    if (r.s === 200 && r.n > 100) note(J, '出考卷題數沒有上限', qs + ' → ' + r.n + ' 題');
  }
  trace(J, '六種異常出卷參數都試過');
  drain(J, errs, bad, ['/api/admin/paper']);
  await ctx.close();
}

await browser.close(); srv.close();
console.log('\n--- 實際做了什麼 ---');
steps.forEach(x => console.log('  ' + x));
console.log('\n' + '='.repeat(62));
console.log(`\n第二輪走完，發現 ${found.length} 個問題`);
const by = {};
for (const f of found) (by[f.journey] ||= []).push(f);
for (const [j, list] of Object.entries(by)) {
  console.log(`\n【${j}】`);
  [...new Map(list.map(x => [x.what + x.detail, x])).values()]
    .forEach(x => console.log(`   • ${x.what}${x.detail ? '：' + x.detail : ''}`));
}
