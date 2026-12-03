import { BASE, db, srv, newPage, note, found, teacher, pending } from './run.mjs';

const steps = [];
const trace = (j, what) => { steps.push(`${j}｜${what}`); };
import { createRequire } from 'module';
import path from 'path'; import { fileURLToPath } from 'url';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const { chromium } = createRequire(path.join(ROOT, 'server', 'package.json'))('playwright');

const student = { id: 1, email: 'student@example.com', role: 'student' };
const browser = await chromium.launch();
const wait = ms => new Promise(r => setTimeout(r, ms));

/** 把這一趟累積的 console 錯誤與 4xx/5xx 回應記下來 */
function drain(j, errs, bad, { allow4xx = [] } = {}) {
  for (const e of [...new Set(errs)]) note(j, '執行期錯誤', e.slice(0, 120));
  for (const b of [...new Set(bad)]) if (!allow4xx.some(a => b.includes(a))) note(j, 'API 回了錯誤', b);
  errs.length = 0; bad.length = 0;
}

async function answerAll(pg, pick = i => i % 4) {
  const n = await pg.locator('#q-palette > div').count();
  for (let i = 0; i < n; i++) {
    await pg.locator(`[data-act="jumpExam"][data-args='[${i}]']`).click();
    await wait(120);
    const opts = pg.locator('#exam-qwrap .opt[data-act="examPick"]');
    const c = await opts.count();
    if (c) await opts.nth(pick(i) % c).click();
    else if (i === 0) note('作答', '題目卡裡找不到可點的選項');
    await wait(60);
  }
  return n;
}

/* ============ 1. 第一次來的新生：還沒核准 ============ */
{
  const J = '① 待審核的新生';
  const { ctx, pg, errs, bad } = await newPage(browser, pending);
  await pg.goto(BASE, { waitUntil: 'networkidle' }); await wait(800);
  const txt = await pg.locator('body').innerText();
  if (!/審核|等待|尚未/.test(txt)) note(J, '待審核的學生看不到任何說明', txt.slice(0, 80));
  if (await pg.locator('#nav-apcs').isVisible()) note(J, '未核准就看得到教材分頁');
  const start = pg.locator('[data-act="startExam"]');
  if (await start.count() && await start.first().isVisible()) {
    await start.first().click(); await wait(900);
    const t2 = await pg.locator('body').innerText();
    if (!/審核|沒有權限|先登入/.test(t2)) note(J, '未核准卻按得動開始測驗，也沒有說明為什麼不行');
  }
  drain(J, errs, bad, { allow4xx: ['/api/exam/start', '/api/apcs'] });
  await ctx.close();
}

