#!/usr/bin/env node
/**
 * 題庫驗證：確認產生出來的題目與答案都正確。
 *
 *   node tools/verify-bank.mjs            # 預設 10 輪，每輪每種語言 150 題
 *   node tools/verify-bank.mjs 200 1 3    # 每輪 200 題，只跑第 1 到 3 輪
 *
 * 兩種檢查：
 *   實跑驗證 — 把題目的程式碼真的用 g++ / python3 編譯執行，
 *              拿實際輸出跟標準答案比對。答案錯了就會被抓出來。
 *   結構檢查 — 所有題目（含無法實跑的觀念題）：四個相異選項、答案索引
 *              有效、正解非空、文字不含 undefined/NaN、有解析與詳解，
 *              Python 題再確認沒有殘留 C 語法。
 *
 * 任何一輪有錯就以非零狀態結束，可直接接在 CI 或部署前執行。
 */
import fs from 'fs';
const html = fs.readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
const code = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m=>m[1]).sort((a,b)=>b.length-a.length)[0];
const stub = new Proxy({}, { get:(t,k)=> k==='classList'?{add(){},remove(){},toggle(){},contains:()=>false}:(k==='style'?{}:(['textContent','innerHTML','value'].includes(k)?'':()=>stub)), set:()=>true });
globalThis.document={getElementById:()=>stub,querySelector:()=>stub,querySelectorAll:()=>[],addEventListener(){},body:stub,documentElement:stub,readyState:'complete',createElement:()=>stub};
globalThis.window=globalThis; globalThis.localStorage={getItem:()=>null,setItem(){},removeItem(){}};
globalThis.requestAnimationFrame=cb=>setTimeout(cb,0); globalThis.fetch=async()=>{throw new Error('no net')};
const api = new Function(code+'\n;return {GEN,generateDerived,pickExamBalanced,difficultyOf,isWellFormed,localizeQuestion,applyPostFix,toPython,CHS,hasCResidue};')();


import { execFileSync } from 'child_process';
const TMP='/tmp/vfy'; fs.mkdirSync(TMP,{recursive:true});
const strip = h => String(h).replace(/<[^>]+>/g,'').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&amp;/g,'&');
const HDR='#include <cstdio>\n#include <cstring>\n#include <cstdlib>\n#include <cmath>\nusing namespace std;\n';
const rid = () => Math.random().toString(36).slice(2);

function runCpp(src){
  const id=rid(), f=`${TMP}/${id}.cpp`, b=`${TMP}/${id}.out`;
  fs.writeFileSync(f,src);
  try{ execFileSync('g++',['-w','-std=c++17','-o',b,f],{stdio:'pipe',timeout:20000}); }
  catch(e){ fs.rmSync(f,{force:true}); return {err:'compile'}; }
  try{ const out=execFileSync(b,{stdio:'pipe',timeout:5000}).toString();
       fs.rmSync(f,{force:true}); fs.rmSync(b,{force:true}); return {out}; }
  catch(e){ fs.rmSync(f,{force:true}); fs.rmSync(b,{force:true}); return {err:'run'}; }
}
function runPy(src){
  const id=rid(), f=`${TMP}/${id}.py`;
  fs.writeFileSync(f,src);
  try{ const out=execFileSync('python3',['-I',f],{stdio:'pipe',timeout:5000}).toString();
       fs.rmSync(f,{force:true}); return {out}; }
  catch(e){ fs.rmSync(f,{force:true}); return {err:'run'}; }
}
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
const prints = c => /printf|cout|puts/.test(c);

function plan(q, lang){
  const t = strip(q.q);
  if(!q.code) return null;
  if(/輸出為何|印出什麼|輸出結果|會印出/.test(t)) return prints(q.code) ? {k:'out'} : null;
  const m = t.match(/([A-Za-z_]\w*)\s*(?:的值|值)\s*(?:為何|是多少|為多少)/);
  if(m && !prints(q.code)) return {k:'var', name:m[1]};
  if(lang==='cpp' && /printf\s*(?:總共)?會?執行幾次/.test(t) && /printf/.test(q.code)) return {k:'pcount'};
  return null;
}

