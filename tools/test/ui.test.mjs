/**
 * 前端行為測試：在真的瀏覽器裡點按鈕，確認事件委派有接到。
 *
 * 為什麼需要這個：畫面上的 66 個行內 on* 屬性改成 data-act + 事件委派之後，
 * 「按鈕有沒有反應」變成執行期才知道的事，靜態檢查看不出來。
 * 2026-12-02 就發生過兩個函式被誤刪、按鈕整天沒反應、連續七次部署都沒人發現。
 *
 * 沒裝 playwright 就整組跳過，不讓它擋住其他測試。
 *   node --test tools/test/ui.test.mjs
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const PUB = path.join(ROOT, 'public');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };

let chromium = null;
for (const where of [import.meta.url, '/opt/npm-tools/package.json']) {
  try { chromium = createRequire(where)('playwright').chromium; break; } catch { /* 換下一個 */ }
}

test('前端行為', { skip: chromium ? false : '沒有安裝 playwright' }, async (t) => {
  const { buildExam } = await import(path.join(ROOT, 'server/src/bank.js'));
  const qs = buildExam({ lang: 'cpp', chapter: 3, count: 5, diff: 2 }).qs
    .map(q => ({ id: q.id, ch: q.ch, q: q.q, code: q.code, pyCode: q.pyCode,
                 opts: q.opts, lang: 'cpp', gen: q.gen }));

  const srv = http.createServer((req, res) => {
    const u = req.url.split('?')[0];
    if (u.startsWith('/api/')) {
      res.setHeader('Content-Type', 'application/json');
      if (u === '/api/auth/me') return res.end(JSON.stringify({
        id: '1', email: 't@x.com', name: '測試', role: 'admin',
        approval_status: 'approved', school: 'S', class_name: 'C' }));
      if (u === '/api/exam/start') return res.end(JSON.stringify({ examId: 'E1', qs, limitMs: 5400000 }));
      if (u === '/api/exam/report') return res.end('{"ok":true}');
      return res.end('[]');
    }
    const f = path.join(PUB, u === '/' ? 'index.html' : u);
    if (!fs.existsSync(f)) { res.statusCode = 404; return res.end('x'); }
    res.setHeader('Content-Type', MIME[path.extname(f)] || 'text/plain');
    res.end(fs.readFileSync(f));
  });
  await new Promise(r => srv.listen(0, r));
  const base = `http://localhost:${srv.address().port}/`;

  const browser = await chromium.launch();
  const pg = await browser.newPage();
  const errors = [];
  // 測試環境跑在 localhost 隨機埠上，Google 登入一定會拒絕這個來源，
  // 外部資源也連不出去。這些是環境造成的噪音，不是程式的錯，要濾掉，
  // 否則這項檢查會永遠紅燈而失去意義。真正的程式錯誤（pageerror、
  // 自家腳本丟的例外）還是會被記下來。
  const NOISE = /ERR_|TUNNEL|GSI_LOGGER|accounts\.google\.com|gstatic|googleapis|status of 40[0-9]|Failed to load resource/i;
  pg.on('console', m => { if (m.type() === 'error' && !NOISE.test(m.text())) errors.push(m.text()); });
  pg.on('pageerror', e => { if (!NOISE.test(e.message)) errors.push(e.message); });

  try {
    await pg.goto(base, { waitUntil: 'networkidle' });
    await pg.waitForTimeout(400);

    await t.test('事件委派有掛上，動作表不是空的', async () => {
      const n = await pg.evaluate(() => (typeof ACTIONS === 'object' ? Object.keys(ACTIONS).length : 0));
      assert.ok(n > 30, `ACTIONS 只有 ${n} 個動作`);
    });

    await t.test('導覽列每一個分頁都切得過去', async () => {
      for (const [btn, page] of [['nav-exam','page-exam'], ['nav-stats','page-stats'], ['nav-admin','page-admin']]) {
        await pg.evaluate(id => document.getElementById(id)?.classList.remove('hidden'), btn);
        await pg.click('#' + btn);
        await pg.waitForTimeout(200);
        assert.ok(await pg.evaluate(p => document.getElementById(p)?.classList.contains('on'), page),
          `${btn} 沒有切到 ${page}`);
      }
    });

    await t.test('後台四個分頁都切得過去', async () => {
      await pg.click('#nav-admin'); await pg.waitForTimeout(200);
      for (const tab of ['pending', 'list', 'scores', 'reports']) {
        await pg.click('#admin-tab-' + tab);
        await pg.waitForTimeout(200);
        assert.ok(await pg.evaluate(x => document.getElementById('admin-pane-' + x)?.classList.contains('on'), tab),
          `後台分頁 ${tab} 沒有切過去`);
      }
    });

    await t.test('學生端的語言與難度按鈕真的會改設定', async () => {
      await pg.click('#nav-exam'); await pg.waitForTimeout(200);
      await pg.click('#lang-py');  await pg.waitForTimeout(120);
      assert.equal(await pg.evaluate(() => G.lang), 'python');
      await pg.click('#lang-cpp'); await pg.waitForTimeout(120);
      assert.equal(await pg.evaluate(() => G.lang), 'cpp');
      await pg.click('#diff-3');   await pg.waitForTimeout(120);
      assert.equal(await pg.evaluate(() => G.diff), 3);
      await pg.click('#diff-1');   await pg.waitForTimeout(120);
      assert.equal(await pg.evaluate(() => G.diff), 1);
    });

    await t.test('作答：點選項會記到正確的題號上', async () => {
      await pg.locator('[data-act="startExam"]').first().click();
      await pg.waitForTimeout(500);
      assert.ok(await pg.evaluate(() => G.examState?.qs?.length > 0), '沒有進入作答');
      // examPick 作答後 0.5 秒自動跳下一題，所以讀「點的那一題」並等跳完再點下一次
      for (const opt of [2, 0, 3]) {
        const qi = await pg.evaluate(() => G.examState.idx);
        await pg.locator('.qcard .opt').nth(opt).click();
        await pg.waitForTimeout(150);
        assert.equal(await pg.evaluate(i => G.examState.ans[i], qi), opt,
          `第 ${qi} 題點了選項 ${opt} 卻沒記到`);
        await pg.waitForTimeout(600);
      }
    });

    await t.test('上一題與下一題', async () => {
      const a = await pg.evaluate(() => G.examState.idx);
      await pg.locator('[data-act="examNav"][data-args="[-1]"]').first().click();
      await pg.waitForTimeout(200);
      assert.equal(await pg.evaluate(() => G.examState.idx), Math.max(0, a - 1));
      await pg.locator('[data-act="examNav"][data-args="[1]"]').first().click();
      await pg.waitForTimeout(200);
      assert.equal(await pg.evaluate(() => G.examState.idx), a);
    });

    await t.test('回報按鈕打得開面板', async () => {
      await pg.locator('[data-act="reportQ"]').first().click();
      await pg.waitForTimeout(300);
      assert.ok(await pg.evaluate(() => !!document.getElementById('rep-panel')), '回報面板沒有打開');
      await pg.evaluate(() => document.getElementById('rep-panel')?.remove());
    });

    await t.test('檢討頁也要有回報按鈕', async () => {
      // 學生是在看到正解的那一刻才發現「我選的明明是對的」，
      // 回報按鈕只放在作答中等於錯過最可能被按的時機。
      const html = await pg.evaluate(() =>
        renderQuestion(G.examState.qs[0], { userAns: 0, showAns: true, canReport: true }));
      assert.match(html, /data-act="reportQ"/, '檢討用的 renderQuestion 沒有產生回報按鈕');
      assert.match(html, /data-args='\[-1,/, '檢討時題號應該是 -1（考卷已交，伺服器改用前端內容）');
      const exam = await pg.evaluate(() =>
        renderQuestion(G.examState.qs[0], { qIdx: 3, userAns: 0 }));
      assert.match(exam, /data-args='\[3,/, '作答中應該帶真正的題號');
    });

    await t.test('交卷確認視窗開得起來也關得掉', async () => {
      await pg.locator('[data-act="askSubmit"]').first().click();
      await pg.waitForTimeout(200);
      assert.ok(await pg.evaluate(() => !document.getElementById('submit-confirm').classList.contains('hidden')),
        '交卷確認沒有打開');
      await pg.locator('[data-act="closeSubmitConfirm"]').first().click();
      await pg.waitForTimeout(200);
      assert.ok(await pg.evaluate(() => document.getElementById('submit-confirm').classList.contains('hidden')),
        '交卷確認關不掉');
    });

    await t.test('整段操作沒有丟出任何執行期錯誤', () => {
      assert.deepEqual(errors, []);
    });
  } finally {
    await browser.close();
    srv.close();
  }
});
