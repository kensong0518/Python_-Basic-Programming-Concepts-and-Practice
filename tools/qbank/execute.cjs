/**
 * 實跑驗證：把題目的程式碼真的編譯執行，再比對標答。
 *
 * 題幹問法決定怎麼探測：
 *   「某敘述共執行幾次」→ 在那一行後面插計數器
 *   「某變數/運算式的值」→ 在結尾印出來（程式本身已有輸出就不重複印）
 *   「函式回傳什麼」    → 依題幹點名的呼叫實際叫一次
 *   「?? 填空 / 應改為」→ 四個選項各代入跑一次，看哪個產生題幹要求的結果
 *
 * 用法：node tools/qbank/execute.mjs [--ids 12,34]
 * 回傳碼 0 = 沒有不符；1 = 有不符。
 *
 * 需要 g++。沒有 g++ 時直接跳過，不當成失敗。
 */
const fs=require('fs'), path=require('path'), {execFileSync}=require('child_process');
const ROOT = path.join(__dirname, '..', '..');
const Q = JSON.parse(fs.readFileSync(path.join(ROOT, 'server', 'src', 'qbank2100.json'), 'utf8'));
// 預設驗全部；--ids 12,34 只驗指定題號
const argIds = process.argv.indexOf('--ids');
const TODO = argIds > 0
  ? new Set(process.argv[argIds + 1].split(','))
  : new Set(Q.map(q => String(q.id)));
