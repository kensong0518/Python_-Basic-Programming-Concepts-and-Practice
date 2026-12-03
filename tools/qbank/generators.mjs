/**
 * 產生器全覆蓋驗證。
 *
 * verify-bank.mjs 是隨機抽題，抽不到的產生器就驗不到。這支工具反過來：
 * 保證每一個產生器都被抽到至少 N 題，並逐一回報「這個產生器有沒有被
 * 任何一種方法實際驗過」，讓驗不到的缺口是看得見的，而不是被平均值蓋掉。
 *
 * 背景：2026-12-02 查出 185 個產生器裡有 101 個從來沒被實跑驗證過，
 * 佔學生看到題目的約 24%。那 101 個後來靠人工盲測補驗，但缺口本身
 * 一直沒有被任何工具指出來。
 *
 * 用法：
 *   node tools/qbank/generators.mjs            每個產生器 20 題
 *   node tools/qbank/generators.mjs 40         每個產生器 40 題
 *   node tools/qbank/generators.mjs 20 --gaps  只列出驗不到的產生器
 *
 * 回傳碼 0 = 沒有結構問題也沒有實跑不符；1 = 有。
 */
import fs from 'fs';
import os from 'os';
import path from 'path';
import { execFileSync } from 'child_process';
import { fileURLToPath } from 'url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(HERE, '..', '..');
const WANT = Number(process.argv[2]) || 20;
const GAPS_ONLY = process.argv.includes('--gaps');

const { getBank } = await import(path.join(ROOT, 'server/src/bank.js'));
const api = getBank();

const TMP = path.join(os.tmpdir(), 'qbank-gen');
fs.rmSync(TMP, { recursive: true, force: true });
fs.mkdirSync(TMP, { recursive: true });
let hasGpp = true;
try { execFileSync('g++', ['--version'], { stdio: 'pipe' }); } catch { hasGpp = false; }

const strip = h => String(h ?? '').replace(/<[^>]+>/g, ' ').replace(/&lt;/g, '<')
  .replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
const HDR = '#include <cstdio>\n#include <cstring>\n#include <cstdlib>\n#include <cmath>\n#include <iostream>\nusing std::cout; using std::endl;\n';

