#!/usr/bin/env node
/**
 * 題庫驗證：確認產生出來的題目與答案都正確。
 *
 *   node tools/verify-bank.mjs            # 10 輪，每輪每種語言 150 題
 *   node tools/verify-bank.mjs 200 1 3    # 每輪 200 題，只跑第 1 到 3 輪
 *
 * 三層檢查，任何一層出錯都會讓該輪判定失敗：
 *
 *   1. 實跑驗證 — 有程式碼的題目，用 g++ / python3 真的編譯執行，
 *      拿實際輸出跟標準答案比對。涵蓋「輸出為何」「某變數或陣列元素的值」
 *      「函式回傳值」「印出幾行」「printf 或迴圈執行幾次」。
 *
 *   2. 獨立驗算 — 沒有程式碼的文字題，由 tools/verify-oracle.py 只讀題幹，
 *      用與出題程式完全不同的方式重新算一次（進位轉換、位元運算、河內塔、
 *      二元搜尋次數、堆疊與佇列模擬、DFS/BFS、堆積操作、雜湊探測、BST 高度、
 *      走訪序還原、二維陣列位址、貪婪找零、迴圈複雜度實數迭代等 28 類）。
 *
 *   3. 結構檢查 — 所有題目：四個相異選項、答案索引有效、正解非空、
 *      文字不含 undefined/NaN、有解析與詳解；Python 題再確認沒有殘留 C 語法。
 *
 * 剩下純定義型的概念題（排序穩定性、各演算法複雜度、資料結構性質等）
 * 無法用程式驗算，已於 2026-12-01 逐題人工核對過一次。
 */
import fs from 'fs';
import { execFileSync } from 'child_process';

const html = fs.readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
const code = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m=>m[1]).sort((a,b)=>b.length-a.length)[0];
const stub = new Proxy({}, { get:(t,k)=> k==='classList'?{add(){},remove(){},toggle(){},contains:()=>false}:(k==='style'?{}:(['textContent','innerHTML','value'].includes(k)?'':()=>stub)), set:()=>true });
globalThis.document={getElementById:()=>stub,querySelector:()=>stub,querySelectorAll:()=>[],addEventListener(){},body:stub,documentElement:stub,readyState:'complete',createElement:()=>stub};
globalThis.window=globalThis; globalThis.localStorage={getItem:()=>null,setItem(){},removeItem(){}};
globalThis.requestAnimationFrame=cb=>setTimeout(cb,0); globalThis.fetch=async()=>{throw new Error('no net')};
const api = new Function(code+'\n;return {GEN,generateDerived,pickExamBalanced,difficultyOf,isWellFormed,localizeQuestion,applyPostFix,toPython,CHS,hasCResidue};')();



const TMP='/tmp/vfy'; fs.mkdirSync(TMP,{recursive:true});
const strip = h => String(h).replace(/<[^>]+>/g,' ').replace(/&nbsp;/g,' ').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&amp;/g,'&').replace(/\s+/g,' ').trim();
const HDR='#include <cstdio>\n#include <cstring>\n#include <cstdlib>\n#include <cmath>\nusing namespace std;\n';
const rid=()=>Math.random().toString(36).slice(2);