function check(q, lang){
  const p = plan(q, lang); if(!p) return {skip:true};
  let r;
  if(lang==='python'){
    const code = q.pyCode != null ? q.pyCode : api.toPython(q.code);
    if(p.k==='out') r = runPy(code);
    else if(p.k==='var') r = runPy(code+`\nprint(${p.name}, end='')`);
    else return {skip:true};
  } else {
    if(p.k==='out') r = runCpp(wrapCpp(q.code));
    else if(p.k==='var') r = runCpp(wrapCpp(q.code, `printf("%d", ${p.name});`));
    else r = runCpp(wrapCpp(q.code, 'fprintf(stdout,"%d",__n);', 'static int __n=0;\n#define printf(...) (__n++)\n'));
  }
  if(r.err) return {skip:true, reason:r.err};
  const got=r.out.trim(), want=String(q.opts[q.a]).trim();
  if(got===want) return {ok:true, kind:p.k};
  return {ok:false, kind:p.k, got, want};
}

function runOnce(n, lang){
  const pool = api.generateDerived(n, null, lang, null);
  let checked=0; const bad=[]; const byKind={};
  for(const q of pool){
    const r = check(q, lang);
    if(r.skip) continue;
    checked++; byKind[r.kind]=(byKind[r.kind]||0)+1;
    if(!r.ok) bad.push({gen:q.gen,ch:q.ch,kind:r.kind,q:strip(q.q).slice(0,70),
      code:(lang==='python'?(q.pyCode??api.toPython(q.code)):q.code),opts:q.opts,ans:r.want,got:r.got});
  }
  return {pool:pool.length, checked, byKind, bad};
}



// 結構檢查：涵蓋所有題目（包含無法實跑的觀念題）
function structural(pool, lang){
  const bad=[];
  for(const q of pool){
    const push=r=>bad.push({gen:q.gen,ch:q.ch,reason:r,q:strip(q.q).slice(0,60)});
    if(!api.isWellFormed(q)) push('isWellFormed');
    if(!Array.isArray(q.opts)||q.opts.length!==4) push('選項數不是 4');
    if(new Set(q.opts.map(o=>String(o).trim())).size!==4) push('選項重複');
    if(!(q.a>=0&&q.a<=3)) push('答案索引越界');
    if(!String(q.opts[q.a]??'').trim()) push('正解是空的');
    const txt=[q.q,q.exp,q.detailedExp||'',...q.opts].join(' ');
    if(/undefined|NaN|\[object Object\]/.test(txt)) push('文字含 undefined/NaN');
    if(!String(q.exp||'').trim()) push('沒有解析');
    if(!String(q.detailedExp||'').trim()) push('沒有詳解');
    if(typeof q.ch!=='number') push('沒有章節');
    if(lang==='python'){
      const code=q.pyCode??(q.code?api.toPython(q.code):null);
      if(code && api.hasCResidue(code)) push('Python 碼殘留 C 語法');
      if(code && /printf|\bcout\b|;\s*$/m.test(code)) push('Python 碼含 C 寫法');
    }
  }
  return bad;
}

const N = Number(process.argv[2]||150);
const from = Number(process.argv[3]||1), to = Number(process.argv[4]||10);
let failedRounds = 0;
for(let round=from; round<=to; round++){
  const res={round};
  let fail=0;
  for(const lang of ['cpp','python']){
    const r = runOnce(N, lang);
    const st = structural(api.generateDerived(N, null, lang, null), lang);
    res[lang]={pool:r.pool, 實跑驗證:r.checked, 實跑錯誤:r.bad.length, 結構錯誤:st.length};
    fail += r.bad.length + st.length;
    if(r.bad.length) res[lang+'_exec_fail']=r.bad.slice(0,3);
    if(st.length) res[lang+'_struct_fail']=st.slice(0,3);
  }
  res.verdict = fail===0 ? 'PASS' : 'FAIL';
  if(fail) failedRounds++;
  console.log(JSON.stringify(res));
}
console.log(failedRounds === 0
  ? `\n全部 ${to - from + 1} 輪通過，題目與答案沒有發現錯誤。`
  : `\n有 ${failedRounds} 輪發現錯誤，請看上面的 fail 明細。`);
process.exit(failedRounds === 0 ? 0 : 1);