let seq = 0;
function runCpp(src) {
  let body = src;
  if (!/\bint\s+main\s*\(/.test(src)) {
    const lines = src.split('\n'), top = [], rest = [];
    let depth = 0, inFn = false;
    for (const ln of lines) {
      const st = depth === 0
        && /^\s*(?:int|void|double|char|long|float|bool)\s+[A-Za-z_]\w*\s*\([^;)]*\)\s*\{/.test(ln)
        && !/^\s*(if|for|while|switch|return|printf|cout|else)\b/.test(ln);
      if (st) inFn = true;
      (inFn ? top : rest).push(ln);
      depth += (ln.match(/\{/g) || []).length - (ln.match(/\}/g) || []).length;
      if (inFn && depth <= 0) inFn = false;
    }
    body = HDR + top.join('\n') + '\nint main(){\n' + rest.join('\n') + '\nreturn 0;}\n';
  } else body = HDR + src;
  const b = path.join(TMP, 'g' + seq++);
  fs.writeFileSync(b + '.cpp', body);
  try { execFileSync('g++', ['-w', '-std=c++17', '-o', b, b + '.cpp'], { stdio: 'pipe', timeout: 20000 }); }
  catch { return null; }
  try { return execFileSync(b, { encoding: 'utf8', timeout: 5000, input: '' }); }
  catch { return null; }
}
function runPy(src) {
  const f = path.join(TMP, 'g' + seq++ + '.py');
  fs.writeFileSync(f, src);
  try { return execFileSync('python3', ['-I', f], { encoding: 'utf8', timeout: 5000, input: '' }); }
  catch { return null; }
}
const norm = s => String(s).replace(/\s+/g, ' ').trim();

// 收題：每個產生器湊滿 WANT 題不同參數
const bag = new Map();
const total = () => [...bag.values()].reduce((a, b) => a + b.length, 0);
for (let r = 0; r < 600; r++) {
  for (const lang of ['cpp', 'python']) {
    for (const q of api.generateDerived(400, null, lang, null)) {
      const g = q.gen ?? -1;
      const arr = bag.get(g) || [];
      if (arr.length >= WANT) continue;
      const fp = strip(q.q) + '|' + (q.code || '') + '|' + q.opts.join('|');
      if (arr.some(x => x.fp === fp)) continue;
      arr.push({ fp, q });
      bag.set(g, arr);
    }
  }
  if ([...bag.values()].every(a => a.length >= WANT) && bag.size > 100) break;
}

const stat = new Map();
let structBad = [], runBad = [], xlangBad = [];
for (const [g, items] of bag) {
  const s = { n: items.length, ch: items[0].q.ch, run: 0, xlang: 0, code: 0 };
  for (const { q } of items) {
    // 結構
    const problems = [];
    if (!Array.isArray(q.opts) || q.opts.length !== 4) problems.push('選項不是四個');
    else if (new Set(q.opts.map(String)).size !== 4) problems.push('選項重複');
    if (!Number.isInteger(q.a) || q.a < 0 || q.a > 3) problems.push('答案索引越界');
    if (!strip(q.q)) problems.push('題幹空白');
    if (!q.exp) problems.push('缺詳解');
    if (problems.length && structBad.length < 20)
      structBad.push({ gen: g, why: problems.join('、'), q: strip(q.q).slice(0, 50) });

    if (!q.code) continue;
    s.code++;

    // Python 專屬的題目（例如第 6 章的參照與可變性）本來就是 Python，直接用 python3 跑
    if (q.pyOnly || (q.pyCode === q.code && /^\s*(?:def |import |[a-z_]+\s*=)/m.test(q.code))) {
      const out = runPy(q.code);
      if (out !== null && norm(out)) {
        const a = norm(out), opts = q.opts.map(o => norm(strip(o)));
        const idx = opts.findIndex(o => o === a);
        if (idx >= 0) {
          s.run++;
          if (idx !== q.a && runBad.length < 20)
            runBad.push({ gen: g, got: a.slice(0, 30), should: q.opts[idx], ans: q.opts[q.a], q: strip(q.q).slice(0, 46) });
        }
      }
      continue;
    }
    if (!hasGpp) continue;

    // 實跑：程式本身會輸出的才比得了
    if (/printf|cout/.test(q.code)) {
      const out = runCpp(q.code);
      if (out !== null && norm(out)) {
        const a = norm(out), opts = q.opts.map(o => norm(strip(o)));
        let idx = opts.findIndex(o => o === a);
        if (idx < 0) { const c = opts.map((o, i) => [o, i]).filter(([o]) => o && (o === a)); idx = c.length === 1 ? c[0][1] : -1; }
        if (idx >= 0) {
          s.run++;
          if (idx !== q.a && runBad.length < 20)
            runBad.push({ gen: g, got: a.slice(0, 30), should: q.opts[idx], ans: q.opts[q.a], q: strip(q.q).slice(0, 46) });
        }
        // C++ 與 Python 兩版輸出必須一致，否則 Python 模式的學生看到的是另一題
        if (q.pyCode) {
          const p = runPy(q.pyCode);
          if (p !== null) {
            s.xlang++;
            if (norm(p) !== a && xlangBad.length < 20)
              xlangBad.push({ gen: g, cpp: a.slice(0, 26), py: norm(p).slice(0, 26), q: strip(q.q).slice(0, 46) });
          }
        }
      }
    }
  }
  stat.set(g, s);
}

const rows = [...stat.entries()].map(([g, s]) => ({ g, ...s }));
const verified = rows.filter(r => r.run > 0);
const gaps = rows.filter(r => r.run === 0);
console.log(`產生器 ${rows.length} 個，共取樣 ${total()} 題（每個目標 ${WANT} 題）`);
console.log(`  實跑驗過      : ${verified.length} 個`);
console.log(`  實跑驗不到    : ${gaps.length} 個（純文字觀念題，或問法不是輸出型）`);
console.log(`  C++/Python 比對: ${rows.reduce((a, b) => a + b.xlang, 0)} 組`);
if (!hasGpp) console.log('  （沒有 g++，這次只做了結構檢查）');

if (gaps.length) {
  console.log('\n實跑驗不到的產生器 — 這些只能靠盲測或人工覆核：');
  const codeGaps = gaps.filter(r => r.code > 0);
  if (codeGaps.length) {
    console.log(`  有程式碼但問法不是輸出型（${codeGaps.length} 個，風險較高）：`);
    console.log('    ' + codeGaps.map(r => `#${r.g}`).join(' '));
  }
  const textGaps = gaps.filter(r => r.code === 0);
  console.log(`  純文字觀念題（${textGaps.length} 個）：`);
  console.log('    ' + textGaps.map(r => `#${r.g}`).join(' '));
}
// 對照盲測帳本：實跑驗不到的產生器，有沒有被人工盲測覆蓋過
const ledgerPath = path.join(HERE, 'blind', 'generators-ledger.json');
if (fs.existsSync(ledgerPath)) {
  const ledger = JSON.parse(fs.readFileSync(ledgerPath, 'utf8'));
  const done = new Set(ledger.rounds.flatMap(r => r.generators));
  const never = gaps.filter(r => !done.has(r.g)).map(r => r.g);
  console.log(`\n盲測帳本：${done.size} 個產生器驗過`
    + ledger.rounds.map(r => `（${r.date} ${r.samples} 題，不符 ${r.disagreed}）`).join(''));
  if (never.length) {
    console.log(`  ⚠️ 既驗不到又沒盲測過的產生器（${never.length} 個）— 這些目前沒有任何第二來源確認：`);
    console.log('    ' + never.map(g => '#' + g).join(' '));
  } else {
    console.log('  實跑驗不到的產生器都有盲測覆蓋');
  }
}

if (GAPS_ONLY) process.exit(0);

const dump = (list, title) => {
  if (!list.length) { console.log(`\n${title}：無`); return; }
  console.log(`\n${title}（${list.length}）：`);
  list.forEach(b => console.log('  • ' + JSON.stringify(b)));
};
dump(structBad, '結構問題');
dump(runBad, '實跑與標答不符');
dump(xlangBad, 'C++ 與 Python 輸出不同');
if (runBad.length || xlangBad.length)
  console.log('\n改產生器前請先自己手算一次：過去每一批疑似錯誤，查完都是工具的缺陷。');
process.exit(structBad.length || runBad.length || xlangBad.length ? 1 : 0);