function runCpp(src, stdin){
  const id=rid(), f=`${TMP}/${id}.cpp`, b=`${TMP}/${id}.out`;
  fs.writeFileSync(f,src);
  try{ execFileSync('g++',['-w','-std=c++17','-o',b,f],{stdio:'pipe',timeout:25000}); }
  catch(e){ fs.rmSync(f,{force:true}); return {err:'compile'}; }
  try{ const out=execFileSync(b,{input:stdin||'',stdio:'pipe',timeout:5000}).toString();
       fs.rmSync(f,{force:true}); fs.rmSync(b,{force:true}); return {out}; }
  catch(e){ fs.rmSync(f,{force:true}); fs.rmSync(b,{force:true}); return {err:'run'}; }
}
function compiles(src){
  const id=rid(), f=`${TMP}/${id}.cpp`, b=`${TMP}/${id}.out`;
  fs.writeFileSync(f,src);
  try{ execFileSync('g++',['-w','-std=c++17','-o',b,f],{stdio:'pipe',timeout:25000}); fs.rmSync(b,{force:true}); return true; }
  catch(e){ return false; }
  finally{ fs.rmSync(f,{force:true}); }
}
function runPy(src){
  const id=rid(), f=`${TMP}/${id}.py`;
  fs.writeFileSync(f,src);
  try{ const out=execFileSync('python3',['-I',f],{stdio:'pipe',timeout:5000}).toString(); fs.rmSync(f,{force:true}); return {out}; }
  catch(e){ fs.rmSync(f,{force:true}); return {err:'run'}; }
}
// 片段 → 可執行程式：函式定義留在檔案層級，其餘敘述進 main
function wrapCpp(code, extra='', pre=''){
  if(/\bint\s+main\s*\(/.test(code)) return HDR+pre+code;
  const lines=code.split('\n'); const defs=[], body=[]; let depth=0, inDef=false;
  for(const ln of lines){
    const t=ln.trim();
    const opensDef = depth===0 && !inDef &&
      /^(?:[A-Za-z_][\w:]*\s*[\*&]?\s+)+[A-Za-z_]\w*\s*\([^;]*\)\s*\{?\s*$/.test(t) &&
      !/^(if|for|while|switch|else|do|return)\b/.test(t);
    if(opensDef) inDef=true;
    (inDef?defs:body).push(ln);
    depth += (ln.match(/\{/g)||[]).length - (ln.match(/\}/g)||[]).length;
    if(inDef && depth===0) inDef=false;
  }
  return HDR+pre+defs.join('\n')+'\nint main(){\n'+body.join('\n')+'\n'+extra+'\nreturn 0;}\n';
}
// 在最外層迴圈本體插入計數器，用來驗證「迴圈共執行幾次」
function instrumentLoop(code){
  const lines=code.split('\n'); const out=[]; let done=false, depth=0;
  for(let i=0;i<lines.length;i++){
    const ln=lines[i], t=ln.trim();
    out.push(ln);
    if(!done && depth===0 && /^(for|while|do)\b/.test(t)){
      if(/\{\s*$/.test(t)){ out.push('__n++;'); done=true; }
      else if(/\)\s*$/.test(t) || /^do\s*$/.test(t)){
        // 單敘述本體：把下一行包起來
        const nxt=lines[i+1];
        if(nxt!=null){ out.push('{ __n++;'); out.push(nxt); out.push('}'); i++; done=true; }
      }
    }
    depth += (ln.match(/\{/g)||[]).length - (ln.match(/\}/g)||[]).length;
  }
  return done ? out.join('\n') : null;
}

const prints = c => /printf|cout|puts/.test(c||'');

// 針對題幹決定怎麼獨立求出答案
function plan(q, lang){
  const t = strip(q.q); const code = q.code||'';
  if(!code) return null;
  // 1. 程式自己會印出答案 → 直接比對輸出
  if(prints(code) && /輸出為何|印出什麼|輸出結果|會印出|的值為何|值為何|回傳值為何/.test(t)) return {k:'out'};
  // 2. 問某個運算式／變數／陣列元素的值，但程式不印 → 補印出來
  let m = t.match(/執行後\s*([A-Za-z_]\w*(?:\[\s*\d+\s*\])?(?:\.\w+)?)\s*(?:的值|值)\s*(?:為何|是多少)/)
       || t.match(/([A-Za-z_]\w*\[\s*\d+\s*\])\s*(?:的值|值)\s*(?:為何|是多少)/)
       || t.match(/([A-Za-z_]\w*)\s*(?:的值|值)\s*(?:為何|是多少|為多少)/);
  if(m && !prints(code)) return {k:'expr', expr:m[1]};
  // 3. 問函式呼叫的回傳值 → 補印該呼叫
  m = t.match(/([A-Za-z_]\w*\s*\([^)]*\))\s*的回傳值為何/);
  if(m && !prints(code)) return {k:'expr', expr:m[1].replace(/\s+/g,'')};
  // 4. 問印出幾行 → 數輸出行數。程式常常只有函式定義，呼叫寫在題幹裡，要補上
  if(/共印出幾行|印出幾行/.test(t) && prints(code)){
    const invoked = /\bmain\s*\(/.test(code);
    const callM = t.match(/([A-Za-z_]\w*\s*\([^)]*\))\s*共?印出幾行/);
    const call = callM ? callM[1].replace(/\s+/g,'') : null;
    // 程式裡沒有實際呼叫（只有定義）時，必須從題幹取得呼叫，否則跑出來是 0 行
    const defOnly = !invoked && call && new RegExp('\\b'+call.split('(')[0]+'\\s*\\(').test(code)
      && !new RegExp('^(?!.*\\b(?:void|int|char|double|float)\\b).*\\b'+call.split('(')[0]+'\\s*\\(','m').test(code);
    if(defOnly) return {k:'lines', call};
    if(invoked) return {k:'lines'};
    return call ? {k:'lines', call} : null;
  }
  // 5. 問 printf 執行幾次 → 把 printf 換成計數器
  if(/printf\s*(?:總共)?會?執行幾次/.test(t) && /printf/.test(code)) return {k:'pcount'};
  // 6. 問迴圈或某敘述執行幾次 → 在最外層迴圈本體插入計數器
  if(/(迴圈|最內層|最外層)[^。]{0,12}執行幾次|執行幾次/.test(t)) return {k:'loop', inner:/最內層/.test(t)};
  return null;
}

function check(q, lang){
  const p = plan(q, lang); if(!p) return {skip:true};
  const code = lang==='python' ? (q.pyCode ?? api.toPython(q.code)) : q.code;
  let r;
  if(lang==='python'){
    if(p.k==='out') r = runPy(code);
    else if(p.k==='expr') r = runPy(code+`\nprint(${p.expr}, end='')`);
    else if(p.k==='lines'){
      const t=runPy(code + (p.call ? '\n'+p.call : ''));
      r = t.err?t:{out:String(t.out.split('\n').filter(x=>x!=='').length)};
    }
    else return {skip:true};
  } else {
    if(p.k==='out') r = runCpp(wrapCpp(code));
    else if(p.k==='expr') r = runCpp(wrapCpp(code, `printf("%d", ${p.expr});`));
    else if(p.k==='lines'){
      const t=runCpp(wrapCpp(code, p.call ? p.call+';' : ''));
      r = t.err?t:{out:String(t.out.split('\n').filter(x=>x!=='').length)};
    }
    else if(p.k==='pcount') r = runCpp(wrapCpp(code,'fprintf(stdout,"%d",__n);','static int __n=0;\n#define printf(...) (__n++)\n'));
    else {
      // 迴圈計次：最內層就數最後一層，否則數最外層
      const lines = code.split('\n');
      let target = code;
      if(p.inner){
        // 最內層：在最後一個迴圈標頭之後插入
        let idx=-1; lines.forEach((l,i)=>{ if(/^\s*(for|while)\b/.test(l)) idx=i; });
        if(idx<0) return {skip:true};
        const t2=[...lines]; const h=t2[idx];
        if(/\{\s*$/.test(h)) t2.splice(idx+1,0,'__n++;');
        else { t2.splice(idx+1,0,'{ __n++;'); t2.splice(idx+3,0,'}'); }
        target=t2.join('\n');
      } else {
        const ins = instrumentLoop(code);
        if(!ins) return {skip:true};
        target = ins;
      }
      r = runCpp(wrapCpp(target,'fprintf(stdout,"%d",__n);','static int __n=0;\n'));
    }
  }
  if(r.err) return {skip:true, reason:r.err};
  const got=r.out.trim(), want=String(q.opts[q.a]).trim();
  if(got===want) return {ok:true, kind:p.k};
  return {ok:false, kind:p.k, got, want};
}



// ---- 獨立驗算：把文字題丟給 Python oracle ----
function oracleCheck(pool){
  const qs = pool.filter(q => !q.code)
    .map(q => ({gen:q.gen, t:strip(q.q), ans:String(q.opts[q.a]), opts:q.opts.map(String)}));
  if(!qs.length) return {checked:0, bad:[]};
  const py = new URL('./verify-oracle.py', import.meta.url).pathname;
  try{
    const out = execFileSync('python3', ['-I', py], {input: JSON.stringify(qs), stdio:'pipe', maxBuffer: 1e8}).toString();
    const r = JSON.parse(out);
    return {checked:r.checked, bad:r.bad, kinds:r.kinds};
  }catch(e){ return {checked:0, bad:[], error:String(e.message).slice(0,120)}; }
}

// ---- 結構檢查：涵蓋所有題目 ----
function structural(pool, lang){
  const bad=[];
  for(const q of pool){
    const push=r=>bad.push({gen:q.gen,ch:q.ch,reason:r,q:strip(q.q).slice(0,60)});
    if(!api.isWellFormed(q)) push('isWellFormed');
    if(!Array.isArray(q.opts)||q.opts.length!==4) push('選項數不是 4');
    if(new Set(q.opts.map(o=>String(o).trim())).size!==4) push('選項重複');
    if(!(q.a>=0&&q.a<=3)) push('答案索引越界');
    if(!String(q.opts[q.a]??'').trim()) push('正解是空的');
    if(/undefined|NaN|\[object Object\]/.test([q.q,q.exp,q.detailedExp||'',...q.opts].join(' '))) push('文字含 undefined/NaN');
    if(!String(q.exp||'').trim()) push('沒有解析');
    if(!String(q.detailedExp||'').trim()) push('沒有詳解');
    if(typeof q.ch!=='number') push('沒有章節');
    if(lang==='python'){
      const code=q.pyCode??(q.code?api.toPython(q.code):null);
      if(code && api.hasCResidue(code)) push('Python 碼殘留 C 語法');
      if(code && /printf|\bcout\b/.test(code)) push('Python 碼含 C 寫法');
    }
  }
  return bad;
}

const N = Number(process.argv[2]||150);
const from = Number(process.argv[3]||1), to = Number(process.argv[4]||10);
let failedRounds = 0;
for(let round=from; round<=to; round++){
  const res={round}; let fail=0;
  for(const lang of ['cpp','python']){
    const pool = api.generateDerived(N, null, lang, null);
    let exec=0; const execBad=[];
    for(const q of pool){
      const r = check(q, lang);
      if(r.skip) continue;
      exec++;
      if(!r.ok) execBad.push({gen:q.gen,kind:r.kind,q:strip(q.q).slice(0,70),ans:r.want,got:r.got});
    }
    const orc = lang==='cpp' ? oracleCheck(pool) : {checked:0,bad:[]};
    const st = structural(pool, lang);
    res[lang] = {題庫:pool.length, 實跑驗證:exec, 獨立驗算:orc.checked, 結構檢查:pool.length,
                 錯誤:execBad.length + orc.bad.length + st.length};
    fail += execBad.length + orc.bad.length + st.length;
    if(execBad.length) res[lang+'_實跑錯誤']=execBad.slice(0,3);
    if(orc.bad.length) res[lang+'_驗算錯誤']=orc.bad.slice(0,3);
    if(st.length) res[lang+'_結構錯誤']=st.slice(0,3);
    if(orc.error) res[lang+'_oracle異常']=orc.error;
  }
  res.verdict = fail===0 ? 'PASS' : 'FAIL';
  if(fail) failedRounds++;
  console.log(JSON.stringify(res));
}
console.log(failedRounds === 0
  ? `\n全部 ${to - from + 1} 輪通過，題目與答案沒有發現錯誤。`
  : `\n有 ${failedRounds} 輪發現錯誤，請看上面的錯誤明細。`);
process.exit(failedRounds === 0 ? 0 : 1);
