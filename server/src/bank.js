/**
 * 題庫：伺服器端直接沿用前端那一份產生器。
 *
 * 不把程式碼複製一份到後端，是為了避免兩邊漂移——題庫只有一個來源。
 * 讀 public/app.js，在補上最小 DOM 替身之後求值，再取出出題需要的函式。
 * 產生器本身是純運算，不碰 DOM。
 *
 * 以前這段程式碼內嵌在 index.html 裡，伺服器要用正規式把它挖出來，
 * 先是挑最長的一段、後來改成照 id 找，兩種都在「有人改了 HTML」時會壞。
 * 拆成獨立檔案之後直接讀檔，沒有這個問題。
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const APP_JS = path.join(__dirname, '..', '..', 'public', 'app.js');

let _bank = null;

export function getBank() {
  if (_bank) return _bank;

  let code;
  try {
    code = fs.readFileSync(APP_JS, 'utf8');
  } catch (err) {
    throw new Error(
      `讀不到 ${APP_JS}：${err.message}。題庫與產生器都在這個檔案裡，` +
      '網頁用 <script id="bank-core" src="/app.js"> 載入它，伺服器直接讀檔。');
  }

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
    // gen 是「這題由哪一支產生器出的」。交卷後學生在檢討頁按回報時，考卷
    // session 已經刪掉，伺服器只能採用前端送上來的內容——前端手上沒有 gen
    // 的話，後台回報清單的「產生器」欄永遠是空的，而那正是追系統性錯題
    // 最有用的線索（同一支產生器出錯，會一次影響所有用它出的題）。
    // 送出去不會洩題：它只是模板編號，跟答案無關。
    gen: q.gen ?? null,
  }));
}