const TMP=path.join(require('os').tmpdir(),'qbank-exec'); fs.rmSync(TMP,{recursive:true,force:true}); fs.mkdirSync(TMP,{recursive:true});
const clean=t=>String(t??'').replace(/<[^>]+>/g,'').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&amp;/g,'&').replace(/&quot;/g,'"');
const norm=t=>clean(t).trim().replace(/\s+/g,' ').replace(/[“”"']/g,'').replace(/，/g,',');
const HDR='#include <cstdio>\n#include <cstring>\n#include <cstdlib>\n#include <cmath>\n#include <iostream>\nusing std::cout; using std::endl; using std::cin;\n';

// 題幹中「x = 91 時」這類設定值
function stemVals(text){ const t=clean(text).split('```')[0]; const o={};
  for(const m of t.matchAll(/\b([A-Za-z_]\w*)\s*(?:=|＝|為|是)\s*(-?\d+)\b/g)) o[m[1]]=m[2];
  const sc=t.match(/score\s*=\s*(-?\d+)/); if(sc) o.__score=sc[1];
  return o; }

// 把片段包成可編譯程式：頂層函式留外面，其餘塞進 main
function wrap(src, decl, tail){
  if(/\bint\s+main\s*\(/.test(src)) return HDR+src;
  if(/\bvoid\s+main\s*\(/.test(src)) return HDR+src.replace(/\bvoid\s+main\s*\(/,'int main(');
  const lines=src.split('\n'), top=[], body=[]; let depth=0, inFn=false;
  for(const ln of lines){
    const st = depth===0
               && /^\s*(?:static\s+)?(?:int|void|double|char|long|float|bool)\s+[A-Za-z_]\w*\s*\([^;)]*\)\s*\{/.test(ln)
               && !/^\s*(if|for|while|switch|return|printf|cout|else|print)\b/.test(ln);
    if(st) inFn=true;
    (inFn?top:body).push(ln);
    depth += (ln.match(/\{/g)||[]).length - (ln.match(/\}/g)||[]).length;
    if(inFn && depth<=0) inFn=false;
  }
  return HDR+top.join('\n')+'\nint main(){\n'+(decl||'')+body.join('\n')+'\n'+(tail||'')+'\nreturn 0;}\n';
}
let seq=0;
function compileRun(src, decl, tail){
  let d=decl||'', lastErr='';
  for(let a=0;a<7;a++){
    const base=`${TMP}/p${seq++}`;
    fs.writeFileSync(base+'.cpp', wrap(src,d,tail));
    try{
      execFileSync('g++',['-std=c++17','-w','-o',base,base+'.cpp'],{stdio:'pipe',timeout:20000});
      try{ return {out:execFileSync(base,{encoding:'utf8',timeout:5000,input:''})}; }
      catch(e){ return {err:'執行失敗'}; }
    }catch(e){
      const er=String(e.stderr||''); lastErr=(er.split('\n').find(l=>/error:/.test(l))||'CE').slice(0,90);
      const miss=[...new Set([...er.matchAll(/'(\w+)' was not declared/g)].map(m=>m[1]))];
      if(!miss.length) return {err:lastErr};
      d += miss.map(n=>`int ${n}=0;`).join('')+'\n';
    }
  }
  return {err:lastErr};
}

function countTok(o){ const m=o.match(/Hi/g); if(m) return m.length; return (o.match(/\S+/g)||[]).length; }
const R={ok:[],bad:[],nomatch:[],cant:[]};
for(const q of Q){
  if(!TODO.has(String(q.id)) || !q.code) continue;
  const stem=clean(q.q), code=q.code, opts=q.opts.map(o=>norm(o));
  const vals=stemVals(q.q);
  const declared=new Set();
  for(const dm of code.matchAll(/\b(?:int|double|char|float|long|bool)\s+([^;]+);/g))
    for(const nm of dm[1].matchAll(/([A-Za-z_]\w*)\s*(?:\[[^\]]*\])?\s*(?:=[^,]*)?(?:,|$)/g)) declared.add(nm[1]);
  for(const fm of code.matchAll(/\b(?:int|double|char|float|long|bool|void)\s+(\w+)\s*\(/g)) declared.add(fm[1]);
  const baseDecl=Object.entries(vals).filter(([k])=>!k.startsWith('__')&&!declared.has(k)&&new RegExp(`\\b${k}\\b`).test(code))
                                     .map(([k,v])=>`int ${k}=${v};`).join('');
  let mode=null, body=code, decl=baseDecl, tail='', cmp='text';

  // F) 選項代入法：把每個選項代進去實跑，看哪個產生題幹要求的結果
  //    適用「?? 填空」與「最直觀修正」兩類；判準一律取自題幹本身。
  const blank=/\?\?|＿＿|___/.test(code);
  const fixq =/最直觀修正|應改為|應改成|怎麼改|如何修正/.test(stem);
  if(blank || fixq){
    const tgtN = (stem.match(/恰好\s*(\d+)\s*次/)||stem.match(/執行\s*(\d+)\s*次/)||stem.match(/印出\s*(\d+)\s*(?:個|次)/)||[])[1];
    const tgtP = (stem.match(/形成\s*([01\/]{4,})\s*圖案/)||stem.match(/圖案\s*([01\/]{4,})/)||[])[1];
    if(!tgtN && !tgtP){ R.cant.push({id:q.id,why:'選項代入：題幹沒給可比對的判準',stem:stem.slice(0,50)}); continue; }
    const results=q.opts.map(o=>{
      const rep=clean(o).replace(/^改為\s*/,'').trim();
      let cand;
      if(blank) cand=code.replace(/\?\?|＿＿|___/, rep);
      else {  // 「改為 i<20, i++」→ 換掉 for 的條件與遞增
        const parts=rep.split(/\s*,\s*/);
        cand=code.replace(/for\s*\(([^;]*);([^;]*);([^)]*)\)/, (mm,a,b,c)=>{
          let A=a,B=b,C=c;
          parts.forEach(pp=>{ if(/^[a-z]\w*\s*=\s*\d+$/.test(pp)) A=' '+pp;
                              else if(/[<>]=?/.test(pp)) B=' '+pp;
                              else C=' '+pp; });
          return `for (${A};${B};${C})`; });
      }
      let src=cand.replace(/\bprint\s*\(\s*("(?:[^"\\]|\\.)*")\s*\)/g,'printf("%s",$1)').replace(/\bprint\s*\(/g,'printf("%d",');
      let d=decl, t='';
      if(tgtN && !/printf|cout/.test(src)===false){ /* 用輸出次數比 */ }
      const needN=/\bn\b/.test(cand)&&!declared.has('n');
      const r=compileRun(src, (needN?'int n=4;':'')+d, t);
      if(r.out===undefined) return null;
      return r.out;
    });
    let want=-1;
    if(tgtN) want=results.findIndex(o=>o!==null && (o.match(/\S/g)? (o.match(/Hi|\S+/g)||[]).length:0)>0 && countTok(o)===Number(tgtN));
    if(tgtP) want=results.findIndex(o=>o!==null && o.replace(/\s+/g,'')===tgtP.replace(/\//g,''));
    if(want<0){ R.cant.push({id:q.id,why:'選項代入：沒有選項能產生題幹要求的結果',stem:stem.slice(0,50)}); continue; }
    if(want===q.a) R.ok.push(q.id);
    else R.bad.push({id:q.id,mode:'選項代入',actual:'選項'+want,should:want,shouldTxt:q.opts[want],a:q.a,aTxt:q.opts[q.a],stem:stem.slice(0,52),code});
    continue;
  }
  // A) 某敘述共執行幾次
  let m=stem.match(/([A-Za-z_]\w*\s*=\s*[^？?，,]+?)\s*共執行幾次/);
  if(m){
    const re=new RegExp('(^\\s*'+m[1].trim().replace(/[.*+?^${}()|[\]\\]/g,'\\$&').replace(/\s+/g,'\\s*')+'\\s*;)','m');
    if(re.test(code)){ body=code.replace(re,'$1 __c++;'); decl='int __c=0;'+decl; tail='printf("%d",__c);'; mode='計次'; cmp='num'; }
  }
  // A2) 迴圈/整體執行幾次
  if(!mode && /(?:迴圈|廻圈|loop).{0,6}執行幾次|共執行幾次|執行幾次/.test(stem) && /for|while/.test(code)){
    const re=/(for\s*\([^)]*\)\s*\{|while\s*\([^)]*\)\s*\{)/;
    if(re.test(code)){ body=code.replace(re,'$1 __c++;'); decl='int __c=0;'+decl; tail='printf("%d",__c);'; mode='迴圈計次'; cmp='num'; }
  }
  // B) 函式回傳值（片段只有 if/return，需包成函式）
  if(!mode && /回傳(?:什麼|值|多少)/.test(stem)){
    const fn=code.match(/^\s*(?:int|char|double|long)\s+(\w+)\s*\(/m);
    const calls=[...stem.matchAll(/\b([A-Z]\w*)\s*\(\s*(-?\d+)\s*\)/g)];
    if(fn && calls.length){
      tail = calls.map(c=>`cout<<${c[1]}(${c[2]})<<" ";`).join('');
      mode='呼叫函式'; cmp='seq';
    } else if(!fn && /return/.test(code)){
      const p=(code.match(/\b([a-z])\s*>=?|\b([a-z])\s*<=?/)||[])[1]||'s';
      const v=vals.__score ?? Object.values(vals)[0];
      if(v!==undefined){
        body=`char __f(int ${p}){\n${code}\n return '?';}`; decl=''; tail=`printf("%c",__f(${v}));`;
        mode='包成函式'; cmp='text';
      }
    }
  }
  // B2) 題幹點名呼叫某函式（F(22)、f(1000)、boo('a')）
  if(!mode){
    const defs=[...code.matchAll(/\b(?:int|void|double|char|long)\s+(\w+)\s*\(/g)].map(m=>m[1]);
    const call=[...stem.matchAll(/\b(\w+)\s*\(\s*('?[\w-]+'?)\s*\)/g)].filter(c=>defs.includes(c[1]));
    if(call.length){
      const isVoid=new RegExp(`\\bvoid\\s+${call[0][1]}\\s*\\(`).test(code);
      tail=call.map(c=>isVoid?`${c[1]}(${c[2]});`:`cout<<${c[1]}(${c[2]})<<" ";`).join('');
      if(/共執行幾次|總共執行/.test(stem)){
        const st=stem.match(/`([^`]+)`\s*總?共?執行/);
        if(st){ const re=new RegExp('(^\\s*'+st[1].trim().replace(/[.*+?^${}()|[\]\\]/g,'\\$&').replace(/\s+/g,'\\s*')+'\\s*;)','m');
                if(re.test(code)){ body=code.replace(re,'$1 __c++;'); decl='int __c=0;'+decl; tail+='printf("%d",__c);'; mode='呼叫+計次'; cmp='num'; } }
      }
      if(!mode){ mode='呼叫函式'; cmp=/共印(?:出)?幾(?:個|顆|次)/.test(stem)?'count':(call.length>1?'seq':'text'); }
    }
  }
  // C) 某運算式的值（變數、a[i]、x[i][j]、x-1 都算）
  if(!mode){
    const EXPR = '([A-Za-z_]\\w*(?:\\s*\\[[^\\]]+\\])*(?:\\s*[-+]\\s*\\d+)?)';
    const pats = [
      new RegExp(EXPR+'\\s*(?:的)?最終(?:值|為)'),
      new RegExp('(?:執行後|結束時|執行完|之後|後)\\s*(?:陣列\\s*)?'+EXPR+'\\s*(?:的值|的內容|值|為|各為)'),
      new RegExp('求(?:以下)?\\s*'+EXPR+'\\s*的(?:最終)?值'),
      new RegExp('^以下程式\\s*'+EXPR+'\\s*最終值'),
    ];
    for(const re of pats){
      const v=stem.match(re); if(!v) continue;
      const e=v[1].replace(/\s+/g,'');
      const root=(e.match(/^[A-Za-z_]\w*/)||[])[0];
      if(!root || !new RegExp(`\\b${root}\\b`).test(code)) continue;
      // 「陣列 a 的內容」→ 印整個陣列
      if(/陣列/.test(stem) && !/\[/.test(e)){
        let dim=(code.match(new RegExp(`\\b${root}\\s*\\[\\s*(\\d+)\\s*\\]`))||[])[1];
        if(!dim){ const ini=code.match(new RegExp(`\\b${root}\\s*\\[\\s*\\]\\s*=\\s*\\{([^}]*)\\}`));
                  if(ini) dim=String(ini[1].split(',').length); }
        if(dim){ tail=/printf|cout/.test(code)?'':`for(int __i=0;__i<${dim};__i++)printf("%d ",${root}[__i]);`; mode='印陣列'; cmp='arr'; break; }
        continue;
      }
      if(/printf|cout|print\s*\(/.test(code)){ tail=''; mode='原輸出'; cmp='num'; break; }
      // char 陣列/變數要用 %c，否則印成 ASCII 數字對不上選項
      const isChar=new RegExp(`\\bchar\\s+[^;]*\\b${root}\\b`).test(code);
      tail=isChar?`printf("%c",${e});`:`printf("%d",${e});`;
      mode='印運算式'; cmp=isChar?'text':'num'; break;
    }
  }
  // C2) 「i 和 x 各為？」兩個變數都要
  if(!mode){
    const two=stem.match(/([A-Za-z_]\w*)\s*和\s*([A-Za-z_]\w*)\s*各為/)
             ||stem.match(/輸出\s*([A-Za-z_]\w*)\s*[,，]\s*([A-Za-z_]\w*)\s*為/);
    if(two && new RegExp(`\\b${two[1]}\\b`).test(code) && new RegExp(`\\b${two[2]}\\b`).test(code)){
      tail=/printf|cout/.test(code)?'':`printf("%d, %d",${two[1]},${two[2]});`; mode='印兩變數'; cmp='text';
    }
  }
  // D/E) 本來就有輸出
  if(!mode && /printf|cout|print\(/.test(code)){
    body=code.replace(/\bprint\s*\(\s*("(?:[^"\\]|\\.)*")\s*\)/g,'printf("%s",$1)')
             .replace(/\bprint\s*\(/g,'printf("%d",');  // 偽碼 print()
    mode = /共印(?:出)?幾(?:個|顆|次)/.test(stem) ? '數輸出' : '原輸出';
    cmp  = mode==='數輸出' ? 'count' : 'text';
  }
  if(!mode){ R.cant.push({id:q.id,why:'無法判定探測方式',stem:stem.slice(0,50)}); continue; }

  const r=compileRun(body,decl,tail);
  if(r.err){ R.cant.push({id:q.id,why:'編譯/執行失敗: '+r.err,stem:stem.slice(0,50)}); continue; }
  const raw=String(r.out);
  let actual;
  if(cmp==='arr') actual=(raw.match(/-?\d+/g)||[]).join(', ');
  else if(cmp==='count') actual = /顆|星號|\*/.test(stem) ? String((raw.match(/\*/g)||[]).length) : String((raw.match(/\S+/g)||[]).length);
  else if(cmp==='seq') actual = (raw.match(/\S+/g)||[]).join(', ');
  else actual = norm(raw);
  if(!actual && cmp!=='count'){ R.cant.push({id:q.id,why:'無輸出',stem:stem.slice(0,50)}); continue; }

  const A=norm(actual);
  const strip=x=>String(x).replace(/^['"]|['"]$/g,'');
  let idx=opts.findIndex(o=>o===A || strip(o)===strip(A));
  if(idx<0) idx=opts.findIndex(o=>o.replace(/\s*次$|\s*個$/,'')===A);
  if(idx<0){ const c=opts.map((o,i)=>[o,i]).filter(([o])=>o&&(o===A||o.replace(/[^0-9,-]/g,'')===A.replace(/[^0-9,-]/g,''))); if(c.length===1) idx=c[0][1]; }
  if(idx<0){ R.nomatch.push({id:q.id,mode,actual:A,raw:raw.slice(0,30),opts:q.opts,a:q.a,stem:stem.slice(0,52)}); continue; }
  if(idx===q.a) R.ok.push(q.id);
  else R.bad.push({id:q.id,mode,actual:A,should:idx,shouldTxt:q.opts[idx],a:q.a,aTxt:q.opts[q.a],stem:stem.slice(0,52),code});
}
const tot=R.ok.length+R.bad.length+R.nomatch.length+R.cant.length;
console.log(`有程式碼待驗 ${tot} 題｜✅相符 ${R.ok.length}｜❌不符 ${R.bad.length}｜⚠️比不到選項 ${R.nomatch.length}｜🔧跑不了 ${R.cant.length}`);

console.log('\n=== 不符（需人工確認）===');
R.bad.forEach(b=>console.log(`  #${b.id}[${b.mode}] 實跑=${b.actual} → 應選[${b.should}]"${b.shouldTxt}"，標答[${b.a}]"${b.aTxt}"｜${b.stem}`));
const why={}; R.cant.forEach(c=>{const k=c.why.split(':')[0]; why[k]=(why[k]||0)+1;});
console.log('\n跑不了的原因:', JSON.stringify(why));
if(R.bad.length) console.log('\n改題庫前請先自己手算一次：過去每一批疑似錯誤，查完都是這支工具的缺陷。');
process.exit(R.bad.length ? 1 : 0);
