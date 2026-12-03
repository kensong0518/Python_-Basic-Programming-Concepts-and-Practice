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
import { qbank2100, filterByLang, shuffleQs } from './qbank.js';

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
/**
 * 一份考卷裡人工題庫（真題）佔的比例。
 *
 * 為什麼要混：產生器那 183 支寫出來的題目，有七成是「追程式碼、說出值」
 * ——求值與問輸出。實測 840 題樣本裡這兩類佔 71%，觀念題只有 4.4%，
 * 整份考卷看起來很單調。人工題庫那 2,235 題的分布完全不同：
 * 觀念題 41%、執行次數 8.2%、資料結構 3.2%，而且本來就是照真實考試的
 * 題型寫的。但它們原本只有「老師出考卷」用得到，學生一題都抽不到。
 *
 * 為什麼不全部用人工題庫：它是有限的，同一個學生考幾次就會開始重複；
 * 產生器則可以無限出題。一半一半，兼顧題型多樣與每次都是新題。
 */
const REAL_RATIO = 0.5;

/** 從人工題庫抽，轉成跟產生器輸出同樣的形狀 */
function pickRealQs({ lang, chapter, diff, want }) {
  if (want <= 0) return [];
  let pool = filterByLang(qbank2100(), lang);
  if (chapter != null) pool = pool.filter(q => q.ch === chapter);
  if (!pool.length) return [];

  // 難度優先，不夠才放寬——跟產生器那邊的處理方式一致
  if (diff != null) {
    const hit = pool.filter(q => q.diff === diff);
    pool = hit.length >= want ? hit : hit.concat(pool.filter(q => q.diff !== diff));
  }
  return shuffleQs(pool).slice(0, want).map(q => ({
    id: 'R' + q.id, ch: q.ch, q: q.q,
    code: q.code ?? null, pyCode: q.pyCode ?? null,
    opts: q.opts, a: q.a, exp: q.exp ?? '', detailedExp: '',
    lang, gen: 'real', src: '真題',
  }));
}

export function buildExam({ lang = 'cpp', chapter = null, count = 25, diff = 2 }) {
  const bank = getBank();

  // 先抽真題，產生器再補足剩下的
  const real = pickRealQs({ lang, chapter, diff, want: Math.round(count * REAL_RATIO) });
  const need = count - real.length;

  const poolSize = Math.max(150, need * 6);
  let pool = bank.generateDerived(poolSize, chapter, lang, diff);
  let relaxed = false;
  if (pool.length < need) {
    const extra = bank.generateDerived(poolSize, chapter, lang, null);
    const have = new Set(pool.map(q => q.q));
    pool = pool.concat(extra.filter(q => !have.has(q.q)));
    relaxed = pool.length >= need;
  }
  // 真題抽不滿時（某些章節＋難度的組合題數少）由產生器全部補上，
  // 不能因此讓整張考卷出不來
  if (pool.length < need) {
    if (real.length + pool.length < count) return null;
    relaxed = true;
  }

  const gen = need > 0 ? bank.pickExamBalanced(pool, Math.min(need, pool.length)) : [];

  /* 去重的 key 要連程式碼一起算。
     產生器的題幹大量重複——「下列 C++ 程式輸出為何？」這一句就涵蓋幾十支
     產生器，真正不一樣的是底下的程式碼。只比對題幹的話會把本來不同的題目
     當成重複砍掉，25 題的卷只剩 21 題。 */
  const keyOf = q => `${q.q}\u0000${q.code || ''}\u0000${q.pyCode || ''}`;

  const seen = new Set();
  const qs = [];
  const take = list => {
    for (const q of list) {
      if (qs.length >= count) return;
      const k = keyOf(q);
      if (seen.has(k)) continue;
      seen.add(k); qs.push(q);
    }
  };
  take(shuffleQs([...real, ...gen]));
  // 去重砍掉的部分，從產生器池裡剩下的補回來
  if (qs.length < count) take(shuffleQs(pool));

  if (qs.length < count) return null;
  return { qs: shuffleQs(qs), relaxed };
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
