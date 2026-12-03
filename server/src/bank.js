/**
 * 題庫：伺服器端直接沿用 public/index.html 裡那一份產生器。
 *
 * 不把程式碼複製一份到後端，是為了避免兩邊漂移——題庫只有一個來源。
 * 這裡把網頁裡最大的那段 <script> 取出來，在補上最小 DOM 替身之後求值，
 * 再把出題需要的函式取出來用。產生器本身是純運算，不碰 DOM。
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const INDEX_HTML = path.join(__dirname, '..', '..', 'public', 'index.html');

let _bank = null;

export function getBank() {
  if (_bank) return _bank;

  const html = fs.readFileSync(INDEX_HTML, 'utf8');
  // 照 id 找，不要挑最長的那一段：只要有人在 index.html 加了更長的腳本，
  // 挑長度就會抓錯段，而且是到啟動時才發現。
  const tagged = html.match(/<script id="bank-core">([\s\S]*?)<\/script>/);
  if (!tagged) {
    throw new Error(
      'index.html 裡找不到 <script id="bank-core">。題庫與產生器都在那一段，' +
      '伺服器靠這個 id 找到它。如果是重構時把 id 弄掉了，加回去即可。');
  }
  const code = tagged[1];

  // 最小 DOM 替身：產生器用不到，但同一段程式裡的 UI 程式碼在求值時會參照到。
  // 計時器一律空轉，避免把網頁的輪詢帶進伺服器行程。
  const el = new Proxy({}, {
    get: (t, k) => k === 'classList'
      ? { add() {}, remove() {}, toggle() {}, contains: () => false }
      : (k === 'style' ? {} : (['textContent', 'innerHTML', 'value'].includes(k) ? '' : () => el)),
    set: () => true,
  });
  const sandbox = {
    document: {
      getElementById: () => el, querySelector: () => el, querySelectorAll: () => [],
      addEventListener() {}, createElement: () => el,
      body: el, documentElement: el, readyState: 'complete',
    },
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    setTimeout: () => 0, setInterval: () => 0, clearInterval() {}, clearTimeout() {},
    requestAnimationFrame: () => 0,
    fetch: async () => { throw new Error('伺服器端題庫不連網'); },
    google: undefined,
    location: { href: '', pathname: '/' },
    navigator: { userAgent: 'server' },
    alert() {}, confirm: () => false,
    addEventListener() {}, removeEventListener() {},   // 網頁會註冊 beforeunload / keydown
  };
  sandbox.window = sandbox;

  const names = Object.keys(sandbox);
  const factory = new Function(...names, code +
    '\n;return { CHS, GEN, generateDerived, pickExamBalanced, buildDetailedExp, difficultyOf,'
    + ' isWellFormed, applyPostFix, localizeQuestion, toPython, hasCResidue, mk };');
  _bank = factory(...names.map(n => sandbox[n]));

  for (const fn of ['generateDerived', 'pickExamBalanced', 'buildDetailedExp']) {
    if (typeof _bank[fn] !== 'function') throw new Error(`題庫缺少 ${fn}`);
  }
  console.log(`[bank] 題庫已載入，${_bank.CHS.length} 個章節`);
  return _bank;
}

/** 出一份考卷。回傳完整題目（含答案），由呼叫端決定要送出哪些欄位。 */
export function buildExam({ lang = 'cpp', chapter = null, count = 25, diff = 2 }) {
  const bank = getBank();
  const poolSize = Math.max(150, count * 6);
  let pool = bank.generateDerived(poolSize, chapter, lang, diff);
  let relaxed = false;
  if (pool.length < count) {
    const extra = bank.generateDerived(poolSize, chapter, lang, null);
    const have = new Set(pool.map(q => q.q));
    pool = pool.concat(extra.filter(q => !have.has(q.q)));
    relaxed = pool.length >= count;
  }
  if (pool.length < count) return null;
  return { qs: bank.pickExamBalanced(pool, count), relaxed };
}

/** 給前端看的版本：把答案與詳解拿掉，交卷之後才由伺服器送回 */
export function stripAnswers(qs) {
  return qs.map((q, i) => ({
    id: q.id || ('S' + (i + 1)),
    ch: q.ch, q: q.q, code: q.code ?? null, pyCode: q.pyCode ?? null,
    opts: q.opts, lang: q.lang,
  }));
}
