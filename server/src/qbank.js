/**
 * 人工題庫（qbank2100.json）的共用載入點。
 *
 * 這批題目原本只有「老師出考卷」用得到，學生的模擬考完全抽不到。
 * 兩邊都要用之後就不該各自讀檔——924KB 的 JSON 載入兩次，
 * 兩份記憶體副本，而且以後改載入邏輯容易漏掉一邊。
 */
import { readFileSync } from 'fs';

let CACHE = null;

export function qbank2100() {
  if (!CACHE) {
    CACHE = JSON.parse(readFileSync(new URL('./qbank2100.json', import.meta.url), 'utf8'));
    console.log(`[qbank] 載入人工題庫 ${CACHE.length} 題`);
  }
  return CACHE;
}

/**
 * 依語言過濾。
 * 第 6 章在 C 是指標、在 Python 是參考語意，教的不是同一件事，
 * 所以有一批題目標了 cppOnly / pyOnly，各自只在對應語言出現。
 * Python 模式另外排掉「有 C 程式碼但沒有 Python 版本」的題目，
 * 否則 Python 考卷上會出現 C 的程式碼。
 */
export function filterByLang(pool, lang) {
  return lang === 'python'
    ? pool.filter(q => !q.cppOnly && (!q.code || q.pyCode))
    : pool.filter(q => !q.pyOnly);
}

export const shuffleQs = a => {
  const b = a.slice();
  for (let i = b.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [b[i], b[j]] = [b[j], b[i]];
  }
  return b;
};
