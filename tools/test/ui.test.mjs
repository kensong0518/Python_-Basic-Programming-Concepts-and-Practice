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

  // 交卷端點可以被測試切成「失敗」，並記錄被打了幾次
  let submitMode = 'ok', submitHits = 0;

  const srv = http.createServer((req, res) => {
    const u = req.url.split('?')[0];
    if (u.startsWith('/api/')) {
      res.setHeader('Content-Type', 'application/json');
      if (u === '/api/auth/me') return res.end(JSON.stringify({
        id: '1', email: 't@x.com', name: '測試', role: 'admin',
        approval_status: 'approved', school: 'S', class_name: 'C' }));
      if (u === '/api/exam/start') return res.end(JSON.stringify({ examId: 'E1', qs, limitMs: 5400000 }));
      if (u === '/api/exam/report') return res.end('{"ok":true}');
      if (u === '/api/exam/submit') {
        submitHits++;
        if (submitMode === 'fail500') { res.statusCode = 500; return res.end('{"error":"伺服器內部錯誤"}'); }
        return res.end(JSON.stringify({ ok: true, score: 80, correctCount: 4, total: qs.length,
          key: qs.map(() => ({ a: 0, exp: '', detailedExp: '' })) }));
      }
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

    await t.test('交卷失敗時，作答不可以從瀏覽器裡消失', async () => {
      // 原本 submitExam() 第一行就 clearExamProgress()，網路一斷作答只剩記憶體一份，
      // 學生這時關掉分頁或手機把分頁回收，90 分鐘就真的沒了。
      submitMode = 'fail500';
      await pg.evaluate(() => { G.examState.startTs = Date.now(); });   // 確保還有時間
      await pg.evaluate(() => submitExam());
      await pg.waitForTimeout(600);
      const saved = await pg.evaluate(() => localStorage.getItem('hs_prog_exam_v1'));
      assert.ok(saved, '交卷失敗後，瀏覽器裡的作答進度不見了');
      const d = JSON.parse(saved);
      assert.ok(Array.isArray(d.ans) && d.ans.some(x => x >= 0), '存回去的進度裡沒有任何作答');
      assert.ok(await pg.evaluate(() => !!G.examState), '記憶體裡的作答也要留著讓學生重試');
    });

    await t.test('時間到又交卷失敗，不可以每半秒自動重試一次', async () => {
      // 時間到會自動交卷；失敗的分支若無條件重啟計時器，
      // 0.5 秒後又判定時間到 → 又交卷 → 又失敗，變成無限迴圈打伺服器。
      submitMode = 'fail500';
      await pg.evaluate(() => { G.examState.startTs = Date.now() - G.examState.limit - 1000; });
      submitHits = 0;
      await pg.evaluate(() => submitExam());
      await pg.waitForTimeout(2500);
      assert.ok(submitHits <= 1, `2.5 秒內打了 ${submitHits} 次交卷，應該只有 1 次`);
      submitMode = 'ok';
    });

    await t.test('交卷成功之後才清掉暫存的進度', async () => {
      submitMode = 'ok';
      await pg.evaluate(() => { G.examState.startTs = Date.now(); G.examState.result = null; });
      await pg.evaluate(() => submitExam());
      await pg.waitForTimeout(600);
      assert.equal(await pg.evaluate(() => localStorage.getItem('hs_prog_exam_v1')), null,
        '考完了還留著續考用的進度，下次進來會跳出「要不要接著考」');
    });

    await t.test('整段操作沒有丟出任何執行期錯誤', () => {
      assert.deepEqual(errors, []);
    });
  } finally {
    await browser.close();
    srv.close();
  }
});

/**
 * 手機版。國中生多半拿手機或平板考試，而這兩件事在桌機上完全看不出來：
 *
 *   1. 頂列原本是不換行的一整排（logo 266 ＋ 導覽 72 ＋ 使用者區 221 ≈ 604px）。
 *      塞不進 375px 的手機時，瀏覽器會把整頁縮小顯示——量到的版面寬度是 604
 *      而不是 375，等於全站以六成大小呈現，11px 的字實際只剩 7px。
 *   2. 切題之後 window.scrollTo({top:0})，在手機上會捲回頁首那張直立的統計卡，
 *      題目在一千多像素之外。25 題的考卷要手動往下滑 25 次。
 */