/* ============ 2. 標準流程：作答全部 → 交卷 → 看檢討 ============ */
{
  const J = '② 完整考完一次';
  const { ctx, pg, errs, bad } = await newPage(browser, student);
  await pg.goto(BASE, { waitUntil: 'networkidle' }); await wait(700);
  await pg.locator('[data-act="startExam"]').first().click(); await wait(1500);
  const n = await answerAll(pg);
  if (n === 0) note(J, '開始測驗後沒有題目');
  trace(J, `作答 ${n} 題`);
  await pg.locator('[data-act="askSubmit"]').first().click(); await wait(400);
  await pg.locator('[data-act="submitExam"]').first().click(); await wait(1800);
  const body = await pg.locator('body').innerText();
  if (!/分|成績|答對/.test(body)) note(J, '交卷後看不到成績');
  if (/NaN|undefined|\[object/.test(body)) note(J, '成績頁出現未處理的值', body.match(/NaN|undefined|\[object \w+\]/)[0]);
  if (db.tables.exam_results.length === 0) note(J, '交卷了但資料庫沒有成績紀錄');
  trace(J, `成績 ${db.tables.exam_results.length} 筆，畫面有分數=${/分/.test(body)}`);
  drain(J, errs, bad);
  await ctx.close();
}

/* ============ 3. 考到一半重新整理：要能續考 ============ */
{
  const J = '③ 考到一半重新整理';
  const { ctx, pg, errs, bad } = await newPage(browser, student);
  await pg.goto(BASE, { waitUntil: 'networkidle' }); await wait(700);
  await pg.locator('[data-act="startExam"]').first().click(); await wait(1500);
  for (let i = 0; i < 3; i++) {
    await pg.locator(`[data-act="jumpExam"][data-args='[${i}]']`).click(); await wait(120);
    await pg.locator('#exam-qwrap .opt[data-act="examPick"]').first().click(); await wait(80);
  }
  await pg.reload({ waitUntil: 'networkidle' }); await wait(1200);
  const t = await pg.locator('body').innerText();
  if (!/續考|接著|未完成|繼續/.test(t)) note(J, '重新整理後沒有提示可以續考', t.slice(0, 100));
  trace(J, '重新整理後有續考提示=' + /續考|接著|未完成|繼續/.test(t));
  drain(J, errs, bad);
  await ctx.close();
}

/* ============ 4. 一題都不寫就交卷 ============ */
{
  const J = '④ 一題不寫就交卷';
  const { ctx, pg, errs, bad } = await newPage(browser, student);
  await pg.goto(BASE, { waitUntil: 'networkidle' }); await wait(700);
  await pg.locator('[data-act="startExam"]').first().click(); await wait(1500);
  await pg.locator('[data-act="askSubmit"]').first().click(); await wait(400);
  const warn = await pg.locator('#submit-confirm-info').innerText().catch(() => '');
  trace(J, '確認視窗文字：' + warn.slice(0, 40));
  if (!/未作答/.test(warn)) note(J, '全部未作答卻沒有警告', warn);
  await pg.locator('[data-act="submitExam"]').first().click(); await wait(1800);
  const b = await pg.locator('body').innerText();
  if (/NaN|undefined/.test(b)) note(J, '零分的成績頁出現未處理的值');
  drain(J, errs, bad);
  await ctx.close();
}

/* ============ 5. 連點：交卷按兩下 ============ */
{
  const J = '⑤ 交卷連點兩下';
  const { ctx, pg, errs, bad } = await newPage(browser, student);
  await pg.goto(BASE, { waitUntil: 'networkidle' }); await wait(700);
  const before = db.tables.exam_results.length;
  await pg.locator('[data-act="startExam"]').first().click(); await wait(1500);
  await answerAll(pg);
  await pg.locator('[data-act="askSubmit"]').first().click(); await wait(300);
  const btn = pg.locator('[data-act="submitExam"]').first();
  await btn.click({ force: true }); await btn.click({ force: true }).catch(() => {});
  await wait(2000);
  const added = db.tables.exam_results.length - before;
  if (added > 1) note(J, '連點造成重複登記成績', added + ' 筆');
  trace(J, `連點後新增 ${added} 筆成績`);
  drain(J, errs, bad, { allow4xx: ['/api/exam/submit'] });
  await ctx.close();
}

/* ============ 6. 開始測驗連點兩下 ============ */
{
  const J = '⑥ 開始測驗連點兩下';
  const { ctx, pg, errs, bad } = await newPage(browser, student);
  await pg.goto(BASE, { waitUntil: 'networkidle' }); await wait(700);
  const before = db.tables.exam_sessions.length;
  const s = pg.locator('[data-act="startExam"]').first();
  await s.click(); await s.click({ force: true }).catch(() => {});
  await wait(2000);
  const made = db.tables.exam_sessions.length - before;
  if (made > 1) note(J, '連點產生了多份考卷', made + ' 份（學生只會用到一份，其餘佔著資料庫）');
  trace(J, `連點後產生 ${made} 份考卷`);
  drain(J, errs, bad);
  await ctx.close();
}

/* ============ 7. 考試中回報題目 ============ */
{
  const J = '⑦ 作答中回報題目';
  const { ctx, pg, errs, bad } = await newPage(browser, student);
  await pg.goto(BASE, { waitUntil: 'networkidle' }); await wait(700);
  await pg.locator('[data-act="startExam"]').first().click(); await wait(1500);
  const rep = pg.locator('[data-act="reportQ"]').first();
  if (!await rep.count()) note(J, '作答中找不到回報按鈕');
  else {
    await rep.click(); await wait(500);
    if (!await pg.locator('#rep-panel').count()) { note(J, '按了回報但面板沒有開'); }
    else {
      await pg.locator('#rep-panel .rep-chip').first().click(); await wait(150);
      await pg.locator('#rep-note').fill('這題的選項看起來重複了');
      await pg.locator('#rep-send').click(); await wait(1200);
      if (db.tables.question_reports.length === 0) note(J, '送出回報但沒有存進資料庫');
      if (await pg.locator('#rep-panel').count()) note(J, '送出後回報面板沒有關閉');
    }
  }
  trace(J, `回報 ${db.tables.question_reports.length} 筆`);
  drain(J, errs, bad);
  await ctx.close();
}

/* ============ 8. 意見回饋（含截圖） ============ */
{
  const J = '⑧ 送出意見回饋';
  const { ctx, pg, errs, bad } = await newPage(browser, student);
  await pg.goto(BASE, { waitUntil: 'networkidle' }); await wait(700);
  const before = db.tables.feedback.length;
  await pg.locator('#fb-fab').click(); await wait(300);
  await pg.evaluate(async () => {
    const cv = document.createElement('canvas'); cv.width = 800; cv.height = 500;
    cv.getContext('2d').fillRect(0, 0, 800, 500);
    const blob = await new Promise(r => cv.toBlob(r, 'image/png'));
    const dt = new DataTransfer(); dt.items.add(new File([blob], 's.png', { type: 'image/png' }));
    document.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
  });
  await wait(900);
  await pg.locator('#fb-msg').fill('按下一題之後畫面沒有更新');
  await pg.locator('#fb-send').click(); await wait(1200);
  if (db.tables.feedback.length - before !== 1) note(J, '意見沒有存進資料庫');
  else if (!db.tables.feedback.at(-1).shot) note(J, '截圖沒有一起存進去');
  if (await pg.locator('#fb-modal').isVisible()) note(J, '送出後視窗沒有關閉');
  trace(J, `意見 ${db.tables.feedback.length} 筆，含圖=${!!db.tables.feedback.at(-1)?.shot}`);
  drain(J, errs, bad);
  await ctx.close();
}

/* ============ 9. 手機上完整考一次 ============ */
{
  const J = '⑨ 手機完整考一次';
  const { ctx, pg, errs, bad } = await newPage(browser, student, { mobile: true });
  await pg.goto(BASE, { waitUntil: 'networkidle' }); await wait(800);
  const vw = await pg.evaluate(() => ({ inner: innerWidth, scroll: document.documentElement.scrollWidth }));
  if (vw.inner !== 390) note(J, '版面被瀏覽器縮小', `innerWidth=${vw.inner}`);
  if (vw.scroll > 391) note(J, '有東西比螢幕寬', vw.scroll + 'px');
  await pg.locator('[data-act="startExam"]').first().click(); await wait(1500);
  await answerAll(pg, () => 0);
  const q = await pg.evaluate(() => {
    const c = document.querySelector('.qcard'); if (!c) return null;
    const r = c.getBoundingClientRect();
    const bar = document.getElementById('topbar').getBoundingClientRect().height;
    return { top: Math.round(r.top), bar: Math.round(bar), vh: innerHeight };
  });
  if (q && (q.top < q.bar - 2 || q.top > q.vh * 0.7)) note(J, '切題後題目不在合適位置', JSON.stringify(q));
  await pg.locator('[data-act="askSubmit"]').first().click(); await wait(400);
  await pg.locator('[data-act="submitExam"]').first().click(); await wait(1800);
  if (!/分|答對/.test(await pg.locator('body').innerText())) note(J, '手機上交卷後看不到成績');
  trace(J, `手機版面寬 ${vw.inner}，題目位置 ${JSON.stringify(q)}`);
  drain(J, errs, bad);
  await ctx.close();
}

/* ============ 10. 老師：把後台每個分頁都點過 ============ */
{
  const J = '⑩ 老師走過後台';
  const { ctx, pg, errs, bad } = await newPage(browser, teacher);
  await pg.goto(BASE, { waitUntil: 'networkidle' }); await wait(800);
  await pg.locator('#nav-admin').click(); await wait(500);
  for (const t of ['pending', 'list', 'scores', 'reports', 'qtypes', 'feedback']) {
    const tab = pg.locator('#admin-tab-' + t);
    if (!await tab.count()) { note(J, `後台沒有 ${t} 分頁的按鈕`); continue; }
    await tab.click(); await wait(1100);
    const pane = await pg.locator('#admin-pane-' + t).innerText().catch(() => '');
    if (/載入失敗|undefined|NaN|\[object/.test(pane)) note(J, `${t} 分頁內容異常`, pane.slice(0, 90));
    if (!pane.trim()) note(J, `${t} 分頁是空白的`);
    if (pane.includes('載入中')) note(J, `${t} 分頁卡在載入中`);
    trace(J, `${t} 分頁 ${pane.replace(/\s+/g,' ').trim().length} 字`);
  }
  // 出考卷
  await pg.locator('#nav-paper').click(); await wait(900);
  const gen = pg.locator('[data-act="genPaper"]');
  if (await gen.count()) { await gen.first().click(); await wait(2500);
    const out = await pg.locator('body').innerText();
    if (/失敗|錯誤/.test(out)) note(J, '出考卷失敗', out.match(/.{0,50}(失敗|錯誤).{0,30}/)[0]);
  }
  drain(J, errs, bad);
  await ctx.close();
}

await browser.close();
srv.close();

console.log('\n--- 實際做了什麼 ---');
steps.forEach(x => console.log('  ' + x));
console.log('\n' + '='.repeat(62));
if (db.unknown.length) {
  console.log('模擬沒認出來的 SQL（代表那條路沒被真正測到）:');
  [...new Set(db.unknown)].slice(0, 8).forEach(s => console.log('   ' + s));
}
console.log(`\n十趟走完，發現 ${found.length} 個問題`);
if (found.length) {
  const by = {};
  for (const f of found) (by[f.journey] ||= []).push(f);
  for (const [j, list] of Object.entries(by)) {
    console.log(`\n【${j}】`);
    [...new Map(list.map(x => [x.what + x.detail, x])).values()]
      .forEach(x => console.log(`   • ${x.what}${x.detail ? '：' + x.detail : ''}`));
  }
} else console.log('沒有發現問題');