test('手機版', { skip: chromium ? false : '沒有安裝 playwright' }, async (t) => {
  const { buildExam } = await import(path.join(ROOT, 'server/src/bank.js'));
  const qs = buildExam({ lang: 'cpp', chapter: 3, count: 8, diff: 2 }).qs
    .map(q => ({ id: q.id, ch: q.ch, q: q.q, code: q.code, pyCode: q.pyCode,
                 opts: q.opts, lang: 'cpp', gen: q.gen }));

  const srv = http.createServer((req, res) => {
    const u = req.url.split('?')[0];
    if (u.startsWith('/api/')) {
      res.setHeader('Content-Type', 'application/json');
      if (u === '/api/auth/me') return res.end(JSON.stringify({
        id: '1', email: 's@x.com', name: '陳小明', role: 'student',
        approval_status: 'approved', school: '興安國中', class_name: '七年一班' }));
      if (u === '/api/exam/start') return res.end(JSON.stringify({ examId: 'E1', qs, limitMs: 5400000 }));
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
  try {
    for (const W of [375, 390]) {
      const pg = await browser.newPage({ viewport: { width: W, height: 667 }, isMobile: true, hasTouch: true });
      await pg.goto(base, { waitUntil: 'networkidle' });
      await pg.waitForTimeout(500);

      await t.test(`${W}px：版面不會被瀏覽器縮小`, async () => {
        const r = await pg.evaluate(() => ({
          版面寬: window.innerWidth,
          內容寬: document.documentElement.scrollWidth,
          頂列內容寬: document.getElementById('topbar-inner').scrollWidth,
        }));
        assert.equal(r.版面寬, W,
          `版面寬度應該等於螢幕寬度 ${W}，量到 ${r.版面寬} 代表整頁被縮小顯示，字會跟著變小`);
        assert.ok(r.內容寬 <= W + 1, `有東西比螢幕寬：${r.內容寬}px`);
        assert.ok(r.頂列內容寬 <= W + 1, `頂列塞不下：${r.頂列內容寬}px`);
      });

      await t.test(`${W}px：登出與狀態徽章都還在`, async () => {
        // 窄螢幕可以收起學校班級，但「審核中」是學生唯一會看到的提示，不能藏
        const r = await pg.evaluate(() => ({
          登出: !!document.querySelector('[data-act="doLogout"]'),
          徽章: !!document.querySelector('.user-wrap .chip'),
        }));
        assert.ok(r.登出, '手機上找不到登出按鈕');
        assert.ok(r.徽章, '手機上找不到審核狀態徽章');
      });

      await t.test(`${W}px：切題之後題目要在畫面裡`, async () => {
        await pg.locator('[data-act="startExam"]').first().click();
        await pg.waitForTimeout(1200);
        const look = () => pg.evaluate(() => {
          const c = document.querySelector('.qcard');
          const bar = document.getElementById('topbar').getBoundingClientRect().height;
          const r = c.getBoundingClientRect();
          return { top: Math.round(r.top), bar: Math.round(bar), vh: window.innerHeight };
        });
        let v = await look();
        assert.ok(v.top >= v.bar - 2, `題目被吸頂列蓋住（top=${v.top}, 吸頂=${v.bar}）`);
        assert.ok(v.top < v.vh * 0.7, `開始作答後題目不在畫面裡，還要往下滑（top=${v.top}, 畫面高=${v.vh}）`);

        await pg.locator('[data-act="examNav"][data-args="[1]"]').first().click();
        await pg.waitForTimeout(1200);
        v = await look();
        assert.ok(v.top >= v.bar - 2, `按下一題後題目被吸頂列蓋住（top=${v.top}）`);
        assert.ok(v.top < v.vh * 0.7,
          `按下一題後題目不在畫面裡（top=${v.top}, 畫面高=${v.vh}）——手機上每切一題都要重新往下滑`);
      });

      await t.test(`${W}px：可點的東西不會小到按不準`, async () => {
        const small = await pg.evaluate(() => {
          const out = [];
          for (const el of document.querySelectorAll('#nav .ntab, .opt, .rep-btn, [data-act="askSubmit"]')) {
            const r = el.getBoundingClientRect();
            if (r.width === 0 && r.height === 0) continue;
            if (r.height < 32) out.push(el.tagName.toLowerCase() + '.' +
              String(el.className).split(/\s+/)[0] + ' ' + Math.round(r.width) + 'x' + Math.round(r.height));
          }
          return out;
        });
        assert.deepEqual(small, [], `這些主要操作在手機上高度不到 32px：${small.join('、')}`);
      });

      await pg.close();
    }
  } finally {
    await browser.close();
    srv.close();
  }
});

/**
 * 以使用者角度跑過二十趟之後抓到的三個問題。tools/sim/ 是那次模擬的腳本。
 */
test('使用者模擬抓到的問題', { skip: chromium ? false : '沒有安裝 playwright' }, async (t) => {
  const { buildExam } = await import(path.join(ROOT, 'server/src/bank.js'));
  const qs = buildExam({ lang: 'cpp', chapter: 3, count: 6, diff: 2 }).qs
    .map(q => ({ id: q.id, ch: q.ch, q: q.q, code: q.code, pyCode: q.pyCode, opts: q.opts, lang: 'cpp', gen: q.gen }));

  let submitStatus = 200;
  const srv = http.createServer((req, res) => {
    const u = req.url.split('?')[0];
    if (u.startsWith('/api/')) {
      res.setHeader('Content-Type', 'application/json');
      if (u === '/api/auth/me') return res.end(JSON.stringify({ id:'1', email:'s@x.com', name:'陳小明',
        role:'student', approval_status:'approved', school:'興安國中', class_name:'七年一班' }));
      if (u === '/api/exam/start') return res.end(JSON.stringify({ examId:'E1', qs, limitMs:5400000 }));
      if (u === '/api/exam/submit') {
        if (submitStatus !== 200) { res.statusCode = submitStatus; return res.end('{"error":"這份考卷已經逾時"}'); }
        return res.end(JSON.stringify({ ok:true, score:50, correctCount:3, total:qs.length,
          key: qs.map(() => ({ a:0, exp:'', detailedExp:'' })) }));
      }
      if (u === '/api/auth/logout') return res.end('{"ok":true}');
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

  const fresh = async () => {
    const pg = await browser.newPage();
    const errs = [];
    pg.on('pageerror', e => errs.push(e.message));
    await pg.goto(base, { waitUntil: 'networkidle' });
    await pg.waitForTimeout(500);
    return { pg, errs };
  };
  const answer = async (pg, i) => {
    await pg.locator(`[data-act="jumpExam"][data-args='[${i}]']`).click();
    await pg.waitForTimeout(120);
    await pg.locator('#exam-qwrap .opt[data-act="examPick"]').first().click();
    await pg.waitForTimeout(100);
  };

  try {
    await t.test('考卷在伺服器上失效之後，不會丟出執行期錯誤', async () => {
      // 選完答案有一個 0.5 秒後自動跳下一題的計時器。伺服器回 404／410 時
      // 會把 examState 清掉回首頁，那個計時器若沒取消，就會對著 null 操作。
      const { pg, errs } = await fresh();
      await pg.locator('[data-act="startExam"]').first().click();
      await pg.waitForTimeout(1200);
      submitStatus = 404;
      await answer(pg, 0);                       // 這一下會排一個 0.5 秒後跳題
      await pg.locator('[data-act="askSubmit"]').first().click();
      await pg.waitForTimeout(200);
      await pg.locator('[data-act="submitExam"]').first().click();
      await pg.waitForTimeout(1500);             // 等自動跳題的計時器也燒完
      submitStatus = 200;
      assert.deepEqual(errs.filter(e => /null|undefined/.test(e)), [],
        `考卷失效後丟出執行期錯誤：${errs[0] || ''}`);
      await pg.close();
    });

    await t.test('登出之後，這台電腦上不會留下別人的作答進度', async () => {
      // 學校電腦教室共用機器：進度留著的話，下一個人會看到「要不要接著考」，
      // 而且接的是前一個人的卷。
      const { pg } = await fresh();
      await pg.locator('[data-act="startExam"]').first().click();
      await pg.waitForTimeout(1200);
      await answer(pg, 0); await answer(pg, 1);
      assert.ok(await pg.evaluate(() => localStorage.getItem('hs_prog_exam_v1')), '作答中本來就該有進度');
      pg.on('dialog', d => d.accept());
      await pg.locator('[data-act="doLogout"]').last().click();
      await pg.waitForTimeout(1200);
      assert.equal(await pg.evaluate(() => localStorage.getItem('hs_prog_exam_v1')), null,
        '登出後作答進度還留在這台電腦上');
      await pg.close();
    });

    await t.test('只用鍵盤也能作答', async () => {
      // 選項是 div，瀏覽器不會自動讓它可聚焦、也不會把 Enter 當成點擊
      const { pg } = await fresh();
      await pg.locator('[data-act="startExam"]').first().click();
      await pg.waitForTimeout(1200);
      const sem = await pg.evaluate(() => {
        const o = [...document.querySelectorAll('#exam-qwrap .opt[data-act="examPick"]')];
        return { 可聚焦: o.every(x => x.tabIndex === 0),
                 單選語意: o.every(x => x.getAttribute('role') === 'radio'),
                 群組: document.querySelector('#exam-qwrap .opts')?.getAttribute('role') };
      });
      assert.ok(sem.可聚焦, 'Tab 跳不到選項');
      assert.ok(sem.單選語意, '選項沒有 radio 語意，讀螢幕軟體不知道這是一組單選');
      assert.equal(sem.群組, 'radiogroup');

      await pg.evaluate(() => document.querySelector('#exam-qwrap .opt[role="radio"]').focus());
      await pg.keyboard.press('Enter');
      await pg.waitForTimeout(800);
      assert.match(await pg.locator('#exam-prog-txt').innerText(), /^1\//, 'Enter 沒有選到答案');
      await pg.evaluate(() => document.querySelectorAll('#exam-qwrap .opt[role="radio"]')[1].focus());
      await pg.keyboard.press(' ');
      await pg.waitForTimeout(800);
      assert.match(await pg.locator('#exam-prog-txt').innerText(), /^2\//, '空白鍵沒有選到答案');

      await pg.locator(`[data-act="jumpExam"][data-args='[0]']`).click();
      await pg.waitForTimeout(400);
      const aria = await pg.evaluate(() =>
        [...document.querySelectorAll('#exam-qwrap .opt[role="radio"]')].map(x => x.getAttribute('aria-checked')));
      assert.equal(aria.filter(a => a === 'true').length, 1, 'aria-checked 沒有正確標示被選的那一個');
      await pg.close();
    });
  } finally {
    await browser.close();
    srv.close();
  }
});
