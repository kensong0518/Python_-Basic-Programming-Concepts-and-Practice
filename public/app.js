/* ============ DATA ============ */
const CHS = [
  {id:2, name:'基礎概念', icon:'🔢', desc:'進位、運算子、型別、位元'},
  {id:3, name:'流程控制', icon:'🔁', desc:'迴圈、判斷、跳躍'},
  {id:4, name:'陣列字串', icon:'📦', desc:'一維/二維陣列、字串處理'},
  {id:5, name:'函式範疇', icon:'🧩', desc:'函式、傳值/傳址、範疇'},
  {id:6, name:'指標',     icon:'🎯', desc:'指標、位址、解參考'},
  {id:7, name:'排序與搜尋', icon:'🔍', desc:'排序、搜尋、複雜度、遞迴、DP'},
  {id:8, name:'資料結構', icon:'🧠', desc:'堆疊/佇列/鏈結串列/樹/堆積/圖'}
];

/* ============ DERIVED GENERATORS（衍生題產生器，100+ 種，涵蓋資料結構與演算法）============ */
const rnd = (a,b)=>Math.floor(Math.random()*(b-a+1))+a;
const pick = arr => arr[rnd(0,arr.length-1)];
const shuf = arr => { const r=[...arr]; for(let i=r.length-1;i>0;i--){const j=rnd(0,i);[r[i],r[j]]=[r[j],r[i]];} return r; };
const mk = (correct, wrongs) => {
  const c = String(correct);
  const isInt = /^-?\d+$/.test(c);
  const nonNeg = isInt && Number(c) >= 0;
  const set = new Set([c]);
  const finalWrongs = [];
  const add = w => {
    const s = String(w);
    if(finalWrongs.length >= 3 || set.has(s)) return;
    if(/NaN|undefined|Infinity/.test(s)) return;
    if(isInt && /^-?\d*\.\d+$/.test(s)) return;      // 整數題不放小數誘答
    if(nonNeg && /^-\d+$/.test(s)) return;           // 答案非負時不放負數誘答
    set.add(s); finalWrongs.push(s);
  };
  for(const w of wrongs) add(w);
  if(finalWrongs.length < 3){
    // 誘答不足時，以「答案附近的值」補足（一定與正解不同，不會造成第二個正確選項）
    if(!isInt) throw new Error('mk: 非整數答案的誘答選項不足');
    const n = Number(c);
    for(const d of [1,-1,2,-2,3,-3,4,5,10,n,2*n+1]) add(n + d);
  }
  if(finalWrongs.length < 3) throw new Error('mk: 誘答選項不足');
  const all = shuf([c, ...finalWrongs]);
  return { opts: all, a: all.indexOf(c) };
};

/* ── 衍生題小工具：樹、堆積、模擬器 ──────────────────────────────
   這些題目原本把題目與答案都寫死，學生多考幾次就會重複看到同一題。
   改成由隨機資料產生、答案一律用下面的函式算出來，所以答案不可能
   跟題目對不上（不是人工維護的對照表）。 */

// 把標籤串隨機切成一棵二元樹；因為是對「串的順序」切，中序走訪就等於原本的標籤順序
const treeFrom = labels => {
  const build = ls => {
    if(!ls.length) return null;
    const i = rnd(0, ls.length - 1);
    return { v: ls[i], l: build(ls.slice(0, i)), r: build(ls.slice(i + 1)) };
  };
  return build(labels);
};
const seqWrongs = (correct, cands) => {
  const out = [], seen = new Set([correct]);
  for(const c of cands) if(c && !seen.has(c)){ seen.add(c); out.push(c); }
  const parts = String(correct).split(/,\s*|\s+/);
  for(let i = 0; i + 1 < parts.length && out.length < 3; i++){
    const q = [...parts]; [q[i], q[i+1]] = [q[i+1], q[i]];
    const joined = /,/.test(correct) ? q.join(', ') : q.join(' ');
    const wrapped = /^\[/.test(correct) && !/^\[/.test(joined) ? '[' + joined + ']' : joined;
    if(!seen.has(wrapped)){ seen.add(wrapped); out.push(wrapped); }
  }
  return out;
};
const preOf  = n => n ? [n.v, ...preOf(n.l),  ...preOf(n.r)]  : [];
const inOf   = n => n ? [...inOf(n.l),   n.v, ...inOf(n.r)]   : [];
const postOf = n => n ? [...postOf(n.l), ...postOf(n.r), n.v] : [];

// 二元搜尋樹：依插入順序建樹，回傳高度（根為 0）
const bstHeight = vals => {
  let root = null;
  const ins = (node, v, d) => {
    if(!node) return { v, l:null, r:null, d };
    if(v < node.v) node.l = ins(node.l, v, d + 1);
    else           node.r = ins(node.r, v, d + 1);
    return node;
  };
  for(const v of vals) root = ins(root, v, 0);
  const h = n => n ? 1 + Math.max(h(n.l), h(n.r)) : 0;
  return Math.max(0, h(root) - 1);
};

// Max-Heap：上浮插入、下移刪除
const siftDown = (h, i) => {
  for(;;){
    let m = i; const l = 2*i + 1, r = 2*i + 2;
    if(l < h.length && h[l] > h[m]) m = l;
    if(r < h.length && h[r] > h[m]) m = r;
    if(m === i) return;
    [h[i], h[m]] = [h[m], h[i]]; i = m;
  }
};
const heapInsertAll = vals => {
  const h = [];
  for(const v of vals){
    h.push(v);
    let i = h.length - 1;
    while(i > 0){ const pr = (i - 1) >> 1; if(h[pr] >= h[i]) break; [h[pr], h[i]] = [h[i], h[pr]]; i = pr; }
  }
  return h;
};
const heapDeleteMax = heap => {
  const h = [...heap], last = h.pop();
  if(h.length){ h[0] = last; siftDown(h, 0); }
  return h;
};

const GEN = [
  /* === Ch2 基礎概念 === */
  ()=>{ // 二進位轉十進位
    const n = rnd(5,255), bin = n.toString(2);
    const o = mk(n, [n+1,n-1,parseInt(bin,10)%256,n^1]);
    return {ch:2, q:`下列二進位數 <code>${bin}₂</code> 的十進位值為何？`, code:null, opts:o.opts, a:o.a,
      exp:`將每個位元乘以對應的 2 次方：${bin.split('').reverse().map((b,i)=>b==='1'?`2^${i}`:null).filter(Boolean).reverse().join(' + ')} = ${n}`};
  },
  ()=>{ // 十六進位轉十進位
    const n = rnd(20,255), hex = n.toString(16).toUpperCase();
    const o = mk(n, [n+1,n-1,n+16,n-8].filter(v=>v>0&&v!==n));
    return {ch:2, q:`下列十六進位數 <code>${hex}₁₆</code> 的十進位值為何？`, code:null, opts:o.opts, a:o.a,
      exp:`${hex}₁₆ = ${hex.split('').map((c,i)=>`${parseInt(c,16)}×16^${hex.length-1-i}`).join(' + ')} = ${n}`};
  },
  ()=>{ // 邏輯運算（三變數）
    const a=rnd(0,1), b=rnd(0,1), c=rnd(0,1);
    const tf = v => v ? '真' : '假';
    const exprs = [
      {e:`(a && b) || c`, v:(a&&b)||c, t:`a&&b 為 ${a&&b?1:0}，再與 c=${c} 做 OR`, tp:`a and b 為${tf(a&&b)}，再與 c=${c} 做 or`},
      {e:`a || (b && c)`, v:a||(b&&c), t:`b&&c 為 ${b&&c?1:0}，再與 a=${a} 做 OR`, tp:`b and c 為${tf(b&&c)}，再與 a=${a} 做 or`},
      {e:`(a || b) && !c`, v:(a||b)&&!c, t:`a||b 為 ${a||b?1:0}，!c 為 ${c?0:1}，再做 AND`, tp:`a or b 為${tf(a||b)}，not c 為${tf(!c)}，再做 and`}
    ];
    const E = pick(exprs);
    const code = `int a = ${a}, b = ${b}, c = ${c};\nif(${E.e}) printf("T");\nelse printf("F");`;
    return {ch:2, q:'下列 C 程式輸出為何？', code, opts:['T','F','TF','錯誤'], a:E.v?0:1,
      exp:`${E.t}，最終結果為 ${E.v?'真':'假'}，輸出 ${E.v?'T':'F'}`,
      pyv:{ exp:`在條件判斷中，0 視為假、非 0 的數視為真。\n${E.tp}，最終結果為${tf(E.v)}，輸出 ${E.v?'T':'F'}` }};
  },
  ()=>{ // 運算子優先順序
    const a=rnd(2,9), b=rnd(2,9), c=rnd(2,9);
    const ans = a + b * c;
    const o = mk(ans, [(a+b)*c, a*b+c, a+b+c]);
    return {ch:2, q:'下列 C 程式輸出為何？',
      code:`int a = ${a}, b = ${b}, c = ${c};\nint x = a + b * c;\nprintf("%d", x);`,
      opts:o.opts, a:o.a,
      exp:`乘法優先於加法：b*c = ${b*c}，a + ${b*c} = ${ans}`};
  },
  ()=>{ // 位元 AND
    const a=rnd(5,30), b=rnd(5,30), ans=a&b;
    const o = mk(ans, [a|b, a^b, a+b]);
    return {ch:2, q:'下列 C 程式輸出為何？',
      code:`int a = ${a}, b = ${b};\nprintf("%d", a & b);`,
      opts:o.opts, a:o.a,
      exp:`${a}₂=${a.toString(2)}, ${b}₂=${b.toString(2)}，逐位 AND = ${ans.toString(2)}₂ = ${ans}`};
  },
  ()=>{ // 位元 OR
    const a=rnd(5,30), b=rnd(5,30), ans=a|b;
    const o = mk(ans, [a&b, a^b, a-b]);
    return {ch:2, q:'下列 C 程式輸出為何？',
      code:`int a = ${a}, b = ${b};\nprintf("%d", a | b);`,
      opts:o.opts, a:o.a,
      exp:`${a}₂=${a.toString(2)}, ${b}₂=${b.toString(2)}，逐位 OR = ${ans.toString(2)}₂ = ${ans}`};
  },
  ()=>{ // 位元 XOR
    const a=rnd(5,30), b=rnd(5,30), ans=a^b;
    const o = mk(ans, [a&b, a|b, a%b]);
    return {ch:2, q:'下列 C 程式輸出為何？',
      code:`int a = ${a}, b = ${b};\nprintf("%d", a ^ b);`,
      opts:o.opts, a:o.a,
      exp:`${a}₂=${a.toString(2)}, ${b}₂=${b.toString(2)}，逐位 XOR (相同為0、相異為1) = ${ans.toString(2)}₂ = ${ans}`};
  },
  ()=>{ // 強制轉型
    const d = (rnd(20,99)/10).toFixed(1);
    const ans = Math.trunc(parseFloat(d));
    const o = mk(ans, [Math.round(parseFloat(d)), Math.ceil(parseFloat(d)), ans+1, ans-1, Math.round(parseFloat(d)*10)]);
    return {ch:2, q:'下列 C 程式輸出為何？',
      code:`double d = ${d};\nint i = (int)d;\nprintf("%d", i);`,
      opts:o.opts, a:o.a,
      exp:`(int) 強制轉型會「截斷」小數部分（非四捨五入），${d} 截斷後為 ${ans}`,
      pyv:{ exp:`int() 會「截斷」小數部分（不是四捨五入），int(${d}) = ${ans}。要四捨五入請用 round()。` }};
  },
  ()=>{ // 複合指定運算子
    const x0=rnd(3,15), a1=rnd(2,8), a2=rnd(2,5);
    const ans = (x0+a1)*a2;
    const o = mk(ans, [x0+a1*a2, x0*a2+a1, x0+a1+a2]);
    return {ch:2, q:'下列 C 程式片段執行後 x 的值為何？',
      code:`int x = ${x0};\nx += ${a1};\nx *= ${a2};\nprintf("%d", x);`,
      opts:o.opts, a:o.a,
      exp:`x = ${x0} + ${a1} = ${x0+a1}，再 x = ${x0+a1} × ${a2} = ${ans}`};
  },
  ()=>{ // / 與 %
    const a=rnd(30,99), b=rnd(3,9);
    const q=Math.floor(a/b), r=a%b;
    const correct=`${q} ${r}`;
    // 商與餘數相同時「對調」會等於正解，所以用去重後的候選清單取 3 個誘答
    const cands = [`${r} ${q}`, `${q+1} ${r}`, `${q} ${r+1}`, `${q-1} ${r}`, `${q+1} ${r+1}`];
    const wrongs = [...new Set(cands)].filter(w => w !== correct).slice(0, 3);
    const all = shuf([correct, ...wrongs]);
    return {ch:2, q:'下列 C 程式輸出為何？',
      code:`int a = ${a}, b = ${b};\nprintf("%d %d", a/b, a%b);`,
      opts: all, a: all.indexOf(correct),
      exp:`整數除法 ${a}/${b} = ${q}（取商），${a}%${b} = ${r}（取餘）`,
      pyv:{ exp:`// 是整數除法（取商）：${a} // ${b} = ${q}；% 是取餘數：${a} % ${b} = ${r}。\n注意 Python 的單一斜線 / 是浮點除法，${a} / ${b} 會得到小數。` }};
  },

  /* === Ch3 流程控制 === */
  ()=>{ // 等差和
    const n = rnd(5,20);
    const ans = n*(n+1)/2;
    const o = mk(ans, [n*(n-1)/2, n*n, n*(n+1)]);
    return {ch:3, q:'下列 C 程式輸出為何？',
      code:`int s = 0;\nfor(int i = 1; i <= ${n}; i++) s += i;\nprintf("%d", s);`,
      opts:o.opts, a:o.a,
      exp:`1+2+...+${n} = n(n+1)/2 = ${n}×${n+1}/2 = ${ans}`};
  },
  ()=>{ // 平方和
    const n = rnd(3,8);
    let ans=0; for(let i=1;i<=n;i++) ans += i*i;
    const o = mk(ans, [n*(n+1)/2, n*n, ans+n]);
    return {ch:3, q:'下列 C 程式輸出為何？',
      code:`int s = 0;\nfor(int i = 1; i <= ${n}; i++) s += i * i;\nprintf("%d", s);`,
      opts:o.opts, a:o.a,
      exp:`1²+2²+...+${n}² = ${Array.from({length:n},(_,i)=>(i+1)*(i+1)).join('+')} = ${ans}`};
  },
  ()=>{ // 巢狀方陣
    const a=rnd(3,8), b=rnd(3,8);
    const ans=a*b;
    const o = mk(ans, [a+b, a*a, b*b]);
    return {ch:3, q:'下列 C 程式片段執行後 cnt 的值為何？',
      code:`int cnt = 0;\nfor(int i = 0; i < ${a}; i++)\n  for(int j = 0; j < ${b}; j++)\n    cnt++;`,
      opts:o.opts, a:o.a,
      exp:`外迴圈跑 ${a} 次，內迴圈每次跑 ${b} 次，共 ${a}×${b} = ${ans} 次`};
  },
  ()=>{ // 巢狀三角形
    const n = rnd(4,8);
    const ans = n*(n+1)/2;
    const o = mk(ans, [n*n, n*(n-1)/2, n+n]);
    return {ch:3, pyv:{ q:'下列 Python 程式最內層的 <code>x += 1</code> 共執行幾次？' }, q:'下列 C 程式最內層 x++ 執行幾次？',
      code:`int x = 0;\nfor(int i = 1; i <= ${n}; i++)\n  for(int j = 1; j <= i; j++)\n    x++;`,
      opts:o.opts, a:o.a,
      exp:`內層 j 從 1 到 i，當 i=1..${n} 時內層分別執行 1,2,...,${n} 次，總和 = 1+2+...+${n} = ${ans}`};
  },
  ()=>{ // Collatz
    const starts = [{n:6,steps:8},{n:7,steps:16},{n:10,steps:6},{n:12,steps:9},{n:20,steps:7}];
    const c = pick(starts);
    const o = mk(c.steps, [c.steps-1, c.steps+1, c.steps+2]);
    return {ch:3, q:'下列 C 程式片段執行後 c 的值為何？',
      code:`int n = ${c.n}, c = 0;\nwhile(n > 1){\n  if(n % 2 == 0) n /= 2;\n  else n = 3 * n + 1;\n  c++;\n}\nprintf("%d", c);`,
      opts:o.opts, a:o.a,
      exp:`Collatz 序列：從 ${c.n} 開始，偶數則除 2，奇數則 3n+1，直到變 1，共 ${c.steps} 步`};
  },
  ()=>{ // 數位個數
    const n = rnd(1000,99999);
    const ans = String(n).length;
    const o = mk(ans, [ans-1, ans+1, ans*2]);
    return {ch:3, q:'下列 C 程式片段執行後 d 的值為何？',
      code:`int n = ${n}, d = 0;\nwhile(n > 0){\n  d++;\n  n /= 10;\n}\nprintf("%d", d);`,
      opts:o.opts, a:o.a,
      exp:`迴圈每次將 n 整除 10（去掉個位），直到 n=0。${n} 有 ${ans} 個位數，故迴圈跑 ${ans} 次`};
  },
  ()=>{ // 倍增到上限
    const base=rnd(2,5), limit=rnd(50,500);
    let n=1, c=0; while(n<limit){ n*=base; c++; }
    const o = mk(c, [c-1, c+1, c*2]);
    return {ch:3, q:'下列 C 程式片段執行後 c 的值為何？',
      code:`int n = 1, c = 0;\nwhile(n < ${limit}){\n  n *= ${base};\n  c++;\n}\nprintf("%d", c);`,
      opts:o.opts, a:o.a,
      exp:`n 從 1 開始每次乘 ${base}：${(()=>{let x=1,s=[1];while(x<limit){x*=base;s.push(x);}return s.join(' → ');})()}，共乘 ${c} 次`};
  },
  ()=>{ // 多重 if-else
    const x = rnd(0,30);
    let out = x>20?'A':(x>10?'B':(x>5?'C':'D'));
    return {ch:3, q:'下列 C 程式輸出為何？',
      code:`int x = ${x};\nif(x > 20) printf("A");\nelse if(x > 10) printf("B");\nelse if(x > 5) printf("C");\nelse printf("D");`,
      opts:['A','B','C','D'], a:['A','B','C','D'].indexOf(out),
      exp:`x = ${x}，由上而下檢查：${x>20?'符合 x>20':(x>10?'不符 x>20，符合 x>10':(x>5?'不符前兩條件，符合 x>5':'前面都不符，進入 else'))}，輸出 ${out}`};
  },
  ()=>{ // switch 漏 break
    const x = pick([1,2,3]);
    const outs = {1:'ABC', 2:'BC', 3:'C'};
    const correct = outs[x];
    const wrongs = ['A','B','AB','BC','ABC','C','AC','BCD','ABCD'].filter(o=>o!==correct);
    const opts = shuf([correct, ...shuf(wrongs).slice(0,3)]);
    return {ch:3, cppOnly:true, q:'下列 C 程式輸出為何？',
      code:`int x = ${x};\nswitch(x){\n  case 1: printf("A");\n  case 2: printf("B");\n  case 3: printf("C"); break;\n  default: printf("D");\n}`,
      opts, a: opts.indexOf(correct),
      exp:`x=${x}，從 case ${x} 開始執行，因為沒有 break 會「貫穿 (fall-through)」往下執行，直到遇到 case 3 的 break，故輸出 ${correct}`};
  },
  ()=>{ // break/continue
    const a=rnd(2,4), b=rnd(6,9);
    let s=0; for(let i=1;i<=10;i++){ if(i===a) continue; if(i===b) break; s+=i; }
    const o = mk(s, [s+a, s+b, 55]);
    return {ch:3, q:'下列 C 程式片段執行後 s 的值為何？',
      code:`int s = 0;\nfor(int i = 1; i <= 10; i++){\n  if(i == ${a}) continue;\n  if(i == ${b}) break;\n  s += i;\n}\nprintf("%d", s);`,
      opts:o.opts, a:o.a,
      exp:`continue 跳過 i=${a}（不累加），break 在 i=${b} 中止迴圈（也不累加）。實際累加：${Array.from({length:b-1},(_,i)=>i+1).filter(x=>x!==a).join('+')} = ${s}`};
  },
  ()=>{ // do-while
    const init=rnd(5,15), lim=rnd(1,3);
    const o = mk(1, [0,2,'無窮']);
    return {ch:3, q:'下列 do-while 迴圈共執行幾次？',
      code:`int i = ${init};\ndo{\n  i++;\n} while(i < ${lim});`,
      opts:o.opts, a:o.a,
      exp:`do-while 至少執行一次（先做後判斷），${init+1} < ${lim} 為假，迴圈結束，共執行 1 次`,
      pyv:{ q:'下列 <code>while True</code> 迴圈的本體共執行幾次？',
            exp:`這種寫法是「先執行本體、最後才檢查條件」，所以本體至少執行一次。\n第 1 次：i 變成 ${init+1}，${init+1} < ${lim} 為假 → not (…) 為真 → break。\n共執行 1 次。` }};
  },

  /* === Ch4 陣列字串 === */
  ()=>{ // 二維陣列位址
    const base=1000+rnd(0,9)*100, rows=rnd(3,5), cols=rnd(3,5), i=rnd(1,rows-1), j=rnd(0,cols-1);
    const ans = base + (i*cols+j)*4;
    const o = mk(ans, [base+(j*rows+i)*4, base+(i*cols+j)*2, base+(i+j)*4]);
    return {ch:4, cppOnly:true, q:`若 <code>int a[${rows}][${cols}]</code>, <code>&a[0][0] = ${base}</code>, <code>sizeof(int) = 4</code>, 則 <code>&a[${i}][${j}]</code> 為何？`,
      code:null, opts:o.opts, a:o.a,
      exp:`位移公式：(${i}×${cols} + ${j}) × 4 = ${i*cols+j}×4 = ${(i*cols+j)*4}，位址 = ${base} + ${(i*cols+j)*4} = ${ans}`};
  },
  ()=>{ // 陣列線性變換 a[i] = a[i]*k + c
    const arr = [rnd(1,5),rnd(1,5),rnd(1,5),rnd(1,5),rnd(1,5)];
    const k = rnd(2,3), c = rnd(1,3);
    const idx = rnd(0,4);
    const ans = arr[idx]*k+c;
    const o = mk(ans, [arr[idx], arr[idx]*k, arr[idx]+c]);
    return {ch:4, q:`下列 C 程式執行後 a[${idx}] 的值為何？`,
      code:`int a[5] = {${arr.join(',')}};\nfor(int i = 0; i < 5; i++) a[i] = a[i] * ${k} + ${c};`,
      opts:o.opts, a:o.a,
      exp:`a[${idx}] 原值 = ${arr[idx]}，經 a[i] = a[i]×${k} + ${c} 變換後 = ${arr[idx]}×${k} + ${c} = ${ans}`};
  },
  ()=>{ // 對角線和
    const m = [[rnd(1,9),rnd(1,9),rnd(1,9)],[rnd(1,9),rnd(1,9),rnd(1,9)],[rnd(1,9),rnd(1,9),rnd(1,9)]];
    const ans = m[0][0]+m[1][1]+m[2][2];
    const o = mk(ans, [m[0][2]+m[1][1]+m[2][0], ans+1, ans-1]);
    return {ch:4, q:'下列 C 程式片段執行後 s 的值為何？',
      code:`int a[3][3] = {{${m[0].join(',')}},{${m[1].join(',')}},{${m[2].join(',')}}};\nint s = 0;\nfor(int i = 0; i < 3; i++) s += a[i][i];`,
      opts:o.opts, a:o.a,
      exp:`主對角線元素 a[0][0]+a[1][1]+a[2][2] = ${m[0][0]}+${m[1][1]}+${m[2][2]} = ${ans}`};
  },
  ()=>{ // 反對角線和
    const m = [[rnd(1,9),rnd(1,9),rnd(1,9)],[rnd(1,9),rnd(1,9),rnd(1,9)],[rnd(1,9),rnd(1,9),rnd(1,9)]];
    const ans = m[0][2]+m[1][1]+m[2][0];
    const o = mk(ans, [m[0][0]+m[1][1]+m[2][2], ans+1, ans-1]);
    return {ch:4, q:'下列 C 程式片段執行後 s 的值為何？',
      code:`int a[3][3] = {{${m[0].join(',')}},{${m[1].join(',')}},{${m[2].join(',')}}};\nint s = 0;\nfor(int i = 0; i < 3; i++) s += a[i][2-i];`,
      opts:o.opts, a:o.a,
      exp:`反對角線元素 a[0][2]+a[1][1]+a[2][0] = ${m[0][2]}+${m[1][1]}+${m[2][0]} = ${ans}`};
  },
  ()=>{ // 字串長度
    const ss = ['Hello','Code','Computer','Taiwan','Programming','Algorithm'];
    const s = pick(ss);
    const o = mk(s.length, [s.length-1, s.length+1, s.length+2]);
    return {ch:4, q:'下列 C 程式輸出為何？',
      code:`char s[] = "${s}";\nprintf("%d", strlen(s));`,
      opts:o.opts, a:o.a,
      exp:`strlen 計算字串長度（不含結尾 '\\0'），"${s}" 共 ${s.length} 個字元`,
      pyv:{ exp:`len() 回傳字串的字元個數，"${s}" 共 ${s.length} 個字元。` }};
  },
  ()=>{ // sizeof 字串
    const ss = ['Hi','ABC','Code','Hello'];
    const s = pick(ss);
    const o = mk(s.length+1, [s.length, s.length+2, s.length*2]);
    return {ch:4, cppOnly:true, q:'下列 C 程式輸出為何？',
      code:`char s[] = "${s}";\nprintf("%d", (int)sizeof(s));`,
      opts:o.opts, a:o.a,
      exp:`sizeof 計算記憶體大小，字串需多 1 byte 存結尾 '\\0'，"${s}" 共 ${s.length+1} byte`};
  },

  /* === Ch5 函式範疇 === */
  ()=>{ // 階乘
    const n = rnd(3,7);
    let ans=1; for(let i=1;i<=n;i++) ans*=i;
    const o = mk(ans, [ans/n, n*(n+1)/2, ans*n]);
    return {ch:5, q:`下列遞迴函式 f(${n}) 的回傳值為何？`,
      code:`int f(int n){\n  if(n <= 1) return 1;\n  return n * f(n - 1);\n}`,
      opts:o.opts, a:o.a,
      exp:`此為階乘 n! 函式。${n}! = ${Array.from({length:n},(_,i)=>i+1).reverse().join('×')} = ${ans}`};
  },
  ()=>{ // 費氏
    const fibs=[0,1,1,2,3,5,8,13,21,34,55,89,144];
    const n = rnd(5,10);
    const o = mk(fibs[n], [fibs[n-1], fibs[n+1], fibs[n]+1]);
    return {ch:5, q:`下列費氏函式 fib(${n}) 的回傳值為何？`,
      code:`int fib(int n){\n  if(n < 2) return n;\n  return fib(n-1) + fib(n-2);\n}`,
      opts:o.opts, a:o.a,
      exp:`費氏數列：0,1,1,2,3,5,8,13,21,34,...，第 ${n} 項為 ${fibs[n]}`};
  },
  ()=>{ // 傳值
    const a = rnd(3,10);
    const o = mk(a, [a*2, a*a, 0]);
    return {ch:5, q:'下列 C 程式輸出為何？',
      code:`void f(int x){\n  x = x * 2;\n}\nint main(){\n  int a = ${a};\n  f(a);\n  printf("%d", a);\n}`,
      opts:o.opts, a:o.a,
      exp:`「傳值呼叫」會複製一份 x 給函式使用，函式內修改 x 不會影響 main 中的 a，故 a 仍為 ${a}`,
      pyv:{ exp:`函式內的 x = x * 2 只是讓區域名稱 x 改指向新的數值；整數是不可變物件，呼叫端的 a 不會被改到，故 a 仍為 ${a}。` }};
  },
  ()=>{ // 傳址
    const a = rnd(3,10);
    const o = mk(a*2, [a, a+2, 0]);
    return {ch:5, cppOnly:true, q:'下列 C 程式輸出為何？',
      code:`void f(int *x){\n  *x = *x * 2;\n}\nint main(){\n  int a = ${a};\n  f(&a);\n  printf("%d", a);\n}`,
      opts:o.opts, a:o.a,
      exp:`「傳址呼叫」傳入 a 的位址，函式透過指標修改 *x 即修改 a，故 a 變為 ${a}×2 = ${a*2}`};
  },
  ()=>{ // static
    const n = rnd(3,5);
    return {ch:5, cppOnly:true, q:`下列 C 程式輸出為何？（連續呼叫 ${n} 次）`,
      code:`int f(){\n  static int c = 0;\n  return ++c;\n}\nint main(){\n  for(int i = 0; i < ${n}; i++)\n    printf("%d", f());\n}`,
      opts:shuf([Array.from({length:n},(_,i)=>i+1).join(''),'0'.repeat(n), '1'.repeat(n), Array.from({length:n},(_,i)=>n-i).join('')]),
      a:-1, // will be set after shuf
      exp:`static 區域變數只初始化一次，跨呼叫保留值。第 1 次呼叫回 1、第 2 次回 2、...第 ${n} 次回 ${n}，輸出 ${Array.from({length:n},(_,i)=>i+1).join('')}`,
      _setAns:(q)=>{ q.a = q.opts.indexOf(Array.from({length:n},(_,i)=>i+1).join('')); return q; }
    };
  },
  ()=>{ // 累加遞迴
    const n = rnd(3,8);
    const ans = n*(n+1)/2;
    const o = mk(ans, [n, n*n, ans+n]);
    return {ch:5, q:`下列函式 g(${n}) 的回傳值為何？`,
      code:`int g(int n){\n  if(n == 0) return 0;\n  return n + g(n - 1);\n}`,
      opts:o.opts, a:o.a,
      exp:`此函式遞迴計算 n+(n-1)+...+1 = n(n+1)/2 = ${n}×${n+1}/2 = ${ans}`};
  },
  ()=>{ // 範疇 (scope)
    return {ch:5, cppOnly:true, q:'下列關於 C 變數範疇 (scope) 的敘述，何者正確？',
      code:null,
      opts:['區域變數預設初值為 0','函式內變數可被其他函式直接存取','全域變數未初始化時預設為 0','所有變數都是全域'],
      a:2,exp:'C 規定：全域變數與 static 區域變數未初始化時自動為 0；自動 (auto) 區域變數則為「未定值」(垃圾值)。函式內的區域變數僅在該函式可見'};
  },

  /* === Ch6 指標 === */
  ()=>{ // 解參考修改
    const a = rnd(5,30); let b = rnd(5,30);
    while(b === a) b = rnd(5,30);
    return {ch:6, cppOnly:true, q:'下列 C 程式輸出為何？',
      code:`int a = ${a};\nint *p = &a;\n*p = ${b};\nprintf("%d", a);`,
      opts:shuf([String(a),String(b),'&a','錯誤']), a:-1,
      exp:`p 指向 a，*p = ${b} 等同 a = ${b}，故輸出 ${b}`,
      _setAns:(q)=>{ q.a = q.opts.indexOf(String(b)); return q; }
    };
  },
  ()=>{ // 指標走訪
    const arr=[rnd(1,9)*10,rnd(1,9)*10,rnd(1,9)*10,rnd(1,9)*10,rnd(1,9)*10];
    const i = rnd(1,4);
    const o = mk(arr[i], [arr[0], arr[i-1], arr[i+1]||arr[0]]);
    return {ch:6, cppOnly:true, q:'下列 C 程式輸出為何？',
      code:`int a[5] = {${arr.join(',')}};\nint *p = a;\nprintf("%d", *(p + ${i}));`,
      opts:o.opts, a:o.a,
      exp:`*(p + ${i}) 等同 a[${i}]，故輸出 a[${i}] = ${arr[i]}`};
  },
  ()=>{ // 雙重指標
    const a = rnd(10,99);
    return {ch:6, cppOnly:true, q:'下列 C 程式輸出為何？',
      code:`int a = ${a};\nint *p = &a;\nint **pp = &p;\nprintf("%d", **pp);`,
      opts:shuf([String(a),'&a','&p','錯誤']), a:-1,
      exp:`pp 為「指向指標的指標」。**pp 解兩次參考：先得 *pp (即 p)，再 *p (即 a)，故輸出 ${a}`,
      _setAns:(q)=>{ q.a = q.opts.indexOf(String(a)); return q; }
    };
  },
  ()=>{ // swap
    return {ch:6, cppOnly:true, q:'若有 swap 函式如下，下列哪個呼叫方式正確？',
      code:`void swap(int *x, int *y){\n  int t = *x;\n  *x = *y;\n  *y = t;\n}`,
      opts:['swap(a, b);','swap(&a, &b);','swap(*a, *b);','swap(&&a, &&b);'],
      a:1,exp:'swap 參數為指標 (int*)，必須傳入變數位址，故使用 &a, &b 取位址。直接傳值無法修改原變數'};
  },
  ()=>{ // 指標交換
    const a=rnd(10,30), b=rnd(31,50);
    const correct = `${b} ${a}`;
    const all = shuf([correct, `${a} ${b}`, `${a} ${a}`, `${b} ${b}`]);
    return {ch:6, cppOnly:true, q:'下列 C 程式輸出為何？',
      code:`int a = ${a}, b = ${b};\nint *p = &a, *q = &b;\nint *t = p; p = q; q = t;\nprintf("%d %d", *p, *q);`,
      opts:all, a:all.indexOf(correct),
      exp:`只交換「指標 p 與 q 指向的位址」，並未交換 a、b 本身。交換後 p 指向 b、q 指向 a，故 *p = ${b}、*q = ${a}`};
  },


  /* === Ch7 遞迴搜尋 === */
  ()=>{ // 二元搜尋次數
    const k = rnd(8,14);
    const n = Math.pow(2,k) - 1;
    const o = mk(k, [k-1, k+1, k*2]);
    return {ch:7, q:`對已排序的 N = ${n} 個元素進行二元搜尋（每次取中間元素與目標比較一次），最壞情況需要比較幾次？`,
      code:null, opts:o.opts, a:o.a,
      exp:`二元搜尋每比較一次，剩餘的搜尋範圍就減半，最壞情況的比較次數為 ⌊log₂N⌋ + 1。\n${n} = 2^${k} − 1，⌊log₂${n}⌋ = ${k-1}，故最壞需比較 ${k-1} + 1 = ${k} 次。\n（範圍大小變化：${n} → ${(n-1)/2} → ${((n-1)/2-1)/2} → … → 1，共 ${k} 層，每層比較 1 次）`};
  },
  ()=>{ // GCD
    const pairs=[[24,36,12],[18,24,6],[48,36,12],[60,48,12],[35,42,7],[100,75,25]];
    const p = pick(pairs);
    const o = mk(p[2], [Math.min(p[0],p[1]), p[2]*2, Math.abs(p[0]-p[1]), p[0]+p[1], 1]);
    return {ch:7, q:`下列輾轉相除法 gcd(${p[0]}, ${p[1]}) 的結果為何？`,
      code:`int gcd(int a, int b){\n  if(b == 0) return a;\n  return gcd(b, a % b);\n}`,
      opts:o.opts, a:o.a,
      exp:`歐幾里得演算法：不斷以「b、a%b」遞迴，當 b=0 時 a 即為 GCD。gcd(${p[0]},${p[1]}) = ${p[2]}`};
  },
  ()=>{ // 河內塔
    const n = rnd(3,6);
    const ans = Math.pow(2,n)-1;
    const o = mk(ans, [n*n, 2*n, ans+1]);
    return {ch:7, q:`河內塔 (Tower of Hanoi) 共 ${n} 個盤子，至少需移動幾步？`,
      code:null, opts:o.opts, a:o.a,
      exp:`河內塔最少步數公式 = 2^n - 1。2^${n} - 1 = ${ans}`};
  },
  ()=>{ // 排序最壞複雜度
    return {ch:7, q:'下列哪個排序演算法的最壞時間複雜度為 O(n log n)？',
      code:null,
      opts:['Bubble Sort','Selection Sort','Merge Sort','Insertion Sort'],
      a:2,exp:'Merge Sort 不論最好/平均/最壞情況皆為 O(n log n)。Bubble/Selection/Insertion 最壞皆為 O(n²)'};
  },
  ()=>{ // DP 線性
    return {ch:7, q:'以動態規劃 (Dynamic Programming) 由下而上計算 fib(n) 的時間複雜度為？',
      code:null,
      opts:['O(2^n)','O(n log n)','O(n)','O(log n)'],
      a:2,exp:'DP 將子問題答案儲存避免重複計算，從 fib(0) 線性算到 fib(n)，故為 O(n)。未記憶化的純遞迴才是 O(2^n)'};
  },
  ()=>{ // 漸進複雜度比較
    return {ch:7, q:'下列何者的成長速度最快 (最不有效率)？',
      code:null,
      opts:['O(log n)','O(n)','O(n log n)','O(n²)'],
      a:3,exp:'成長由慢到快：O(1) < O(log n) < O(n) < O(n log n) < O(n²) < O(2^n) < O(n!)'};
  },
  ()=>{ // 線性搜尋
    return {ch:7, q:'線性搜尋 (Linear Search) 對長度 N 的陣列搜尋一個元素，最壞情況需比較幾次？',
      code:null,
      opts:['log₂N','N','N/2','N²'],
      a:1,exp:'線性搜尋從頭逐一比對，最壞情況（元素不存在或在最末）需比較 N 次'};
  },
  ()=>{ // 河內塔遞迴呼叫
    const n = rnd(3,5);
    const ans = Math.pow(2,n)-1;
    const o = mk(ans, [n, 2*n, n*n]);
    return {ch:7, q:`下列河內塔函式 hanoi(${n}, 'A', 'B', 'C') 共印出幾行 "Move"？`,
      cppOnly:true, code:`void hanoi(int n, char a, char b, char c){\n  if(n == 0) return;\n  hanoi(n - 1, a, c, b);\n  printf("Move %d: %c -> %c\\n", n, a, c);\n  hanoi(n - 1, b, a, c);\n}`,
      opts:o.opts, a:o.a,
      exp:`遞迴關係 T(n) = 2·T(n-1) + 1，T(0)=0，解得 T(n) = 2^n - 1 = 2^${n} - 1 = ${ans}`};
  },

  /* ============ Ch2 基礎概念 — 額外加強（中偏難）============ */
  ()=>{ // 短路求值 + 賦值副作用
    const c0 = rnd(3,6);
    const out = `10 ${c0+1} 1`;
    return {ch:2, q:'下列 C 程式輸出為何？',
      code:`int a = 3, b = 0, c = ${c0};\nint r = (a > 1) && (b = 10) && (c++);\nprintf("%d %d %d", b, c, r);`, cppOnly:true,
      opts:[out, `10 ${c0} 1`, `0 ${c0} 0`, `10 ${c0+1} 0`], a:0,
      exp:`短路求值由左至右：(a>1) 為真 → 評估 (b=10)（賦值表示式值 10，視為真）→ 評估 (c++)（後置遞增回傳原值 ${c0}，非 0 為真）。最終 b=10、c=${c0+1}、整體邏輯運算結果 r=1`};
  },
  ()=>{ // 位元運算 x | (x>>1)
    const arr = [
      [0xA5, 0xAF],   // 1010 0101 | 0101 0010 = 1111 0111? Let me recompute
      [0x3C, 0x3E],
      [0x18, 0x1C],
      [0x66, 0x77]
    ];
    // Recompute correctly: x | (x>>1)
    // 0xA5 = 10100101, >>1 = 01010010, OR = 11110111 = 0xF7 = 247
    // 0x3C = 00111100, >>1 = 00011110, OR = 00111110 = 0x3E = 62
    // 0x18 = 00011000, >>1 = 00001100, OR = 00011100 = 0x1C = 28
    // 0x66 = 01100110, >>1 = 00110011, OR = 01110111 = 0x77 = 119
    const fixed = [
      [0xA5, 0xF7],
      [0x3C, 0x3E],
      [0x18, 0x1C],
      [0x66, 0x77]
    ];
    const p = pick(fixed);
    const o = mk(p[1], [p[0], p[0]>>1, p[0]&(p[0]>>1)]);
    return {ch:2, pyv:{ q:`設 <code>x = 0x${p[0].toString(16).toUpperCase()}</code>，下列運算式 <code>x | (x &gt;&gt; 1)</code> 的值為何（以十進位回答）？` },
      q:`設 <code>unsigned char x = 0x${p[0].toString(16).toUpperCase()}</code>，下列運算式 <code>x | (x &gt;&gt; 1)</code> 的值為何（以十進位回答）？`,
      code:null, opts:o.opts, a:o.a,
      exp:`x = ${p[0].toString(2).padStart(8,'0')}₂；x>>1 = ${(p[0]>>1).toString(2).padStart(8,'0')}₂；OR 後 = ${p[1].toString(2).padStart(8,'0')}₂ = ${p[1]}`};
  },
  ()=>{ // 條件運算子 ?: 嵌套
    const a = rnd(5,9), b = rnd(1,3), c = a + rnd(2,5);
    const ans = c;
    const o = mk(ans, [a, b, a+b]);
    return {ch:2, q:'下列 C 程式片段執行後 r 的值為何？',
      code:`int a = ${a}, b = ${b}, c = ${c};\nint r = a > b ? (b > c ? a : c) : (a > c ? b : c);`,
      opts:o.opts, a:o.a,
      exp:`先看 a>b：${a}>${b} 為真 → 進入「(b>c ? a : c)」→ ${b}>${c} 為假 → 取 c = ${c}`,
      pyv:{ code:`a = ${a}\nb = ${b}\nc = ${c}\nr = (a if b > c else c) if a > b else (b if a > c else c)`,
            exp:`Python 的條件運算式「X if 條件 else Y」：條件成立取 X，否則取 Y。\n最外層的條件是 a > b：${a} > ${b} 為真 → 取左邊的「(a if b > c else c)」。\n其中 b > c：${b} > ${c} 為假 → 取 c = ${c}。` }};
  },

  /* ============ Ch3 流程控制 — 額外加強（中偏難）============ */
  ()=>{ // switch fall-through
    const cases = [
      {x:1, s:6, t:'case 1: s=1 → case 2: s=3 → case 3: s=6 → break'},
      {x:2, s:5, t:'case 2: s=2 → case 3: s=5 → break'},
      {x:3, s:3, t:'case 3: s=3 → break'},
      {x:4, s:9, t:'case 4: s=4 → default: s=9'}
    ];
    const p = pick(cases);
    const o = mk(p.s, [p.s-1, p.s+1, 0]);
    return {ch:3, cppOnly:true, q:'下列 C 程式片段執行後 s 的值為何？',
      code:`int x = ${p.x}, s = 0;\nswitch(x){\n  case 1: s += 1;\n  case 2: s += 2;\n  case 3: s += 3; break;\n  case 4: s += 4;\n  default: s += 5;\n}`,
      opts:o.opts, a:o.a,
      exp:`switch 沒有 break 會 fall-through，繼續執行下一個 case。x=${p.x} 的執行軌跡：${p.t}，最終 s=${p.s}`};
  },
  ()=>{ // 巢狀迴圈 + break 計數
    const n = pick([4,5,6]), t = pick([3,4,5]);
    let c = 0;
    for(let i=0;i<n;i++) for(let j=0;j<n;j++){ if(i+j>=t) break; c++; }
    const o = mk(c, [c+1, c-1, n*n]);
    return {ch:3, q:'下列 C 程式片段執行後 c 的值為何？',
      code:`int c = 0;\nfor(int i = 0; i < ${n}; i++){\n  for(int j = 0; j < ${n}; j++){\n    if(i + j >= ${t}) break;\n    c++;\n  }\n}`,
      opts:o.opts, a:o.a,
      exp:`內層 break 只跳出最內層迴圈。對每個 i，j 在 0..${n}-1 跑直到 i+j>=${t} 為止。逐一累計 c = ${c}`};
  },
  ()=>{ // Collatz / 3n+1
    const data = [[6,8],[5,5],[8,3],[10,6],[12,9],[4,2],[16,4]];
    const p = pick(data);
    const o = mk(p[1], [p[1]-1, p[1]+1, p[1]*2]);
    return {ch:3, pyv:{ q:'下列迴圈的本體共執行幾次（Collatz：偶數除 2、奇數 ×3+1，直到 n=1 為止）？' }, q:`下列 do-while 迴圈共執行幾次（Collatz：偶數除 2、奇數 ×3+1，直到 n=1 為止）？`,
      code:`int n = ${p[0]}, c = 0;\ndo{\n  if(n % 2 == 0) n /= 2;\n  else n = 3 * n + 1;\n  c++;\n} while(n != 1);`,
      opts:o.opts, a:o.a,
      exp:`從 n=${p[0]} 開始按 Collatz 規則迭代到 1，共需 ${p[1]} 次迴圈`};
  },

  /* ============ Ch4 陣列字串 — 額外加強（中偏難）============ */
  ()=>{ // 二維對角線總和
    return {ch:4, q:'下列 C 程式執行後 s 的值為何？',
      code:`int a[3][3] = {{1,2,3},{4,5,6},{7,8,9}};\nint s = 0;\nfor(int i = 0; i < 3; i++)\n  s += a[i][i] + a[i][2 - i];`,
      opts:['30','25','45','24'], a:0,
      exp:`主對角線 a[0][0]+a[1][1]+a[2][2] = 1+5+9 = 15；反對角線 a[0][2]+a[1][1]+a[2][0] = 3+5+7 = 15。注意 a[1][1]=5 被加兩次。總和 30`};
  },
  ()=>{ // 字串反轉
    const strs = ['ABCDE','HELLO','CODES','SWAPS','WORLD'];
    const s = pick(strs);
    const rev = s.split('').reverse().join('');
    const opts = shuf([rev, s, s.slice(1)+s[0], rev.slice(1)+rev[0]]);
    return {ch:4, q:'下列 C 程式輸出為何？',
      code:`char s[] = "${s}";\nint n = strlen(s);\nfor(int i = 0; i < n / 2; i++){\n  char t = s[i]; s[i] = s[n - 1 - i]; s[n - 1 - i] = t;\n}\nprintf("%s", s);`,
      opts, a:opts.indexOf(rev),
      exp:`使用雙指標就地反轉：i 由頭、n-1-i 由尾，互換到中間相遇。"${s}" 反轉為 "${rev}"`,
      pyv:{ code:`s = list("${s}")\nn = len(s)\nfor i in range(n // 2):\n    t = s[i]\n    s[i] = s[n - 1 - i]\n    s[n - 1 - i] = t\nprint("".join(s))`,
            exp:`Python 的字串不可修改，所以先用 list() 轉成字元串列再交換。\n使用雙指標就地反轉：i 由頭、n-1-i 由尾，互換到中間相遇（共交換 n // 2 次）。\n最後用 "".join(s) 接回字串："${s}" 反轉為 "${rev}"` }};
  },
  ()=>{ // 母音計數
    const strs = ['HelloWorld','Programming','Algorithm','Computer','Database'];
    const s = pick(strs);
    let v = 0;
    for(const c of s.toLowerCase()) if('aeiou'.includes(c)) v++;
    const o = mk(v, [v-1, v+1, s.length-v]);
    return {ch:4, q:`下列 C 程式片段執行後 v 的值為何（字串："${s}"）？`,
      code:`char s[] = "${s}";\nint v = 0;\nfor(int i = 0; s[i]; i++){\n  char c = s[i];\n  if(c=='a'||c=='e'||c=='i'||c=='o'||c=='u' ||\n     c=='A'||c=='E'||c=='I'||c=='O'||c=='U')\n    v++;\n}`,
      opts:o.opts, a:o.a,
      exp:`逐字檢查是否為母音 (a/e/i/o/u，含大小寫)，"${s}" 共含 ${v} 個母音`,
      pyv:{ q:`下列 Python 程式片段執行後 v 的值為何（字串："${s}"）？`,
            code:`s = "${s}"\nv = 0\nfor c in s:\n    if c in "aeiouAEIOU":\n        v += 1` }};
  },
  ()=>{ // strcmp 概念
    const pairs = [
      ['apple','apricot','負數'],
      ['banana','apple','正數'],
      ['hello','hellos','負數'],
      ['xyz','xy','正數']
    ];
    const p = pick(pairs);
    const opts = shuf([p[2], p[2]==='負數'?'正數':'負數', '0', '兩字串長度差']);
    return {ch:4, cppOnly:true, q:`下列 strcmp 比較 <code>strcmp("${p[0]}", "${p[1]}")</code> 的回傳值通常為何？`,
      code:null, opts, a:opts.indexOf(p[2]),
      exp:`strcmp 由左至右比對 ASCII 值，第一個不同字元決定回傳值（若一字串為另一字串前綴，較短者為「小」）。本題結果為「${p[2]}」`};
  },

  /* ============ Ch5 函式範疇 — 額外加強（中偏難）============ */
  ()=>{ // static 計數器加總
    const data = [
      {init:10, step:2, sum:42},   // 12+14+16
      {init:5,  step:3, sum:33},   // 8+11+14
      {init:0,  step:5, sum:45},   // 5+10+15 (Wait: 0+5=5, 5+5=10, 10+5=15 → 5+10+15=30. Let me recompute)
      {init:20, step:1, sum:66}    // 21+22+23
    ];
    // recompute: init=0,step=5: c=0→5, c=5→10, c=10→15. sum = 5+10+15 = 30
    const fixed = [
      {init:10, step:2, sum:42},
      {init:5,  step:3, sum:33},
      {init:0,  step:5, sum:30},
      {init:20, step:1, sum:66}
    ];
    const p = pick(fixed);
    const o = mk(p.sum, [3*(p.init+p.step), p.init+3*p.step, p.sum-p.step]);
    return {ch:5, cppOnly:true, q:'下列 C 程式輸出為何？',
      code:`int next(){\n  static int c = ${p.init};\n  c += ${p.step};\n  return c;\n}\nint main(){\n  printf("%d", next() + next() + next());\n}`,
      opts:o.opts, a:o.a,
      exp:`static 變數 c 跨呼叫保留值。三次呼叫分別回傳 ${p.init+p.step}、${p.init+2*p.step}、${p.init+3*p.step}，總和 = ${p.sum}`};
  },
  ()=>{ // 傳指標 + 返回
    const a0 = rnd(3,8);
    const a1 = a0 * 2;
    const b = a1 + 1;
    const out = `${a1} ${b}`;
    const opts = shuf([out, `${a0} ${b}`, `${a1} ${a0+1}`, `${a0} ${a0+1}`]);
    return {ch:5, cppOnly:true, q:'下列 C 程式輸出為何？',
      code:`int f(int *p){\n  *p = *p * 2;\n  return (*p) + 1;\n}\nint main(){\n  int a = ${a0};\n  int b = f(&a);\n  printf("%d %d", a, b);\n}`,
      opts, a:opts.indexOf(out),
      exp:`f() 內 *p = *p * 2 將呼叫端 a 從 ${a0} 改為 ${a1}；接著回傳 (*p)+1 = ${b}。輸出 "${out}"`};
  },
  ()=>{ // 互遞迴 mutual recursion
    // f(n) = g(n-1) + 1; g(n) = f(n-1) + 1; f(0)=1, g(0)=0
    // f(2)=3, f(3)=3, f(4)=5, f(5)=5
    const map = { 2:3, 3:3, 4:5, 5:5 };
    const n = pick([2,3,4,5]);
    const ans = map[n];
    const o = mk(ans, [n, n+1, 2*n]);
    return {ch:5, q:`下列互遞迴函式 f(${n}) 的回傳值為何？`,
      code:`int g(int);\nint f(int n){\n  if(n <= 0) return 1;\n  return g(n - 1) + 1;\n}\nint g(int n){\n  if(n <= 0) return 0;\n  return f(n - 1) + 1;\n}`,
      opts:o.opts, a:o.a,
      exp:`兩個函式交互呼叫：f(${n}) → g(${n-1})+1 → f(${n-2})+2 → ... 逐層展開計算得 ${ans}`};
  },

  /* ============ Ch6 指標 — 額外加強（中偏難）============ */
  ()=>{ // 雙重指標修改值
    const a0 = rnd(2,8), b0 = a0 + rnd(2,5);
    const opts = shuf(['100 200', `${a0} ${b0}`, `100 ${b0}`, `${a0} 200`]);
    return {ch:6, cppOnly:true, q:'下列 C 程式輸出為何？',
      code:`int a = ${a0}, b = ${b0};\nint *p = &a;\nint **pp = &p;\n**pp = 100;\np = &b;\n**pp = 200;\nprintf("%d %d", a, b);`,
      opts, a:opts.indexOf('100 200'),
      exp:`**pp 透過 p 修改其指向的變數：起初 p 指向 a → **pp=100 使 a=100；接著 p 改指向 b → **pp=200 使 b=200。輸出 "100 200"`};
  },
  ()=>{ // 指標相減
    const lo = rnd(2,4), hi = lo + rnd(3,6);
    const ans = hi - lo;
    const o = mk(ans, [ans*4, hi+lo, ans+1]);
    return {ch:6, cppOnly:true, q:'下列 C 程式輸出為何？',
      code:`int a[10];\nint *p = &a[${lo}], *q = &a[${hi}];\nprintf("%d", (int)(q - p));`,
      opts:o.opts, a:o.a,
      exp:`同型別指標相減回傳「元素數」差，並非 byte 數。q - p = ${hi} - ${lo} = ${ans}`};
  },
  ()=>{ // 函式指標
    return {ch:6, cppOnly:true, q:'下列 C 程式輸出為何？',
      code:`int add(int a, int b){ return a + b; }\nint main(){\n  int (*fp)(int, int) = add;\n  printf("%d", fp(3, 4));\n}`,
      opts:['7','編譯錯誤','3','12'], a:0,
      exp:`int (*fp)(int,int) 宣告為「指向 (int,int)→int 的函式指標」，賦值 fp = add 後，fp(3,4) 等同呼叫 add(3,4) = 7`};
  },
  ()=>{ // sizeof 陣列名 vs 指標
    return {ch:6, cppOnly:true, q:'下列 C 程式於 64 位元系統的輸出為何？',
      code:`int a[5];\nint *p = a;\nprintf("%d %d", (int)sizeof(a), (int)sizeof(p));`,
      opts:['20 8','20 4','4 8','5 8'], a:0,
      exp:`sizeof(a) 為整個陣列大小：5 個 int × 4 byte = 20。sizeof(p) 為指標本身大小：64 位元系統為 8 byte`};
  },

  /* ============ Ch7 資料結構與演算法 — 大量擴充 ============ */

  /* --- 堆疊 Stack --- */
  ()=>{
    const seqs = [
      ['依序 push 1,2,3，然後 pop、push 4、pop、pop、push 5、pop、pop', '3 4 2 5 1'],
      ['依序 push A,B、pop、push C,D,E、pop、pop', 'B E D'],
      ['依序 push 1,2,3,4，連續 pop 兩次，push 5，pop', '4 3 5']
    ];
    const p = pick(seqs);
    const opts = shuf([p[1], p[1].split(' ').reverse().join(' '), '1 2 3 4 5', '無法判斷']);
    return {ch:8, q:`對一個堆疊 (Stack)：${p[0]}，pop 出來的元素依序為何？`,
      code:null, opts, a:opts.indexOf(p[1]),
      exp:`Stack 是 LIFO（後進先出）：最後 push 的元素最先被 pop。依序模擬可得 pop 順序為「${p[1]}」`};
  },
  ()=>{
    const exprs = [
      ['3 4 + 2 *', 14],
      ['5 1 2 + 4 * + 3 -', 14],
      ['6 2 / 3 *', 9],
      ['7 8 + 3 *', 45],
      ['2 3 1 * + 9 -', -4]
    ];
    const p = pick(exprs);
    const o = mk(p[1], [p[1]-1, p[1]+1, p[1]*2]);
    return {ch:8, q:`下列後序表示式 (postfix) <code>${p[0]}</code> 計算後的值為何？`,
      code:null, opts:o.opts, a:o.a,
      exp:`後序表示式以堆疊計算：見數字 push，見運算子取出上面兩個（先彈出者為右運算元）再運算後 push 結果。最終結果 = ${p[1]}`};
  },
  ()=>{
    return {ch:8, q:'將中序運算式 (infix) 轉成後序 (postfix) 時，最常使用下列哪一種資料結構暫存運算子？',
      code:null,
      opts:['Queue (佇列)','Stack (堆疊)','Linked List','Binary Tree'],
      a:1,exp:'Shunting-yard 演算法使用堆疊暫存運算子，依優先序決定何時彈出輸出。'};
  },

  /* --- 佇列 Queue --- */
  ()=>{
    const ops = [
      ['Enqueue 1,2,3，Dequeue 一次，Enqueue 4，Dequeue 一次', '3 4'],
      ['Enqueue A,B,C,D，Dequeue 兩次，Enqueue E', 'C D E'],
      ['Enqueue 10,20,30，Dequeue，Dequeue，Enqueue 40,50', '30 40 50']
    ];
    const p = pick(ops);
    const opts = shuf([p[1], p[1].split(' ').reverse().join(' '), '空佇列', '無法判斷']);
    return {ch:8, q:`對一個佇列 (Queue)：${p[0]} 後，由 front 到 rear 元素依序為何？`,
      code:null, opts, a:opts.indexOf(p[1]),
      exp:`Queue 是 FIFO（先進先出）：dequeue 從 front 移除、enqueue 從 rear 加入。模擬後得「${p[1]}」`};
  },
  ()=>{
    return {ch:8, q:'廣度優先搜尋 (BFS) 為了依「先進先出」順序探索節點，通常使用哪種資料結構？',
      code:null,
      opts:['Stack','Queue','Heap','Hash Table'],
      a:1,exp:'BFS 利用 Queue 維持「先發現先處理」的層序順序；DFS 則用 Stack（或遞迴）。'};
  },
  ()=>{
    return {ch:8, q:'若以大小為 N 的陣列實作環形佇列 (circular queue)，使用「保留一格判滿」的傳統作法，最多可儲存幾個元素？',
      code:null,
      opts:['N','N - 1','N + 1','N / 2'],
      a:1,exp:'傳統環形佇列保留一格用於區分「空」與「滿」（front==rear 為空、(rear+1)%N==front 為滿），故最多儲存 N-1 個元素。'};
  },

  /* --- 二元樹與走訪 --- */
  ()=>{
    const k = rnd(3,6);
    const n = Math.pow(2, k+1) - 1;
    const o = mk(n, [Math.pow(2,k), n-1, 2*k+1]);
    return {ch:8, q:`一棵高度為 ${k}（根的高度為 0、葉節點高度為 ${k}）的完美二元樹 (perfect binary tree) 共有幾個節點？`,
      code:null, opts:o.opts, a:o.a,
      exp:`完美二元樹高度 h 共 2^(h+1) - 1 個節點。h=${k} → 2^${k+1} - 1 = ${n}`};
  },
  ()=>{
    const k = rnd(3,6);
    const leaves = Math.pow(2, k);
    const o = mk(leaves, [leaves-1, leaves/2, Math.pow(2,k+1)-1]);
    return {ch:8, q:`一棵高度為 ${k}（根的高度為 0）的完美二元樹共有幾個葉節點？`,
      code:null, opts:o.opts, a:o.a,
      exp:`完美二元樹的葉節點全在最底層（第 ${k} 層），數量為 2^${k} = ${leaves}`};
  },
  ()=>{
    const labels = shuf(['A','B','C','D','E','F','G']);
    const t = treeFrom(labels);
    const pre = preOf(t).join(' '), ino = inOf(t).join(' '), post = postOf(t).join(' ');
    return {ch:8, q:`已知某二元樹的中序 (inorder) 走訪為 ${ino}、前序 (preorder) 為 ${pre}，則此樹的後序 (postorder) 為？`,
      code:null,
      ...mk(post, seqWrongs(post, [pre, ino, postOf(t).reverse().join(' '), preOf(t).reverse().join(' ')])),
      exp:`前序的第一個 ${preOf(t)[0]} 就是根；在中序裡把它左右切開，左半是左子樹、右半是右子樹，` +
          `再對兩半遞迴做同一件事就能還原整棵樹。後序是「左→右→根」，所以答案是 ${post}。`};
  },
  ()=>{
    return {ch:8, q:'若以陣列存放完全二元樹 (complete binary tree)、根放於索引 1，則索引 i 之左子節點與父節點的索引分別為？',
      code:null,
      opts:['2i 與 ⌊i/2⌋','i+1 與 i-1','2i+1 與 ⌊(i-1)/2⌋','i*2-1 與 ⌊i/2⌋'],
      a:0,exp:'1-indexed 完全二元樹陣列表示法：索引 i 的左子為 2i、右子為 2i+1、父為 ⌊i/2⌋。若 0-indexed 則父為 ⌊(i-1)/2⌋'};
  },

  /* --- BST 二元搜尋樹 --- */
  ()=>{
    return {ch:8, q:'對一棵正確建立的二元搜尋樹 (BST) 執行下列哪種走訪，可得到「由小到大」排序好的序列？',
      code:null,
      opts:['前序 Preorder','中序 Inorder','後序 Postorder','層序 Level-order'],
      a:1,exp:'BST 的中序走訪（左→根→右）正好依鍵值由小到大輸出，這是 BST 的核心性質之一。'};
  },
  ()=>{
    const pool = shuf([10,20,30,40,50,60,70,80,90]).slice(0, rnd(6, 8));
    const h = bstHeight(pool);
    return {ch:8, q:`依序插入 ${pool.join(', ')} 至原本空的 BST，最終樹的高度（根的高度為 0）為何？`,
      code:null,
      ...mk(h, [h + 1, h - 1, pool.length - 1, h + 2]),
      exp:`BST 的高度看插入順序：第一個 ${pool[0]} 成為根，之後每個值比目前節點小就往左、大就往右。` +
          `照這個順序插完，最深的那條路徑經過 ${h + 1} 個節點，所以高度（邊數）是 ${h}。` +
          `同一組數字換個順序插，高度可能從 ${Math.ceil(Math.log2(pool.length + 1)) - 1} 一路壞到 ${pool.length - 1}。`};
  },
  ()=>{
    return {ch:8, q:'平衡 BST (例如 AVL) 在搜尋、插入、刪除三種操作的平均時間複雜度為何？',
      code:null,
      opts:['O(1)','O(log n)','O(n)','O(n log n)'],
      a:1,exp:'平衡 BST 高度約 log n，三大操作平均皆 O(log n)；若退化成鏈狀則最壞 O(n)。'};
  },

  /* --- 堆積 Heap --- */
  ()=>{
    return {ch:8, q:'下列關於最大堆積 (Max-Heap) 的敘述，何者「錯誤」？',
      code:null,
      opts:['根節點為整棵樹中最大值','左子樹必大於右子樹','是一棵完全二元樹 (complete binary tree)','以陣列實作時可省去左右子指標'],
      a:1,exp:'Max-Heap 僅要求「每個節點 ≥ 其子節點」，並不規範左右子樹之間的大小關係。其餘三項皆正確。'};
  },
  ()=>{
    return {ch:8, q:'對 n 個元素的二元堆積，執行一次 insert 與一次 deleteMax 的時間複雜度分別為何？',
      code:null,
      opts:['O(1), O(1)','O(log n), O(log n)','O(n), O(n)','O(n), O(log n)'],
      a:1,exp:'兩個操作都需沿樹高 (log n) 上浮/下沉：insert 上浮、deleteMax 取根後將末尾元素置頂並下沉，皆 O(log n)。'};
  },
  ()=>{
    return {ch:8, q:'將 n 個元素「由下而上 heapify」建堆的時間複雜度為？',
      code:null,
      opts:['O(n)','O(n log n)','O(log n)','O(n²)'],
      a:0,exp:'雖然每次 sink 為 O(log n)，但越靠葉層的元素越多但需下沉距離越短，加總級數可證明為 O(n)；逐一 insert 才是 O(n log n)。'};
  },
  ()=>{
    const vs = shuf(Array.from({length: 12}, (_, i) => i + 1)).slice(0, rnd(5, 7));
    const heap = heapInsertAll(vs);
    return {ch:8, q:`對原本空的 Max-Heap 依序插入 ${vs.join(', ')}，最後堆積的根節點為何？`,
      code:null,
      ...mk(heap[0], [vs[0], vs[vs.length - 1], Math.min(...vs), heap[1]]),
      exp:`每插入一個元素就跟父節點比較、比父大就往上換（上浮）。做完之後最大的那個一定被換到根，` +
          `所以根是 ${heap[0]}。完整堆積為 [${heap.join(', ')}]。`};
  },

  /* --- Hash 雜湊 --- */
  ()=>{
    const M = pick([10, 11, 13]);
    const base = rnd(1, M - 2);
    const ks = [base, base + M, base + 2 * M];      // 三個同餘的鍵，一定連續碰撞
    const tbl = new Array(M).fill(null), at = [];
    for(const k of ks){ let i = k % M; while(tbl[i] !== null) i = (i + 1) % M; tbl[i] = k; at.push(i); }
    const w = rnd(1, 2);                            // 問第 2 或第 3 個插入的鍵
    const steps = ks.slice(0, w + 1).map((k, i) => `${k} → 索引 ${at[i]}`).join('；');
    return {ch:8, q:`雜湊表大小為 ${M}、雜湊函式 h(k) = k mod ${M}。依序插入 ${ks.join(', ')} 並以「線性探測 (linear probing)」處理碰撞，則 ${ks[w]} 最終落在哪個索引？`,
      code:null,
      ...mk(at[w], [base, (at[w] + 1) % M, (at[w] + 2) % M, 0, M - 1]),
      exp:`三個鍵的 h(k) 都是 ${base}，所以會連續碰撞，後來的往下一格找空位：${steps}。`};
  },
  ()=>{
    return {ch:8, q:'在「分離鏈結 (separate chaining)」的雜湊表中，若負載因子 α 不太大且雜湊函式均勻，平均查找的時間複雜度為？',
      code:null,
      opts:['O(1)','O(log n)','O(n)','O(α²)'],
      a:0,exp:'分離鏈結平均鏈長為 α，搜尋平均 O(1 + α)；α 為小常數時即 O(1)。最壞情況（雜湊極不平均）會退化為 O(n)。'};
  },

  /* --- 鏈結串列 --- */
  ()=>{
    return {ch:8, q:'下列關於單向鏈結串列 (singly linked list) 的敘述，何者正確？',
      code:null,
      opts:['可隨機存取第 k 個節點，時間 O(1)','在「已知尾節點」時，於尾部插入為 O(1)','可直接做二元搜尋','對 n 個節點走訪一遍需 O(log n)'],
      a:1,exp:'鏈結串列無法隨機存取（要從頭走訪 O(n)），故不能直接二元搜尋、走訪一遍為 O(n)；若維護尾指標則尾插入 O(1)，否則 O(n)。'};
  },
  ()=>{
    return {ch:8, q:'相較於陣列，鏈結串列在下列哪個操作上具有明顯優勢？',
      code:null,
      opts:['隨機讀取第 i 個元素','於已知節點之後插入新節點','二元搜尋','快取友善 (cache-friendly)'],
      a:1,exp:'已知前驅節點時，鏈結串列只需修改 next 指標即可插入/刪除（O(1)），而陣列需平移 O(n)。其它三項皆為陣列的優勢。'};
  },
  ()=>{
    return {ch:8, q:'雙向鏈結串列 (doubly linked list) 相較於單向，最主要的優勢為？',
      code:null,
      opts:['節省記憶體','從任一已知節點 O(1) 取得其前驅','可二元搜尋','支援更快的中段隨機存取'],
      a:1,exp:'每個節點多存一份「前驅指標」可 O(1) 反向走訪，這是雙向最重要的好處（代價是多一份指標空間）。'};
  },

  /* --- 圖 Graph --- */
  ()=>{
    return {ch:8, q:'以「鄰接矩陣 (adjacency matrix)」表示 n 個節點的圖，空間複雜度為何？',
      code:null,
      opts:['O(n)','O(n + e)','O(n²)','O(e²)'],
      a:2,exp:'鄰接矩陣為 n×n 二維陣列，空間 O(n²)。當邊很稀疏時鄰接串列 O(n+e) 更省空間。'};
  },
  ()=>{
    return {ch:8, q:'一棵包含 n 個節點的樹 (tree)，其邊 (edge) 數為？',
      code:null,
      opts:['n - 1','n','n + 1','log n'],
      a:0,exp:'樹的定義性質：n 節點且連通無環，邊數恰為 n - 1。少一條邊則不連通、多一條邊則形成環。'};
  },
  ()=>{
    return {ch:8, q:'某無向圖以鄰接表表示（鄰居依編號遞增排列）：<br>0: 1, 2<br>1: 0, 3, 4<br>2: 0, 4<br>3: 1<br>4: 1, 2<br>由節點 0 開始 BFS（同一層依鄰接表順序加入佇列），走訪順序為？',
      code:null,
      opts:['0 1 2 3 4','0 1 3 4 2','0 2 1 4 3','0 1 2 4 3'],
      a:0,exp:'BFS 使用佇列：訪問 0 → 加入 1,2 → 拿 1 加入 3,4 → 拿 2（鄰居皆已訪）→ 拿 3 → 拿 4。順序：0 1 2 3 4'};
  },
  ()=>{
    return {ch:8, q:'某無向圖以鄰接表表示（鄰居依編號遞增排列）：<br>0: 1, 2<br>1: 0, 3, 4<br>2: 0, 4<br>3: 1<br>4: 1, 2<br>由節點 0 開始 DFS（總是先選編號較小且尚未走訪的鄰居），走訪順序為？',
      code:null,
      opts:['0 1 3 4 2','0 1 2 3 4','0 2 4 1 3','0 1 4 2 3'],
      a:0,exp:'DFS 遞迴：訪 0 → 進入 1 → 進入 3（鄰居 1 已訪、回退）→ 回 1 進入 4 → 進入 2（鄰居皆已訪、回退）→ 全部走完。順序：0 1 3 4 2'};
  },

  /* --- 排序演算法 --- */
  ()=>{
    return {ch:7, q:'下列排序演算法中，何者「不穩定 (unstable)」？',
      code:null,
      opts:['Bubble Sort','Insertion Sort','Merge Sort','Quick Sort'],
      a:3,exp:'Quick Sort、Selection Sort、Heap Sort 皆為不穩定（相等元素的相對順序可能被打亂）；Bubble、Insertion、Merge Sort 為穩定。'};
  },
  ()=>{
    return {ch:7, q:'對「幾乎已排序」的陣列，下列哪個排序演算法的最佳情況時間複雜度為 O(n)？',
      code:null,
      opts:['Selection Sort','Merge Sort','Insertion Sort','Heap Sort'],
      a:2,exp:'Insertion Sort 在資料已近乎排序時內層幾乎不需位移，最佳情況 O(n)。Selection 與 Heap 不論輸入皆為 O(n²)/O(n log n)；Merge 永遠 O(n log n)。'};
  },
  ()=>{
    return {ch:7, q:'Quick Sort 的最壞時間複雜度發生於下列何種情況、且複雜度為何？',
      code:null,
      opts:['資料隨機 → O(n log n)','資料已排序且固定取首/尾為 pivot → O(n²)','所有元素互異 → O(n log n)','資料反向排序 → O(log n)'],
      a:1,exp:'若 pivot 每次都取到極端值（如已排序陣列固定取首位），分割極不平衡，遞迴深度退化為 n，總複雜度 O(n²)。採用隨機 pivot 或「三數取中」可避免。'};
  },
  ()=>{
    return {ch:7, q:'下列哪個排序演算法可達 O(n + k) 時間複雜度（k 為數值範圍），且「不基於比較」？',
      code:null,
      opts:['Counting Sort','Insertion Sort','Quick Sort','Heap Sort'],
      a:0,exp:'Counting Sort 統計每個值的出現次數後直接擺位，不做兩兩比較。比較排序下界 Ω(n log n) 不適用於 Counting/Radix/Bucket Sort。'};
  },
  ()=>{
    return {ch:7, q:'任何「比較排序 (comparison sort)」最壞情況下的時間複雜度下界為？',
      code:null,
      opts:['Ω(n)','Ω(n log n)','Ω(n²)','Ω(log n)'],
      a:1,exp:'比較排序對應「決策樹」模型，n! 種可能排列需至少 log₂(n!) ≈ n log n 次比較才能區分，故下界為 Ω(n log n)。'};
  },
  ()=>{
    return {ch:7, q:'下列排序中，何者「不是」就地排序 (in-place)，需要 O(n) 額外空間？',
      code:null,
      opts:['Bubble Sort','Insertion Sort','Quick Sort','Merge Sort'],
      a:3,exp:'Merge Sort 合併時需要與輸入等大的暫存陣列，空間 O(n)。Bubble、Insertion、Quick（遞迴堆疊 O(log n)）均視為就地。'};
  },

  /* --- 時間複雜度分析 --- */
  ()=>{
    return {ch:7, pyv:{ q:'下列程式片段的時間複雜度為何？<br><code>for i in range(1, n + 1):<br>&nbsp;&nbsp;&nbsp;&nbsp;for j in range(1, i * i + 1):<br>&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;...</code>' },
      q:'下列程式片段的時間複雜度為何？<br><code>for(i = 1; i &lt;= n; i++)<br>&nbsp;&nbsp;for(j = 1; j &lt;= i * i; j++) ...</code>',
      code:null,
      opts:['O(n)','O(n²)','O(n³)','O(n² log n)'],
      a:2,exp:'內層執行 i² 次，加總 1²+2²+...+n² = n(n+1)(2n+1)/6 ≈ n³/3 = O(n³)'};
  },
  ()=>{
    return {ch:7, pyv:{ q:'下列程式片段的時間複雜度為何？<br><code>for i in range(1, n + 1):<br>&nbsp;&nbsp;&nbsp;&nbsp;j = 1<br>&nbsp;&nbsp;&nbsp;&nbsp;while j &lt;= n:<br>&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;...<br>&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;j *= 2</code>' },
      q:'下列程式片段的時間複雜度為何？<br><code>for(i = 1; i &lt;= n; i++)<br>&nbsp;&nbsp;for(j = 1; j &lt;= n; j *= 2) ...</code>',
      code:null,
      opts:['O(n)','O(n log n)','O(n²)','O(log² n)'],
      a:1,exp:'外層 n 次，內層 j 每輪倍增，共 log₂ n 次，故總和 n × log n = O(n log n)'};
  },
  ()=>{
    return {ch:7, q:'解遞迴關係式 T(n) = 2 T(n/2) + n，T(1) = 1：',
      code:null,
      opts:['T(n) = O(n)','T(n) = O(n log n)','T(n) = O(n²)','T(n) = O(2^n)'],
      a:1,exp:'此即 Merge Sort 的遞迴式：每層工作量 n、總層數 log₂ n，T(n) = O(n log n)。屬主定理 (Master Theorem) Case 2。'};
  },
  ()=>{
    return {ch:7, q:'解遞迴關係式 T(n) = T(n/2) + 1，T(1) = 1：',
      code:null,
      opts:['T(n) = O(1)','T(n) = O(log n)','T(n) = O(n)','T(n) = O(n log n)'],
      a:1,exp:'此為二元搜尋的遞迴式：每層 O(1) 工作、共 log₂ n 層，T(n) = O(log n)'};
  },
  ()=>{
    return {ch:7, q:'若 T(n) = 3n² + 5n log n + 100n + 1000，則其 Big-O 表示為？',
      code:null,
      opts:['O(n)','O(n log n)','O(n²)','O(n² log n)'],
      a:2,exp:'Big-O 只看最高次項並忽略常數係數：最高為 3n²，故為 O(n²)。'};
  },

  /* --- 動態規劃 / 貪婪 --- */
  ()=>{
    return {ch:7, q:'計算第 n 個費氏數 fib(n)，使用「記憶化遞迴 (memoization)」相較於「樸素遞迴」的時間複雜度由何變何？',
      code:null,
      opts:['O(n) → O(log n)','O(2^n) → O(n)','O(n²) → O(n)','O(n log n) → O(n)'],
      a:1,exp:'樸素遞迴 fib(n) = fib(n-1) + fib(n-2) 重複計算同一子問題，呼叫樹指數展開 O(2^n)。以陣列/字典記住結果後每個 fib(k) 只算一次，整體 O(n)。'};
  },
  ()=>{
    return {ch:7, q:'下列哪一組是「動態規劃」適用的兩大必要性質？',
      code:null,
      opts:['遞迴 & 貪婪選擇','重疊子問題 & 最佳子結構','分而治之 & 排序','回溯 & 剪枝'],
      a:1,exp:'DP 必須滿足「重疊子問題」（同一子問題會被求解多次）與「最佳子結構」（局部最佳能組合成整體最佳）。'};
  },
  ()=>{
    const coins = [100, 50, 10, 5, 1];
    const amt = rnd(6, 59) * 5 + pick([0, 1, 2, 3, 4]);
    let left = amt, n = 0; const used = [];
    for(const c of coins){ const t = Math.floor(left / c); if(t){ used.push(`${c}×${t}`); n += t; left -= c * t; } }
    return {ch:7, q:`貨幣面額為 {1, 5, 10, 50, 100}，要找 ${amt} 元最少枚數時，貪婪法 (greedy) 求得幾枚？`,
      code:null,
      ...mk(n, [n + 1, n - 1, n + 2, n + 3]),
      exp:`由大到小一直拿：${used.join(' + ')}，共 ${n} 枚。這組幣制是「規範性貨幣系統」，貪婪的結果剛好等於 DP 的最佳解。`};
  },
  ()=>{
    return {ch:7, q:'0/1 背包問題（n 個物品、背包容量 W）標準二維 DP 的時間複雜度為？',
      code:null,
      opts:['O(n + W)','O(n × W)','O(2^n)','O(n²)'],
      a:1,exp:'狀態 dp[i][w]：前 i 個物品、容量 w 下最大價值，共 n×W 個狀態，O(1) 轉移，整體 O(nW)。注意這是「假多項式」(pseudo-polynomial) 演算法。'};
  },
  ()=>{
    return {ch:7, q:'求兩字串（長度 m, n）的最長共同子序列 (LCS) 標準 DP 時間複雜度為？',
      code:null,
      opts:['O(m + n)','O(mn)','O(m² + n²)','O(2^(m+n))'],
      a:1,exp:'狀態 dp[i][j] 表示 X[0..i] 與 Y[0..j] 的 LCS 長度，共 m×n 個狀態，O(1) 轉移，整體 O(mn)。'};
  },

  /* --- 進階：分治、回溯、圖演算法 --- */
  ()=>{
    return {ch:7, q:'下列何者「不是」分而治之 (Divide-and-Conquer) 策略的演算法？',
      code:null,
      opts:['Merge Sort','Quick Sort','Binary Search','Dijkstra Shortest Path'],
      a:3,exp:'Dijkstra 屬「貪婪演算法」（每次選擇目前距離最近未確定的節點）。其餘三者皆把問題分割成更小的子問題再合併。'};
  },
  ()=>{
    return {ch:7, q:'八皇后 (8-Queens) 問題最自然的解法為下列何者？',
      code:null,
      opts:['動態規劃','貪婪法','回溯 (Backtracking)','貝氏推論'],
      a:2,exp:'八皇后逐列嘗試放皇后，若與既有放置衝突則回退（剪枝），是回溯法的經典範例。'};
  },
  ()=>{
    return {ch:8, q:'欲求單一起點到所有節點的最短路徑（所有邊權皆為非負），最有效率的演算法為？',
      code:null,
      opts:['Bellman-Ford','Dijkstra','Floyd-Warshall','Kruskal'],
      a:1,exp:'非負邊權單源最短路徑首選 Dijkstra（搭配優先佇列為 O((n+e) log n)）。Bellman-Ford 容許負邊權但較慢；Floyd 是全點對最短路徑；Kruskal 是 MST 演算法。'};
  },
  ()=>{
    return {ch:8, q:'下列哪些演算法可用於求出無向加權圖的「最小生成樹 (MST)」？',
      code:null,
      opts:['Dijkstra 與 Bellman-Ford','Kruskal 與 Prim','Floyd-Warshall 與 BFS','DFS 與 Topological Sort'],
      a:1,exp:'Kruskal（依邊權遞增、用 Union-Find 避免成環）與 Prim（從一點開始貪婪擴張）是兩大 MST 演算法。Dijkstra/Bellman-Ford 是最短路徑；Floyd 是全點對最短路徑。'};
  },

  /* --- 搜尋與其他 --- */
  ()=>{
    return {ch:7, q:'下列何者「不是」對陣列直接執行二元搜尋的必要條件？',
      code:null,
      opts:['資料已排序','可由索引隨機存取','資料量為 2 的次方','元素可比較大小'],
      a:2,exp:'二元搜尋需要：已排序、可隨機存取、可比較。資料筆數不需是 2 的次方，只是寫成 2^k 較方便分析次數。'};
  },
  ()=>{
    return {ch:7, q:'對已排序陣列大小 N，比較線性搜尋與二元搜尋「平均」時間複雜度：',
      code:null,
      opts:['線性 O(N)，二分 O(log N)','線性 O(N/2)，二分 O(N log N)','兩者皆 O(N)','兩者皆 O(log N)'],
      a:0,exp:'線性搜尋平均比較 N/2 次（Big-O 為 O(N)）；二元搜尋每次砍半，O(log N)。'};
  },
  ()=>{
    return {ch:8, q:'若要支援「平均 O(1) 的查找」但「不需要有序走訪」，最適合的資料結構為？',
      code:null,
      opts:['雙向鏈結串列','二元搜尋樹 (BST)','雜湊表 (Hash Table)','堆積 (Heap)'],
      a:2,exp:'Hash Table 查找平均 O(1)，但無法依鍵值順序走訪；BST 雖有序但查找平均 O(log n)；Heap 不支援任意鍵查找。'};
  },
  ()=>{
    return {ch:7, pyv:{ q:'下列程式片段的時間複雜度為何？<br><code>i = n<br>while i &gt; 0:<br>&nbsp;&nbsp;&nbsp;&nbsp;for j in range(i):<br>&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;...<br>&nbsp;&nbsp;&nbsp;&nbsp;i //= 2</code>' },
      q:'下列程式片段的時間複雜度為何？<br><code>for(i = n; i &gt; 0; i /= 2)<br>&nbsp;&nbsp;for(j = 0; j &lt; i; j++) ...</code>',
      code:null,
      opts:['O(log n)','O(n)','O(n log n)','O(n²)'],
      a:1,exp:'外層 i 從 n 依次除 2 直到 0，內層做 i 次。總和 ≈ n + n/2 + n/4 + ... ≈ 2n = O(n)（幾何級數收斂）。常見陷阱：誤認為 O(n log n)。'};
  },
  ()=>{
    return {ch:7, q:'欲在 O(n log n) 內計算陣列中所有「逆序對 (inversion)」數量，最常見的修改自下列哪個演算法？',
      code:null,
      opts:['Bubble Sort','Quick Sort','Merge Sort','Counting Sort'],
      a:2,exp:'修改 Merge Sort 的合併步驟：當右半元素比左半剩下元素小時，逆序對數量加上左半「剩餘元素數」，整體仍為 O(n log n)。'};
  },

  /* ============ 程式追蹤與除錯題型（程式碼追蹤、不可能輸出、debug、視域陷阱）============ */

  /* --- Ch2 程式檢測風格 --- */
  ()=>{ // 型別運算（經典題型）
    return {ch:2, cppOnly:true, q:'下列 C 程式片段中，<code>w, x, y, z</code> 何者的值與其他三者「不同」？',
      code:`int a = 7, b = 3;\nfloat w = a / 2 / b * 1.0;\nfloat x = a / b / 2.0;\nfloat y = a / 2 / b;\nfloat z = 1.0 * a / 2 / b;`,
      opts:['w','x','y','z'], a:3,
      exp:'整數除法會截斷小數。\n  w = (7/2)/3 × 1.0 = 1×1.0 = 1.0\n  x = (7/3)/2.0 = 2/2.0 = 1.0\n  y = 7/2/3 = 1（仍為 int，存入 float 得 1.0）\n  z = 1.0×7/2/3 = 7.0/2/3 ≈ 1.167（前面已轉 float）\n  z 異於其他三者。技巧：判斷「何時轉成浮點數」是這類題的關鍵。'};
  },
  ()=>{ // 變數視域（經典 scope 陷阱）
    return {ch:2, cppOnly:true, q:'下列 C 程式輸出為何？',
      code:`int a = 5, b = 3;\nvoid f(int a, int b) {\n  int c = a + b;\n}\nint g(int a, int b) {\n  a = a + b;\n  b = a - b;\n  int c = a + b;\n  return c;\n}\nint main() {\n  int b = 7;\n  int c = g(a, b);\n  f(a, b);\n  int a = 3;\n  printf("%d %d %d", a, b, c);\n}`,
      opts:['3 7 17','5 7 17','3 3 17','3 7 8'], a:0,
      exp:'視域優先序：local > global，且程式由上到下執行。\n  第 12 行 main 中 b 是 local = 7。\n  第 13 行 c = g(a, b) = g(5, 7)：g 內 a 變為 12、b 變為 5、c = 17，回傳 17。\n  第 14 行 f(5, 7) 沒回傳值，不影響 main。\n  第 15 行 main 新增 local a = 3。\n  print 時 a=3 (local)、b=7 (local)、c=17。輸出 "3 7 17"'};
  },
  ()=>{ // 巨集 #define 陷阱（經典題型）
    return {ch:2, cppOnly:true, q:'下列 C 程式輸出為何？',
      code:`#define add(a, b) a + b\nint main() {\n  printf("%d", add(3, 5) * add(3, 5));\n  return 0;\n}`,
      opts:['23','64','34','30'], a:0,
      exp:'#define 是「文字替換」，沒有括號保護。\n  add(3, 5) * add(3, 5) 展開為 3 + 5 * 3 + 5\n  依運算優先序：先做 5 * 3 = 15，再 3 + 15 + 5 = 23。\n  常見陷阱：以為結果是 8 × 8 = 64。\n  正確寫法應為 #define add(a, b) ((a) + (b))'};
  },
  ()=>{ // bool 邏輯運算（經典題型）
    return {ch:2, q:'已知 <code>x1 = true, x2 = false, x3 = true</code>。下列何者與 <code>x1 &amp;&amp; (!(x1 &amp;&amp; x2) || x3)</code> 結果相同？',
      code:null,
      opts:['x2','(!(x1 && x3) && (x1 || x2))','!x1 || !(x2 || x3)','((!(x1 && x3) || x2) && x3) || x1'], a:3,
      pyv:{ q:'已知 <code>x1 = True, x2 = False, x3 = True</code>。下列何者與 <code>x1 and (not (x1 and x2) or x3)</code> 結果相同？',
            opts:['x2','(not (x1 and x3) and (x1 or x2))','not x1 or not (x2 or x3)','((not (x1 and x3) or x2) and x3) or x1'],
            exp:'原式 = T and (not (T and F) or T) = T and (T or T) = T and T = T（真）。\n  A) x2 = F\n  B) not (T and T) and (T or F) = F and T = F\n  C) not T or not (F or T) = F or F = F\n  D) ((not (T and T) or F) and T) or T：最後一步是「… or x1」，x1 為 T，結果為 T ✓\n  技巧：先算出題目的結果是 T 還是 F，再對各選項做快速判斷；優先順序為 not > and > or。' },
      exp:'原式 = T && (!(T && F) || T) = T && (T || T) = T && T = T（真）。\n  A) x2 = F\n  B) !(T&&T) && (T||F) = F && T = F\n  C) !T || !(F||T) = F || F = F\n  D) ((!T || F) && T) || T = (F || F || T) → 後段 OR 上 x1=T，結果為 T ✓\n  技巧：先看題目給的結果是 T 還是 F，再對選項做 OR/AND 快速判斷。'};
  },

  /* --- Ch3 程式檢測風格 --- */
  ()=>{ // for 迴圈次數遞推（經典題型）
    return {ch:3, q:'下列 C 程式片段中，<code>for</code> 迴圈共執行幾次？',
      code:`int j = 0;\nfor (int i = 0; i < 128; i = i + j + 1)\n  j = i + 1;`,
      pyv:{ q:'下列 Python 程式片段中，<code>while</code> 迴圈的本體共執行幾次？',
            code:`j = 0\ni = 0\nwhile i < 128:\n    j = i + 1\n    i = i + j + 1` },
      opts:['3','5','7','9'], a:2,
      exp:'追蹤 i 的變化：\n  第1次：i=0、j=1，更新 i = 0+1+1 = 2\n  第2次：i=2、j=3，更新 i = 2+3+1 = 6\n  第3次：i=6、j=7，更新 i = 6+7+1 = 14\n  第4次：i=14、j=15，更新 i = 14+15+1 = 30\n  第5次：i=30、j=31，更新 i = 30+31+1 = 62\n  第6次：i=62、j=63，更新 i = 62+63+1 = 126\n  第7次：i=126、j=127，更新 i = 126+127+1 = 254（≥128，跳出）\n  共 7 次。技巧：發現 i_new = 2·i_old + 2，序列為 0,2,6,14,30,62,126…'};
  },
  ()=>{ // 三層迴圈計數（經典題型）
    return {ch:3, q:'下列 C 程式片段輸出為何？',
      code:`int x = -100;\nfor (int i = 1; i <= 8; i++)\n  for (int j = 1; j <= i; j++)\n    for (int k = 1; k <= j; k++)\n      x += 1;\nprintf("%d", x);`,
      opts:['19','20','21','22'], a:1,
      exp:'三層迴圈總執行次數＝Σᵢ₌₁⁸ Σⱼ₌₁ⁱ j = Σᵢ₌₁⁸ i(i+1)/2 = n(n+1)(n+2)/6 = 8·9·10/6 = 120。\n  x = -100 + 120 = 20。\n  公式記憶：Σᵢ₌₁ⁿ i(i+1)/2 = n(n+1)(n+2)/6（常考公式）'};
  },
  ()=>{ // 不可能的輸出（經典反推題）
    return {ch:3, q:'下列 C 函式中，何者「不可能」是 <code>f</code> 的回傳值？',
      code:`int f(int n) {\n  if (n > 17) n += 5;\n  while (n >= 23) n -= 6;\n  if (n > 17) n += 2;\n  return n;\n}`,
      opts:['17','19','22','24'], a:1,
      exp:'反推：while 結束時 n 必落在 [n<23] 範圍內，且若進入則 n 來自 ≥23 持續減 6。\n  while 結束時 n ∈ {17, 18, 19, 20, 21, 22}（可能值）\n  接著第二個 if (n>17) 觸發 n+=2：\n    17 → 17（不變）\n    18 → 20\n    19 → 21\n    20 → 22\n    21 → 23\n    22 → 24\n  所有可能回傳值：{17, 20, 21, 22, 23, 24}。19 不在其中。'};
  },
  ()=>{ // dangling else 縮排陷阱（經典題型）
    return {ch:3, cppOnly:true, q:'下列 C 程式片段執行後 <code>a</code> 的值為何？',
      code:`int x = 4, a = 0;\nif (x >= 2)\n  if (x < 6)\n    a = 1;\n  else\n    a = 2;\nelse\n  a = 3;`,
      opts:['0','1','2','3'], a:1,
      exp:'C 語法中 else 永遠配對「最近未配對的 if」，與縮排無關。\n  x=4：外層 if (4>=2) 為真 → 進入內層\n  內層 if (4<6) 為真 → a = 1\n  最終 a = 1。\n  常見陷阱：誤以為 else 配外層 if、答案是 3。'};
  },
  ()=>{ // do-while 程式應用（經典題型）
    return {ch:3, q:'下列 C 程式片段中，當填入哪個起始值時，輸出為對應結果？',
      code:`int f(int x) {\n  int ans = 0;\n  do {\n    ans += x;\n  } while (ans >= 0 && ans <= 10);\n  return ans;\n}\nint main() {\n  int x = ____;\n  while (x <= 40)\n    x = x + f(x);\n  cout << x << endl;\n}`,
      cppOnly:true, opts:['填 2、輸出 58','填 1、輸出 50','填 5、輸出 80','填 4、輸出 62'], a:2,
      exp:'分析 f(x)：do-while 至少跑一次，迭代累加 x 直到 ans 超出 [0, 10]。\n  若 x>10：第一次 ans=x 即超出，回傳 x。即 f(x) 把 x 翻倍貢獻給 main 中的 x。\n  若 x≤10：累加 x 直到首次大於 10，回傳該值。\n  逐一代入四個選項：\n    填 2：f(2)=12 → x=14 → f(14)=14 → x=28 → f(28)=28 → x=56，輸出 56（不是 58）\n    填 1：f(1)=11 → x=12 → 24 → 48，輸出 48（不是 50）\n    填 5：f(5): ans 跑 5,10,15 → 回傳 15，x = 20 → f(20)=20，x = 40 → f(40)=40，x = 80（>40，跳出），輸出 80 ✓\n    填 4：f(4)=12 → x=16 → 32 → 64，輸出 64（不是 62）\n  只有「填 5、輸出 80」成立。'};
  },
  ()=>{ // switch fall-through 進階（經典題型）
    return {ch:3, cppOnly:true, q:'下列 C 程式輸出為何？',
      code:`int main() {\n  int a = 2;\n  switch(a) {\n    case 1 + 1:\n      printf("A");\n    case 1 + 2:\n      printf("B");\n      break;\n    default:\n      printf("??");\n  }\n  return 0;\n}`,
      opts:['A','B','AB','??'], a:2,
      exp:'case 標籤可以是常數運算式：case 1+1 = case 2、case 1+2 = case 3。\n  a=2 進入 case 2 → 印 "A"。\n  case 2 沒有 break → fall-through 到 case 3 → 印 "B"。\n  case 3 有 break → 跳出。\n  輸出 "AB"'};
  },

  /* --- Ch4 程式檢測風格 --- */
  ()=>{ // 陣列 index 對應（經典題型）
    return {ch:4, cppOnly:true, q:'下列 C 程式片段中，輸入依序為 10, 9, 8, 7, …, 1，執行結束後 <code>num</code> 陣列由 index 0 到 9 的內容為何？',
      code:`int num[10];\nfor (int i = 0; i < 10; i++)\n  scanf("%d", &num[(i + 6) % 10]);`,
      opts:['6, 5, 4, 3, 2, 1, 10, 9, 8, 7','5, 6, 7, 8, 9, 10, 1, 2, 3, 4','10, 9, 8, 7, 6, 5, 4, 3, 2, 1','4, 5, 6, 7, 8, 9, 10, 1, 2, 3'], a:0,
      exp:'每次將輸入值放到 index (i+6)%10：\n  i=0 把 10 放 index 6；i=1 把 9 放 index 7；i=2 把 8 放 index 8；i=3 把 7 放 index 9；\n  i=4 把 6 放 index 0；i=5 把 5 放 index 1；…依此類推。\n  最終 num = [6, 5, 4, 3, 2, 1, 10, 9, 8, 7]'};
  },
  ()=>{ // 字串 ASCII 算術（經典題型）
    return {ch:4, cppOnly:true, q:'下列 C 程式片段執行後，下列敘述何者「正確」？',
      code:`char a[] = {'a','b','c','d','e','f','g','h','i'};\nfor (int i = 0; i < 9; i++)\n  a[i] = a[i] + i * 2;`,
      opts:["a[0] == 'c'","a[3] == 'm'","a[5] == 'p'","a[1] == 'g'"], a:2,
      exp:'每個字元被加上 i×2：\n  a[0] = \'a\'+0 = \'a\'\n  a[1] = \'b\'+2 = \'d\'\n  a[2] = \'c\'+4 = \'g\'\n  a[3] = \'d\'+6 = \'j\'\n  a[4] = \'e\'+8 = \'m\'\n  a[5] = \'f\'+10 = \'p\' ✓\n  a[6] = \'g\'+12 = \'s\'\n  a[7] = \'h\'+14 = \'v\'\n  a[8] = \'i\'+16 = \'y\''};
  },
  ()=>{ // 二維陣列乘法（經典題型）
    return {ch:4, q:'下列 C 程式輸出為何？',
      code:`int s1[2][2] = {{0, 1}, {2, 3}};\nint s2[2][2] = {{4, 3}, {2, 1}};\nfor (int i = 0; i < 2; i++)\n  for (int j = 0; j < 2; j++)\n    printf("%d ", s1[i][j] * s2[j][i]);`,
      opts:['0 2 3 6','2 0 6 3','2 0 3 6','0 2 6 3'], a:3,
      exp:'注意 s2 用 [j][i] 而非 [i][j]！\n  i=0, j=0：s1[0][0]×s2[0][0] = 0×4 = 0\n  i=0, j=1：s1[0][1]×s2[1][0] = 1×2 = 2\n  i=1, j=0：s1[1][0]×s2[0][1] = 2×3 = 6\n  i=1, j=1：s1[1][1]×s2[1][1] = 3×1 = 3\n  輸出 "0 2 6 3"'};
  },
  ()=>{ // 凱薩加密反查（經典字串題）
    return {ch:4, cppOnly:true, q:'下列 C 程式片段中，已知執行 <code>func(s)</code> 後輸出為 "FIHVIU"，則 <code>s</code> 內容為何？',
      code:`void func(char *s) {\n  char mp[] = "IEFGHDJKLMNOPCRSTUVWXYZABQ";\n  int len = strlen(s);\n  for (int i = 0; i < len; i++) {\n    int c = s[i] - 'A';\n    printf("%c", mp[c]);\n  }\n}`,
      opts:['DBFTBS','CBESBR','FIHVIU','CAESAR'], a:3,
      exp:'此函式用 mp 表把 s[i] 替換為 mp[s[i]-\'A\']。\n  反查表（mp 中的字元對應到原字元）：\n    F 在 mp 中位置 2 → 原字元 \'A\'+2 = \'C\'\n    I 在 mp 中位置 0 → \'A\'\n    H 在 mp 中位置 4 → \'E\'\n    V 在 mp 中位置 18 → \'S\'\n    I → \'A\'\n    U 在 mp 中位置 17 → \'R\'\n  輸入字串為 "CAESAR"'};
  },
  ()=>{ // 迴文判斷 debug（經典題型）
    return {ch:4, cppOnly:true, q:'下列函式想要判斷字串是否為迴文，但目前有 bug。應修改哪一行使函式正確？',
      code:`bool isPal(const char *s) {\n  int p = 1;\n  int len = strlen(s);\n  for (int i = 0; i < len/2 - 1; i++) {\n    if (s[i] != s[len - i - 1])\n      p = 0;\n  }\n  return p;\n}`,
      opts:['第 4 行改成 for (int i = 0; i < len/2; i++) {','第 5 行改成 if (s[i] == s[len - i - 1])','程式沒有錯誤','第 6 行改成 p = 1;'], a:0,
      exp:'迴文需檢查 s[i] 與 s[len-1-i] 是否相等，i 應跑到 len/2-1（含）。\n  目前迴圈條件 i < len/2-1 少跑一輪，會漏掉中間檢查。\n  例如 "112111" (len=6)：應檢查 i=0,1,2 三組；現在只跑 i=0,1，漏掉 s[2]=\'2\' vs s[3]=\'1\'。\n  修正：i < len/2'};
  },

  /* --- Ch5 程式檢測風格 --- */
  ()=>{ // 多函式呼叫簡化（經典題型）
    return {ch:5, pyv:{ q:'已知函式定義：<br><code>def op3(i, j): return i * j</code><br><code>def op2(g, h): return g * op3(g, h)</code><br><code>def op1(e, f): return op2(e, f)</code><br>且 <code>a = 1, b = 2, c = 1, d = 2</code>，則下列四個運算式共有幾個「不同」的值？<br>① <code>op1(op2(op3(b, d), c), a)</code><br>② <code>op2(op3(op1(d, c), a), b)</code><br>③ <code>op3(op1(op2(c, a), d), b)</code><br>④ <code>op3(1, op1(op2(b, c), d))</code>' },
      q:'已知函式定義：<br><code>int op3(int i, int j) { return i * j; }</code><br><code>int op2(int g, int h) { return g * op3(g, h); }</code><br><code>int op1(int e, int f) { return op2(e, f); }</code><br>且 <code>a = 1, b = 2, c = 1, d = 2</code>，則下列四個運算式共有幾個「不同」的值？<br>① <code>op1(op2(op3(b, d), c), a)</code><br>② <code>op2(op3(op1(d, c), a), b)</code><br>③ <code>op3(op1(op2(c, a), d), b)</code><br>④ <code>op3(1, op1(op2(b, c), d))</code>',
      code:null,
      opts:['1','2','3','4'], a:2,
      exp:'先簡化邏輯（經典技巧）：\n  op2(g, h) = g × g × h\n  op1(e, f) = e × e × f\n  代入計算：\n  ① op3(b,d)=4 → op2(4,c)=16 → op1(16,a)=256\n  ② op1(d,c)=4 → op3(4,a)=4 → op2(4,b)=32\n  ③ op2(c,a)=1 → op1(1,d)=2 → op3(2,b)=4\n  ④ op2(b,c)=4 → op1(4,d)=32 → op3(1,32)=32\n  值：256, 32, 4, 32 → 共 3 個不同'};
  },
  ()=>{ // 互遞迴執行順序（經典題型）
    return {ch:5, q:'下列 C 程式輸出為何？',
      code:`void f1(int);\nvoid f2(int);\nvoid f1(int i) {\n  if (i < 10) {\n    f2(i - 2);\n    printf("%d ", i);\n  }\n}\nvoid f2(int i) {\n  if (i > 0) {\n    printf("%d ", i);\n    f1(i - 1);\n  }\n}\nint main() {\n  f2(9);\n}`,
      opts:['9 8 6 5 3 2','2 3 5 6 8 9','3 2 5 6 8 9','9 6 3 2 5 8'], a:3,
      exp:'關鍵：f2 是「先印再呼叫」，f1 是「先呼叫再印」。\n  展開呼叫樹：\n    f2(9): 印 9 → f1(8)\n      f1(8): f2(6) → 印 8\n        f2(6): 印 6 → f1(5)\n          f1(5): f2(3) → 印 5\n            f2(3): 印 3 → f1(2)\n              f1(2): f2(0)[終止] → 印 2\n  輸出順序：9 6 3 2 5 8。技巧：畫呼叫樹找出印的時機。'};
  },
  ()=>{ // 帕斯卡三角形遞迴（經典題型）
    return {ch:5, q:'下列遞迴函式呼叫 <code>p(5, 4)</code> 的回傳值為何？',
      code:`int p(int n, int k) {\n  if (k == 0) return 1;\n  else if (k == 1) return n;\n  else return n * p(n - 1, k - 1);\n}`,
      opts:['10','30','120','125'], a:2,
      exp:'追蹤遞迴展開：\n  p(5, 4) = 5 × p(4, 3)\n         = 5 × 4 × p(3, 2)\n         = 5 × 4 × 3 × p(2, 1)\n         = 5 × 4 × 3 × 2（base case k=1，回傳 n=2）\n         = 120'};
  },
  ()=>{ // GCD 多種實作辨錯（經典題型）
    return {ch:5, q:'下列為四個 GCD 函式實作。對測資 <code>(42, 18)</code>，哪一個函式的回傳值與其他三者「不同」？',
      code:`int f1(int a, int b) { // 標準遞迴\n  if (b == 0) return a;\n  return f1(b, a % b);\n}\nint f2(int a, int b) { // 變數操作後遞迴\n  if (b == 0) return a;\n  int c = a % b; a = b; b = c;\n  return f2(a, b);\n}\nint f3(int a, int b) { // 迴圈版本\n  int t = 1;\n  while (t != 0) { t = a % b; a = b; b = t; }\n  return a;\n}\nint f4(int a, int b) { // 可疑實作\n  if (a <= 0 && b <= 0) return b - a;\n  return f4(a - b, a);\n}`,
      opts:['f1','f2','f3','f4'], a:3,
      exp:'f1、f2、f3 都是正確 GCD 實作，gcd(42, 18) = 6。\n  f4 使用「相減」而非「取模」，且終止條件詭異。\n  追蹤 f4(42, 18)：\n    → f4(24, 42) → f4(-18, 24) → f4(-42, -18) → 終止，回傳 -18-(-42) = 24\n  f4 回傳 24，與 6 不同。技巧：直接代入測資比較快。'};
  },
  ()=>{ // 遞迴 debug（經典題型）
    return {ch:5, cppOnly:true, q:'下列遞迴想計算 1×2 + 2×3 + 3×4 + … + 9×10，但目前有錯。應如何修改？',
      code:`int sum(int n) {\n  if (n == 1)\n    return 1;\n  return n * (n - 1) + sum(n - 1);\n}\nint main() {\n  printf("%d", sum(10));\n}`,
      opts:['第 3 行改成 return 0;','第 4 行改成 return (n-1) * n + sum(n - 1);','第 2 行改成 if (n == 2)','程式沒有錯誤'], a:0,
      exp:'目標：1×2 + 2×3 + … + 9×10。\n  遞迴式 n×(n-1) + sum(n-1) 對 n≥2 正確。\n  問題在 base case：n=1 時應回傳 0（不該加入 1×0=0 但目前 base 回傳 1），多算了一個 1。\n  正確修改：n=1 時回傳 0，或 base case 用 n<=1。'};
  },

  /* --- Ch7 程式檢測風格（程式碼追蹤資料結構）--- */
  ()=>{ // 陣列模擬 queue（經典題組）
    return {ch:8, q:'下列 C 程式片段以陣列模擬佇列。執行結束後輸出為何？',
      code:`int Q[30];\nint count = 0, front = 0, back = 0;\nfor (int i = 1; i <= 15; i++) {\n  Q[back] = i;\n  back++;\n}\nwhile (front < back - 1) {\n  int v = Q[front];\n  front++;\n  count++;\n  if (count == 3) {\n    count = 0;\n    Q[back] = v;\n    back++;\n  }\n}\nprintf("%d", Q[front]);`,
      opts:['6','9','12','15'], a:1,
      exp:'初始放入 1..15 至 Q[0..14]，back=15。\n  while 邏輯：每 dequeue 3 個元素，把第 3 個重新 enqueue 到尾端。\n  追蹤新增到 Q 的元素：{3, 6, 9, 12, 15}（第一輪）→ Q[15..19] 為 3,6,9,12,15\n  第二輪 dequeue 5 個（front 從 15 → 20），依規則每 3 個 enqueue 一個：把 9 重新放入 Q[20]\n  最終 front=20、back=21，Q[20]=9，輸出 9。'};
  },
  ()=>{ // 用 stack 計算 postfix（程式追蹤）
    return {ch:8, cppOnly:true, q:'下列 C 程式以陣列模擬堆疊計算後序表示式 "5 3 + 2 *"，最後 stk[0] 的值為何？',
      code:`int stk[10], top = 0;\nchar *expr[] = {"5", "3", "+", "2", "*"};\nfor (int i = 0; i < 5; i++) {\n  char *t = expr[i];\n  if (t[0] >= '0' && t[0] <= '9') {\n    stk[top++] = t[0] - '0';\n  } else {\n    int b = stk[--top];\n    int a = stk[--top];\n    if (t[0] == '+') stk[top++] = a + b;\n    else if (t[0] == '*') stk[top++] = a * b;\n  }\n}\nprintf("%d", stk[0]);`,
      opts:['10','13','16','30'], a:2,
      exp:'追蹤堆疊變化（top 為下一個空位）：\n  push 5: stk=[5], top=1\n  push 3: stk=[5,3], top=2\n  讀 \'+\': b=3, a=5, push 5+3=8: stk=[8], top=1\n  push 2: stk=[8,2], top=2\n  讀 \'*\': b=2, a=8, push 8*2=16: stk=[16], top=1\n  最終 stk[0] = 16'};
  },
  ()=>{ // 二元搜尋程式碼追蹤（程式檢測風格）
    const n = pick([8, 8, 9, 10]);
    const start = rnd(2, 9), step = pick([2, 3, 4, 5]);
    const arr = Array.from({length: n}, (_, i) => start + i * step);
    const target = arr[rnd(0, n - 1)];
    let lo = 0, hi = n - 1, cnt = 0; const trace = [];
    while(lo <= hi){
      const mid = (lo + hi) >> 1; cnt++;
      if(arr[mid] === target){ trace.push(`第${cnt}次：lo=${lo}, hi=${hi}, mid=${mid}, a[${mid}]=${arr[mid]} 命中 → break`); break; }
      if(arr[mid] < target){ trace.push(`第${cnt}次：lo=${lo}, hi=${hi}, mid=${mid}, a[${mid}]=${arr[mid]} < ${target} → lo=${mid+1}`); lo = mid + 1; }
      else { trace.push(`第${cnt}次：lo=${lo}, hi=${hi}, mid=${mid}, a[${mid}]=${arr[mid]} > ${target} → hi=${mid-1}`); hi = mid - 1; }
    }
    const worst = Math.floor(Math.log2(n)) + 1;
    return {ch:7,
      pyv:{ q:`下列二元搜尋程式碼對串列 <code>[${arr.join(', ')}]</code> 搜尋 ${target}，<code>while</code> 迴圈共執行幾次？` },
      q:`下列二元搜尋程式碼對陣列 <code>{${arr.join(', ')}}</code> 搜尋 ${target}，<code>while</code> 迴圈共執行幾次？`,
      code:`int a[] = {${arr.join(', ')}};\nint target = ${target};\nint lo = 0, hi = ${n - 1}, mid;\nwhile (lo <= hi) {\n  mid = (lo + hi) / 2;\n  if (a[mid] == target) break;\n  else if (a[mid] < target) lo = mid + 1;\n  else hi = mid - 1;\n}`,
      ...mk(cnt, [cnt + 1, cnt - 1, worst, n]),
      exp:`追蹤：\n  ${trace.join('\n  ')}\n  共執行 ${cnt} 次。\n  N=${n} 時最壞要 ⌊log₂${n}⌋ + 1 = ${worst} 次，本題的目標剛好在第 ${cnt} 次就被 mid 命中。`};
  },
  ()=>{ // 氣泡排序 pass 數（程式檢測風格）
    const n = rnd(4, 7);
    const arr = shuf(Array.from({length: 9}, (_, i) => i + 1)).slice(0, n);
    // 模擬，算出資料「其實」第幾輪就排好了——那正是常見的誤答
    const w = [...arr]; let sortedAt = n - 1;
    for(let i = 0; i < n - 1; i++){
      let swapped = false;
      for(let j = 0; j < n - 1 - i; j++) if(w[j] > w[j+1]){ [w[j], w[j+1]] = [w[j+1], w[j]]; swapped = true; }
      if(!swapped){ sortedAt = i; break; }
    }
    return {ch:7, pyv:{ q:`下列氣泡排序程式對 <code>[${arr.join(', ')}]</code> 排序。程式執行完畢時，最外層 <code>for</code> 迴圈的本體（一輪 pass）總共被執行了幾次？` },
      q:`下列氣泡排序程式對 <code>{${arr.join(', ')}}</code> 排序。程式執行完畢時，最外層 <code>for</code> 迴圈的本體（一輪 pass）總共被執行了幾次？`,
      code:`int a[] = {${arr.join(', ')}};\nint n = ${n};\nfor (int i = 0; i < n - 1; i++)\n  for (int j = 0; j < n - 1 - i; j++)\n    if (a[j] > a[j+1]) {\n      int t = a[j]; a[j] = a[j+1]; a[j+1] = t;\n    }`,
      ...mk(n - 1, [sortedAt + 1, n, n - 2, 1]),
      exp:`氣泡排序對 n=${n} 個元素，外層 for 跑 n-1=${n - 1} 次（i 從 0 到 ${n - 2}），` +
          `不管資料有沒有提早排好，都會跑完全部 ${n - 1} 輪。\n  這份程式沒有「本輪沒有發生交換就提前結束」的判斷，` +
          `所以就算資料在第 ${sortedAt + 1} 輪就已經排好，答案仍然是 ${n - 1}，不是 ${sortedAt + 1}。`};
  },
  ()=>{ // 樹的前序走訪程式碼追蹤
    return {ch:8, q:'下列為某二元樹的前序走訪。陣列 <code>L</code> 是左子節點索引、<code>R</code> 是右子節點索引（-1 表示無子節點）。輸出為何？',
      code:`int val[7] = {10, 20, 30, 40, 50, 60, 70};\nint L[7] = {1, 3, 5, -1, -1, -1, -1};\nint R[7] = {2, 4, 6, -1, -1, -1, -1};\nvoid preorder(int u) {\n  if (u == -1) return;\n  printf("%d ", val[u]);\n  preorder(L[u]);\n  preorder(R[u]);\n}\nint main() { preorder(0); }`,
      opts:['10 20 40 50 30 60 70','40 20 50 10 60 30 70','40 50 20 60 70 30 10','10 20 30 40 50 60 70'], a:0,
      exp:'前序走訪：根→左子樹→右子樹。\n  樹結構（節點索引 + 值）：\n    0(10)\n    ├─ L: 1(20)\n    │   ├─ L: 3(40)\n    │   └─ R: 4(50)\n    └─ R: 2(30)\n        ├─ L: 5(60)\n        └─ R: 6(70)\n  前序：10 → 20 → 40 → 50 → 30 → 60 → 70'};
  },
  ()=>{ // 程式碼複雜度估算（程式檢測風格）
    const k = rnd(3, 6), n = 2 ** k;
    const terms = Array.from({length: k}, (_, t) => 2 ** t);
    const cnt = terms.reduce((a, b) => a + b, 0);       // = n - 1
    return {ch:7, q:`下列 C 程式片段，<code>cnt</code> 累計多少次？（給定 n = ${n}）`,
      code:`int cnt = 0;\nfor (int i = 1; i < n; i *= 2)\n  for (int j = 0; j < i; j++)\n    cnt++;`,
      pyv:{ q:`下列 Python 程式片段，<code>cnt</code> 累計多少次？（給定 n = ${n}）`,
            code:`cnt = 0\ni = 1\nwhile i < n:\n    for j in range(i):\n        cnt += 1\n    i *= 2` },
      ...mk(cnt, [n, k, n * k, cnt + 1]),
      exp:`外層 i 從 1 一路倍增：${terms.join(', ')}（下一輪 i=${n} 不再進入迴圈）。\n  內層 j 跑 i 次。\n` +
          `  總和 = ${terms.join(' + ')} = ${cnt}\n  一般式：1+2+4+…+2^(k-1) = 2^k - 1，其中 2^k ≥ n。` +
          `本題 n=${n} → cnt = ${n}-1 = ${cnt}。\n  時間複雜度是 O(n)（等比級數），常被誤判成 O(n log n)。`};
  }

,

  /* ============ 資料結構整合題庫（25 題參數化擴充）============ */

  /* --- 鏈結串列 --- */
  ()=>({ ch:8, q:'單向鏈結串列 (Singly Linked List) 中，每個節點包含哪兩個欄位？',
    code:null,
    opts:['資料欄與索引欄','資料欄與指標欄 (next)','鍵值欄與值欄 (key/value)','前指標與後指標 (prev/next)'], a:1,
    exp:'單向鏈結串列節點 = data + next (指向下一個節點的指標)。「前指標與後指標」是雙向鏈結串列 (Doubly Linked List)；「鍵值欄」屬於 hash map。'
  }),
  ()=>({ ch:8, q:'在 C/C++ 中建立鏈結串列新節點時，若沒有將 next 初始化為 <code>nullptr</code>（或 NULL），最可能會產生什麼問題？',
    code:null,
    opts:['編譯錯誤','野指標 (dangling/wild pointer)，存取不合法記憶體','迴圈一定會無窮執行','Stack Overflow'], a:1,
    cppOnly:true,
    exp:'未初始化的指標稱為野指標 (wild pointer)，內容是不可預測的隨機位址，後續走訪時誤判 next≠NULL 會解參考到非法記憶體，導致程式崩潰或未定義行為。'
  }),
  ()=>({ ch:8, q:'下列走訪鏈結串列的程式碼會造成何種錯誤？',
    code:'while (current != NULL) {\n    printf("%d ", current->data);\n    // 此處缺漏\n}',
    opts:['少了 current = current->next，造成無窮迴圈','少了 head = NULL，造成記憶體洩漏','少了 malloc 配置記憶體','沒有錯誤'], a:0,
    cppOnly:true,
    exp:'走訪迴圈內必須更新 current = current->next；否則 current 永遠指向同一個節點、while 條件永真，造成無窮迴圈。'
  }),
  ()=>({ ch:8, q:'環狀鏈結串列 (Circular Linked List) 與單向鏈結串列最大的差異為何？',
    code:null,
    opts:['節點有前後兩個指標','最後一個節點的 next 指向 head 形成環','head 必為 NULL','每個節點儲存兩個 data'], a:1,
    exp:'環狀串列：最後一個節點的 next 不是空的，而是指回 head，形成一個環。走訪時必須以「又回到 head」作為停止條件，否則會無窮迴圈。'
  }),
  ()=>({ ch:8, q:'已知 current 指向鏈結串列中某節點，在它「後面」插入新節點 newNode，正確的程式碼為何？',
    code:null,
    opts:[
      'newNode->next = current; current = newNode;',
      'newNode->next = current->next; current->next = newNode;',
      'current->next = newNode; newNode->next = NULL;',
      'newNode = current->next; current->next = newNode;'
    ], a:1,
    cppOnly:true,
    exp:'兩步：① newNode->next 先接到原本 current 之後；② current->next 改指向 newNode。順序顛倒會丟失 current 後面的鏈結。'
  }),

  /* --- 堆疊 Stack --- */
  ()=>({ ch:8, q:'以陣列實作堆疊 (Stack)，若規定 <code>top</code> 為「目前頂端元素所在的索引」，則空堆疊時 <code>top</code> 的初始值應設為多少？',
    code:null,
    opts:['0','1','-1','MAX_SIZE - 1'], a:2,
    exp:'top 代表頂端元素的索引時，空堆疊沒有任何元素，所以用 -1 表示。第一次 push 先把 top 加 1 變為 0，再寫入 stack[0]，剛好對應陣列的第一格。\n  （另一種作法是讓 top 代表「下一個空位」，那時空堆疊才是 top = 0；本題已指明 top 是頂端元素的索引。）'
  }),
  ()=>{ // 參數化：隨機 3 個 push 值與 pop 次數
    const a=[], used=new Set();
    while(a.length<3){ const v=rnd(1,99); if(!used.has(v)){ used.add(v); a.push(v); } }
    const pops = rnd(1,2);
    // 推入 a[0], a[1], a[2]；pop pops 次後剩餘最上面 = a[2-pops]
    const remainAfter = a.slice(0, 3-pops);
    const topAfter = remainAfter.length ? remainAfter[remainAfter.length-1] : null;
    let extra = (topAfter||0) + rnd(1,5);
    while(used.has(extra)) extra++;
    const wrongs = a.filter(v=>v!==topAfter).concat([extra]);
    const correct = topAfter === null ? '堆疊為空' : String(topAfter);
    const opts = shuf([correct, String(wrongs[0]), String(wrongs[1]), String(wrongs[2])]);
    return {
      ch:8,
      q:`依序執行 <code>push(${a[0]}), push(${a[1]}), push(${a[2]})</code> 後再連續 pop ${pops} 次，此時堆疊頂端的元素為何？`,
      code:null, opts, a: opts.indexOf(correct),
      exp:`LIFO（Last In, First Out）：push 順序 ${a[0]}→${a[1]}→${a[2]}（${a[2]} 在最上面）。pop ${pops} 次依序取出${pops===1?` ${a[2]}`:` ${a[2]} 與 ${a[1]}`}，剩餘堆疊由下到上：${remainAfter.join(',') || '(空)'}，頂端 = ${correct}。`
    };
  },
  ()=>({ ch:8, q:'以陣列實作堆疊，<code>top</code> 為「目前頂端元素」的索引。下列何者是 C/C++ 中正確的 <code>pop()</code> 函式本體（取出並回傳頂端元素）？',
    code:'int stack[100];\nint top;   // top 為目前頂端元素的索引（空堆疊時為 -1）',
    opts:[
      'return stack[++top];',
      'return stack[top--];',
      'return stack[top];',
      'top--; return stack[top];'
    ], a:1,
    cppOnly:true,
    exp:'stack[top--] 是「後置遞減」：先讀取 stack[top] 當作回傳值，再執行 top-- 讓 top 減 1。等價於 int v = stack[top]; top--; return v;。\n  其餘選項：stack[++top] 會先把 top 加 1，讀到頂端「上面」還沒放資料的位置；return stack[top] 沒有把 top 減 1，元素並未被取出；top--; return stack[top]; 回傳的是原頂端「下面」那一個元素。'
  }),

  /* --- 佇列 Queue --- */
  ()=>({ ch:8, q:'下列關於 Stack 與 Queue 的比較，何者「錯誤」？',
    code:null,
    opts:[
      'Stack 為 LIFO、Queue 為 FIFO',
      'Stack 的 push 與 Queue 的 enqueue 都從同一端操作',
      'Queue 的 dequeue 從 front 取出',
      'Stack 的 pop 從 top 取出'
    ], a:1,
    exp:'Stack 的 push/pop 都在 top（同一端）；Queue 的 enqueue 在 rear、dequeue 在 front（不同端）。所以「都從同一端操作」是錯誤的。'
  }),
  ()=>({ ch:8, q:'以陣列實作線性佇列 (Queue)：初始 <code>front = 0</code>、<code>rear = -1</code>，enqueue 時先把 <code>rear</code> 加 1 再放入，dequeue 時取出 <code>Q[front]</code> 後把 <code>front</code> 加 1。當 <code>front &gt; rear</code> 時表示什麼狀態？',
    code:null,
    opts:['佇列已滿 (overflow)','佇列為空 (underflow)','佇列剛初始化','front 和 rear 設定錯誤'], a:1,
    exp:'佇列內的元素是 Q[front] ~ Q[rear]，元素個數 = rear − front + 1。\n  初始 front=0、rear=-1，個數為 0（空）。之後每 dequeue 一次 front 加 1；當所有元素都被取出時 front 會變成 rear + 1，也就是 front > rear，代表佇列為空，此時再 dequeue 就是 underflow。'
  }),
  ()=>({ ch:8, q:'下列關於佇列 (Queue) 的敘述，何者「正確」？',
    code:null,
    opts:[
      'Enqueue 從 front 加入、Dequeue 從 rear 取出',
      'Enqueue 從 rear 加入、Dequeue 從 front 取出',
      'Enqueue 與 Dequeue 均從 front 操作',
      'Enqueue 與 Dequeue 均從 rear 操作'
    ], a:1,
    exp:'FIFO（First In, First Out）原則：新元素從尾端 (rear) 加入、最舊元素從前端 (front) 取出，先進先出。'
  }),

  /* --- 二元樹 (Binary Tree) --- */
  ()=>{ // 參數化：父→左子節點 index
    const p = rnd(2, 12);
    const correct = 2 * p;
    const opts = shuf([String(correct), String(correct+1), String(p+1), String(Math.floor(p/2))]);
    return {
      ch:8,
      q:`在以陣列儲存的二元樹中（index 從 1 開始），若某節點 index 為 <strong>${p}</strong>，其左子節點 index 為何？`,
      code:null, opts, a: opts.indexOf(String(correct)),
      exp:`陣列儲存二元樹（root 從 index 1）的公式：\n  左子節點 = 父 × 2 = ${p} × 2 = ${correct}\n  右子節點 = 父 × 2 + 1 = ${correct+1}\n  父節點 = ⌊子 / 2⌋`
    };
  },
  ()=>{ // 參數化：父→右子節點
    const p = rnd(2, 12);
    const correct = 2 * p + 1;
    const opts = shuf([String(correct), String(2*p), String(2*p+2), String(p+1)]);
    return {
      ch:8,
      q:`在以陣列儲存的二元樹中（index 從 1 開始），若某節點 index 為 <strong>${p}</strong>，其右子節點 index 為何？`,
      code:null, opts, a: opts.indexOf(String(correct)),
      exp:`右子節點公式：父 × 2 + 1 = ${p} × 2 + 1 = ${correct}。`
    };
  },
  ()=>{ // 參數化：子→父節點
    const c = rnd(4, 25);
    const correct = Math.floor(c / 2);
    const opts = shuf([String(correct), String(c-1), String(2*c), String(2*c+1)]);
    return {
      ch:8,
      q:`在以陣列儲存的二元樹中（index 從 1 開始），若子節點 index 為 <strong>${c}</strong>，其父節點 index 為何？`,
      code:null, opts, a: opts.indexOf(String(correct)),
      exp:`父節點公式：⌊子 / 2⌋ = ⌊${c} / 2⌋ = ${correct}（除以 2 後無條件捨去小數）。`
    };
  },
  ()=>{
    // 形狀固定（方便畫圖），五個標籤隨機指派；走訪結果照樹算
    const [r, lc, rc, ll, lr] = shuf(['A','B','C','D','E','F','G']).slice(0, 5);
    const t = { v:r, l:{ v:lc, l:{v:ll,l:null,r:null}, r:{v:lr,l:null,r:null} }, r:{ v:rc, l:null, r:null } };
    const ino = inOf(t).join(' ');
    const diagram = `          ${r}\n         / \\\n        ${lc}   ${rc}\n       / \\\n      ${ll}   ${lr}`;
    return { ch:8, q:`對下圖二元樹進行<strong>中序走訪 (inorder traversal)</strong>，結果為何？<br><pre style="font-family:monospace;line-height:1.4">${diagram}</pre>`,
      code:null,
      ...mk(ino, seqWrongs(ino, [preOf(t).join(' '), postOf(t).join(' '), inOf(t).reverse().join(' '), [r,lc,rc,ll,lr].join(' ')])),
      exp:`中序 = 左 → 根 → 右。從 ${r} 出發先往左子樹 ${lc} 走到底，印 ${ll}，回來印 ${lc}，再印 ${lr}；` +
          `左子樹走完才印根 ${r}；最後走右子樹印 ${rc}。輸出：${ino}`};
  },
  ()=>{
    const labels = shuf(['A','B','C','D','E','F']);
    const t = treeFrom(labels);
    const pre = preOf(t).join(' '), ino = inOf(t).join(' '), post = postOf(t).join(' ');
    return { ch:8, q:`已知某二元樹的前序走訪為 <code>${pre}</code>、中序走訪為 <code>${ino}</code>，則後序走訪為何？`,
      code:null,
      ...mk(post, seqWrongs(post, [pre, ino, postOf(t).reverse().join(' '), inOf(t).reverse().join(' ')])),
      exp:`前序第一個 ${preOf(t)[0]} 是根；中序裡它左邊那一段是左子樹、右邊那一段是右子樹，兩段再各自遞迴還原。` +
          `後序是「左→右→根」，所以是 ${post}。`};
  },
  ()=>({ ch:8, q:'下列關於二元搜尋樹 (BST) 中序走訪的敘述，何者正確？',
    code:null,
    opts:[
      '結果為遞減排列',
      '結果為遞增排列',
      '結果為隨機排列',
      '結果必與前序走訪相同'
    ], a:1,
    exp:'BST 性質：左子樹所有值 < 根 < 右子樹所有值。中序走訪 (左→根→右) 剛好按大小順序，因此產生由小到大遞增的序列。此為 常考性質。'
  }),

  /* --- 堆積 Heap --- */
  ()=>({ ch:8, q:'最大堆 (Max-Heap) 一定滿足下列哪一性質？',
    code:null,
    opts:[
      '左子節點 > 右子節點',
      '根節點 (root) 是整棵樹的最大值',
      '中序走訪結果為遞增',
      '是一棵二元搜尋樹 (BST)'
    ], a:1,
    exp:'Max-Heap 規則：每個父節點 ≥ 自己的子節點。因此根節點是全樹最大值。但 Heap 不規範左右子節點誰大誰小，也不是 BST。'
  }),
  ()=>{ // 參數化：heap index 父節點
    const c = rnd(3, 20);
    const correct = Math.floor(c / 2);
    const opts = shuf([String(correct), String(2*c), String(c-1), String(2*c+1)]);
    return {
      ch:8,
      q:`Heap 以陣列儲存且 index 從 1 開始。若某節點 index 為 <strong>${c}</strong>，其父節點的 index 為何？`,
      code:null, opts, a: opts.indexOf(String(correct)),
      exp:`Heap 與一般陣列儲存的二元樹相同：父 = ⌊子 / 2⌋ = ⌊${c} / 2⌋ = ${correct}。`
    };
  },
  ()=>{
    const heap = heapInsertAll(shuf(Array.from({length: 12}, (_, i) => i + 1)).slice(0, 7));
    const after = heapDeleteMax(heap);
    const fmt = a => '[' + a.join(', ') + ']';
    const noSift = [heap[heap.length - 1], ...heap.slice(1, -1)];   // 忘記下移
    const dropLast = heap.slice(0, -1);                              // 誤刪最後一個
    const keepRoot = heap.slice(0, -1);
    return { ch:8, q:`對 Max-Heap <code>${fmt(heap)}</code> 執行一次 <code>deleteMax()</code> 後，陣列內容為何？`,
      code:null,
      ...mk(fmt(after), seqWrongs(fmt(after), [fmt(noSift), fmt(dropLast), fmt([...after.slice(0, -1), after[0]]), fmt(keepRoot)])),
      exp:`deleteMax 三步：① 取走根節點 ${heap[0]}（最大值）。② 把最後一個元素 ${heap[heap.length - 1]} 搬到根。` +
          `③ 對它做下移：跟兩個子節點中較大的那個比，比較小就交換，一路往下到位。結果是 ${fmt(after)}。`};
  },

  /* --- DFS / BFS / Graph --- */
  ()=>({ ch:8, q:'DFS（深度優先搜尋）的底層通常使用何種資料結構？',
    code:null,
    opts:['Queue (佇列)','Stack (堆疊) 或遞迴','Heap (堆積)','Hash Table (雜湊表)'], a:1,
    exp:'DFS 用遞迴實作時，呼叫堆疊 (Call Stack) 就是 DFS 的底層 Stack。改寫成迭代版本則需明確用 Stack 模擬。BFS 才用 Queue。'
  }),
  ()=>({ ch:8, q:'BFS（廣度優先搜尋）在「無權重圖」上找到的路徑有何性質？',
    code:null,
    opts:[
      '路徑最長',
      '保證為邊數最少的最短路徑',
      'DFS 一定比 BFS 短',
      '沒有任何保證'
    ], a:1,
    exp:'BFS 以「層」為單位向外擴散，第一次到達某頂點時所經過的邊數一定最少。因此在無權重圖中保證找到最短路徑（以邊數計）。加權圖則需 Dijkstra。'
  }),
  ()=>({ ch:8, q:'在 DFS 或 BFS 的圖形走訪中，<code>visited</code> 陣列的主要作用為何？',
    code:null,
    opts:[
      '記錄走訪順序時間戳',
      '避免重複訪問同一頂點造成無窮迴圈',
      '儲存邊的權重',
      '記錄每個頂點的度數 (degree)'
    ], a:1,
    exp:'圖形可能有環 (cycle)，若不標記已訪問頂點，走訪到環時會無限循環。visited 確保每個頂點只進入一次，演算法才能在 O(V+E) 內完成。'
  }),
  ()=>({ ch:8, q:'無向圖以鄰接矩陣 (adjacency matrix) 表示時，下列哪一性質一定成立？',
    code:null,
    opts:[
      '對角線元素全為 1',
      '矩陣關於主對角線對稱：matrix[i][j] == matrix[j][i]',
      '所有元素必為 0 或 1',
      '以上皆是'
    ], a:1,
    exp:'無向圖中 A-B 與 B-A 是同一條邊，故 matrix[i][j] = matrix[j][i]（對稱）。對角線通常為 0（無自環）。加權圖的元素可為任意數，不限 0/1。'
  }),
  ()=>({ ch:8, q:'下列關於資料結構的敘述，哪一項「錯誤」？',
    code:null,
    opts:[
      '陣列 (Array) 是靜態線性資料結構',
      'Stack 只能從 top 端存取',
      'BST 的中序走訪結果為遞增排列',
      'BFS 通常以 Stack 實作'
    ], a:3,
    exp:'BFS 使用 Queue（佇列）實作 — 因為要先處理較早被加入的頂點。Stack 是 DFS 的底層資料結構。其他三項敘述皆正確。'
  }),
  ()=>{ // 參數化：完全圖邊數
    const n = rnd(5, 12);
    const correct = n * (n - 1) / 2;
    const opts = shuf([String(correct), String(n*n), String(n*(n-1)), String(n+1)]);
    return {
      ch:8,
      q:`一個有 <strong>n = ${n}</strong> 個頂點的「完全無向圖」（每對頂點之間都有邊），共有幾條邊？`,
      code:null, opts, a: opts.indexOf(String(correct)),
      exp:`完全無向圖：每個頂點與其他 n−1 個頂點都相連。\n  總邊數 = n(n−1)/2 = ${n} × ${n-1} / 2 = ${correct}\n  除以 2 是因為無向圖中 A-B 與 B-A 是同一條邊。`
    };
  },
  ()=>({ ch:8, q:'下列何者「不屬於」線性資料結構？',
    code:null,
    opts:['陣列 (Array)','佇列 (Queue)','二元樹 (Binary Tree)','堆疊 (Stack)'], a:2,
    exp:'線性資料結構：元素依序排列，每元素有唯一前驅與後繼，如 Array / Linked List / Stack / Queue。\n  非線性資料結構：有層級或網狀關係，如 Tree（含 BST、Heap）和 Graph。'
  }),

  /* --- 鏈結串列操作複雜度 --- */
  ()=>({ ch:8, q:'下列鏈結串列操作中，哪一項的時間複雜度為 O(1)？',
    code:null,
    opts:[
      '搜尋特定資料值',
      '已知前一節點，插入新節點',
      '排序整個串列',
      '存取第 n 個位置的元素'
    ], a:1,
    exp:'已知前一節點 prev 時，插入只需改兩個指標：\n  newNode->next = prev->next;\n  prev->next = newNode;\n常數步驟，O(1)。\n  其餘操作：搜尋 O(n)、存取第 n 個 O(n)、排序 O(n log n) 以上。',
    pyv:{ exp:'已知前一節點 prev 時，插入只需改兩個參考：\n  new_node.next = prev.next\n  prev.next = new_node\n常數步驟，O(1)。\n  其餘操作：搜尋 O(n)、存取第 n 個 O(n)、排序 O(n log n) 以上。' }
  }),

  /* --- Push/Pop 序列追蹤（參數化）--- */
  ()=>{ // 參數化：push 序列 + pop 全部，問輸出
    const a=[], used=new Set();
    while(a.length<3){ const v=rnd(1,9); if(!used.has(v)){ used.add(v); a.push(v); } }
    const reversed = [...a].reverse().join(' ');
    const opts = shuf([
      reversed,
      a.join(' '),
      `${a[1]} ${a[2]} ${a[0]}`,
      `${a[0]} ${a[2]} ${a[1]}`
    ]);
    return {
      ch:8,
      q:`執行以下程式片段後，輸出順序為何？`,
      code:`push(${a[0]}); push(${a[1]}); push(${a[2]});\nprintf("%d ", pop());\nprintf("%d ", pop());\nprintf("%d", pop());`,
      opts, a: opts.indexOf(reversed),
      exp:`LIFO：堆疊由下到上依序為 ${a[0]}, ${a[1]}, ${a[2]}。連續三次 pop 依序取出最上面：${a[2]} → ${a[1]} → ${a[0]}。輸出：${reversed}`
    };
  }

,
  /* ============ 基礎入門題（超簡單）============ */

  // 整數加法
  ()=>{
    const a=rnd(1,20), b=rnd(1,20), c=a+b;
    const pool=[c+1,c-1,c+2,a*b,a+b+1].filter(v=>v!==c&&v>0);
    const w=shuf([...new Set(pool)]).slice(0,3);
    const opts=shuf([String(c),...w.map(String)]);
    return {ch:2, q:'下列程式碼的輸出為何？',
      code:`int a = ${a};\nint b = ${b};\nprintf("%d", a + b);`,
      opts, a:opts.indexOf(String(c)),
      exp:`a 的值是 ${a}，b 的值是 ${b}。\na + b = ${a} + ${b} = ${c}。\nprintf 印出 ${c}。`};
  },
  // 整數減法
  ()=>{
    const b=rnd(1,9), a=b+rnd(5,20), c=a-b;
    const pool=[c+1,c-1,a+b,a,b].filter(v=>v!==c);
    const w=shuf([...new Set(pool)]).slice(0,3);
    const opts=shuf([String(c),...w.map(String)]);
    return {ch:2, q:'下列程式碼的輸出為何？',
      code:`int a = ${a};\nint b = ${b};\nprintf("%d", a - b);`,
      opts, a:opts.indexOf(String(c)),
      exp:`a = ${a}，b = ${b}。\na - b = ${a} - ${b} = ${c}。\n輸出 ${c}。`};
  },
  // 整數乘法
  ()=>{
    const a=rnd(2,9), b=rnd(2,9), c=a*b;
    const pool=[c+1,c-1,a+b,c+a,c-a].filter(v=>v!==c&&v>0);
    const w=shuf([...new Set(pool)]).slice(0,3);
    const opts=shuf([String(c),...w.map(String)]);
    return {ch:2, q:'下列程式碼的輸出為何？',
      code:`int a = ${a};\nint b = ${b};\nprintf("%d", a * b);`,
      opts, a:opts.indexOf(String(c)),
      exp:`a = ${a}，b = ${b}。\na * b = ${a} × ${b} = ${c}。\n輸出 ${c}。`};
  },
  // 整數除法
  ()=>{
    const b=rnd(2,5), q0=rnd(2,8), a=q0*b+rnd(1,b-1);
    const trunc=Math.floor(a/b);
    const pool=[trunc+1,trunc-1,a,b,trunc*b].filter(v=>v!==trunc&&v>=0);
    const w=shuf([...new Set(pool)]).slice(0,3);
    const opts=shuf([String(trunc),...w.map(String)]);
    return {ch:2, pyv:{ q:'Python 的 <code>//</code> 是整數除法（只取整數商），下列程式碼的輸出為何？',
        exp:`a = ${a}，b = ${b}。\n${a} ÷ ${b} 的實際結果約為 ${(a/b).toFixed(2)}。\n// 只保留整數商，所以 ${a} // ${b} = ${trunc}。\n輸出 ${trunc}。\n（如果寫成單一斜線 a / b，Python 會得到帶小數的 float。）` },
      q:'C++ 整數除法會捨去小數，下列程式碼的輸出為何？',
      code:`int a = ${a};\nint b = ${b};\nprintf("%d", a / b);`,
      opts, a:opts.indexOf(String(trunc)),
      exp:`a = ${a}，b = ${b}。\n${a} ÷ ${b} 的實際結果約為 ${(a/b).toFixed(2)}。\nC++ 整數除法只保留整數部分，小數去掉，所以結果是 ${trunc}。\n輸出 ${trunc}。`};
  },
  // 取餘數
  ()=>{
    const b=rnd(2,7), q0=rnd(2,6), r=rnd(1,b-1), a=b*q0+r;
    const pool=[r+1,r-1,b,Math.floor(a/b),r+b].filter(v=>v!==r&&v>=0);
    const w=shuf([...new Set(pool)]).slice(0,3);
    const opts=shuf([String(r),...w.map(String)]);
    return {ch:2, q:'% 是取餘數運算，下列程式碼的輸出為何？',
      code:`int a = ${a};\nint b = ${b};\nprintf("%d", a % b);`,
      opts, a:opts.indexOf(String(r)),
      exp:`% 是取餘數。\n${a} ÷ ${b} = ${q0} 餘 ${r}。\n所以 ${a} % ${b} = ${r}，輸出 ${r}。\n(驗算：${b} × ${q0} + ${r} = ${a} ✓)`};
  },
  // 變數賦值
  ()=>{
    const val=rnd(5,99);
    const pool=[val+1,val-1,0,val*2,val+10].filter(v=>v!==val&&v>=0);
    const w=shuf([...new Set(pool)]).slice(0,3);
    const opts=shuf([String(val),...w.map(String)]);
    return {ch:2, q:'下列程式碼執行後，輸出的值是多少？',
      code:`int x = ${val};\nprintf("%d", x);`,
      opts, a:opts.indexOf(String(val)),
      exp:`第一行：把 ${val} 存入變數 x。\n第二行：printf 印出 x 的內容。\n因為 x = ${val}，輸出 ${val}。`};
  },
  // 布林 AND
  ()=>{
    const cases=[['true','true','true'],['true','false','false'],['false','true','false'],['false','false','false']];
    const [p,q2,ans]=cases[rnd(0,3)];
    const opts=['true','false','true && false','false && false'];
    const a=opts.indexOf(ans);
    const cap = s => s === 'true' ? 'True' : 'False';
    return {ch:2, q:`邏輯運算 <code>${p} && ${q2}</code>（AND）的結果是？`,
      pyv:{ q:`邏輯運算 <code>${cap(p)} and ${cap(q2)}</code>（AND）的結果是？`,
            opts:['True','False','True and False','False and False'],
            exp:`and 的規則：兩邊都是 True 才是 True，有任一邊是 False 結果就是 False。\n左邊：${cap(p)}，右邊：${cap(q2)}。\n${p==='true'&&q2==='true'?'兩邊都是 True，結果：True。':'至少一邊是 False，結果：False。'}\n答案：${cap(ans)}。` },
      code:null, opts, a,
      exp:`&&（AND）規則：兩邊都是 true 才是 true，有任一邊是 false 結果就是 false。\n左邊：${p}，右邊：${q2}。\n${p==='true'&&q2==='true'?'兩邊都是 true，結果：true。':'至少一邊是 false，結果：false。'}\n答案：${ans}。`};
  },
  // 布林 OR
  ()=>{
    const cases=[['true','true','true'],['true','false','true'],['false','true','true'],['false','false','false']];
    const [p,q2,ans]=cases[rnd(0,3)];
    const opts=['true','false','true || false','false || false'];
    const a=opts.indexOf(ans);
    const cap = s => s === 'true' ? 'True' : 'False';
    return {ch:2, q:`邏輯運算 <code>${p} || ${q2}</code>（OR）的結果是？`,
      pyv:{ q:`邏輯運算 <code>${cap(p)} or ${cap(q2)}</code>（OR）的結果是？`,
            opts:['True','False','True or False','False or False'],
            exp:`or 的規則：任一邊是 True 結果就是 True；兩邊都是 False 才是 False。\n左邊：${cap(p)}，右邊：${cap(q2)}。\n${p==='true'||q2==='true'?'至少有一邊是 True，結果：True。':'兩邊都是 False，結果：False。'}\n答案：${cap(ans)}。` },
      code:null, opts, a,
      exp:`||（OR）規則：任一邊是 true 結果就是 true；兩邊都是 false 才是 false。\n左邊：${p}，右邊：${q2}。\n${p==='true'||q2==='true'?'至少有一邊是 true，結果：true。':'兩邊都是 false，結果：false。'}\n答案：${ans}。`};
  },
  // 簡單 if
  ()=>{
    // 確保 va !== vb 且選項不重複
    let va=rnd(1,15), vb=rnd(1,20);
    while(va===vb) vb=rnd(1,20);
    const bigger=Math.max(va,vb), smaller=Math.min(va,vb);
    const correct=String(bigger);
    // 固定用四個預設選項，確保唯一
    const candidates=[bigger+1,bigger-1,smaller,va+vb];
    const seen=new Set([bigger]);
    const wrongs=[];
    for(const c of candidates){
      if(!seen.has(c)&&c>0){seen.add(c);wrongs.push(c);}
      if(wrongs.length===3) break;
    }
    // 不足補充
    let extra=100;
    while(wrongs.length<3){if(!seen.has(extra)){seen.add(extra);wrongs.push(extra);}extra++;}
    const opts=shuf([correct,...wrongs.map(String)]);
    return {ch:3, q:'下列程式碼的輸出為何？',
      code:`int a = ${va};\nint b = ${vb};\nif (a > b) {\n    printf("%d", a);\n} else {\n    printf("%d", b);\n}`,
      opts, a:opts.indexOf(correct),
      exp:`a = ${va}，b = ${vb}。\n判斷 a > b？ ${va} > ${vb}？ ${va>vb?'成立！':'不成立！'}\n→ 執行${va>vb?'if':'else'}區塊，印出 ${bigger}。\n這個程式的目的：印出 a 和 b 中比較大的那個。`};
  },
  // for 迴圈計數
  ()=>{
    const n=rnd(3,8);
    const pool=[n+1,n-1,0,n*2,n+2].filter(v=>v!==n&&v>=0);
    const w=shuf([...new Set(pool)]).slice(0,3);
    const opts=shuf([String(n),...w.map(String)]);
    return {ch:3, q:'下列程式碼中，printf 總共會執行幾次？',
      code:`for (int i = 1; i <= ${n}; i++) {\n    printf("*");\n}`,
      opts, a:opts.indexOf(String(n)),
      exp:`i 從 1 開始，條件 i <= ${n}，每次加 1。\n${Array.from({length:n},(_,k)=>`  i=${k+1}：${k+1}<=${n}？成立 → 印 *`).join('\n')}\n  i=${n+1}：${n+1}<=${n}？不成立 → 停止。\n共 ${n} 次。`,
      pyv:{ exp:`range(1, ${n+1}) 會依序產生 1, 2, …, ${n}（不含 ${n+1}），共 ${n} 個數。\n${Array.from({length:n},(_,k)=>`  i=${k+1} → 印 *`).join('\n')}\n迴圈本體執行 ${n} 次，所以 print 也執行 ${n} 次。` }};
  },
  // while 倒數
  ()=>{
    const start=rnd(3,7);
    const pool=[start+1,start-1,0,start*2].filter(v=>v!==start&&v>=0);
    const w=shuf([...new Set(pool)]).slice(0,3);
    const opts=shuf([String(start),...w.map(String)]);
    return {ch:3, q:'下列程式碼中，printf 總共執行幾次？',
      code:`int i = ${start};\nwhile (i > 0) {\n    printf("%d", i);\n    i = i - 1;\n}`,
      opts, a:opts.indexOf(String(start)),
      exp:`i 從 ${start} 開始，條件 i > 0，每次減 1。\n${Array.from({length:start},(_,k)=>`  i=${start-k}：>0 成立 → 印出，i 變 ${start-k-1}`).join('\n')}\n  i=0：0>0 不成立 → 停止。\n共 ${start} 次。`};
  },
  // 累加迴圈
  ()=>{
    const n=rnd(3,6), total=n*(n+1)/2;
    const pool=[total+1,total-1,n,n*n].filter(v=>v!==total&&v>0);
    const w=shuf([...new Set(pool)]).slice(0,3);
    const opts=shuf([String(total),...w.map(String)]);
    return {ch:3, q:'下列程式碼執行後，sum 的值為何？',
      code:`int sum = 0;\nfor (int i = 1; i <= ${n}; i++) {\n    sum = sum + i;\n}`,
      opts, a:opts.indexOf(String(total)),
      exp:`sum 從 0 開始，每次把 i 加進去。\n${Array.from({length:n},(_,k)=>{const cur=(k+1)*(k+2)/2;const prev=k*(k+1)/2;return`  i=${k+1}：sum = ${prev} + ${k+1} = ${cur}`;}).join('\n')}\n最終 sum = ${total}。`};
  },

  /* --- 第5章 挑戰：遞迴（Python 也適用，答案一律由模擬算出） --- */
  ()=>{ // 互遞迴：兩個函式互相呼叫
    const N = rnd(5, 9), K = rnd(2, 4);
    const f = n => n <= 0 ? 1 : n + g(n - 1);
    const g = n => n <= 0 ? 0 : f(Math.floor(n / 2)) * K;
    const v = f(N);
    return {ch:5, q:`下列兩個互相呼叫的遞迴函式，<code>f(${N})</code> 的回傳值為何？`,
      code:`int g(int n);\nint f(int n) {\n  if (n <= 0) return 1;\n  return n + g(n - 1);\n}\nint g(int n) {\n  if (n <= 0) return 0;\n  return f(n / 2) * ${K};\n}\nint main() { printf("%d", f(${N})); }`,
      pyv:{ q:`下列兩個互相呼叫的遞迴函式，<code>f(${N})</code> 的回傳值為何？`,
            code:`def f(n):\n    if n <= 0: return 1\n    return n + g(n - 1)\n\ndef g(n):\n    if n <= 0: return 0\n    return f(n // 2) * ${K}\n\nprint(f(${N}))` },
      ...mk(v, [N + K, v + K, v - K, N * K, v + 1]),
      exp:`互遞迴要一層一層往下代，不能只看單一個函式。\n  f(${N}) = ${N} + g(${N - 1})\n` +
          `  g(n) 會再把問題丟回 f(n/2)（整數除法），所以規模是對半縮小的。\n  一路代到 n <= 0 的終止條件再往回算，得到 ${v}。`};
  },
  ()=>{ // 遞迴呼叫次數（樸素費氏遞迴為什麼慢）
    const N = rnd(5, 11);
    let cnt = 0;
    const fib = n => { cnt++; return n < 2 ? n : fib(n - 1) + fib(n - 2); };
    const val = fib(N), calls = cnt;
    return {ch:5, q:`下列樸素費氏遞迴，呼叫 <code>fib(${N})</code> 的過程中 <code>fib</code> 總共被呼叫幾次（含最外層那一次）？`,
      code:`int cnt = 0;\nint fib(int n) {\n  cnt++;\n  if (n < 2) return n;\n  return fib(n - 1) + fib(n - 2);\n}\nint main() { fib(${N}); printf("%d", cnt); }`,
      pyv:{ q:`下列樸素費氏遞迴，呼叫 <code>fib(${N})</code> 的過程中 <code>fib</code> 總共被呼叫幾次（含最外層那一次）？`,
            code:`cnt = 0\n\ndef fib(n):\n    global cnt\n    cnt += 1\n    if n < 2: return n\n    return fib(n - 1) + fib(n - 2)\n\nfib(${N})\nprint(cnt)` },
      ...mk(calls, [N, val, 2 * N, calls - 1, calls + 1]),
      exp:`每一次呼叫都會再長出兩個子呼叫，所以呼叫次數是指數成長，不是 ${N} 次。\n` +
          `  實際上 fib(${N}) 的回傳值是 ${val}，但 fib 被呼叫了 ${calls} 次——同一個子問題被重算了很多遍。\n` +
          `  這正是要改用記憶化（memoization）或 DP 的理由：次數會從 ${calls} 降到 ${N + 1} 左右。`};
  },
  ()=>{ // 遞迴做進位反轉
    const B = pick([2, 3, 8]), N = rnd(20, 200);
    const h = n => n === 0 ? 0 : h(Math.floor(n / B)) * 10 + n % B;
    const v = h(N);
    const digits = N.toString(B);
    return {ch:5, q:`下列遞迴函式中，<code>h(${N})</code> 的回傳值為何？`,
      code:`int h(int n) {\n  if (n == 0) return 0;\n  return h(n / ${B}) * 10 + n % ${B};\n}\nint main() { printf("%d", h(${N})); }`,
      pyv:{ q:`下列遞迴函式中，<code>h(${N})</code> 的回傳值為何？`,
            code:`def h(n):\n    if n == 0: return 0\n    return h(n // ${B}) * 10 + n % ${B}\n\nprint(h(${N}))` },
      ...mk(v, [N, Number(String(v).split('').reverse().join('')), v * 10, v + 1]),
      exp:`這個遞迴把 n 一直除以 ${B}、把餘數接在後面，等於把 ${N} 轉成 ${B} 進位之後，` +
          `用十進位的位數把它「印」出來。\n  ${N} 的 ${B} 進位是 ${digits}，所以回傳 ${v}。\n` +
          `  注意是先遞迴再乘 10 加餘數，所以位數是從高位排到低位，順序不會反過來。`};
  },

  /* === Ch6 指標（Python 版）===
     指標在 Python 不存在，但「名字指向物件」這組觀念是對應的：
     參照、可變性、淺拷貝、is 與 == 的差別。這些只在 Python 模式出現。 */
  ()=>{ // 兩個名字指向同一個 list
    const a = [rnd(1,9), rnd(1,9), rnd(1,9)];
    const i = rnd(0,2), v = rnd(10,99);
    const after = [...a]; after[i] = v;
    const o = mk(`[${after.join(', ')}]`, [`[${a.join(', ')}]`, `[${v}]`, 'None']);
    return {ch:6, pyOnly:true, q:'下列 Python 程式輸出為何？',
      code:`a = [${a.join(', ')}]\nb = a\nb[${i}] = ${v}\nprint(a)`,
      opts:o.opts, a:o.a,
      exp:`b = a 不是複製，兩個名字指向同一個 list。改 b[${i}] 等於改 a[${i}]，所以 a 變成 [${after.join(', ')}]。`};
  },
  ()=>{ // 切片會產生新的 list
    const a = [rnd(1,9), rnd(1,9), rnd(1,9)];
    const i = rnd(0,2), v = rnd(10,99);
    const o = mk(`[${a.join(', ')}]`, [`[${a.map((x,k)=>k===i?v:x).join(', ')}]`, `[${v}]`, 'None']);
    return {ch:6, pyOnly:true, q:'下列 Python 程式輸出為何？',
      code:`a = [${a.join(', ')}]\nb = a[:]\nb[${i}] = ${v}\nprint(a)`,
      opts:o.opts, a:o.a,
      exp:`a[:] 會複製出一個新的 list，b 和 a 是兩個不同的物件。改 b 不影響 a，所以 a 仍是 [${a.join(', ')}]。`};
  },
  ()=>{ // 傳 list 進函式會改到原本的
    const a = [rnd(1,9), rnd(1,9), rnd(1,9)];
    const v = rnd(10,99);
    const o = mk(`[${[...a, v].join(', ')}]`, [`[${a.join(', ')}]`, `[${v}]`, 'None']);
    return {ch:6, pyOnly:true, q:'下列 Python 程式輸出為何？',
      code:`def add(lst):\n    lst.append(${v})\n\na = [${a.join(', ')}]\nadd(a)\nprint(a)`,
      opts:o.opts, a:o.a,
      exp:`函式參數拿到的是同一個 list 物件的參照。append 直接改那個物件，所以外面的 a 也跟著變。`};
  },
  ()=>{ // 重新綁定不會影響呼叫端
    const a = [rnd(1,9), rnd(1,9)];
    const o = mk(`[${a.join(', ')}]`, ['[99]', '[]', 'None']);
    return {ch:6, pyOnly:true, q:'下列 Python 程式輸出為何？',
      code:`def reset(lst):\n    lst = [99]\n\na = [${a.join(', ')}]\nreset(a)\nprint(a)`,
      opts:o.opts, a:o.a,
      exp:`lst = [99] 是把參數這個名字重新指到新物件，呼叫端的 a 仍然指著原本的 list，所以沒有改變。\n想改到外面要用 lst[:] = [99] 或 lst.clear() 這種「改物件內容」的寫法。`};
  },
  ()=>{ // 不可變物件：整數傳進函式不會被改
    const n = rnd(2,9);
    const o = mk(String(n), [String(n+1), String(n*2), 'None']);
    return {ch:6, pyOnly:true, q:'下列 Python 程式輸出為何？',
      code:`def inc(x):\n    x = x + 1\n\nn = ${n}\ninc(n)\nprint(n)`,
      opts:o.opts, a:o.a,
      exp:`整數是不可變物件，x = x + 1 產生新的整數並讓 x 指過去，外面的 n 沒有被動到。`};
  },
  ()=>{ // 淺拷貝：巢狀 list 的內層仍共用
    const inner = [rnd(1,9), rnd(1,9)];
    const v = rnd(10,99);
    const o = mk(`[[${v}, ${inner[1]}], [${inner.join(', ')}]]`,
                 [`[[${inner.join(', ')}], [${inner.join(', ')}]]`, `[[${v}, ${inner[1]}]]`, 'None']);
    return {ch:6, pyOnly:true, q:'下列 Python 程式輸出為何？',
      code:`import copy\na = [[${inner.join(', ')}], [${inner.join(', ')}]]\nb = copy.copy(a)\nb[0][0] = ${v}\nprint(a)`,
      opts:o.opts, a:o.a,
      exp:`copy.copy 是淺拷貝：外層 list 是新的，但內層的兩個 list 仍與 a 共用。改 b[0][0] 會一起改到 a[0][0]。\n要完全獨立得用 copy.deepcopy。`};
  },
  ()=>{ // 深拷貝
    const inner = [rnd(1,9), rnd(1,9)];
    const v = rnd(10,99);
    const o = mk(`[[${inner.join(', ')}], [${inner.join(', ')}]]`,
                 [`[[${v}, ${inner[1]}], [${inner.join(', ')}]]`, `[[${v}, ${inner[1]}]]`, 'None']);
    return {ch:6, pyOnly:true, q:'下列 Python 程式輸出為何？',
      code:`import copy\na = [[${inner.join(', ')}], [${inner.join(', ')}]]\nb = copy.deepcopy(a)\nb[0][0] = ${v}\nprint(a)`,
      opts:o.opts, a:o.a,
      exp:`deepcopy 連內層一起複製，b 與 a 完全獨立，改 b 不會動到 a。`};
  },
  ()=>{ // is 與 == 的差別
    const a = [rnd(1,9), rnd(1,9)];
    const cases = [
      {code:`a = [${a.join(', ')}]\nb = [${a.join(', ')}]\nprint(a == b, a is b)`, ans:'True False',
       exp:`== 比的是內容，兩個 list 內容一樣所以 True；is 比的是不是同一個物件，這裡是兩個分別建立的 list，所以 False。`},
      {code:`a = [${a.join(', ')}]\nb = a\nprint(a == b, a is b)`, ans:'True True',
       exp:`b = a 讓兩個名字指向同一個物件，內容當然一樣，也確實是同一個物件，所以兩個都是 True。`},
    ];
    const C = pick(cases);
    const o = mk(C.ans, ['True False','True True','False False','False True'].filter(x=>x!==C.ans));
    return {ch:6, pyOnly:true, q:'下列 Python 程式輸出為何？', code:C.code, opts:o.opts, a:o.a, exp:C.exp};
  },
  ()=>{ // 可變的預設參數
    const v = rnd(1,5), w = rnd(6,9);
    const o = mk(`[${v}, ${w}]`, [`[${w}]`, `[${v}]`, 'None']);
    return {ch:6, pyOnly:true, q:'下列 Python 程式輸出為何？',
      code:`def f(x, lst=[]):\n    lst.append(x)\n    return lst\n\nf(${v})\nprint(f(${w}))`,
      opts:o.opts, a:o.a,
      exp:`預設參數只在定義函式時建立一次，之後每次呼叫都共用同一個 list。第一次呼叫放進 ${v}，第二次再放 ${w}，所以得到 [${v}, ${w}]。\n正確寫法是 lst=None，進函式再判斷 if lst is None: lst = []。`};
  },
  ()=>{ // 用 * 複製巢狀 list 的陷阱
    const n = rnd(2,4), v = rnd(10,99);
    const row = Array(n).fill(0);
    const bad = Array(n).fill(null).map(()=>[v, ...row.slice(1)]);
    const o = mk(`[${bad.map(r=>`[${r.join(', ')}]`).join(', ')}]`,
                 [`[[${v}, ${row.slice(1).join(', ')}], ${Array(n-1).fill(`[${row.join(', ')}]`).join(', ')}]`,
                  `[${Array(n).fill(`[${row.join(', ')}]`).join(', ')}]`, 'None']);
    return {ch:6, pyOnly:true, q:'下列 Python 程式輸出為何？',
      code:`g = [[0] * ${n}] * ${n}\ng[0][0] = ${v}\nprint(g)`,
      opts:o.opts, a:o.a,
      exp:`[[0]*${n}] * ${n} 只建立了一個內層 list，再把同一個參照重複 ${n} 次。改 g[0][0] 等於把每一列的第一格都改掉。\n要各自獨立得用 [[0] * ${n} for _ in range(${n})]。`};
  },
];

/* 套用 _setAns 後處理 */
function applyPostFix(q){ if(q._setAns){ return q._setAns(q); } return q; }

/* ============ 生成 1000+ 衍生題庫 ============ */
/* ============ 章節知識庫（用於生成超詳細解析） ============ */
const CH_INFO = {
  2: {
    name: '基礎概念',
    concept: '本章重點：進位轉換（二/八/十/十六進位）、運算子優先順序、資料型別與型別轉換、位元運算（&|^~<<>>）、邏輯運算與短路求值。',
    tips: '解題訣竅：\n  1. 進位轉換：二進位轉十進位用「位元×2的次方」相加；十六進位轉用「位元×16的次方」。\n  2. 運算子優先序口訣：括號 > 一元(!、~、++、--) > 乘除取餘 > 加減 > 位移(<< >>) > 比較(< > <= >=) > 相等(== !=) > 位元AND > 位元XOR > 位元OR > 邏輯AND(&&) > 邏輯OR(||) > 賦值(=)。\n  3. 整數除法會截斷小數：7/2 = 3 不是 3.5；要小數需強制轉型 (double)7/2。\n  4. 位元AND常用於「遮罩」、OR用於「設定旗標」、XOR用於「翻轉」、左移=×2、右移=÷2。',
    pitfall: '常見陷阱：\n  ⚠️ && 與 & 不同：&& 是邏輯運算回傳 0/1；& 是位元運算逐位 AND。\n  ⚠️ (int)d 是截斷不是四捨五入：(int)7.9 = 7，不是 8。\n  ⚠️ 二進位轉換時容易把位元方向搞錯——最右邊是 2^0。\n  ⚠️ 短路求值：a || b 若 a 為真，b 就不會被執行（可能漏掉副作用）。',
    extend: '延伸知識：位元運算的實用技巧——判斷奇偶用 n&1、判斷 2 的次方用 (n&(n-1))==0、交換兩數不用暫存變數可用 XOR：a^=b; b^=a; a^=b;。十六進位常見於 MAC 位址、HTML 顏色（#RRGGBB）、記憶體位址。'
  },
  3: {
    name: '流程控制',
    concept: '本章重點：for/while/do-while 三種迴圈、if-else if-else 多重判斷、switch-case 多重分支、break（中止迴圈）與 continue（跳到下次迴圈）、巢狀迴圈次數計算。',
    tips: '解題訣竅：\n  1. for 迴圈執行次數：for(i=a; i<b; i+=s) 執行 ⌈(b-a)/s⌉ 次；i<=b 時則執行 ⌊(b-a)/s⌋+1 次。\n  2. 巢狀迴圈總次數＝外層次數 × 內層次數（若內層相依於外層 i，則是 1+2+...+n = n(n+1)/2）。\n  3. switch 沒有 break 會「fall-through」連續執行下一個 case，直到遇到 break 或 } 為止。\n  4. do-while 無論條件如何「至少執行一次」；while 則可能一次都不執行。',
    pitfall: '常見陷阱：\n  ⚠️ for(i=0; i<=n; i++) 與 for(i=0; i<n; i++) 差 1 次——前者執行 n+1 次。\n  ⚠️ continue 在 for 中仍會執行 i++，但在 while 中可能造成無窮迴圈（如果 i++ 在 continue 後面）。\n  ⚠️ switch 忘記 break 是經典考點，要逐 case 追蹤輸出。\n  ⚠️ break 只跳出最內一層迴圈，多層巢狀要用 flag 或 goto。',
    extend: '延伸知識：巢狀迴圈時間複雜度通常為 O(n²)（如氣泡排序）；三層巢狀為 O(n³)（如三維陣列走訪）。while(1)+break 適合條件複雜或多出口的情境。Collatz 數列（3n+1 問題）是經典 while 題型。'
  },
  4: {
    name: '陣列字串',
    concept: '本章重點：一維與二維陣列的宣告/存取、陣列位址計算公式、字串以 \\0 結尾的特性、字串長度（strlen）與佔用空間（sizeof）的差別、字串/陣列函式（strlen、strcpy、strcmp）。',
    tips: '解題訣竅：\n  1. C 陣列下標從 0 開始：int a[n] 合法範圍是 a[0] ~ a[n-1]。\n  2. 二維陣列位址公式（列優先）：&a[i][j] = base + (i × 行數 + j) × sizeof(元素)。\n  3. strlen 不算結尾 \\0，所以 strlen("ABC") = 3；sizeof 算到 \\0，所以 sizeof("ABC") = 4。\n  4. char s[] = "ABC" 佔 4 byte；對角線元素為 a[0][0], a[1][1], ..., a[n-1][n-1]。',
    pitfall: '常見陷阱：\n  ⚠️ 越界存取 a[n] 不會被 C 阻止，但會印出垃圾值或覆蓋其他變數。\n  ⚠️ sizeof 與 strlen 容易混淆：char s[100] = "Hi"; sizeof(s)=100, strlen(s)=2。\n  ⚠️ 二維陣列位址別用「行優先」算（C/C++ 是列優先）。\n  ⚠️ char *s 與 char s[] 雖看似相同，前者指向唯讀區可能不能修改。',
    extend: '延伸知識：字串相關常見題型——反轉字串（雙指標）、判斷回文（首尾比對）、計算子字串出現次數。排序常結合陣列：氣泡 O(n²)、快排 O(n log n) 平均、合併排序 O(n log n) 穩定。'
  },
  5: {
    name: '函式範疇',
    concept: '本章重點：函式定義與呼叫、傳值（pass by value）vs 傳址（pass by reference）、區域變數 vs 全域變數、static 靜態變數的記憶體生命週期、遞迴函式的設計與終止條件。',
    tips: '解題訣竅：\n  1. 傳值：函式內參數是「副本」，修改不影響呼叫端的原變數。\n  2. 傳址：用 int *p 接位址，*p = 新值；呼叫端要寫 func(&a)。\n  3. static 變數：跨多次函式呼叫保留值，初始化只發生一次；常用於計數器。\n  4. 遞迴必須有「基底條件」（base case），否則 stack overflow。例：f(0)=1, f(n)=n*f(n-1)。',
    pitfall: '常見陷阱：\n  ⚠️ 區域變數的初值未定義（垃圾值）；全域變數預設為 0。\n  ⚠️ 傳整個陣列其實是傳「指標」，所以函式內修改會影響外面（陣列特例）。\n  ⚠️ 函式內宣告的 static 變數，下次呼叫時保留上次的值，不會重新初始化。\n  ⚠️ 遞迴呼叫深度太深會 stack overflow（每呼叫一次都占用 stack frame）。',
    extend: '延伸知識：尾遞迴（tail recursion）可被編譯器優化為迴圈，但 C 不保證。費氏數列遞迴版本是 O(2^n)（極慢），改用 memoization 或 DP 可降為 O(n)。函式指標可作為參數傳遞（如 qsort 的比較函式）。'
  },
  6: {
    name: '指標',
    concept: '本章重點：指標宣告（int *p）、取位址運算子（&）、解參考運算子（*）、指標算術（p++ 移動 sizeof(指向型別) 個 byte）、雙重指標（int **pp）、指標與陣列的關係。',
    tips: '解題訣竅：\n  1. 宣告 int *p = &a; 則 p 是 a 的位址，*p 是 a 的值，&p 是 p 自己的位址。\n  2. 對 int 型指標 p++ 不是加 1 byte，而是加 sizeof(int) = 4 byte。\n  3. 陣列名 a 等同於 &a[0]，所以 *(a+i) === a[i]。\n  4. 雙重指標 **pp：pp 是位址的位址，*pp 是中間指標，**pp 是最終值。',
    pitfall: '常見陷阱：\n  ⚠️ 野指標（wild pointer）：指標宣告後沒指定有效位址就解參考，造成程式崩潰。\n  ⚠️ 空指標解參考：int *p = NULL; *p = 5; 立即 segmentation fault。\n  ⚠️ p+1 移動的 byte 數依「指向型別」而定，不是固定 1。\n  ⚠️ const int *p（指向不可變的 int）與 int * const p（指標本身不變）容易混淆。',
    extend: '延伸知識：指標核心用途——函式傳址（修改實參）、動態記憶體配置（malloc/free）、函式指標（callback）、資料結構（鏈結串列、樹）。記憶體管理：malloc 配置後必須 free，否則 memory leak。'
  },
  7: {
    name: '資料結構與演算法',
    concept: '本章重點：資料結構（堆疊 Stack、佇列 Queue、鏈結串列 Linked List、二元樹/BST、堆積 Heap、雜湊表 Hash Table、圖 Graph 的鄰接矩陣/鄰接串列）、演算法（線性/二元搜尋、排序：氣泡/選擇/插入/快排/合併/堆積/計數、遞迴與分治、動態規劃 DP、貪婪、回溯、BFS/DFS、最短路徑、最小生成樹 MST）、時間/空間複雜度（Big-O、Big-Ω、Big-Θ）。',
    tips: '解題訣竅：\n  1. 堆疊 LIFO、佇列 FIFO；DFS 用堆疊（或遞迴），BFS 用佇列。\n  2. 完美二元樹高度 h（根為 0）共有 2^(h+1)-1 個節點、2^h 個葉節點；完全二元樹陣列表示：父=⌊i/2⌋、左=2i、右=2i+1。\n  3. 二元搜尋必須先排序：每次砍半，時間 O(log n)。比較排序最壞下界 Ω(n log n)（決策樹證明）。\n  4. 排序複雜度：氣泡/插入/選擇 O(n²)；快排/合併/堆積 O(n log n)；快排最壞 O(n²)；計數/基數可 O(n+k) 但屬非比較排序。\n  5. 河內塔 N 盤需 2^N - 1 步；DP 將指數遞迴降為多項式（如費氏 O(2^n) → O(n)）。\n  6. 常見主定理結果：T(n)=2T(n/2)+n → O(n log n)；T(n)=T(n/2)+1 → O(log n)。',
    pitfall: '常見陷阱：\n  ⚠️ 二元搜尋對未排序資料完全錯誤——必須先排序。\n  ⚠️ 快排「平均」O(n log n) 但「最壞」O(n²)（已排序且固定取首/尾為 pivot、或元素全相同）。\n  ⚠️ Max-Heap 只保證「父≥子」，並不規定左右子樹大小關係，也不是 BST。\n  ⚠️ 鏈結串列無法隨機存取（要 O(n) 走訪），因此不能直接二元搜尋。\n  ⚠️ Big-O 只看最高次項並忽略係數：O(3n² + 5n log n + 100n) = O(n²)。\n  ⚠️ 遞迴的空間複雜度＝呼叫深度（佔用 stack）；C 不保證尾遞迴優化。',
    extend: '延伸知識：排序穩定性——氣泡、插入、合併「穩定」；快排、選擇、堆積「不穩定」。動態規劃兩大必要條件：重疊子問題 + 最佳子結構（背包、LCS、編輯距離）。圖演算法：BFS/DFS 走訪、Dijkstra 單源最短路徑（非負邊）、Bellman-Ford（允許負邊）、Floyd-Warshall 全點對最短路徑、Kruskal/Prim 最小生成樹。比較排序下界 Ω(n log n) 用決策樹證明；非比較排序如 Counting/Radix/Bucket Sort 可達 O(n+k)。'
  }
};

/* Python 模式專用的章節知識庫（語法與行為以 Python 3 為準） */
const CH_INFO_PY = {
  2: {
    name: '基礎概念',
    concept: '本章重點：進位轉換（二/八/十/十六進位）、運算子優先順序、資料型別與型別轉換（int()、float()）、位元運算（& | ^ ~ << >>）、邏輯運算（and / or / not）與短路求值。',
    tips: '解題訣竅：\n  1. 進位轉換：二進位轉十進位用「位元×2的次方」相加；十六進位用「位元×16的次方」。可用 bin()、hex()、int("1010", 2) 驗算。\n  2. 運算子優先序（高→低）：括號 > 次方 ** > 正負號與 ~ > * / // % > + - > 位移 << >> > 位元 & > 位元 ^ > 位元 | > 比較（== != < > <= >=）> not > and > or。\n  3. / 是「真除法」，結果一定是 float：7 / 2 = 3.5；// 是「整數除法」：7 // 2 = 3；% 取餘數：7 % 2 = 1。\n  4. 位元 & 常用於「遮罩」、| 用於「設定旗標」、^ 用於「翻轉」、左移 1 位 = ×2、右移 1 位 = 整除 2。',
    pitfall: '常見陷阱：\n  ⚠️ and / or 是邏輯運算；& / | 是位元運算，兩者不同。\n  ⚠️ int(d) 是「截斷小數」不是四捨五入：int(7.9) = 7；要四捨五入請用 round()。\n  ⚠️ 7 / 2 得到 3.5（float）；想要整數商要寫 7 // 2。\n  ⚠️ 二進位轉換時容易把位元方向搞錯——最右邊是 2^0。\n  ⚠️ 短路求值：a or b 若 a 為真，b 就不會被計算。',
    extend: '延伸知識：判斷奇偶可用 n & 1 或 n % 2；判斷 2 的次方可用 (n & (n-1)) == 0。Python 交換兩數可以直接寫 a, b = b, a。十六進位常見於 MAC 位址、HTML 顏色（#RRGGBB）、記憶體位址。'
  },
  3: {
    name: '流程控制',
    concept: '本章重點：for 與 while 迴圈、range() 的範圍、if / elif / else 多重判斷、break（中止迴圈）與 continue（跳到下一輪）、巢狀迴圈次數計算。',
    tips: '解題訣竅：\n  1. range(a, b) 產生 a, a+1, …, b-1（不含 b），共 b-a 個；range(a, b, s) 每次加 s，共 ⌈(b-a)/s⌉ 個；range(n) 等於 range(0, n)。\n  2. 巢狀迴圈總次數＝外層次數 × 內層次數（若內層範圍相依於外層 i，則是 1+2+...+n = n(n+1)/2）。\n  3. Python 沒有 do-while，常用 while True: … 搭配「條件不成立就 break」來做「至少執行一次」的迴圈。\n  4. if / elif / else 由上而下檢查，只會執行第一個成立的分支。',
    pitfall: '常見陷阱：\n  ⚠️ range(1, n) 不含 n；要包含 n 必須寫 range(1, n + 1)，差 1 次是最常見的錯。\n  ⚠️ continue 在 while 迴圈中若寫在「更新變數」之前，可能造成無窮迴圈。\n  ⚠️ break 只跳出最內一層迴圈。\n  ⚠️ Python 以「縮排」決定程式區塊，縮排不同邏輯就不同。',
    extend: '延伸知識：巢狀迴圈時間複雜度通常為 O(n²)（如氣泡排序）；三層巢狀為 O(n³)。while True 搭配 break 適合條件複雜或多個出口的情境。Collatz 數列（3n+1 問題）是經典 while 題型。'
  },
  4: {
    name: '陣列字串',
    concept: '本章重點：串列（list）的建立與索引、二維串列（串列中的串列）、字串的索引與長度 len()、走訪串列與字串。',
    tips: '解題訣竅：\n  1. 索引從 0 開始：長度為 n 的串列，合法索引是 0 ~ n-1；a[-1] 代表最後一個元素。\n  2. 二維串列 a[i][j]：i 是列、j 是行；主對角線為 a[0][0], a[1][1], …；反對角線為 a[i][n-1-i]。\n  3. len("ABC") = 3；Python 字串沒有結尾的 \\0，長度就是字元數。\n  4. 走訪時可用 for i in range(len(a)) 取索引，或 for x in a 直接取元素。',
    pitfall: '常見陷阱：\n  ⚠️ 索引超出範圍（如 a[n]）會直接出現 IndexError。\n  ⚠️ 字串是「不可變」的：s[0] = "x" 會出錯，要改字元得先轉成 list 或重新組出新字串。\n  ⚠️ b = a 只是讓兩個名字指向同一個串列，改 b 也會改到 a；要複製請用 a.copy() 或 a[:]。\n  ⚠️ 二維串列別用 [[0]*m]*n 建立，那會讓每一列都是同一個串列。',
    extend: '延伸知識：字串常見題型——反轉（s[::-1]）、判斷回文（首尾比對）、計算字元出現次數（s.count()）。排序常結合串列：氣泡 O(n²)、快排 O(n log n) 平均、合併排序 O(n log n) 穩定；Python 內建的 sorted() 為穩定排序。'
  },
  5: {
    name: '函式範疇',
    concept: '本章重點：函式定義（def）與呼叫、參數傳遞（不可變物件 vs 可變物件）、區域變數 vs 全域變數、遞迴函式的設計與終止條件。',
    tips: '解題訣竅：\n  1. 把 int、float、str 這類「不可變」的值傳進函式，在函式內重新指定參數，不會影響呼叫端的變數。\n  2. 把 list 這類「可變」物件傳進函式，在函式內修改其內容（如 a[0] = 9、a.append()），呼叫端也會看到改變。\n  3. 函式內要「重新指定」全域變數必須先宣告 global；只讀取則不用。\n  4. 遞迴必須有「基底條件」（base case），否則會超過最大遞迴深度。例：f(0)=1, f(n)=n*f(n-1)。',
    pitfall: '常見陷阱：\n  ⚠️ 函式沒有寫 return 時，回傳的是 None。\n  ⚠️ 在函式內對某個名字做指定（x = …），x 就會被當成區域變數，不會改到同名的全域變數。\n  ⚠️ 傳入 list 後在函式內修改內容會影響外面；但在函式內把參數整個重新指定（a = [1, 2]）則不會。\n  ⚠️ 遞迴太深會出現 RecursionError（預設上限約 1000 層）。',
    extend: '延伸知識：費氏數列的純遞迴版本是 O(2^n)（極慢），改用記憶化（memoization，例如 functools.lru_cache）或 DP 可降為 O(n)。函式本身也是物件，可以當作參數傳給另一個函式（如 sorted 的 key）。'
  }
};

function buildDetailedExp(q){
  const info = (q.lang === 'python' && CH_INFO_PY[q.ch]) ? CH_INFO_PY : CH_INFO;
  const ch = info[q.ch] || {name:'', concept:'', tips:'', pitfall:'', extend:''};
  const ansIdx  = q.a;
  const ansLetter = String.fromCharCode(65 + ansIdx);
  const ansText   = q.opts[ansIdx];

  // 錯誤選項列表（只列出，不做有風險的猜測）
  const wrongLines = q.opts.map((opt, i) => {
    if(i === ansIdx) return null;
    const L = String.fromCharCode(65 + i);
    return `（${L}）${opt}　→ 錯誤，請對照上方解題步驟確認`;
  }).filter(Boolean).join('\n');

  // 解題步驟——把 q.exp 裡的分行整理成有編號的格式
  const steps = (q.exp || '').split('\n').filter(s=>s.trim()).map((s,i)=>`${i+1}. ${s.trim()}`).join('\n');

  return [
    '【本題考點】',
    ch.concept || '—',
    '',
    '【解題步驟】',
    steps || (q.exp || ''),
    '',
    '【正確答案】',
    `✅ （${ansLetter}）${ansText}`,
    '',
    '【其他選項說明】',
    wrongLines,
    '',
    '【解題關鍵提示】',
    ch.tips || '—',
    '',
    '【常見錯誤陷阱】',
    ch.pitfall || '—',
    '',
    '【延伸觀念】',
    ch.extend || '—',
  ].join('\n');
}


/* ============ 出題前的結構檢查與語言本地化 ============ */
/* 題目必須：有題幹、恰 4 個不重複且非空的選項、答案索引合法、有解析 */
function isWellFormed(q){
  if(!q || typeof q.q !== 'string' || !q.q.trim()) return false;
  if(!Array.isArray(q.opts) || q.opts.length !== 4) return false;
  if(q.opts.some(o => typeof o !== 'string' || !o.trim() || /NaN|undefined/.test(o))) return false;
  if(new Set(q.opts.map(o => o.trim())).size !== 4) return false;
  if(!Number.isInteger(q.a) || q.a < 0 || q.a > 3) return false;
  if(typeof q.exp !== 'string' || !q.exp.trim()) return false;
  return true;
}

/* 產生指定語言的題目呈現版本。
   產生器可用 pyv:{q, code, opts, exp} 提供 Python 專用的題幹／程式碼／選項／解析
   （opts 需與原 opts 同順序，答案索引不變）；未提供 code 時由 toPython 自動轉換。 */
function localizeQuestion(q, lang){
  const item = {...q, lang};
  delete item.pyv; delete item._setAns;
  if(lang === 'python'){
    const v = q.pyv || {};
    if(v.q != null) item.q = v.q;
    if(v.opts != null) item.opts = [...v.opts];
    if(v.exp != null) item.exp = v.exp;
    // pyOnly 的題目本來就是用 Python 寫的，再丟進 C→Python 轉換器會被改壞
    item.pyCode = q.code ? (v.code != null ? v.code : (q.pyOnly ? q.code : toPython(q.code))) : null;
    const fix = s => String(s)
      .replace(/下列\s*C(?:\+\+)?\s*(程式|函式)/g, '下列 Python $1')
      .replace(/\bprintf\b/g, 'print');
    item.q = fix(item.q);
    item.exp = fix(item.exp);
  } else {
    item.opts = [...item.opts];
    item.q = item.q.replace(/下列\s*C\s*(程式|函式)/g, '下列 C++ $1');
  }
  return item;
}

/* ============ 生成衍生題庫 ============ */
/* 難度一律逐題判斷：同一個產生器會依隨機出來的數值產生不同難度的題目，
   只用「取樣一次」判斷會讓難度篩選幾乎失效（挑戰級尤其明顯）。 */
function generateDerived(count, chFilter, lang, diff){
  lang = lang || 'cpp';

  // 產生器依章節分桶（章節與語言適用性是固定的，取樣一次即可判斷）
  const byCh = {};
  GEN.forEach((g, gi) => {
    let sample;
    try { sample = g(); } catch(e){ return; }
    if(!sample || typeof sample.ch !== 'number') return;
    if(chFilter && sample.ch !== chFilter) return;
    if(lang === 'python' && sample.cppOnly) return;
    if(lang !== 'python' && sample.pyOnly) return;
    (byCh[sample.ch] = byCh[sample.ch] || []).push({ g, gi });
  });
  const chapters = Object.keys(byCh).map(Number).sort((a,b)=>a-b);
  if(chapters.length === 0) return [];

  const out = [], seen = new Set();

  // 產生一題；不合格回傳 null。難度在轉換語言與組詳解之前就先判斷，省掉大量無用功。
  const tryOne = (ch, g, gi) => {
    let q;
    try { q = applyPostFix(g()); } catch(e){ return null; }
    if(q.ch !== ch) return null;
    if(q.a < 0 || q.a > 3) return null;
    if(lang === 'python' && q.cppOnly) return null;
    if(lang !== 'python' && q.pyOnly) return null;
    if(diff && difficultyOf(q) !== diff) return null;
    const item = localizeQuestion(q, lang);
    if(lang === 'python' && item.pyCode && hasCResidue(item.pyCode)) return null;
    if(!isWellFormed(item)) return null;
    // 打亂選項順序，讓同一題型能產生多種排列
    const correctText = item.opts[item.a];
    item.opts = shuf(item.opts);
    item.a = item.opts.indexOf(correctText);
    const fp = item.ch+'|'+item.q+'|'+(item.code||'')+'|'+[...item.opts].sort().join(',');
    if(seen.has(fp)) return null;
    seen.add(fp);
    item.id = 'D'+(out.length+1);
    item.gen = gi;            // 記住題型，抽考卷時用來避免同題型重複
    item.derived = true;
    item.detailedExp = buildDetailedExp(item);
    return item;
  };

  // 第一輪：各章節平均配額，章節內輪流換產生器，讓題型分散
  const share = Math.ceil(count / chapters.length);
  for(const ch of chapters){
    const gens = shuf(byCh[ch]);
    let added = 0, attempts = 0;
    const maxAttempts = Math.max(share * 25, 150);
    while(added < share && attempts < maxAttempts && out.length < count){
      const { g, gi } = gens[attempts % gens.length];
      attempts++;
      const item = tryOne(ch, g, gi);
      if(item){ out.push(item); added++; }
    }
  }

  // 第二輪：某些章節在這個難度幾乎出不了題時，總數會不足，
  // 由還出得了題的章節補滿，避免整份考卷題數不夠
  let guard = 0;
  while(out.length < count && guard < count * 25){
    const ch = chapters[guard % chapters.length];
    const gens = byCh[ch];
    guard++;
    const { g, gi } = gens[rnd(0, gens.length-1)];
    const item = tryOne(ch, g, gi);
    if(item) out.push(item);
  }

  return shuf(out);
}

/* ============ STATE ============ */
let G = {
  user:null,
  auth:null,            // { id, email, name, picture, role, approval_status } 或 null＝未登入
  lang:'cpp',          // 'cpp' or 'python'
  diff:2,              // 1=輕鬆, 2=簡單, 3=超難
  examState:null,
  exams:[],
};
const SK = 'hs_prog_test_v1';

/* ============ Google 登入 / 後端 API ============ */
// 請把下面換成你自己在 Google Cloud Console 建立的 OAuth 用戶端 ID
// （與後端 .env 的 GOOGLE_CLIENT_ID 必須是同一組）
const GOOGLE_CLIENT_ID = '586994056708-6ueqkep6onvpahulvjgee4jkh60cf5f5.apps.googleusercontent.com';
const API_BASE = ''; // 同一來源（後端同時提供靜態網站與 API），留空即可

async function apiFetch(path, opts={}, _retried=false){
  const res = await fetch(API_BASE + path, { credentials:'include', headers:{'Content-Type':'application/json'}, ...opts });
  let body = null;
  try{ body = await res.json(); }catch(e){}
  if(!res.ok){
    const err = new Error((body && body.error) || ('HTTP '+res.status)); err.status = res.status; err.body = body;
    // 前端明明顯示已登入（G.auth 有值），卻收到 401「請先登入」：常見於 Render 免費方案
    // 冷啟動剛醒來/連線剛恢復的瞬間。先重新確認一次 session，若仍有效就自動重試一次，
    // 避免使用者看到誤導性的錯誤訊息還得手動重新整理頁面。
    if(res.status === 401 && !_retried && G.auth && !path.startsWith('/api/auth/')){
      await new Promise(r=>setTimeout(r, 700));
      try{
        const me = await apiFetch('/api/auth/me', {}, true);
        G.auth = me; G.user = me.name;
      }catch(e2){
        G.auth = null; G.user = '考生';
        renderUserWrap(); applyAuthVisibility(); showCover();
        throw err;
      }
      return apiFetch(path, opts, true);
    }
    throw err;
  }
  return body;
}

function initGoogleSignIn(){
  if(typeof google === 'undefined' || !google.accounts) { setTimeout(initGoogleSignIn, 300); return; }
  google.accounts.id.initialize({ client_id: GOOGLE_CLIENT_ID, callback: onGoogleCredential });
  renderUserWrap();
}

async function onGoogleCredential(response){
  try{
    const user = await apiFetch('/api/auth/google', { method:'POST', body: JSON.stringify({ credential: response.credential }) });
    G.auth = user;
    G.user = user.name;
    toast('登入成功：' + user.name);
    renderUserWrap();
    applyAuthVisibility();
    enterAfterAuth();
  }catch(e){
    toast('登入失敗，請重試');
  }
}

async function checkSession(){
  try{
    const user = await apiFetch('/api/auth/me');
    G.auth = user;
    G.user = user.name;
  }catch(e){
    /* 503 代表伺服器連不上資料庫，不是這個人沒登入。
       以前兩種都當成沒登入，學生會被丟回登入畫面——他明明登入著，
       再點一次 Google 登入也一樣失敗（那也要資料庫），卡死又沒有說明。
       TiDB 與 Render 的免費方案都會休眠，一早第一個人很容易遇到。 */
    if(e.status === 503){ showWaking(); return; }
    G.auth = null;
    G.user = '考生';
  }
  renderUserWrap();
  applyAuthVisibility();
  // 封面頁 + 登入才進入主畫面：已有有效 session 就直接跳過封面，否則留在封面頁
  if(G.auth) enterAfterAuth(); else showCover();
}

/* 系統正在喚醒：說明狀況並自動重試，不要把人丟回登入畫面 */
let _wakeTries = 0;
function showWaking(){
  const el = document.getElementById('waking');
  if(el) el.classList.remove('hidden');
  const txt = document.getElementById('waking-txt');
  _wakeTries++;
  if(txt) txt.textContent = _wakeTries > 1 ? `還在喚醒中…（第 ${_wakeTries} 次嘗試）` : '';
  // 免費方案冷啟動大約數十秒，每 5 秒自己試一次，最多兩分鐘
  if(_wakeTries <= 24) setTimeout(retryWaking, 5000);
  else if(txt) txt.textContent = '等太久了，請重新整理頁面，或稍後再來。';
}
async function retryWaking(){
  try{
    const user = await apiFetch('/api/auth/me');
    G.auth = user; G.user = user.name;
    _wakeTries = 0;
    document.getElementById('waking')?.classList.add('hidden');
    renderUserWrap(); applyAuthVisibility(); enterAfterAuth();
  }catch(e){
    if(e.status === 503){ showWaking(); return; }
    // 不是資料庫問題了，照原本的流程走
    _wakeTries = 0;
    document.getElementById('waking')?.classList.add('hidden');
    G.auth = null; G.user = '考生';
    renderUserWrap(); applyAuthVisibility(); showCover();
  }
}

async function doLogout(){
  try{ await apiFetch('/api/auth/logout', { method:'POST' }); }catch(e){}
  /* 把這台電腦上的作答痕跡清掉。
     學校電腦教室是共用的：前一個人登出後若進度還留在 localStorage，
     下一個人一進來就會看到「要不要接著考」，而且接的是別人的卷。
     考試中途登出時也一併取消自動跳題的計時器。 */
  clearTimeout(_autoNext);
  clearExamProgress();
  G.examState = null;
  G.auth = null;
  G.user = '考生';
  renderUserWrap();
  applyAuthVisibility();
  navTo('exam'); // 重置到預設分頁，避免下次登入直接停在管理後台/教材等受限頁面
  showCover();
}

/* 登入後：學生必須先填好姓名與學校才進主畫面（管理員不需要） */
function needsProfile(){ return !!G.auth && G.auth.role !== 'admin' && (!G.auth.school || !G.auth.class_name); }
function isApproved(){ return !!G.auth && (G.auth.role === 'admin' || G.auth.approval_status === 'approved'); }

/* 登入後的三種去向：資料沒填完 → 申請表；填了但還沒核准 → 審核中畫面；核准了 → 主畫面 */
function enterAfterAuth(){
  if(needsProfile()) openProfileForm('first');
  else if(!isApproved()) showPending();
  else showApp();
}

function showPending(){
  const rejected = G.auth.approval_status === 'rejected';
  showCover();
  document.getElementById('cover-login-box').classList.add('hidden');
  document.getElementById('cover-pending-box').classList.remove('hidden');
  document.getElementById('pending-icon').textContent = rejected ? '❌' : '📋';
  document.getElementById('pending-title').textContent = rejected ? '申請未通過' : '帳號審核中';
  document.getElementById('pending-sub').textContent = rejected
    ? '可以再申請一次。確認姓名、學校與班級後按下方按鈕重新送出，會重新排進審核名單。'
    : '管理員核准後才能使用模擬考、成績追蹤與 APCS 教材。';
  document.getElementById('pending-info').innerHTML =
    `姓名：${escapeHtml(G.auth.name || '')}<br>學校：${escapeHtml(G.auth.school || '未填寫')}<br>班級：${escapeHtml(G.auth.class_name || '未填寫')}<br>Gmail：${escapeHtml(G.auth.email || '')}`;

  // 被拒絕的人，主要按鈕就是「再申請一次」；還在等的人，主要按鈕是重新整理狀態
  const primary = document.getElementById('pending-primary');
  const links = document.getElementById('pending-links');
  if(rejected){
    primary.textContent = '✏️ 重新送出申請';
    primary.onclick = () => openProfileForm('edit');
    links.innerHTML = `<a href="javascript:void(0)" data-on="click" data-act="refreshApproval" style="color:#90c8b4">重新整理狀態</a>
      ・<a href="javascript:void(0)" data-on="click" data-act="doLogout" style="color:#90c8b4">登出</a>`;
  } else {
    primary.textContent = '🔄 重新整理狀態';
    primary.onclick = refreshApproval;
    links.innerHTML = `<a href="javascript:void(0)" data-on="click" data-act="openProfileForm" data-args='["edit"]' style="color:#90c8b4">修改資料</a>
      ・<a href="javascript:void(0)" data-on="click" data-act="doLogout" style="color:#90c8b4">登出</a>`;
  }
}

async function refreshApproval(){
  await checkSession();
  if(!isApproved() && G.auth) toast(G.auth.approval_status === 'rejected' ? '申請尚未通過' : '還在審核中，請稍候');
}

/* mode：'first'＝第一次申請（還沒填過資料）；'edit'＝已經進得來，回頭修改或重新申請 */
function openProfileForm(mode){
  const rejected = G.auth && G.auth.approval_status === 'rejected';
  showCover();
  document.getElementById('cover-login-box').classList.add('hidden');
  document.getElementById('cover-profile-box').classList.remove('hidden');
  document.getElementById('profile-title').textContent = rejected ? '重新送出申請' : (mode === 'edit' ? '修改申請資料' : '審核申請表');
  document.getElementById('profile-sub').textContent = rejected
    ? '上次的申請未通過。請確認姓名與學校正確後重新送出，會再排進審核名單。'
    : '請填寫以下資料送出申請，管理員會依姓名、學校、班級與 Gmail 審核帳號';
  document.getElementById('profile-submit').textContent =
    rejected ? '重新送出申請' : (mode === 'edit' ? '送出' : '送出審核申請');
  document.getElementById('profile-email').value = G.auth.email || '';
  document.getElementById('profile-name').value = G.auth.name || '';
  document.getElementById('profile-school').value = G.auth.school || '';
  document.getElementById('profile-class').value = G.auth.class_name || '';
  document.getElementById('profile-cancel').classList.toggle('hidden', mode !== 'edit');
  document.getElementById('profile-logout').classList.toggle('hidden', mode === 'edit');
  document.getElementById('profile-school').focus();
}
async function submitProfile(){
  const name = document.getElementById('profile-name').value.trim();
  const school = document.getElementById('profile-school').value.trim();
  const className = document.getElementById('profile-class').value.trim();
  if(!name){ toast('請填寫姓名'); return; }
  if(!school){ toast('請填寫學校'); return; }
  if(!className){ toast('請填寫班級'); return; }
  const btn = document.getElementById('profile-submit');
  btn.disabled = true;
  try{
    const before = G.auth.approval_status;
    const user = await apiFetch('/api/auth/profile', { method:'POST', body: JSON.stringify({ name, school, className }) });
    G.auth = user; G.user = user.name;
    renderUserWrap(); applyAuthVisibility();
    enterAfterAuth();
    if(user.approval_status === 'pending' && before !== 'pending') toast('已重新送出申請，等待管理員審核');
    else if(user.approval_status === 'pending') toast('資料已更新，等待管理員審核');
    else toast('資料已更新');
    if(document.getElementById('page-apcs').classList.contains('on')) loadApcsContent();
  }catch(e){
    toast(e.message || '送出失敗，請重試');
  }finally{
    btn.disabled = false;
  }
}

/* 封面頁 ↔ 主畫面 */
function showApp(){
  loadServerExams();
  setTimeout(checkResumable, 0);
  const cover = document.getElementById('cover-screen');
  const app = document.getElementById('app');
  if(cover) cover.classList.add('hidden');
  if(app){
    app.classList.remove('hidden');
    app.classList.remove('app-enter'); void app.offsetWidth; app.classList.add('app-enter');
  }
}
function showCover(){
  const cover = document.getElementById('cover-screen');
  const app = document.getElementById('app');
  if(app) app.classList.add('hidden');
  document.getElementById('cover-login-box').classList.remove('hidden');
  document.getElementById('cover-profile-box').classList.add('hidden');
  document.getElementById('cover-pending-box').classList.add('hidden');
  if(cover){
    cover.classList.remove('hidden');
    cover.classList.remove('cover-screen-enter'); void cover.offsetWidth; cover.classList.add('cover-screen-enter');
  }
}

function renderUserWrap(){
  if(G.auth){
    const wrap = document.getElementById('user-wrap');
    if(!wrap) return;
    const roleBadge = G.auth.role === 'admin'
      ? '<span class="chip role-admin">管理員</span>'
      : (G.auth.approval_status === 'approved' ? '<span class="chip status-approved">已核准</span>'
        : G.auth.approval_status === 'rejected' ? '<span class="chip status-rejected">已拒絕</span>'
        : '<span class="chip status-pending">審核中</span>');
    wrap.innerHTML = `
      ${G.auth.picture ? `<img class="user-avatar" src="${G.auth.picture}" alt="">` : ''}
      <span class="u-name">${escapeHtml(G.auth.name)}${G.auth.school ? `<br><span class="u-sub">${escapeHtml(G.auth.school)}${G.auth.class_name ? ' ' + escapeHtml(G.auth.class_name) : ''}</span>` : ''}</span>
      ${roleBadge}
      <button class="btn btn-outline btn-sm" data-on="click" data-act="doLogout">登出</button>`;
  } else {
    // 未登入：登入按鈕畫在封面頁上，不再需要頂欄的登入按鈕
    const cont = document.getElementById('g_id_signin_cover');
    if(cont && typeof google !== 'undefined' && google.accounts){
      cont.innerHTML = '';
      google.accounts.id.renderButton(cont, { theme:'filled_black', size:'large', text:'signin_with', shape:'pill' });
    }
  }
}

/* 依登入狀態/角色顯示或隱藏「教材」「管理後台」分頁 */
function applyAuthVisibility(){
  const apcsTab = document.getElementById('nav-apcs');
  const adminTab = document.getElementById('nav-admin');
  const canSeeApcs = !!G.auth && (G.auth.role === 'admin' || G.auth.approval_status === 'approved');
  apcsTab.classList.toggle('hidden', !canSeeApcs);
  adminTab.classList.toggle('hidden', !(G.auth && G.auth.role === 'admin'));
  document.getElementById('nav-paper').classList.toggle('hidden', !(G.auth && G.auth.role === 'admin'));
  // 意見回饋：登入且審核通過才看得到。未登入的人看到也送不出去（伺服器會擋），
  // 不如不要顯示。
  const fab = document.getElementById('fb-fab');
  if(fab) fab.classList.toggle('hidden', !canSeeApcs);
}

function save(){ try{ localStorage.setItem(SK, JSON.stringify({exams:G.exams, lang:G.lang, diff:G.diff})); }catch(e){} }
function load(){ try{ const d=JSON.parse(localStorage.getItem(SK)||'{}'); G.exams=d.exams||[]; if(d.lang) G.lang=d.lang; if(d.diff) G.diff=d.diff; }catch(e){ G.exams=[]; } }

/* ============ DIFFICULTY ============ */
/* 自動判斷題目難度（1=輕鬆, 2=簡單, 3=超難） */
function difficultyOf(q){
  const code = q.code || '';
  const txt = (q.q || '') + code;
  const lines = code.trim() ? code.split('\n').length : 0;

  // ⭐⭐⭐ 挑戰：長程式碼 / 互遞迴 / 複雜演算法 / 圖形遍歷
  if(lines > 8) return 3;
  if(/互遞迴|DFS|BFS|postfix|後序.*中序|前序.*中序|完全無向圖|deleteMax|三層迴圈|n²\(n\+1\)|n\(n-1\)\/2|Dijkstra|MST|動態規劃|DP|貪婪|逆序對|快排|merge sort|heap sort|時間複雜度.*O\(n²\)|O\(n log/.test(txt)) return 3;
  if(lines >= 6 && /遞迴|recursive|互.*呼叫|void f[12]/.test(txt)) return 3;
  if(lines >= 5 && /三層|巢狀.*for|雙層.*迴圈/.test(txt)) return 3;

  // ⭐ 基礎：純概念（無程式碼）且屬於基礎主題；或 1-3 行不含遞迴的簡短程式
  if(lines === 0){
    // 資料結構進階概念 → 歸為 ⭐⭐ 進階
    if(/BST|二元搜尋樹|中序.*遞增|Max.Heap|Min.Heap|前序|後序|中序走訪|鄰接矩陣|環狀.*串列|雙向.*串列|父節點|子節點|完全二元樹|堆積|鏈結串列.*O\(1\)|深度優先|廣度優先|有向圖|無向圖|visited/.test(txt)) return 2;
    return 1;
  }
  if(lines <= 3 && !/遞迴|recursive/.test(txt)) return 1;

  // ⭐⭐ 進階：其餘（4-8 行程式碼追蹤、中等複雜度）
  return 2;
}
/* 學生出題設定的語言與難度切換。
   今天移除 AI 出題時，這兩個函式夾在被刪的區間裡一起被刪掉了，
   畫面上的按鈕變成按了沒反應（ReferenceError），現在補回來。 */
function pickLang(l){
  G.lang = l;
  document.getElementById('lang-cpp').classList.toggle('on', l==='cpp');
  document.getElementById('lang-py').classList.toggle('on', l==='python');
  save();
}
function pickDiff(d){
  G.diff = d;
  [1,2,3].forEach(i => {
    document.getElementById('diff-'+i).classList.toggle('on', i === d);
  });
  save();
}

/* ============ AUTO INIT（已移除登入流程，直接進入考試） ============ */
function updateLocalViews(){
  try {
    const key = 'hs_prog_test_views';
    let n = parseInt(localStorage.getItem(key) || '0', 10);
    if(isNaN(n)) n = 0;
    n = n + 1;
    localStorage.setItem(key, String(n));
    const el = document.getElementById('local-views');
    if(el) el.textContent = n.toLocaleString();
    const fb = document.getElementById('local-visits-count');
    if(fb) fb.textContent = n.toLocaleString();
  } catch(e){
    const el = document.getElementById('local-views');
    if(el) el.textContent = '1';
  }
}
function autoInit(){
  G.user = '考生';
  load();
  // 同步語言 pill 的狀態
  document.getElementById('lang-cpp').classList.toggle('on', G.lang==='cpp');
  document.getElementById('lang-py').classList.toggle('on', G.lang==='python');
  [1,2,3].forEach(i => document.getElementById('diff-'+i).classList.toggle('on', i === G.diff));
  buildSelects();
  renderExamHome();
  renderExamHist();
  updateLocalViews();
  initGoogleSignIn();
  checkSession();
}
// 保留 doLogin 名稱以避免其他地方意外引用，但實際無作用
function doLogin(){ autoInit(); }

/* ============ NAV ============ */
/* （已移除原「真題」資料庫與其渲染函式，避免重製受著作權保護之試題） */

function escapeHtml(s){
  return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
}

function navTo(p){
  // 「老師出考卷」沒有自己的頁面，它就是管理後台裡的出考卷分頁，只是提到導覽列方便點
  const page = (p === 'paper') ? 'admin' : p;
  document.querySelectorAll('.page').forEach(x=>x.classList.remove('on'));
  document.querySelectorAll('.ntab').forEach(x=>x.classList.remove('on'));
  document.getElementById('page-'+page).classList.add('on');
  document.getElementById('nav-'+p).classList.add('on');
  if(p==='exam'){ renderExamHome(); renderExamHist(); }
  if(p==='stats') renderStats();
  if(p==='apcs') loadApcsContent();
  if(p==='admin') adminTab('pending');
  if(p==='paper') adminTab('paper');
  if(p==='admin' || p==='paper') refreshReportBadge();   // 有新回報時數字要先亮出來
}

/* 只取未處理回報數更新徽章，不整頁載入 */
async function refreshReportBadge(){
  const el = document.getElementById('admin-reports-count');
  if(!el) return;
  try{
    const rows = await fetch('/api/admin/reports').then(r=>r.json());
    const open = Array.isArray(rows) ? rows.filter(r=>!r.resolved).length : 0;
    el.textContent = String(open);
    el.classList.toggle('hot', open > 0);
  }catch(e){ /* 徽章抓不到不影響後台其他功能 */ }
}

/* ============ APCS 教材（需登入＋已核准） ============ */
async function loadApcsContent(){
  const box = document.getElementById('apcs-body');
  if(!G.auth){
    box.innerHTML = '<div style="padding:2rem">請先使用畫面右上角的 Google 帳號登入。</div>';
    return;
  }
  if(!isApproved()){
    // 正常情況下未核准根本進不到主畫面，這裡是核准被撤銷後還停在頁面上的保險
    showPending();
    return;
  }
  box.innerHTML = `
    <div style="font-size:14px;color:var(--dim);margin-bottom:14px">教材僅供線上閱讀，已停用列印與另存功能。</div>
    <a class="btn btn-green" href="/api/apcs/content" target="_blank" rel="noopener">📖 開啟教材（新分頁）</a>
  `;
}

/* ============ 管理後台 ============ */
/* 三個分頁各管一件事：① 審核申請（待審）② 學生名單（已審）③ 成績紀錄 */
function adminTab(name){
  ['pending','list','scores','reports','qtypes','feedback','paper'].forEach(n => {
    // 老師出考卷只從上方導覽列進入，後台沒有它的分頁按鈕，所以要容許按鈕不存在
    const tab = document.getElementById('admin-tab-'+n);
    if(tab) tab.classList.toggle('on', n===name);
    const pane = document.getElementById('admin-pane-'+n);
    if(pane) pane.classList.toggle('on', n===name);
  });
  if(name==='pending') loadAdminPending();
  if(name==='list'){ loadAdminSchools(); loadAdminStudents(); }
  if(name==='scores') loadAdminScores();
  if(name==='reports') loadAdminReports();
  if(name==='qtypes') loadQTypes();
  if(name==='feedback') loadAdminFeedback();
  if(name==='paper') initPaperTab();
}

/* ⑥ 學生意見回饋 */
const FB_KIND_LABEL = { bug:'🐞 功能壞掉', question:'❓ 題目疑問', suggestion:'💡 建議', other:'其他' };

async function loadAdminFeedback(){
  const box = document.getElementById('feedback-list');
  box.innerHTML = '載入中…';
  try{
    const rows = await apiFetch('/api/admin/feedback');
    const open = rows.filter(r => !r.resolved).length;
    document.getElementById('admin-feedback-count').textContent = String(open);
    if(!rows.length){
      box.innerHTML = '<p style="color:var(--dim)">目前沒有任何意見回饋。</p>'; return;
    }
    box.innerHTML = rows.map(r => `
      <div class="card" style="margin-bottom:10px;${r.resolved ? 'opacity:.55' : ''}">
        <div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;align-items:baseline">
          <div style="font-weight:700;font-size:13px">
            ${escapeHtml(FB_KIND_LABEL[r.kind] || r.kind)}
            <span style="color:var(--dim);font-weight:400">
              ${escapeHtml(r.name || '')}${r.school ? '（' + escapeHtml(r.school) + (r.class_name ? ' ' + escapeHtml(r.class_name) : '') + '）' : ''}
            </span>
          </div>
          <div style="font-size:12px;color:var(--muted)">
            ${new Date(r.created_at).toLocaleString('zh-TW')}${r.page ? '　·　' + escapeHtml(r.page) : ''}
          </div>
        </div>
        <div style="margin:8px 0;white-space:pre-wrap;font-size:14px;line-height:1.6">${escapeHtml(r.message)}</div>
        ${r.has_shot ? `<a href="/api/admin/feedback/${r.id}/shot" target="_blank" rel="noopener">
             <img src="/api/admin/feedback/${r.id}/shot" alt="學生附的截圖"
                  style="max-width:100%;max-height:300px;border:1px solid var(--line);border-radius:8px">
           </a>` : ''}
        <div style="display:flex;gap:8px;align-items:center;margin-top:8px">
          ${r.resolved
            ? '<span style="font-size:12px;color:var(--green);font-weight:700">已處理</span>'
            : `<button class="btn-xs approve" data-on="click" data-act="resolveFeedback" data-args='[${r.id}]'>標記為已處理</button>`}
          <span style="font-size:11px;color:var(--muted)" title="${escapeHtml(r.ua || '')}">${escapeHtml((r.ua || '').slice(0, 48))}</span>
        </div>
      </div>`).join('');
  }catch(e){
    box.innerHTML = `<p style="color:var(--red)">載入失敗：${escapeHtml(e.message)}</p>`;
  }
}

async function resolveFeedback(id){
  try{
    await apiFetch('/api/admin/feedback/' + id + '/resolve', { method:'POST' });
    loadAdminFeedback();
  }catch(e){ toast('標記失敗：' + e.message); }
}

/* ⑤ 題型總覽：這套題庫涵蓋哪些題型、學生實際抽到的卷長什麼樣 */
async function loadQTypes(){
  const box = document.getElementById('qtypes-box');
  box.innerHTML = '載入中…';
  try{
    const d = await apiFetch('/api/admin/qtypes');
    const bar = (pct, color) =>
      `<div style="background:#eee;border-radius:4px;height:8px;overflow:hidden">
         <div style="width:${Math.max(1, pct)}%;height:100%;background:${color}"></div></div>`;
    const table = (rows, color) => rows.map(t => `
      <div style="display:grid;grid-template-columns:8em 1fr 4.5em 4em;gap:8px;align-items:center;margin:6px 0">
        <div style="font-weight:600;font-size:13px">${escapeHtml(t.name)}</div>
        ${bar(t.pct, color)}
        <div style="font-size:12px;color:var(--dim);text-align:right">${t.count} 題</div>
        <div style="font-size:13px;font-weight:700;text-align:right">${t.pct}%</div>
      </div>`).join('');

    box.innerHTML = `
      <div class="card" style="margin-bottom:14px">
        <h3 style="margin:0 0 4px">學生實際抽到的卷</h3>
        <p style="color:var(--dim);font-size:13px;margin:0 0 12px">
          實際出 ${Math.round(d.實際出卷.樣本數/25)} 份卷（${d.實際出卷.樣本數} 題）統計而來。
          其中人工題庫佔 <b>${d.實際出卷.人工題庫佔比}%</b>，其餘由產生器即時生成。
        </p>
        ${table(d.實際出卷.分布, 'var(--green)')}
      </div>

      <div class="card" style="margin-bottom:14px">
        <h3 style="margin:0 0 4px">人工題庫的組成</h3>
        <p style="color:var(--dim);font-size:13px;margin:0 0 12px">
          共 ${d.題庫總數} 題。這是題庫本身的分布，與上面不同是正常的——
          產生器偏重追程式碼，混進來之後會把比例往那邊拉。
        </p>
        ${table(d.題庫分布, 'var(--blue)')}
      </div>

      <div class="card" style="margin-bottom:14px">
        <h3 style="margin:0 0 10px">各章節前幾大題型</h3>
        ${Object.entries(d.各章節).map(([ch, rows]) => `
          <div style="margin-bottom:10px">
            <div style="font-weight:700;font-size:13px;margin-bottom:4px">第 ${ch} 章</div>
            <div style="font-size:12px;color:var(--dim)">
              ${rows.map(t => `${escapeHtml(t.name)} ${t.pct}%`).join('　·　')}
            </div>
          </div>`).join('')}
      </div>

      <div class="card">
        <h3 style="margin:0 0 10px">題型說明</h3>
        ${d.題型清單.map(t => `
          <div style="margin:6px 0;font-size:13px">
            <b>${escapeHtml(t.name)}</b>
            <span style="color:var(--dim)">—— ${escapeHtml(t.desc)}</span>
          </div>`).join('')}
        <p style="color:var(--muted);font-size:12px;margin:12px 0 0;line-height:1.6">
          題型是比對題幹關鍵字歸類的，不是逐題人工標註，所以是概覽用的估計值。
          歸不進上列任一類的會計入「其他」。
        </p>
      </div>`;
  }catch(e){
    box.innerHTML = `<p style="color:var(--red)">載入失敗：${escapeHtml(e.message)}</p>`;
  }
}

/* ④ 題目回報 */
async function loadAdminReports(){
  const box = document.getElementById('reports-list');
  box.innerHTML = '載入中…';
  try{
    const rows = await fetch('/api/admin/reports').then(r=>r.json());
    if(!Array.isArray(rows) || !rows.length){ box.innerHTML = '<p style="color:var(--dim)">目前沒有任何回報。</p>'; 
      document.getElementById('admin-reports-count').textContent = '0'; return; }
    const open = rows.filter(r=>!r.resolved).length;
    const badge = document.getElementById('admin-reports-count');
    badge.textContent = String(open); badge.classList.toggle('hot', open > 0);
    // 題幹只有在「伺服器取題」時才原樣渲染（題庫自己的 <code> 標籤要正常顯示）；
    // 前端提供的一律跳脫，否則學生送來的內容會在這個頁面上被當成 HTML 執行。
    box.innerHTML = rows.map(r => {
      const p = r.payload || {};
      const ans = (p.a != null && p.opts && p.opts[p.a] != null) ? escapeHtml(String(p.opts[p.a])) : '（未知）';
      const opts = (p.opts||[]).map((o,i)=>`<li${i===p.a?' style="font-weight:700;color:var(--green)"':''}>${escapeHtml(String(o))}${i===p.a?' ← 系統判定正解':''}</li>`).join('');
      return `<div style="border:1px solid var(--line);border-radius:10px;padding:14px;margin-bottom:12px;${r.resolved?'opacity:.55':''}">
        <div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;font-size:12px;color:var(--dim);margin-bottom:8px">
          <span>${escapeHtml(r.name||'')}（${escapeHtml(r.email||'')}）・${new Date(r.created_at).toLocaleString('zh-TW')}</span>
          <span>${p.lang==='python'?'Python':'C/C++'}${r.ch!=null?'・第 '+r.ch+' 章':''}${r.gen!=null?'・產生器 #'+r.gen:''}${p.trusted?'・<span style="color:var(--green)">伺服器取題</span>':'・前端提供'}</span>
        </div>
        ${r.note?`<div style="background:#fff7ed;border-left:3px solid #f59e0b;padding:8px 10px;margin-bottom:8px;font-size:14px">學生說：${escapeHtml(r.note)}</div>`:''}
        <div style="font-weight:700;margin-bottom:6px">${p.trusted ? (p.q||'') : escapeHtml(String(p.q||''))}</div>
        ${p.code?`<pre style="background:#f6f8fa;padding:10px;border-radius:8px;overflow:auto;font-size:13px">${escapeHtml(String(p.lang==='python'&&p.pyCode?p.pyCode:p.code))}</pre>`:''}
        <ol type="A" style="margin:8px 0;padding-left:22px;font-size:14px">${opts}</ol>
        ${p.exp?`<div style="font-size:13px;color:var(--dim);white-space:pre-wrap">詳解：${escapeHtml(String(p.exp))}</div>`:''}
        <div style="margin-top:10px;text-align:right">
          ${r.resolved?'<span style="color:var(--green);font-size:13px">✅ 已處理</span>'
                      :`<button class="btn-sm" data-on="click" data-act="resolveReport" data-args='[${r.id}]'>標記為已處理</button>`}
        </div>
      </div>`;
    }).join('');
  }catch(e){ box.innerHTML = '<p style="color:var(--red)">載入失敗</p>'; }
}
async function resolveReport(id){
  try{ await fetch('/api/admin/reports/'+id+'/resolve', {method:'POST'}); loadAdminReports(); }
  catch(e){ toast('更新失敗'); }
}

/* 老師出考卷（只從上方導覽列進入，後端 /api/admin/paper 也只收管理員） */
let PAPER = null;
const TCH = [
  {id:2,name:'程式基礎概念',icon:'📖'},{id:3,name:'流程控制',icon:'🔀'},
  {id:4,name:'陣列與字串',icon:'📦'},{id:5,name:'函式與範疇',icon:'⚙️'},
  {id:6,name:'指標',icon:'🔗'},{id:7,name:'排序與搜尋',icon:'🔍'},
  {id:8,name:'資料結構',icon:'🗂️'},
];
const TDIFF = [{id:1,name:'⭐ 基礎'},{id:2,name:'⭐⭐ 進階'},{id:3,name:'⭐⭐⭐ 挑戰'}];
const TP = { mode:'real', lang:'cpp', chs:[], diffs:[], ver:'student' };
const MODE_NOTE = {
  real:'從 2,100 題人工題庫抽（每章 300 題，題目固定）',
  tpl :'用線上那套產生器即時生成，每次數字都不同，可以無限出卷',
  mix :'一半真題、一半模板，各抽一半後打散',
};

function initPaperTab(){
  const cr = document.getElementById('t-ch-row');
  if(!cr.children.length){
    cr.innerHTML = TCH.map(c=>`<button class="pchip" data-ch="${c.id}" data-on="click" data-act="toggleChip" data-args='["ch",${c.id}]'>${c.icon} 第${c.id}章</button>`).join('');
    document.getElementById('t-diff-row').innerHTML =
      TDIFF.map(d=>`<button class="pchip" data-diff="${d.id}" data-on="click" data-act="toggleChip" data-args='["diff",${d.id}]'>${d.name}</button>`).join('');
  }
  setTeacherMode(TP.mode);
  refreshAvail();
}
function toggleChip(kind, id){
  const arr = kind==='ch' ? TP.chs : TP.diffs;
  const i = arr.indexOf(id);
  if(i>=0) arr.splice(i,1); else arr.push(id);
  document.querySelector(`[data-${kind}="${id}"]`).classList.toggle('on', i<0);
  refreshAvail();
}

/* 人工題庫各章各難度的題數相差很大（第 5 章基礎只有 17 題、第 8 章進階只有 36 題），
   選了才發現出不滿很惱人，所以設定階段就先算給老師看。 */
let availTimer = null;
function refreshAvail(){
  clearTimeout(availTimer);
  availTimer = setTimeout(async () => {
    const box = document.getElementById('t-avail');
    if(!box) return;
    try{
      const qs = new URLSearchParams({ lang: TP.lang, chapters: TP.chs.join(','), diffs: TP.diffs.join(',') });
      const d = await fetch('/api/admin/paper/availability?' + qs).then(r=>r.json());
      const want = Number(document.getElementById('t-cnt').value) || 10;
      const parts = [`真題可出 ${d.real} 題`];
      if(d.unlimited) parts.push('模板不限題數');
      box.textContent = parts.join('、');
      box.style.color = (TP.mode === 'real' && d.real < want) ? 'var(--red)' : 'var(--muted)';
      if(TP.mode === 'real' && d.real < want)
        box.textContent += `　← 少於你要的 ${want} 題，不足的會用模板補`;
    }catch(e){ box.textContent = ''; }
  }, 150);
}
function setTeacherMode(m){
  TP.mode = m;
  ['real','tpl','mix'].forEach(x=>document.getElementById('tm-'+x).classList.toggle('on', x===m));
  document.getElementById('tm-note').textContent = MODE_NOTE[m];
  refreshAvail();
}
function setTeacherLang(l){
  TP.lang = l;
  document.getElementById('tl-cpp').classList.toggle('on', l==='cpp');
  document.getElementById('tl-py').classList.toggle('on', l==='python');
  if(PAPER) toast(l==='python' ? '🐍 已切換為 Python，請重新出題' : '🅒 已切換為 C/C++，請重新出題');
  refreshAvail();
}
function pickVer(v){
  TP.ver = v;
  document.getElementById('vb-s').classList.toggle('on', v==='student');
  document.getElementById('vb-t').classList.toggle('on', v==='teacher');
  if(PAPER) renderPaper();
}

async function teacherGen(){
  const count = Number(document.getElementById('t-cnt').value);
  const out = document.getElementById('paper-out');
  document.getElementById('t-empty').classList.add('hidden');
  out.innerHTML = '<div class="admin-note">產生中…</div>';
  try{
    const qs = new URLSearchParams({ mode:TP.mode, lang:TP.lang, count:String(count),
      chapters:TP.chs.join(','), diffs:TP.diffs.join(',') });
    const r = await apiFetch('/api/admin/paper?' + qs.toString());
    PAPER = r;
    renderPaper();
    document.getElementById('ver-toggle').classList.remove('hidden');
    document.getElementById('t-actions').classList.remove('hidden');
    if(r.relaxed) toast('符合難度的題目不足，已混入其他難度補滿');
    PAPER.code = r.code || null;
    if(r.topped)  toast('所選條件的題目不足 '+r.topped+' 題，已從另一個來源補滿（每題下方有來源標籤）');
    if(r.short)   toast('所選章節與語言的題目只有 '+r.qs.length+' 題，少了 '+r.short+' 題。Python 模式下第 6 章（指標）題目較少，建議多選幾章或改用 C++。');
    if(r.count < count) toast(`這些條件最多只出得到 ${r.count} 題`);
    else toast(`已出 ${r.count} 題，可切換右上角「純題目／含解析」`);
  }catch(e){
    PAPER = null;
    out.innerHTML = `<div class="admin-note" style="color:var(--red)">${escapeHtml(e.message)}</div>`;
    document.getElementById('t-actions').classList.add('hidden');
    document.getElementById('ver-toggle').classList.add('hidden');
  }
}

function paperMeta(){
  const chName = TP.chs.length ? TP.chs.map(c=>'第'+c+'章').join('、') : '全部章節';
  const dName  = TP.diffs.length ? TP.diffs.map(d=>({1:'基礎',2:'進階',3:'挑戰'}[d])).join('、') : '不限難度';
  const mName  = {real:'真題',tpl:'模板',mix:'混合'}[PAPER.mode] || '';
  return { chName, dName, mName };
}
/* 用代碼把先前出過的同一份考卷調回來（補印、對答案都用得到） */
async function recallPaper(){
  const code = (document.getElementById('t-code').value || '').trim();
  if(code.length < 4) { toast('請輸入考卷代碼'); return; }
  try{
    const r = await fetch('/api/admin/paper/' + encodeURIComponent(code));
    const d = await r.json();
    if(!r.ok) throw new Error(d.error || '調閱失敗');
    PAPER = { ...d, qs: d.qs.map((q,i) => ({ ...q, no: i+1 })) };
    TP.chs   = Array.isArray(d.chapters) ? d.chapters.slice() : [];
    TP.diffs = Array.isArray(d.diffs) ? d.diffs.slice() : [];
    TP.mode  = d.mode || 'real';
    TP.lang  = d.lang || 'cpp';
    initPaperTab();
    // 把設定區的標籤同步成這份卷的條件，否則畫面顯示的條件跟卷子對不上
    document.querySelectorAll('[data-ch]').forEach(b => b.classList.toggle('on', TP.chs.includes(Number(b.dataset.ch))));
    document.querySelectorAll('[data-diff]').forEach(b => b.classList.toggle('on', TP.diffs.includes(Number(b.dataset.diff))));
    setTeacherLang(TP.lang);
    renderPaper();
    toast('已調回 ' + d.createdAt.slice(0,10) + ' 出的考卷，共 ' + d.count + ' 題');
  }catch(e){ toast(e.message || '調閱失敗'); }
}

function renderPaper(){
  const r = PAPER, L = 'ABCD', wa = TP.ver === 'teacher';
  const cls = document.getElementById('t-class').value.trim() || '____________';
  const { chName, dName, mName } = paperMeta();
  const qs = r.qs.map(q => `
    <div class="paper-q">
      <div class="pq">${q.no}. ${q.q}${q.src?`<span class="paper-src ${q.src==='真題'?'real':'tpl'}">${q.src}</span>`:''}</div>
      ${q.code ? `<pre>${escapeHtml(q.code)}</pre>` : ''}
      <div class="paper-opts">${q.opts.map((o,i) =>
        `<div${wa && i===q.a ? ' style="color:var(--green);font-weight:700"' : ''}>(${L[i]}) ${o}${wa && i===q.a ? ' ✓' : ''}</div>`).join('')}</div>
      ${wa && q.exp ? `<div class="paper-exp" style="margin-top:6px"><div>${q.exp}</div></div>` : ''}
    </div>`).join('');
  const key = `
    <div class="paper-key">
      <h4>答案卷</h4>
      <div class="paper-key-grid">${r.qs.map(q => `<span>${q.no}. ${L[q.a]}</span>`).join('')}</div>
    </div>`;
  document.getElementById('paper-out').innerHTML = `
    <div class="paper-sheet">
      <div class="paper-head">
        <h3>程式能力檢測練習卷${wa ? '（含解析）' : ''}</h3>
        <div class="paper-meta">${r.lang === 'python' ? '🐍 Python' : '🅒 C/C++'}　${escapeHtml(chName)}　${dName}　${mName}　共 ${r.count} 題　每題 ${(100/r.count).toFixed(1)} 分</div>
        ${r.code
          ? `<div class="paper-code">考卷代碼 <b>${escapeHtml(r.code)}</b>　（用這組代碼可以把同一份卷調回來補印）</div>`
          : `<div class="paper-code">這份考卷沒有存成功，<b>沒有代碼可以補印</b>。需要留底的話請先存成 Excel 或列印成 PDF。</div>`}
      </div>
      <div class="paper-fields no-print-fields"><span>班級：${escapeHtml(cls)}</span><span>座號：________</span><span>姓名：____________________</span><span>分數：________</span></div>
      ${qs}
      ${wa ? key : ''}
    </div>`;
}

/* 列印：另開一頁，只有考卷本身，不受後台版面影響 */
function printWS(){
  if(!PAPER) return;
  const L='ABCD', wa = TP.ver==='teacher';
  const cls = document.getElementById('t-class').value.trim() || '____________';
  const date = new Date().toLocaleDateString('zh-TW');
  const { chName, dName, mName } = paperMeta();
  const body = PAPER.qs.map(q => `
    <div class="q"><div class="qn">${q.no}.</div>
      <div class="qt">${q.q}</div>
      ${q.code ? `<pre class="code">${escapeHtml(q.code)}</pre>` : ''}
      <div class="opts">${q.opts.map((o,i)=>`<div class="opt${wa&&i===q.a?' ans':''}">(${L[i]}) ${o}${wa&&i===q.a?' ✓':''}</div>`).join('')}</div>
      ${wa && q.exp ? `<div class="exp">${q.exp}</div>` : ''}
    </div>`).join('');
  const keyGrid = `<div class="ans-sheet"><h4>答案卷</h4><div class="ans-grid">${
    PAPER.qs.map(q=>`<div class="ans-cell"><div class="n">${q.no}</div><div class="a">${L[q.a]}</div></div>`).join('')}</div></div>`;
  const w = window.open('', '_blank');
  if(!w){ toast('瀏覽器擋住了新視窗，請允許彈出視窗後再試'); return; }
  w.document.write(`<!DOCTYPE html><html lang="zh-TW"><head><meta charset="utf-8"><title>程式能力檢測練習卷</title>
<style>*{box-sizing:border-box;margin:0;padding:0}
body{font-family:"Noto Sans TC",sans-serif;color:#111;padding:28px 36px;max-width:820px;margin:0 auto;line-height:1.75}
.hdr{border-bottom:2.5px solid #2d6a4f;padding-bottom:12px;margin-bottom:20px}
.ttl{font-size:21px;font-weight:700;color:#2d6a4f}
.meta{display:flex;gap:22px;font-size:12.5px;color:#555;margin-top:6px;flex-wrap:wrap}
.fields{display:flex;gap:26px;font-size:13px;margin:12px 0 20px}
.q{margin-bottom:20px;page-break-inside:avoid}
.qn{font-weight:700;color:#2d6a4f;font-size:13.5px;margin-bottom:2px}
.qt{font-size:13.5px;margin-bottom:6px}
pre.code{background:#f5f6f7;border:1px solid #ddd;border-radius:6px;padding:9px 13px;margin:6px 0;
 font-family:"Courier New",monospace;font-size:12.5px;line-height:1.6;white-space:pre;overflow-x:auto}
.opts{display:grid;grid-template-columns:1fr 1fr;gap:2px 20px}
.opt{font-size:13px}.opt.ans{color:#2d6a4f;font-weight:700}
.exp{margin-top:7px;padding:9px 13px;background:#e8f5e9;border-left:3px solid #2d6a4f;
 font-size:12.5px;color:#1b5e20;border-radius:0 6px 6px 0;white-space:pre-wrap}
.ans-sheet{margin-top:34px;border-top:2px dashed #bbb;padding-top:18px;page-break-before:always}
.ans-sheet h4{font-size:16px;margin-bottom:10px;color:#2d6a4f}
.ans-grid{display:grid;grid-template-columns:repeat(8,1fr);gap:7px}
.ans-cell{border:1px solid #ddd;border-radius:7px;padding:7px;text-align:center}
.ans-cell .n{font-size:12px;color:#666}.ans-cell .a{font-size:17px;font-weight:800;color:#2d6a4f}
@media print{body{padding:18px 24px}.q{page-break-inside:avoid}}</style></head><body>
<div class="hdr"><div class="ttl">💻 程式能力檢測練習卷｜${PAPER.lang==='python'?'🐍 Python 版':'🅒 C/C++ 版'}${wa?'（含解析）':''}</div>
<div class="meta"><span>${escapeHtml(chName)}</span><span>${dName}</span><span>${mName}</span><span>共 ${PAPER.count} 題</span><span>${date}</span></div></div>
<div class="fields"><span>班級：${escapeHtml(cls)}</span><span>座號：________</span><span>姓名：____________________</span><span>分數：________</span></div>
${body}${wa?keyGrid:''}
</body></html>`);
  w.document.close();
  setTimeout(()=>w.print(), 500);
}

/* 匯出 CSV：Excel 開得開，所以加 BOM */
function dlPaperCSV(){
  if(!PAPER) return;
  const L='ABCD', wa = TP.ver==='teacher';
  const strip = h => String(h ?? '').replace(/<br\s*\/?>/gi,'\n').replace(/<[^>]+>/g,'')
    .replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&amp;/g,'&').replace(/&nbsp;/g,' ');
  const esc = v => '"' + String(v ?? '').replace(/"/g,'""') + '"';
  const rows = [['題號','章節','來源','題目','程式碼','選項A','選項B','選項C','選項D','正確答案', wa ? '解析' : '']];
  PAPER.qs.forEach(q => rows.push([q.no, '第'+q.ch+'章', q.src||'', strip(q.q), q.code||'',
    ...q.opts.map(strip), L[q.a], wa ? strip(q.exp) : '']));
  const csv = '﻿' + rows.map(r => r.map(esc).join(',')).join('\r\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([csv], {type:'text/csv;charset=utf-8'}));
  a.download = `練習卷_${new Date().toISOString().slice(0,10)}.csv`;
  a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href), 3000);
  toast('已匯出 CSV');
}

function adminSetPendingCount(n){
  const el = document.getElementById('admin-pending-count');
  el.textContent = n;
  el.classList.toggle('hot', n > 0);
}

/* ① 審核申請：只有待審核，依學校分組 */
async function loadAdminPending(){
  const box = document.getElementById('admin-pending-body');
  box.textContent = '載入中…';
  try{
    const list = await apiFetch('/api/admin/students?status=pending');
    adminSetPendingCount(list.length);
    if(!list.length){ box.innerHTML = '<div style="padding:1.5rem;text-align:center;color:var(--dim)">目前沒有待審核的申請 🎉</div>'; return; }
    // 依「學校＋班級」分組，老師通常是整班一起核准
    const groups = new Map();
    list.forEach(s => {
      const k = (s.school || '') + '\u0000' + (s.class_name || '');
      if(!groups.has(k)) groups.set(k, []);
      groups.get(k).push(s);
    });
    box.innerHTML = [...groups.entries()].map(([key, rows]) => {
      const [school, klass] = key.split('\u0000');
      const title = school ? escapeHtml(school) + (klass ? '　' + escapeHtml(klass) : '　(未填班級)') : '尚未填寫學校';
      return `
      <div class="school-group">
        <div class="school-group-head">
          <div class="nm">${title}<span>${rows.length} 人待審</span></div>
          ${school ? `<button class="btn-xs approve" data-ids="${rows.map(r=>r.id).join(',')}" data-on="click" data-act="adminBatchFromEl" data-needs-el="1" data-args='["approve",${rows.length}]'>整組通過</button>` : ''}
        </div>
        <div style="overflow-x:auto"><table class="admin-table"><thead><tr>
          <th>姓名</th><th>Gmail</th><th>申請時間</th><th>操作</th>
        </tr></thead><tbody>${rows.map(s => `<tr>
          <td>${escapeHtml(s.name)}</td>
          <td>${escapeHtml(s.email)}</td>
          <td>${new Date(s.created_at).toLocaleString('zh-TW')}</td>
          <td style="display:flex;gap:6px;flex-wrap:wrap">
            <button class="btn-xs approve" data-on="click" data-act="adminSetStatus" data-args='["${s.id}","approve"]'>通過</button>
            <button class="btn-xs reject" data-on="click" data-act="adminSetStatus" data-args='["${s.id}","reject"]'>拒絕</button>
          </td>
        </tr>`).join('')}</tbody></table></div>
      </div>`; }).join('');
  }catch(e){
    box.innerHTML = '載入失敗：'+escapeHtml(e.message);
  }
}

async function adminBatch(idsCsv, action, n){
  try{
    const r = await apiFetch('/api/admin/students/batch', { method:'POST', body: JSON.stringify({ ids: idsCsv.split(','), action }) });
    toast('已通過 ' + r.updated + ' 位學生');
    loadAdminPending();
  }catch(e){
    toast('操作失敗：'+e.message);
  }
}

/* ② 學生名單：已審核過的學生 */
async function loadAdminStudents(){
  const tbody = document.getElementById('admin-list-body');
  const countEl = document.getElementById('admin-students-count');
  tbody.innerHTML = '<tr><td colspan="7">載入中…</td></tr>';
  countEl.textContent = '';
  try{
    const status = document.getElementById('admin-status-select').value;
    const school = document.getElementById('admin-school-select').value;
    const klass = document.getElementById('admin-class-input').value.trim();
    const q = document.getElementById('admin-name-input').value.trim();
    const qs = new URLSearchParams();
    if(status !== 'reviewed') qs.set('status', status);
    if(school) qs.set('school', school);
    if(klass) qs.set('class', klass);
    if(q) qs.set('q', q);
    let list = await apiFetch('/api/admin/students?' + qs.toString());
    list = list.filter(s => s.approval_status !== 'pending'); // 待審的只出現在「① 審核申請」
    countEl.textContent = '共 ' + list.length + ' 人';
    if(!list.length){ tbody.innerHTML = '<tr><td colspan="7">沒有符合條件的學生</td></tr>'; return; }
    tbody.innerHTML = list.map(s => {
      const ok = s.approval_status === 'approved';
      return `<tr>
        <td>${escapeHtml(s.name)}</td>
        <td>${s.school ? escapeHtml(s.school) : '<span style="color:var(--muted)">尚未填寫</span>'}</td>
        <td>${s.class_name ? escapeHtml(s.class_name) : '—'}</td>
        <td>${escapeHtml(s.email)}</td>
        <td>${ok ? '<span class="chip status-approved">已核准</span>' : '<span class="chip status-rejected">已拒絕</span>'}</td>
        <td>${s.approved_at ? new Date(s.approved_at).toLocaleString('zh-TW') : '—'}</td>
        <td style="display:flex;gap:6px;flex-wrap:wrap">
          ${ok ? `<button class="btn-xs reject" data-on="click" data-act="adminSetStatus" data-args='["${s.id}","reject"]'>撤銷核准</button>`
               : `<button class="btn-xs approve" data-on="click" data-act="adminSetStatus" data-args='["${s.id}","approve"]'>改為通過</button>`}
          <button class="btn-xs reset" data-on="click" data-act="adminSetStatus" data-args='["${s.id}","reset"]'>退回重審</button>
        </td>
      </tr>`;
    }).join('');
  }catch(e){
    tbody.innerHTML = '<tr><td colspan="7">載入失敗：'+escapeHtml(e.message)+'</td></tr>';
  }
}

async function loadAdminSchools(){
  try{
    const list = await apiFetch('/api/admin/schools');
    const sel = document.getElementById('admin-school-select');
    const cur = sel.value;
    const bySchool = new Map();
    list.forEach(x => bySchool.set(x.school, (bySchool.get(x.school) || 0) + x.total));
    sel.innerHTML = '<option value="">全部學校</option>' + [...bySchool.entries()].map(([school, total]) =>
      `<option value="${escapeHtml(school)}">${escapeHtml(school)}（${total} 人）</option>`).join('');
    sel.value = bySchool.has(cur) ? cur : '';
  }catch(e){}
}

function adminClearFilters(){
  document.getElementById('admin-name-input').value = '';
  document.getElementById('admin-class-input').value = '';
  document.getElementById('admin-school-select').value = '';
  loadAdminStudents();
}

async function adminSetStatus(userId, action){
  try{
    await apiFetch(`/api/admin/students/${userId}/${action}`, { method:'POST' });
    toast('已更新審核狀態');
    if(document.getElementById('admin-pane-pending').classList.contains('on')) loadAdminPending();
    else { loadAdminStudents(); apiFetch('/api/admin/students?status=pending').then(l => adminSetPendingCount(l.length)).catch(()=>{}); }
  }catch(e){
    toast('操作失敗：'+e.message);
  }
}

async function loadAdminScores(){
  const tbody = document.getElementById('admin-scores-body');
  tbody.innerHTML = '<tr><td colspan="10">載入中…</td></tr>';
  try{
    const list = await apiFetch('/api/admin/scores');
    if(!list.length){ tbody.innerHTML = '<tr><td colspan="10">目前沒有任何成績紀錄</td></tr>'; return; }
    tbody.innerHTML = list.map(r => `<tr>
      <td>${escapeHtml(r.name)}</td>
      <td>${r.school ? escapeHtml(r.school) : '—'}</td>
      <td>${r.class_name ? escapeHtml(r.class_name) : '—'}</td>
      <td>${escapeHtml(r.email)}</td>
      <td>${r.lang === 'python' ? 'Python' : 'C++'}</td>
      <td>${r.chapter ? ('Ch'+r.chapter) : '混合'}</td>
      <td><strong>${r.score}</strong></td>
      <td>${r.correct_count}/${r.total_questions}</td>
      <td>${new Date(r.submitted_at).toLocaleString('zh-TW')}</td>
      <td><button class="btn-xs reject" data-on="click" data-act="deleteScore" data-args='["${r.id}"]'>刪除</button></td>
    </tr>`).join('');
  }catch(e){
    tbody.innerHTML = '<tr><td colspan="10">載入失敗：'+escapeHtml(e.message)+'</td></tr>';
  }
}

async function deleteScore(id){
  try{
    await apiFetch(`/api/admin/scores/${id}`, { method:'DELETE' });
    toast('已刪除這筆成績');
    loadAdminScores();
  }catch(e){ toast('刪除失敗：'+e.message); }
}

/* 清除全部成績：按兩次才真的執行，避免誤觸。這個動作無法復原。 */
let _clearArmed = false;
async function clearAllScores(){
  const btn = document.getElementById('scores-clear-btn');
  if(!_clearArmed){
    _clearArmed = true;
    btn.textContent = '⚠️ 再按一次＝永久刪除全部成績';
    btn.classList.add('btn-red');
    setTimeout(() => {
      if(!_clearArmed) return;
      _clearArmed = false;
      btn.textContent = '🗑️ 清除全部成績';
      btn.classList.remove('btn-red');
    }, 6000);
    return;
  }
  _clearArmed = false;
  btn.textContent = '🗑️ 清除全部成績';
  btn.classList.remove('btn-red');
  try{
    const r = await apiFetch('/api/admin/scores?all=1&confirm=yes', { method:'DELETE' });
    toast(`已清除 ${r.deleted} 筆成績`);
    loadAdminScores();
  }catch(e){ toast('清除失敗：'+e.message); }
}

/* ============ BUILD SELECTS ============ */
function buildSelects(){
  const opts = '<option value="all">全部章節</option>' + CHS.map(c=>`<option value="${c.id}">${c.icon} 第${c.id}章 ${c.name}</option>`).join('');
  const el = document.getElementById('exam-ch');
  if(el) el.innerHTML = opts;
}

/* ============ EXAM 首頁頂部統計 ============ */
function renderExamHome(){
  const src = statsSource();
  document.getElementById('hs-exam').textContent = src.length;
  if(src.length){
    const best = Math.max(...src.map(e=>e.score));
    const avg = Math.round(src.reduce((s,e)=>s+e.score,0) / src.length);
    document.getElementById('hs-best').textContent = best;
    document.getElementById('hs-avg').textContent = avg;
  } else {
    document.getElementById('hs-best').textContent = '—';
    document.getElementById('hs-avg').textContent = '—';
  }
}

/* ============ CODE RENDERING（語法高亮） ============ */
/* ============ C++ → Python 程式碼轉換器 ============ */
// 輔助：把缺少 {} 的單敘述本體（for/while/if/else 後跟單一敘述）補上大括號，
// 讓後續的「大括號→縮排」處理可以一致地進行。
function addBracesToSingleStatements(code) {
  let result = '';
  let i = 0;
  const N = code.length;

  function skipParenGroup(p) {
    if (code[p] !== '(') return p;
    let depth = 0;
    while (p < N) {
      if (code[p] === '(') depth++;
      else if (code[p] === ')') { depth--; if (depth === 0) return p + 1; }
      p++;
    }
    return p;
  }
  function findStmtEnd(p) {
    let depth = 0, inStr = false;
    while (p < N) {
      const ch = code[p];
      if (inStr) { if (ch === '"' && code[p-1] !== '\\') inStr = false; }
      else if (ch === '"') inStr = true;
      else if (ch === '(' || ch === '[' || ch === '{') depth++;
      else if (ch === ')' || ch === ']' || ch === '}') depth--;
      else if (ch === ';' && depth === 0) return p + 1;
      p++;
    }
    return p;
  }

  while (i < N) {
    const rest = code.substring(i);
    let kw = null, kwLen = 0;
    if (/^for\b/.test(rest))                { kw = 'for';     kwLen = 3; }
    else if (/^if\b/.test(rest))            { kw = 'if';      kwLen = 2; }
    else if (/^else\s+if\b/.test(rest))     { kw = 'elseif';  kwLen = rest.match(/^else\s+if/)[0].length; }
    else if (/^else\b/.test(rest))          { kw = 'else';    kwLen = 4; }
    else if (/^while\b/.test(rest))         { kw = 'while'; kwLen = 5; }

    if (!kw)                                       { result += code[i]; i++; continue; }
    // 詞邊界（避免 myfor 之類）
    if (i > 0 && /\w/.test(code[i-1]))             { result += code[i]; i++; continue; }

    result += code.substring(i, i + kwLen);
    i += kwLen;
    // 跳過空白
    while (i < N && /\s/.test(code[i])) { result += code[i]; i++; }
    // 跳過括號（else 沒有）
    if (kw !== 'else') {
      if (code[i] !== '(') continue;
      const pe = skipParenGroup(i);
      result += code.substring(i, pe);
      i = pe;
    }
    // 找本體前的空白
    let wsStart = i;
    while (i < N && /\s/.test(code[i])) i++;

    if (code[i] === '{') {
      result += code.substring(wsStart, i + 1);
      i++;
    } else {
      // 沒有 {} → 補上
      result += code.substring(wsStart, i);
      result += '{';
      const stmtEnd = findStmtEnd(i);
      // 遞迴處理本體（可能又是控制結構）
      result += addBracesToSingleStatements(code.substring(i, stmtEnd));
      result += '}';
      i = stmtEnd;
    }
  }
  return result;
}

/* 只對「字串常值以外」的部分套用轉換（避免改到 "..." 或 '...' 裡的內容） */
function pyOutsideStrings(src, fn){
  return src.split(/("(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*')/).map((seg, i) => i % 2 ? seg : fn(seg)).join('');
}

/* 把 kw( 條件 ) 轉成 Python 的「kw 條件:」；括號以平衡方式配對，支援巢狀括號 */
function pyCondHeader(src, kwPattern, pyKw){
  const re = new RegExp('(^|[^\\w])' + kwPattern + '\\s*\\(', 'g');
  let out = '', last = 0, m;
  while((m = re.exec(src))){
    const open = m.index + m[0].length - 1;
    let depth = 0, p = open;
    for(; p < src.length; p++){
      if(src[p] === '(') depth++;
      else if(src[p] === ')'){ depth--; if(depth === 0) break; }
    }
    if(p >= src.length) break;
    out += src.slice(last, m.index) + m[1] + pyKw + ' ' + src.slice(open + 1, p).trim() + ':';
    last = p + 1; re.lastIndex = last;
  }
  return out + src.slice(last);
}

/* 運算子：&& || ! → and or not；整數除法 / → //；(int)x → int(x)；strlen → len */
function pyOperators(src){
  return pyOutsideStrings(src, seg => {
    let s = seg;
    s = s.replace(/!=/g, '\u0001');
    s = s.replace(/\s*&&\s*/g, ' and ').replace(/\s*\|\|\s*/g, ' or ');
    s = s.replace(/!\s*(?=[\w(])/g, 'not ');
    s = s.replace(/\u0001/g, '!=');
    // C 的整數除法在 Python 要寫成 //（/ 在 Python 是浮點除法）
    s = s.replace(/\/+=?/g, m => m === '/' ? '//' : (m === '/=' ? '//=' : m));
    s = s.replace(/\(int\)\s*(\w+|\([^)]*\))/g, 'int($1)');
    s = s.replace(/\((?:double|float)\)\s*(\w+|\([^)]*\))/g, 'float($1)');
    s = s.replace(/\bstrlen\s*\(/g, 'len(');
    return s;
  });
}

/* for 迴圈上下界：讓 range() 讀起來像人寫的 Python */
function pyBoundPlus(expr, delta){
  const e = expr.trim();
  if(/^-?\d+$/.test(e)) return String(parseInt(e, 10) + delta);
  if(/^\w+$/.test(e)) return e + (delta > 0 ? ' + ' : ' - ') + Math.abs(delta);
  return '(' + e + ')' + (delta > 0 ? ' + ' : ' - ') + Math.abs(delta);
}
function pyRange(start, stop, step){
  const a = start.trim(), b = stop.trim();
  if(step === undefined) return a === '0' ? `range(${b})` : `range(${a}, ${b})`;
  return `range(${a}, ${b}, ${String(step).trim()})`;
}

function cToPyBody(c){
  let py = c;

  // 0) 註解 // 與 /* */ → #
  py = py.replace(/\/\*\s*([^\n]*?)\s*\*\//g, '# $1');
  py = py.replace(/\/\/(.*)$/gm, '#$1');

  // 0.2) 函式原型宣告（如 int g(int);）在 Python 不需要
  py = py.replace(/^[ \t]*(?:int|void|double|float|char|long|short|bool)\s+\w+\s*\((?:\s*(?:int|void|double|float|char|long|short|bool)\s*\*?\s*\w*\s*,?)*\)\s*;[ \t]*\n?/gm, '');

  // 0.5) 暫存 do-while（Python 沒有 do-while，之後還原成 while True + break）
  const dwStash = {};
  let dwId = 0;
  py = py.replace(/do\s*\{([\s\S]*?)\}\s*while\s*\(([^)]+)\)\s*;?/g, (_, body, cond) => {
    const k = `__DW${dwId++}__`;
    dwStash[k] = { body, cond };
    return k;
  });

  // 1) 給單敘述本體補上大括號（讓後續 indent 處理一致）
  py = addBracesToSingleStatements(py);

  // 2) 二維陣列
  py = py.replace(/\b(?:int|char|double|float)\s+(\w+)\s*\[\d+\]\s*\[\d+\]\s*=\s*\{\{([\s\S]*?)\}\}\s*;?/g, (_, name, body) => {
    const rows = body.split(/\}\s*,\s*\{/).map(r => '[' + r.replace(/[{}]/g, '').trim() + ']');
    return `${name} = [${rows.join(', ')}];`;
  });

  // 3) 一維陣列
  py = py.replace(/\b(?:int|char|double|float)\s+(\w+)\s*\[\d*\]\s*=\s*\{([^}]*)\}\s*;?/g, (_, name, body) => `${name} = [${body.trim()}];`);

  // 4) 字串宣告
  py = py.replace(/\bchar\s+(\w+)\s*\[\d*\]\s*=\s*("([^"]*)")\s*;?/g, '$1 = $2;');

  // 5) 函式定義
  py = py.replace(/\b(?:int|void|double|float|char|long|short|bool)\s+(\w+)\s*\(([^)]*)\)\s*\{/g, (_, name, params) => {
    const args = params.split(',').map(p => {
      const m = p.trim().match(/(?:int|char|double|float|void|long|short|bool)?\s*\*?\s*&?\s*(\w+)/);
      return m ? m[1] : p.trim();
    }).filter(a => a && a !== 'void').join(', ');
    return `def ${name}(${args}):{`;
  });

  // 6) 變數宣告（未給初值者補 0；未給初值的陣列補成全 0 的串列）
  py = py.replace(/\b(?:int|double|float|long|short|unsigned|bool|char)\s+([^;{}]+);/g, (m, body) => {
    const parts = [];
    let depth = 0, cur = '';
    for (const ch of body) {
      if (ch === '(' || ch === '[') depth++;
      else if (ch === ')' || ch === ']') depth--;
      else if (ch === ',' && depth === 0) { parts.push(cur.trim()); cur = ''; continue; }
      cur += ch;
    }
    if (cur.trim()) parts.push(cur.trim());
    return parts.map(p => {
      if (p.includes('=')) return p;
      let a;
      if ((a = p.match(/^(\w+)\s*\[(\w+)\]\s*\[(\w+)\]$/))) return `${a[1]} = [[0] * ${a[3]} for _ in range(${a[2]})]`;
      if ((a = p.match(/^(\w+)\s*\[(\w+)\]$/))) return `${a[1]} = [0] * ${a[2]}`;
      return p + ' = 0';
    }).join('; ') + ';';
  });

  // 7) for 迴圈 → range()：<= 必須先匹配，再 <（用 (?!=) 避免吃到 <=）
  py = py.replace(/for\s*\(\s*(\w+)\s*=\s*([^;]+?)\s*;\s*\1\s*<=\s*([^;]+?)\s*;\s*\1\s*\+\+\s*\)/g, (_, v, a, b) => `for ${v} in ${pyRange(a, pyBoundPlus(b, 1))}:`);
  py = py.replace(/for\s*\(\s*(\w+)\s*=\s*([^;]+?)\s*;\s*\1\s*<=\s*([^;]+?)\s*;\s*\1\s*\+=\s*([^)]+)\)/g, (_, v, a, b, s) => `for ${v} in ${pyRange(a, pyBoundPlus(b, 1), s)}:`);
  py = py.replace(/for\s*\(\s*(\w+)\s*=\s*([^;]+?)\s*;\s*\1\s*<(?!=)\s*([^;]+?)\s*;\s*\1\s*\+\+\s*\)/g, (_, v, a, b) => `for ${v} in ${pyRange(a, b)}:`);
  py = py.replace(/for\s*\(\s*(\w+)\s*=\s*([^;]+?)\s*;\s*\1\s*<(?!=)\s*([^;]+?)\s*;\s*\1\s*\+=\s*([^)]+)\)/g, (_, v, a, b, s) => `for ${v} in ${pyRange(a, b, s)}:`);
  py = py.replace(/for\s*\(\s*(\w+)\s*=\s*([^;]+?)\s*;\s*\1\s*>=\s*([^;]+?)\s*;\s*\1--\s*\)/g, (_, v, a, b) => `for ${v} in ${pyRange(a, pyBoundPlus(b, -1), -1)}:`);
  py = py.replace(/for\s*\(\s*(\w+)\s*=\s*([^;]+?)\s*;\s*\1\s*>(?!=)\s*([^;]+?)\s*;\s*\1--\s*\)/g, (_, v, a, b) => `for ${v} in ${pyRange(a, b, -1)}:`);
  py = py.replace(/for\s*\(\s*(\w+)\s*=\s*([^;]+?)\s*;\s*\1\s*>(?!=)\s*([^;]+?)\s*;\s*\1\s*-=\s*([^)]+)\)/g, (_, v, a, b, s) => `for ${v} in ${pyRange(a, b, '-' + pyBoundPlus(s, 0).replace(/ [+-] 0$/, ''))}:`);

  // 8) while / if / else（條件括號以平衡方式配對）
  py = pyCondHeader(py, 'while', 'while');
  py = pyCondHeader(py, 'else\\s+if', 'elif');
  py = pyCondHeader(py, 'if', 'if');
  py = py.replace(/\}\s*else\s*\{/g, '} else:{');
  py = py.replace(/\belse\s*\{/g, 'else:{');

  // 9) ++ / --（僅支援獨立敘述；出現在運算式中的會留下殘跡，由出題端的檢查擋掉）
  py = py.replace(/(\w+)\+\+/g, '$1 += 1');
  py = py.replace(/\+\+(\w+)/g, '$1 += 1');
  py = py.replace(/(\w+)--/g, '$1 -= 1');
  py = py.replace(/--(\w+)/g, '$1 -= 1');

  // 10) 運算子 / 型別轉換 / strlen
  py = pyOperators(py);

  // 11) printf → print。C 的 printf 不會自動換行，所以格式字串結尾沒有 \n 時要加 end=""
  py = py.replace(/printf\s*\(\s*"([^"]*)"\s*\)\s*;?/g, (_, fmt) => /\\n$/.test(fmt) ? `print("${fmt.replace(/\\n$/, '')}");` : `print("${fmt}", end="");`);
  py = py.replace(/printf\s*\(\s*"([^"]*)"\s*,\s*((?:[^()]|\([^()]*\))+?)\s*\)\s*;?/g, (_, fmt, args) => {
    const tokens = [];
    let depth = 0, cur = '';
    for (const ch of args) {
      if (ch === '(' || ch === '[') depth++;
      else if (ch === ')' || ch === ']') depth--;
      else if (ch === ',' && depth === 0) { tokens.push(cur.trim()); cur = ''; continue; }
      cur += ch;
    }
    if (cur.trim()) tokens.push(cur.trim());
    const newline = /\\n$/.test(fmt);
    const body = fmt.replace(/\\n$/, '');
    const SPEC = /%[+\-]?\d*\.?\d*(?:ld|lld|[dfcs])/g;
    const tail = newline ? '' : ', end=""';
    // 整個格式就是單一個 %d：直接 print(運算式)，不必包成 f-string
    if (tokens.length === 1 && body.replace(SPEC, '') === '' && (body.match(SPEC) || []).length === 1) return `print(${tokens[0]}${tail});`;
    let idx = 0;
    const newFmt = body.replace(SPEC, () => '{' + (tokens[idx++] || '') + '}');
    return `print(f"${newFmt}"${tail});`;
  });

  // 12) return / break / continue
  py = py.replace(/return\s+([^;]+?);/g, 'return $1;');
  py = py.replace(/\bbreak\b\s*;/g, 'break;');
  py = py.replace(/\bcontinue\b\s*;/g, 'continue;');

  // 13) 保護字串內容（避免字串裡的 ; { } 被後續步驟當成語法）
  const strStash = {};
  let strId = 0;
  py = py.replace(/((?:\bf)?"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*')/g, (m) => {
    const k = `__STR${strId++}__`;
    strStash[k] = m;
    return k;
  });

  // 14) 分號 → 換行
  py = py.replace(/;+/g, '\n');

  // 15) 大括號 → 縮排
  const lines = [];
  let indent = 0;
  for (let raw of py.split('\n')) {
    let line = raw.trim();
    if (!line) continue;
    let seg = '';
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '{') {
        if (seg.trim()) lines.push('    '.repeat(indent) + seg.trim());
        indent++; seg = '';
      } else if (ch === '}') {
        if (seg.trim()) lines.push('    '.repeat(indent) + seg.trim());
        indent = Math.max(0, indent - 1); seg = '';
      } else seg += ch;
    }
    if (seg.trim()) lines.push('    '.repeat(indent) + seg.trim());
  }
  let final = lines.filter(l => l.trim()).join('\n');

  // 16) 若某個 `:` 結尾的行下方沒有任何縮排內容（空 body），補一個 pass
  const ll = final.split('\n');
  const out2 = [];
  for (let i = 0; i < ll.length; i++) {
    out2.push(ll[i]);
    if (/:\s*$/.test(ll[i]) && !/^\s*#/.test(ll[i])) {
      const curIndent = (ll[i].match(/^ */) || [''])[0].length;
      const next = ll[i+1];
      const nextIndent = next ? (next.match(/^ */) || [''])[0].length : -1;
      if (!next || nextIndent <= curIndent) {
        out2.push(' '.repeat(curIndent + 4) + 'pass');
      }
    }
  }
  final = out2.join('\n');

  // 17) 還原字串
  for (const k in strStash) final = final.split(k).join(strStash[k]);

  // 18) 還原 do-while：while True + 條件不成立時 break
  for (const k in dwStash) {
    const { body, cond } = dwStash[k];
    const bodyPy = cToPyBody(body);
    const re = new RegExp('^( *)' + k + '\\s*$', 'm');
    final = final.replace(re, (_, sp) => {
      const inner = bodyPy.split('\n').map(l => sp + '    ' + l).join('\n');
      return `${sp}while True:\n${inner}\n${sp}    if not (${pyOperators(cond).trim()}):\n${sp}        break`;
    });
  }

  return final;
}

/* 只會執行到一次的 print 不需要 end=""（讓程式碼讀起來自然）。
   條件：沒有任何 print 位於迴圈或 main 以外的函式內，且
   (a) 整份程式只有一個 print，或 (b) 所有 print 分屬同一條 if/elif/else 鏈的不同分支。 */
function tidyPyPrints(src){
  const lines = src.split('\n');
  const ind = l => l.match(/^ */)[0].length;
  const P = [];
  lines.forEach((l, i) => { if (/^\s*print\(/.test(l)) P.push(i); });
  if (!P.length) return src;
  const headersOf = i => {
    const hs = []; let d = ind(lines[i]);
    for (let k = i - 1; k >= 0 && d > 0; k--) {
      if (!lines[k].trim()) continue;
      const dk = ind(lines[k]);
      if (dk < d) { hs.push(k); d = dk; }
    }
    return hs;
  };
  const repeated = i => headersOf(i).some(k => /^\s*(for|while)\b/.test(lines[k]) || (/^\s*def\s+\w+/.test(lines[k]) && !/^\s*def\s+main\(/.test(lines[k])));
  if (P.some(repeated)) return src;
  let safe = false;
  if (P.length === 1) safe = true;
  else {
    const d = ind(lines[P[0]]);
    if (d >= 4 && P.every(i => ind(lines[i]) === d)) {
      const heads = P.map(i => headersOf(i)[0]);
      const distinct = new Set(heads).size === heads.length;
      const branches = heads.every(k => k !== undefined && ind(lines[k]) === d - 4 && /^\s*(if|elif|else)\b/.test(lines[k]));
      if (distinct && branches) {
        const first = Math.min(...heads), last = Math.max(...heads);
        let chain = /^\s*if\b/.test(lines[first]);
        for (let k = first + 1; k <= last && chain; k++) {
          if (!lines[k].trim()) continue;
          const dk = ind(lines[k]);
          if (dk < d - 4) chain = false;
          else if (dk === d - 4 && !/^\s*(elif|else)\b/.test(lines[k])) chain = false;
        }
        safe = chain;
      }
    }
  }
  if (!safe) return src;
  return lines.map(l => /^\s*print\(/.test(l) ? l.replace(/, end=""\)\s*$/, ')') : l).join('\n');
}

function toPython(c){
  if(!c) return '';
  let final = tidyPyPrints(cToPyBody(c));
  // C 的 main() 會自動被執行；Python 必須明確呼叫
  if(/^def main\(\):/m.test(final)) final += '\nmain()';
  return final;
}

/* 轉換結果若仍殘留 C 專屬語法，代表轉換器不支援該寫法，Python 模式不出這一題 */
function hasCResidue(py){
  const bare = String(py).replace(/#[^\n]*/g, '').replace(/(?:\bf)?"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'/g, '""');
  return /\b(?:printf|scanf|sizeof|struct|NULL|nullptr|static|switch|case|default|cout|cin|endl|typedef|const)\b|\b(?:int|char|double|float|bool|void|long|short|unsigned)\s+[A-Za-z_*]|\+\+|--|&&|\|\||->|#include|#define|[{};?]|\bfor\s*\(|\bdo\b/.test(bare);
}

/* 題目實際顯示的程式碼（Python 模式用出題時已轉好的 pyCode） */
function codeForDisplay(q){
  if(!q || !q.code) return '';
  if(q.lang === 'python') return q.pyCode != null ? q.pyCode : toPython(q.code);
  return q.code;
}

/* ============ CODE RENDERING（語法高亮，支援 C++/Python） ============ */
/* 單趟掃描的詞法高亮：每個 token 各自跳脫後再包 <span>，
   不會像「逐步 replace」那樣把前一步產生的 <span class="..."> 再當成程式碼處理。 */
function highlightCode(src, lang){
  const KW_CPP = ['int','char','double','float','void','bool','long','short','unsigned','if','else','for','while','do','switch','case','default','break','continue','return','static','struct','typedef','const','sizeof','printf','scanf','main','include','define','using','namespace','std','cout','cin','endl','class','public','private','new','delete','true','false','NULL','nullptr'];
  const KW_PY  = ['def','return','if','elif','else','for','while','in','range','print','len','int','float','str','True','False','None','and','or','not','break','continue','pass','class','import','from','as','with','try','except','finally','raise','lambda','global','nonlocal','yield','is'];
  const KW = new Set(lang === 'python' ? KW_PY : KW_CPP);
  const esc = s => s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
  const re = lang === 'python'
    ? /(#[^\n]*)|((?:\bf)?"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*')|(\b\d+(?:\.\d+)?\b)|([A-Za-z_]\w*)/g
    : /(\/\/[^\n]*|\/\*[\s\S]*?\*\/)|("(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*')|(\b(?:0[xX][0-9A-Fa-f]+|\d+(?:\.\d+)?)\b)|([A-Za-z_]\w*)/g;
  let out = '', last = 0, m;
  while((m = re.exec(src))){
    out += esc(src.slice(last, m.index));
    const t = esc(m[0]);
    if(m[1]) out += `<span class="cm">${t}</span>`;
    else if(m[2]) out += `<span class="st">${t}</span>`;
    else if(m[3]) out += `<span class="nm">${t}</span>`;
    else out += KW.has(m[0]) ? `<span class="kw">${t}</span>` : t;
    last = m.index + m[0].length;
  }
  return out + esc(src.slice(last));
}
function renderCode(code, lang){
  if(!code) return '';
  lang = lang || 'cpp';
  const h = highlightCode(code, lang);
  const langLabel = lang === 'python' ? '🐍 Python' : '⚙️ C++';
  return `<div class="code-wrap"><div class="code-header"><span class="code-dots"><span class="r"></span><span class="y"></span><span class="g"></span></span><span class="code-lang">${langLabel}</span></div><pre class="code-block">${h}</pre></div>`;
}

/* ============ Q RENDER ============ */
/* 詳解各段小標題與對應樣式（需與 buildDetailedExp 產生的標題一致） */
const EXP_SECTIONS = [
  ['【本題考點】', 'exp-sec-blue'],
  ['【解題步驟】', 'exp-sec-green'],
  ['【正確答案】', 'exp-sec-green'],
  ['【其他選項說明】', 'exp-sec-pink'],
  ['【解題關鍵提示】', 'exp-sec-amber'],
  ['【常見錯誤陷阱】', 'exp-sec-red'],
  ['【延伸觀念】', 'exp-sec-purple']
];
window._qmap = {};
function renderQuestion(q, opts){
  opts = opts || {};
  window._qmap[q.id] = q;
  const sel = opts.userAns;
  const showAns = opts.showAns;
  const num = opts.num || '';
  const chT = `<span class="ch-tag" style="background:#fef3c7;color:#92400e">第 ${q.ch} 章</span>`;
  const cardCls = (!showAns && sel >= 0) ? 'qcard q-answered' : 'qcard';
  let html = `<div class="${cardCls}" id="qc-${q.id}">
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;flex-wrap:wrap;gap:6px">
      <div>${num?`<strong>${num}.</strong> `:''}${chT}</div>
    </div>
    <div class="qtxt">${q.q}</div>
    ${renderCode(codeForDisplay(q), q.lang || 'cpp')}
    <div class="opts"${opts.qIdx != null ? ' role="radiogroup" aria-label="選項"' : ''}>`;
  q.opts.forEach((o,i)=>{
    let cls = 'opt';
    if(showAns){
      if(i===q.a) cls += ' correct';
      else if(sel===i) cls += ' wrong';
    } else if(sel===i){
      cls += ' selected';
    }
    // 原本是把 'examPick(qi,IDX)' 這串字塞進 onclick 再把 IDX 換掉；
    // 改成委派之後直接帶題號與選項索引，不再拼字串。
    /* 選項原本是純 div：滑鼠點得到，但 Tab 跳不過來、Enter 也選不了，
       讀螢幕軟體也不知道這是一組單選。補上 radio 語意與 tabindex 之後，
       鍵盤與輔助工具才操作得了。（A–D／1–4 的快捷鍵本來就有，是另一條路。） */
    const pick = opts.qIdx != null
      ? ` data-on="click" data-act="examPick" data-args='[${opts.qIdx},${i}]'` +
        ` role="radio" tabindex="0" aria-checked="${sel === i ? 'true' : 'false'}"`
      : '';
    html += `<div class="${cls}"${pick}>
      <span class="lt" style="font-weight:700;margin-right:8px">${String.fromCharCode(65+i)}:</span><span>${escapeHtml(o)}</span></div>`;
  });
  html += '</div>';
  // 作答中與交卷後的檢討都要能回報。檢討時學生才看得到正解，
  // 「我選的明明是對的」通常是那一刻才發現，所以那裡比作答中更需要這個按鈕。
  // 檢討沒有 qIdx（那是作答用的題號），改用 canReport 另外標，index 傳 -1。
  if(opts.qIdx != null || opts.canReport){
    const ri = opts.qIdx != null ? opts.qIdx : -1;
    html += `<div style="margin-top:10px;text-align:right">
      <button class="rep-btn" data-on="click" data-act="reportQ" data-args='[${ri},"${q.id}"]'>⚠️ 這題怪怪的，回報給老師</button>
    </div>`;
  }
  if(showAns){
    const detailed = q.detailedExp || q.exp;
    const safe = String(detailed).replace(/</g,'&lt;').replace(/>/g,'&gt;');
    let styled = safe;
    EXP_SECTIONS.forEach(([title, cls]) => {
      styled = styled.replace(new RegExp('^' + title + '\\n?', 'm'), `<div class="exp-sec ${cls}">${title}</div>`);
    });
    html += `<div class="exp-box">${styled.replace(/\n/g,'<br>')}</div>`;
  }
  html += '</div>';
  return html;
}

/* ============ EXAM ============ */
/* 從題池中依「難度 × 章節」均衡抽取考題
   三個難度等級各佔 1/3；每個難度內再按章節平均分配 */
/* 從已經篩好難度的題庫抽一份考卷：章節輪流抽，同題型盡量不重複。
   先前的版本會在這裡再依難度三等分，等於把使用者選的難度洗掉，
   而且章節是在各難度層內才平均，造成某些章節整份考卷只出現一題。 */
function pickExamBalanced(pool, cnt){
  pool.forEach((q, i) => { q.fp = q.id || ('p'+i); });

  const byCh = {};
  pool.forEach(q => (byCh[q.ch] = byCh[q.ch] || []).push(q));
  const chapters = Object.keys(byCh).map(Number).sort((a,b)=>a-b);
  if(!chapters.length) return [];

  const queue = {};
  chapters.forEach(ch => queue[ch] = shuf(byCh[ch]));
  const selected = [], taken = new Set(), genUsed = new Map();

  const takeFrom = (ch, maxPerGen) => {
    const q = queue[ch].find(x => !taken.has(x.fp) && (genUsed.get(x.gen) || 0) < maxPerGen);
    if(!q) return false;
    taken.add(q.fp);
    genUsed.set(q.gen, (genUsed.get(q.gen) || 0) + 1);
    selected.push(q);
    return true;
  };

  // 先要求題型完全不重複；湊不滿再逐步放寬到每種題型最多 2、3 題
  for(let maxPerGen = 1; maxPerGen <= 3 && selected.length < cnt; maxPerGen++){
    let progress = true;
    while(selected.length < cnt && progress){
      progress = false;
      for(const ch of chapters){
        if(selected.length >= cnt) break;
        if(takeFrom(ch, maxPerGen)) progress = true;
      }
    }
  }
  if(selected.length < cnt){
    shuf(pool.filter(q => !taken.has(q.fp)))
      .slice(0, cnt - selected.length)
      .forEach(q => { taken.add(q.fp); selected.push(q); });
  }
  return shuf(selected).slice(0, cnt);
}

async function startExam(){
  let ch = document.getElementById('exam-ch').value;
  const cnt = Math.min(50, Math.max(5, parseInt(document.getElementById('exam-cnt').value) || 25));
  // Python 模式選了 Ch6 → 切回全部章節（指標題在 Python 不適用）
  if(G.lang === 'python' && ch === '6'){
    toast('Python 模式不含指標題，已自動切為全部章節');
    ch = 'all';
    document.getElementById('exam-ch').value = 'all';
  }
  const chNum = ch === 'all' ? null : parseInt(ch);
  const btn0 = document.getElementById('exam-start-btn');
  const bar0 = document.getElementById('exam-genbar');
  btn0.disabled = true;
  bar0.classList.remove('hidden');
  bar0.textContent = '📝 出題中…';
  await new Promise(r => requestAnimationFrame(() => setTimeout(r, 0)));  // 讓提示先畫出來

  // 題目一律由伺服器出卷：答案留在伺服器，前端拿不到，分數也由伺服器算。
  // 連不上時退回本機出題，但那份成績不會記錄，畫面上會講清楚。
  let examQs = null, examId = null, limitMs = 90*60*1000, offline = false;
  try{
    const r = await apiFetch('/api/exam/start', { method:'POST',
      body: JSON.stringify({ lang:G.lang, chapter:chNum, count:cnt, diff:G.diff }) });
    examQs = r.qs; examId = r.examId; limitMs = r.limitMs || limitMs;
    if(r.relaxed) toast('此難度題目不足，已混入其他難度補滿');
    if(examQs.length < cnt) toast(`這個章節與難度最多只出得到 ${examQs.length} 題`);
  }catch(e){
    offline = true;
    toast('連不上伺服器，改用離線練習（這次成績不會記錄）');
  }
  if(!examQs){
    const poolSize = Math.max(150, cnt * 6);
    let pool = generateDerived(poolSize, chNum, G.lang, G.diff);
    if(pool.length < cnt){
      const extra = generateDerived(poolSize, chNum, G.lang, null);
      const have = new Set(pool.map(q => q.q));
      pool = pool.concat(extra.filter(q => !have.has(q.q)));
    }
    if(pool.length < cnt){
      btn0.disabled = false; bar0.classList.add('hidden');
      toast('題庫不足，請改章節或減少題數'); return;
    }
    examQs = pickExamBalanced(pool, cnt);
  }
  btn0.disabled = false;
  bar0.classList.add('hidden');

  G.examState = {
    qs: examQs,
    ans: new Array(examQs.length).fill(-1),
    idx: 0,
    lang: G.lang,
    startTs: Date.now(),
    limit: limitMs,
    examId,
    offline,
  };
  clearExamProgress();
  document.getElementById('exam-intro').classList.add('hidden');
  document.getElementById('exam-run').classList.remove('hidden');
  document.getElementById('exam-result').classList.add('hidden');
  document.getElementById('exam-prog-txt').textContent = `0/${examQs.length}`;
  saveExamProgress();
  startTimer();
  renderExamQ();
  renderQPalette();
}
/* 回報一題有問題。
   不用 prompt()：部分 App 內建瀏覽器（例如從 LINE 開連結）不顯示那個視窗，
   學生按了會以為壞掉。改成頁面內的小面板，並給常見原因的快選。 */
const REPORT_REASONS = ['答案好像不對', '選項有問題（重複或都不對）', '題目看不懂', '程式碼怪怪的'];

function reportQ(qIdx, qid){
  const q = window._qmap[qid];
  if(!q) return;
  if(document.getElementById('rep-panel')) return;      // 已經開著就不重複開
  const wrap = document.createElement('div');
  wrap.id = 'rep-panel';
  wrap.className = 'rep-mask';
  wrap.innerHTML = `
    <div class="rep-box" role="dialog" aria-label="回報這一題">
      <div class="rep-title">這題怪怪的？</div>
      <div class="rep-sub">選一個最接近的原因，老師會看到這一題的完整內容。</div>
      <div class="rep-reasons">
        ${REPORT_REASONS.map((r,i)=>`<button type="button" class="rep-chip" data-i="${i}">${escapeHtml(r)}</button>`).join('')}
      </div>
      <textarea id="rep-note" class="rep-note" rows="2" placeholder="想多說幾句？（可留空）" maxlength="300"></textarea>
      <div class="rep-act">
        <button type="button" class="btn-sm" id="rep-cancel">取消</button>
        <button type="button" class="btn-sm btn-primary" id="rep-send">送出</button>
      </div>
    </div>`;
  document.body.appendChild(wrap);
  const note = wrap.querySelector('#rep-note');
  let picked = -1;
  wrap.querySelectorAll('.rep-chip').forEach(b => b.onclick = () => {
    picked = Number(b.dataset.i);
    wrap.querySelectorAll('.rep-chip').forEach(x => x.classList.toggle('on', x === b));
  });
  const close = () => wrap.remove();
  wrap.querySelector('#rep-cancel').onclick = close;
  wrap.onclick = e => { if(e.target === wrap) close(); };
  wrap.querySelector('#rep-send').onclick = async () => {
    const parts = [];
    if(picked >= 0) parts.push(REPORT_REASONS[picked]);
    if(note.value.trim()) parts.push(note.value.trim());
    const body = {
      // 作答中帶 examId 與題號，伺服器自己從考卷撈題目與正解，內容不會被竄改；
      // 檢討時考卷已交、session 也刪了，qIdx 是 -1，伺服器改用前端送的內容。
      examId: (qIdx >= 0 && G.examState && G.examState.examId) || '',
      index: qIdx,
      note: parts.join('：'),
      q: { q:q.q, code:q.code ?? null, pyCode:q.pyCode ?? null, opts:q.opts,
           a: (q.a != null ? q.a : null), exp:q.exp ?? null, gen:q.gen ?? null, ch:q.ch, lang:q.lang || G.lang },
    };
    try{
      const r = await fetch('/api/exam/report', {method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify(body)});
      const d = await r.json().catch(()=>({}));
      if(!r.ok) throw new Error(d.error || '回報失敗');
      close();
      document.querySelectorAll(`#qc-${qid} .rep-btn`).forEach(b=>{
        b.textContent = d.merged ? '✅ 這題你已經回報過了' : '✅ 已回報，謝謝';
        b.classList.add('sent'); b.onclick = null;
      });
      toast(d.merged ? '這題先前已回報過，備註已更新' : '已回報，老師會看到這一題');
    }catch(e){ toast(e.message || '回報失敗，請稍後再試'); }
  };
}

/* 自動跳下一題的計時器。留著 handle 才取消得掉——考試中途結束時若不取消，
   它會在 0.5 秒後對著已經清空的 examState 操作。 */
let _autoNext = null;

function renderExamQ(){
  const s = G.examState;
  // 考卷可能在這之前就結束了（交完卷，或伺服器回報考卷已逾時而清掉）。
  // 這個函式會從好幾個地方被呼叫（自動跳題、鍵盤方向鍵、題號列），
  // 任何一條慢半拍都會打到空的 examState。
  if(!s) return;
  const qi = s.idx;
  const q = s.qs[qi];
  const total = s.qs.length;
  const done = s.ans.filter(x=>x>=0).length;

  // 難度標籤
  const diff = difficultyOf(q);
  const diffBadge = diff===1
    ? '<span style="background:#d1fae5;color:#065f46;padding:3px 9px;border-radius:99px;font-size:12px;font-weight:700">⭐ 基礎</span>'
    : diff===2
    ? '<span style="background:#fef3c7;color:#92400e;padding:3px 9px;border-radius:99px;font-size:12px;font-weight:700">⭐⭐ 進階</span>'
    : '<span style="background:#fee2e2;color:#991b1b;padding:3px 9px;border-radius:99px;font-size:12px;font-weight:700">⭐⭐⭐ 挑戰</span>';

  // 章節標籤
  const ch = CHS.find(c=>c.id===q.ch);
  const chBadge = ch ? `<span style="background:#e0e7ff;color:#3730a3;padding:3px 9px;border-radius:99px;font-size:12px;font-weight:700">${ch.icon} ${ch.name}</span>` : '';

  const html = `
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;flex-wrap:wrap;gap:6px">
      <div style="font-size:14px;font-weight:700;color:var(--dim)">第 <strong style="font-size:18px;color:var(--fg)">${qi+1}</strong> / ${total} 題</div>
      <div style="display:flex;gap:6px;flex-wrap:wrap">${chBadge} ${diffBadge}</div>
    </div>
    ${renderQuestion(q, {num:qi+1, qIdx:qi, userAns:s.ans[qi]})}
  `;
  document.getElementById('exam-qwrap').innerHTML = html;

  // 更新進度條
  document.getElementById('exam-prog-txt').textContent = `${done}/${total}`;
  document.getElementById('exam-pbar').style.width = (done/total*100)+'%';

  // 上一題/下一題按鈕狀態
  const prevBtn = document.getElementById('exam-prev');
  const nextBtn = document.getElementById('exam-next');
  if(prevBtn) prevBtn.disabled = (qi === 0);
  if(nextBtn) nextBtn.style.background = (qi === total-1) ? 'var(--dim)' : '';

  renderQPalette();
  scrollToExam();
}

/* 切題之後把畫面帶到考試區（計時器 → 題號列 → 題目）。
   原本是 window.scrollTo({top:0})，在桌機看不出問題，因為題目本來就在上面。
   但手機上頁首那張統計卡（已完成／最佳／平均）會疊成直的，高度將近兩個螢幕，
   捲到最頂等於每按一次「下一題」就被丟回統計卡，題目在一千多像素之外。
   25 題的考卷要這樣手動往下滑 25 次。
   改成捲到 #exam-run，並扣掉吸頂列的高度，免得第一行被蓋住。 */
function scrollToExam(){
  const run = document.getElementById('exam-run');
  if(!run){ window.scrollTo({top:0, behavior:'smooth'}); return; }
  const bar = document.getElementById('topbar');
  const offset = (bar ? bar.getBoundingClientRect().height : 0) + 8;
  const y = run.getBoundingClientRect().top + window.scrollY - offset;
  window.scrollTo({top: Math.max(0, y), behavior:'smooth'});
}
function renderQPalette(){
  const s = G.examState;
  document.getElementById('q-palette').innerHTML = s.qs.map((q,i)=>{
    const cls = (s.ans[i]>=0?'q-pal-btn done':'q-pal-btn');
    return `<div class="${cls}" data-on="click" data-act="jumpExam" data-args='[${i}]'>${i+1}</div>`;
  }).join('');
}
function examPick(qIdx, optIdx){
  G.examState.ans[qIdx] = optIdx;
  // 更新當前題目卡片的選項樣式（即時反饋）
  const q = G.examState.qs[qIdx];
  const card = document.getElementById('qc-'+q.id);
  if(card){
    card.classList.add('q-answered');
    card.querySelectorAll('.opt').forEach((el,i)=>{
      el.classList.toggle('selected', i===optIdx);
    });
  }
  // 更新進度 & 面板
  const s = G.examState;
  const done = s.ans.filter(x=>x>=0).length;
  document.getElementById('exam-prog-txt').textContent = `${done}/${s.qs.length}`;
  document.getElementById('exam-pbar').style.width = (done/s.qs.length*100)+'%';
  renderQPalette();
  saveExamProgress();
  // 選完後 0.5 秒自動跳下一題（最後一題不跳）
  if(qIdx < s.qs.length - 1){
    clearTimeout(_autoNext);
    _autoNext = setTimeout(()=>{
      // 這 0.5 秒之間考試可能已經結束（交完卷、或伺服器說考卷逾時而被清掉），
      // 那就不要再跳題了，否則會對著已經不存在的 examState 操作
      if(!G.examState || G.examState.result) return;
      G.examState.idx = qIdx + 1; renderExamQ();
    }, 500);
  }
}
function examNav(d){
  const s = G.examState;
  if(!s || s.result) return;          // 考完或考卷已失效就不要再動
  saveExamProgress();
  s.idx = Math.max(0, Math.min(s.qs.length-1, s.idx + d));
  renderExamQ();
}
function jumpExam(i){
  const s = G.examState;
  if(!s || s.result) return;
  s.idx = Math.max(0, Math.min(s.qs.length-1, Number(i) || 0));
  renderExamQ();
}
let _timerInt=null;
function startTimer(){
  clearInterval(_timerInt);
  _timerInt = setInterval(()=>{
    const s = G.examState; if(!s) return;
    const left = s.limit - (Date.now()-s.startTs);
    if(left<=0){ clearInterval(_timerInt); toast('時間到，自動交卷'); submitExam(); return; }
    const m = Math.floor(left/60000), sec = Math.floor((left%60000)/1000);
    document.getElementById('timer').textContent = `${String(m).padStart(2,'0')}:${String(sec).padStart(2,'0')}`;
  }, 500);
}
/* ===== 考試進度保存與續考 =====
   90 分鐘的考試，原本只要不小心重新整理或關掉分頁就整份消失。
   現在每次作答都把進度寫進瀏覽器，回來時可以接著考；計時仍以開始時間為準，
   不會因為中途離開而多賺時間。 */
const EXAM_SK = 'hs_prog_exam_v1';
function saveExamProgress(){
  const s = G.examState;
  if(!s || s.result) return;
  try{ localStorage.setItem(EXAM_SK, JSON.stringify({
    qs:s.qs, ans:s.ans, idx:s.idx, lang:s.lang, startTs:s.startTs, limit:s.limit,
    examId:s.examId || null, offline:!!s.offline
  })); }catch(e){}
}
function clearExamProgress(){ try{ localStorage.removeItem(EXAM_SK); }catch(e){} }
function loadExamProgress(){
  try{
    const d = JSON.parse(localStorage.getItem(EXAM_SK) || 'null');
    if(!d || !Array.isArray(d.qs) || !d.qs.length) return null;
    if(d.limit - (Date.now() - d.startTs) <= 0){ clearExamProgress(); return null; }
    return d;
  }catch(e){ return null; }
}
function checkResumable(){
  const d = loadExamProgress();
  const banner = document.getElementById('resume-banner');
  if(!banner) return;
  if(!d){ banner.classList.add('hidden'); return; }
  const left = Math.max(0, d.limit - (Date.now() - d.startTs));
  const done = d.ans.filter(x=>x>=0).length;
  document.getElementById('resume-info').textContent =
    `${d.qs.length} 題，已作答 ${done} 題，剩餘時間 ${Math.floor(left/60000)} 分 ${Math.floor(left%60000/1000)} 秒。`;
  banner.classList.remove('hidden');
}
function resumeExam(){
  const d = loadExamProgress();
  if(!d){ toast('這份考試已經逾時'); checkResumable(); return; }
  G.examState = { qs:d.qs, ans:d.ans, idx:d.idx||0, lang:d.lang, startTs:d.startTs, limit:d.limit,
                  examId:d.examId || null, offline:!!d.offline };
  document.getElementById('resume-banner').classList.add('hidden');
  document.getElementById('exam-intro').classList.add('hidden');
  document.getElementById('exam-run').classList.remove('hidden');
  document.getElementById('exam-result').classList.add('hidden');
  document.getElementById('exam-prog-txt').textContent =
    `${d.ans.filter(x=>x>=0).length}/${d.qs.length}`;
  startTimer(); renderExamQ(); renderQPalette();
}
function discardExam(){
  clearExamProgress();
  document.getElementById('resume-banner').classList.add('hidden');
  toast('已放棄未完成的考試');
}

/* 交卷前先確認，並提醒還有幾題沒作答（原本按下去就直接交卷，手滑就結束了） */
function askSubmit(){
  const s = G.examState; if(!s) return;
  const blank = s.ans.filter(x=>x<0).length;
  document.getElementById('submit-confirm-info').textContent = blank
    ? `還有 ${blank} 題未作答，未作答一律計為答錯。交卷後不能修改。`
    : '所有題目都已作答。交卷後不能修改。';
  const box = document.getElementById('submit-confirm');
  box.classList.remove('hidden');
  box.scrollIntoView({behavior:'smooth', block:'center'});
}

/* 離開前提醒，避免整份考試白考 */
window.addEventListener('beforeunload', e => {
  if(G.examState && !G.examState.result){ e.preventDefault(); e.returnValue = ''; }
});

/* 鍵盤作答：A–D 或 1–4 選答，左右方向鍵換題 */
window.addEventListener('keydown', e => {
  const s = G.examState;
  if(!s || s.result) return;
  if(document.getElementById('exam-run').classList.contains('hidden')) return;
  if(/^(INPUT|TEXTAREA|SELECT)$/.test((e.target.tagName||''))) return;
  if(e.ctrlKey || e.metaKey || e.altKey) return;
  const k = e.key.toUpperCase();
  const i = 'ABCD'.indexOf(k) >= 0 ? 'ABCD'.indexOf(k) : ('1234'.indexOf(k) >= 0 ? '1234'.indexOf(k) : -1);
  if(i >= 0){ e.preventDefault(); examPick(s.idx, i); return; }
  if(e.key === 'ArrowLeft'){ e.preventDefault(); examNav(-1); }
  if(e.key === 'ArrowRight'){ e.preventDefault(); examNav(1); }
});

/* 同一時間只准有一次交卷在進行中。
   沒有這道鎖的話，自動交卷與學生自己按下交卷會同時打出去，
   第二次必定收到 404（第一次已經把 exam_session 刪掉），畫面會跳出誤導的錯誤。 */
let _submitting = false;

async function submitExam(){
  if(_submitting) return;
  document.getElementById('submit-confirm').classList.add('hidden');
  clearInterval(_timerInt);
  const s = G.examState;
  if(!s || s.result) return;
  _submitting = true;
  try{

  // 由伺服器計分：答案本來就不在前端，前端算不出也改不了分數
  if(s.examId){
    try{
      const r = await apiFetch('/api/exam/submit', { method:'POST',
        body: JSON.stringify({ examId: s.examId, answers: s.ans }) });
      // 交卷後伺服器才送回答案與詳解，補進題目裡供檢討
      (r.key || []).forEach((k, i) => {
        if(!s.qs[i]) return;
        s.qs[i].a = k.a; s.qs[i].exp = k.exp; s.qs[i].detailedExp = k.detailedExp;
      });
      finishExam(r.correctCount, Math.round(r.score));   // 成功了才清掉進度
      return;
    }catch(e){
      // 伺服器說這份考卷不存在（404）或已逾時（410）：再按幾次都一樣，
      // 留著進度只會讓學生一直重試一直失敗。
      if(e.status === 404 || e.status === 410){
        clearExamProgress();
        clearTimeout(_autoNext);
        G.examState = null;
        toast('這份考卷已經逾時或不存在，成績無法登記，請重新考一次。');
        document.getElementById('exam-run').classList.add('hidden');
        document.getElementById('exam-intro').classList.remove('hidden');
        checkResumable();
        return;
      }
      // 其他失敗（最常見的是網路斷線）：作答一定要寫回瀏覽器。
      // 原本在函式最上面就先 clearExamProgress()，記憶體裡的作答雖然還在，
      // 但只要學生這時候關掉分頁或手機把分頁回收，90 分鐘就真的沒了。
      toast('交卷失敗：' + e.message + '。作答已保留，請稍後再按一次交卷。');
      saveExamProgress();
      // 只有還有時間才繼續倒數。時間已經到了還重啟計時器的話，
      // 0.5 秒後又會判定「時間到，自動交卷」→ 又失敗 → 又重啟，
      // 變成每半秒一次的無限迴圈，一直跳提示也一直打伺服器。
      if(s.limit - (Date.now() - s.startTs) > 0) startTimer();
      return;
    }
  }
  // 本機算分只在「題目本身帶著答案」時才成立（也就是連不上伺服器的離線練習）。
  // 伺服器出的考卷在前端沒有答案，硬算會每題都判錯、得到 0 分，
  // 這種情況要明講交卷失敗，不能產生一筆假的 0 分紀錄。
  const hasLocalAnswers = s.qs.every(q => Number.isInteger(q.a));
  if(!hasLocalAnswers){
    toast('這份考卷在伺服器上找不到了（可能是考試期間系統重新啟動），成績無法登記。請重新考一次。');
    clearExamProgress();
    G.examState = null;
    document.getElementById('exam-run').classList.add('hidden');
    document.getElementById('exam-intro').classList.remove('hidden');
    checkResumable();
    return;
  }
  let ok = 0;
  s.qs.forEach((q,i)=>{ if(s.ans[i]===q.a) ok++; });
  finishExam(ok, Math.round(ok/s.qs.length*100));

  } finally { _submitting = false; }
}

function finishExam(ok, score){
  const s = G.examState;
  clearTimeout(_autoNext);    // 交卷了就不要再自動跳題
  clearExamProgress();        // 到這裡才算真的考完，可以把暫存的進度丟掉
  if(s.offline) toast('這是離線練習，成績沒有登記到後台');
  const chStat = {};
  s.qs.forEach((q,i)=>{
    chStat[q.ch] = chStat[q.ch] || {ok:0, tot:0};
    chStat[q.ch].tot++;
    if(s.ans[i]===q.a) chStat[q.ch].ok++;
  });
  const rec = {ts:Date.now(), n:s.qs.length, ok, score, chStat, qs:s.qs, ans:s.ans,
               lang:s.lang||'cpp', offline:!!s.offline};
  G.exams.unshift(rec);
  if(G.exams.length>20) G.exams = G.exams.slice(0,20);
  save();
  s.result = rec;
  if(!s.offline) loadServerExams();
  renderExamResult(rec);
}

/* 已登入時，把成績同步到後端（供管理員查詢）；失敗不影響前台顯示結果 */

function renderExamResult(rec){
  document.getElementById('exam-run').classList.add('hidden');
  const r = document.getElementById('exam-result');
  r.classList.remove('hidden');
  let chBars = '';
  Object.keys(rec.chStat).sort().forEach(ch=>{
    const s = rec.chStat[ch];
    const pct = Math.round(s.ok/s.tot*100);
    const c = CHS.find(x=>x.id==ch);
    chBars += `<div style="margin-bottom:10px"><div style="display:flex;justify-content:space-between;font-size:13px;margin-bottom:4px"><span>${c?c.icon:''} Ch${ch} ${c?c.name:''}</span><span><strong>${s.ok}/${s.tot}</strong> (${pct}%)</span></div><div class="pbar"><div class="pbar-fill" style="width:${pct}%;background:${pct>=80?'var(--green)':pct>=60?'var(--orange)':'var(--red)'}"></div></div></div>`;
  });
  let qList = '';
  rec.qs.forEach((q,i)=>{
    const right = rec.ans[i]===q.a;
    qList += `<div class="qe-item ${right?'ok':'no'}">
      <div class="qe-h" data-on="click" data-act="toggleQEI" data-args='[${i}]'>
        <div><strong>第 ${i+1} 題</strong> <span class="ch-tag" style="background:#fef3c7;color:#92400e">Ch${q.ch}</span> ${right?'<span style="color:var(--green);font-weight:700">✓ 答對</span>':'<span style="color:var(--red);font-weight:700">✗ 答錯</span>'}</div>
        <div style="font-size:11px;color:var(--dim)">點擊展開 ▼</div>
      </div>
      <div class="qe-b hidden" id="qei-${i}">${renderQuestion(q, {userAns:rec.ans[i], showAns:true, canReport:true})}</div>
    </div>`;
  });
  r.innerHTML = `<div class="result-hero">
    <div class="score-c"><div class="score-n">${rec.score}</div><div class="score-l">分</div></div>
    <div style="font-size:18px;font-weight:800;margin-bottom:6px">${rec.ok} / ${rec.n} 題答對</div>
    <div style="font-size:13px;color:var(--dim)">${rec.score>=80?'🏆 優秀！繼續保持':rec.score>=60?'💪 通過！還有進步空間':'📚 加油！多多練習'}</div>
  </div>
  <div class="card" style="margin-bottom:16px"><div class="stitle" style="margin-bottom:14px">📊 各章節表現</div>${chBars}</div>
  <div class="card" style="margin-bottom:16px;background:linear-gradient(135deg,#f0fdf4,#dcfce7);border:1px solid #86efac">
    <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px">
      <div>
        <div style="font-size:16px;font-weight:800;color:#065f46">📋 完整解析報告已就緒</div>
        <div style="font-size:12px;color:#047857;margin-top:2px">所有題目皆已附超詳細解析（含核心觀念、解題步驟、常見陷阱、錯誤選項分析）</div>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        <button class="btn btn-green btn-sm" data-on="click" data-act="backToExamIntro">🔄 重新考試</button>
      </div>
    </div>
  </div>
  <div class="card"><div class="stitle" style="margin-bottom:14px">📝 全部題目詳解</div>${qList}</div>`;
}
function toggleQEI(i){ document.getElementById('qei-'+i).classList.toggle('hidden'); }
function backToExamIntro(){
  document.getElementById('exam-result').classList.add('hidden');
  document.getElementById('exam-intro').classList.remove('hidden');
  renderExamHist();
  renderExamHome();
}
function renderExamHist(){
  // 已移除「近期考試紀錄」區塊；考試紀錄改至「📊 成績」分頁查看
  const wrap = document.getElementById('exam-hist');
  if(wrap) wrap.innerHTML = '';
}


/* ============ STATS ============ */
/* 成績以伺服器為準：同一個帳號換裝置、換瀏覽器都看得到同一份紀錄。
   抓不到（離線、冷啟動）就退回本機紀錄，不讓畫面空白。 */
let SERVER_EXAMS = null;
async function loadServerExams(){
  if(!isApproved()) return;
  try{
    const rows = await apiFetch('/api/exam/mine');
    SERVER_EXAMS = rows.map(r => {
      // detail_json 是 JSON 欄位，驅動程式可能回傳物件也可能回傳字串
      let detail = r.detail_json;
      if(typeof detail === 'string'){ try{ detail = JSON.parse(detail); }catch(e){ detail = null; } }
      const chStat = {};
      if(Array.isArray(detail)){
        detail.forEach(d => {
          const ch = d.ch;
          if(ch == null) return;
          chStat[ch] = chStat[ch] || {ok:0, tot:0};
          chStat[ch].tot++;
          if(d.ok) chStat[ch].ok++;
        });
      }
      return {
        ts: new Date(r.submitted_at).getTime(),
        n: r.total_questions,
        ok: r.correct_count,
        score: Math.round(Number(r.score)),
        lang: r.lang,
        chapter: r.chapter,
        chStat,
        server: true,
      };
    });
    renderStats();
    renderExamHome();
  }catch(e){
    console.warn('成績讀取失敗，改用本機紀錄：', e.message);
  }
}
function statsSource(){ return (SERVER_EXAMS && SERVER_EXAMS.length) ? SERVER_EXAMS : G.exams; }

function renderStats(){
  const src = statsSource();
  const n = src.length;
  if(!n){
    document.getElementById('stat-grid').innerHTML = `
      <div class="stat-c"><div class="v" style="color:var(--blue)">0</div><div class="l">已完成模擬考</div></div>
      <div class="stat-c"><div class="v" style="color:var(--green)">—</div><div class="l">最佳成績</div></div>
      <div class="stat-c"><div class="v" style="color:var(--orange)">—</div><div class="l">平均成績</div></div>
      <div class="stat-c"><div class="v" style="color:var(--violet)">—</div><div class="l">最近成績</div></div>`;
    document.getElementById('ch-bars').innerHTML = '<div class="empty" style="padding:20px">尚無資料，先完成一次模擬考試！</div>';
    document.getElementById('exam-hist-stats').innerHTML = '<div class="empty" style="padding:20px">尚無考試紀錄</div>';
    return;
  }
  const scores = src.map(e=>e.score);
  const best = Math.max(...scores);
  const avg = Math.round(scores.reduce((s,x)=>s+x,0) / n);
  const latest = src[0].score; // 最新一筆（伺服器與本機都以最新在前）
  document.getElementById('stat-grid').innerHTML = `
    <div class="stat-c"><div class="v" style="color:var(--blue)">${n}</div><div class="l">已完成模擬考</div></div>
    <div class="stat-c"><div class="v" style="color:var(--green)">${best}</div><div class="l">最佳成績</div></div>
    <div class="stat-c"><div class="v" style="color:var(--orange)">${avg}</div><div class="l">平均成績</div></div>
    <div class="stat-c"><div class="v" style="color:var(--violet)">${latest}</div><div class="l">最近成績</div></div>`;

  // 章節累積：跨歷次考試合計各章節答對 / 總數
  const chAgg = {};
  // 伺服器紀錄有逐題資料時用它（跨裝置都算得到）；舊紀錄沒有逐題資料就退回本機
  const chSrc = src.some(e => e.chStat && Object.keys(e.chStat).length) ? src : G.exams;
  chSrc.forEach(e=>{
    Object.keys(e.chStat||{}).forEach(ch=>{
      chAgg[ch] = chAgg[ch] || {ok:0, tot:0};
      chAgg[ch].ok += e.chStat[ch].ok;
      chAgg[ch].tot += e.chStat[ch].tot;
    });
  });
  let chHtml = '';
  CHS.forEach(c=>{
    const s = chAgg[c.id] || {ok:0, tot:0};
    const pct = s.tot ? Math.round(s.ok / s.tot * 100) : 0;
    chHtml += `<div style="margin-bottom:12px"><div style="display:flex;justify-content:space-between;font-size:13px;margin-bottom:5px"><span>${c.icon} 第${c.id}章 ${c.name}</span><span><strong>${s.ok}/${s.tot}</strong> (${s.tot?pct+'%':'—'})</span></div><div class="pbar"><div class="pbar-fill" style="width:${pct}%;background:${pct>=80?'var(--green)':pct>=60?'var(--orange)':'var(--red)'}"></div></div></div>`;
  });
  document.getElementById('ch-bars').innerHTML = chHtml;

  document.getElementById('exam-hist-stats').innerHTML = `<div class="card">` + src.map((e,i)=>{
    const d = new Date(e.ts);
    return `<div style="display:flex;justify-content:space-between;align-items:center;padding:12px;border-radius:10px;background:var(--bg);margin-bottom:6px"><div><div style="font-weight:700;font-size:14px">${d.getFullYear()}/${d.getMonth()+1}/${d.getDate()} ${String(d.getHours()).padStart(2,'0')}:${String(d.getMinutes()).padStart(2,'0')}</div><div style="font-size:11px;color:var(--dim);margin-top:2px">${e.n} 題　答對 ${e.ok} 題</div></div><div style="font-size:24px;font-weight:800;color:${e.score>=80?'var(--green)':e.score>=60?'var(--orange)':'var(--red)'}">${e.score}<span style="font-size:11px;font-weight:600;color:var(--dim);margin-left:2px">分</span></div></div>`;
  }).join('') + '</div>';
}

/* ============ TOAST ============ */
function toast(msg){
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.classList.add('show');
  setTimeout(()=>t.classList.remove('show'), 2400);
}

/* ============ 頁面載入後自動初始化（無需輸入姓名） ============ */
if(document.readyState === 'loading'){
  document.addEventListener('DOMContentLoaded', autoInit);
}else{
  autoInit();
}

/* ============ 事件委派 ============
   原本畫面上有 66 個行內 on* 屬性。行內處理常式要求 CSP 開 script-src 'unsafe-inline'，
   等於放棄了 CSP 對注入腳本最主要的那一層防護。改成：標籤只留
   data-act（要呼叫哪個動作）與 data-args（JSON 陣列的參數），
   由下面這一個委派處理常式查表呼叫，CSP 就能收掉 unsafe-inline。

   查表而不是求值，是刻意的：用 new Function 或 eval 會改成需要 'unsafe-eval'，
   那跟原本一樣糟。沒登記在 ACTIONS 裡的名字一律不執行。 */

/* 幾個原本寫在屬性裡的小動作，改成具名函式才能進 ACTIONS 表 */
function closeSubmitConfirm(){
  document.getElementById('submit-confirm').classList.add('hidden');
}
function onStudentFilterKey(el, e){
  if(e.key === 'Enter') loadAdminStudents();
}
function onPaperCountInput(el){
  document.getElementById('t-cnt-lbl').textContent = el.value;
  refreshAvail();
}
function onPaperCodeInput(el){
  el.value = el.value.toUpperCase().replace(/[^0-9A-Z]/g, '');
}
function adminBatchFromEl(el, action, n){
  adminBatch(el.dataset.ids, action, n);
}


/* ===================== 意見回饋 ===================== */

let _fbKind = 'bug';
let _fbShot = null;      // 壓縮後的 data URL，沒附圖就是 null

function openFeedback(){
  _fbKind = 'bug'; _fbShot = null;
  document.querySelectorAll('.fb-kind').forEach(b => b.classList.toggle('on', b.dataset.kind === 'bug'));
  document.getElementById('fb-msg').value = '';
  document.getElementById('fb-count').textContent = '0 / 2000';
  document.getElementById('fb-preview').classList.add('hidden');
  document.getElementById('fb-drop-hint').classList.remove('hidden');
  document.getElementById('fb-shot-info').textContent = '';
  document.getElementById('fb-result').textContent = '';
  document.getElementById('fb-send').disabled = false;
  document.getElementById('fb-modal').classList.remove('hidden');
  document.getElementById('fb-msg').focus();
}
function closeFeedback(){ document.getElementById('fb-modal').classList.add('hidden'); }

/* 點遮罩才關；點到視窗本身不關，否則打字選字會誤關 */
function feedbackMaskClick(el, e){ if(e.target === el) closeFeedback(); }

function pickFbKind(kind){
  _fbKind = kind;
  document.querySelectorAll('.fb-kind').forEach(b => b.classList.toggle('on', b.dataset.kind === kind));
}

function pickFbFile(){ document.getElementById('fb-file').click(); }
function onFbFile(el){ const f = el.files && el.files[0]; if(f) acceptShot(f); el.value = ''; }

/**
 * 把截圖縮小、壓到伺服器收得下的大小。
 * 伺服器上限 400KB，base64 會膨脹約 1/3，所以這裡抓 520000 個字元。
 * 先試 WebP：螢幕截圖是大片純色加文字，WebP 比 JPEG 小很多而且文字不會糊；
 * 瀏覽器不支援才退回 JPEG。
 */
async function shrinkShot(file){
  const MAX_EDGE = 1600, MAX_CHARS = 520000;
  let w, h, draw;
  if(typeof createImageBitmap === 'function'){
    const bmp = await createImageBitmap(file);
    w = bmp.width; h = bmp.height; draw = cx => cx.drawImage(bmp, 0, 0, cvW, cvH);
  } else {
    const img = await new Promise((ok, no) => {
      const i = new Image(); i.onload = () => ok(i); i.onerror = no;
      i.src = URL.createObjectURL(file);
    });
    w = img.naturalWidth; h = img.naturalHeight; draw = cx => cx.drawImage(img, 0, 0, cvW, cvH);
  }
  const scale = Math.min(1, MAX_EDGE / Math.max(w, h));
  var cvW = Math.max(1, Math.round(w * scale)), cvH = Math.max(1, Math.round(h * scale));
  const cv = document.createElement('canvas');
  cv.width = cvW; cv.height = cvH;
  draw(cv.getContext('2d'));

  for(const q of [0.9, 0.8, 0.7, 0.6, 0.5]){
    const url = cv.toDataURL('image/webp', q);
    if(url.startsWith('data:image/webp') && url.length <= MAX_CHARS) return url;
  }
  for(const q of [0.85, 0.7, 0.55, 0.4, 0.3]){
    const url = cv.toDataURL('image/jpeg', q);
    if(url.length <= MAX_CHARS) return url;
  }
  return null;
}

async function acceptShot(file){
  const info = document.getElementById('fb-shot-info');
  if(!/^image\/(png|jpeg|webp)$/.test(file.type)){
    info.textContent = '只收 PNG、JPG、WebP 的圖片'; return;
  }
  info.textContent = '處理中…';
  try{
    const url = await shrinkShot(file);
    if(!url){ info.textContent = '這張圖壓不下來，請截小一點的範圍再試'; return; }
    _fbShot = url;
    const img = document.getElementById('fb-preview');
    img.src = url; img.classList.remove('hidden');
    document.getElementById('fb-drop-hint').classList.add('hidden');
    info.textContent = `已附上截圖（約 ${Math.round(url.length * 0.75 / 1024)} KB），再貼一次可以換圖`;
  }catch(e){
    info.textContent = '讀不到這張圖：' + e.message;
  }
}

async function sendFeedback(){
  const msg = document.getElementById('fb-msg').value.trim();
  const out = document.getElementById('fb-result');
  if(msg.length < 4){ out.textContent = '請多寫一點，至少四個字'; return; }
  const btn = document.getElementById('fb-send');
  btn.disabled = true; out.textContent = '送出中…';
  try{
    await apiFetch('/api/feedback', { method:'POST', body: JSON.stringify({
      kind: _fbKind, message: msg, shot: _fbShot,
      // 讓老師知道是在哪一頁遇到的
      page: (document.querySelector('.page.on') || {}).id || null,
    })});
    closeFeedback();
    toast('已送出，謝謝你的回饋！');
  }catch(e){
    out.textContent = '送出失敗：' + e.message;
    btn.disabled = false;
  }
}

/* 貼上與拖放：視窗開著的時候才接管，不要干擾平常的複製貼上 */
document.addEventListener('paste', e => {
  const modal = document.getElementById('fb-modal');
  if(!modal || modal.classList.contains('hidden')) return;
  const item = [...(e.clipboardData?.items || [])].find(i => i.type.startsWith('image/'));
  if(!item) return;
  e.preventDefault();
  const f = item.getAsFile();
  if(f) acceptShot(f);
});
for(const type of ['dragover','dragleave','drop']){
  document.addEventListener(type, e => {
    const drop = document.getElementById('fb-drop');
    const modal = document.getElementById('fb-modal');
    if(!drop || !modal || modal.classList.contains('hidden')) return;
    if(!drop.contains(e.target) && e.target !== drop) return;
    e.preventDefault();
    drop.classList.toggle('over', type === 'dragover');
    if(type === 'drop'){
      const f = e.dataTransfer?.files?.[0];
      if(f) acceptShot(f);
    }
  });
}
document.addEventListener('input', e => {
  if(e.target && e.target.id === 'fb-msg')
    document.getElementById('fb-count').textContent = `${e.target.value.length} / 2000`;
});

const ACTIONS = {
  resolveFeedback,
  openFeedback, closeFeedback, feedbackMaskClick, pickFbKind, pickFbFile, onFbFile, sendFeedback,
  submitProfile, enterAfterAuth, doLogout, navTo, resumeExam, discardExam,
  pickLang, pickDiff, startExam, askSubmit, examNav, submitExam,
  closeSubmitConfirm, adminTab, loadAdminStudents, onStudentFilterKey,
  adminClearFilters, clearAllScores, setTeacherMode, onPaperCountInput,
  setTeacherLang, teacherGen, onPaperCodeInput, recallPaper, pickVer,
  printWS, dlPaperCSV, refreshApproval, openProfileForm, resolveReport,
  toggleChip, adminBatchFromEl, adminSetStatus, deleteScore, examPick,
  reportQ, jumpExam, toggleQEI, backToExamIntro,
};

/* 用 Enter 或空白鍵觸發的元素：它們不是 <button>，瀏覽器不會自動把按鍵
   當成點擊，要自己轉，否則鍵盤使用者按下去沒反應。 */
document.addEventListener('keydown', e => {
  if(e.key !== 'Enter' && e.key !== ' ' && e.key !== 'Spacebar') return;
  const el = e.target.closest && e.target.closest('[data-act][tabindex="0"]');
  if(!el || el.dataset.on !== 'click') return;
  e.preventDefault();
  el.click();
});

for(const type of ['click', 'change', 'input', 'keydown']){
  document.addEventListener(type, e => {
    const el = e.target.closest(`[data-act][data-on="${type}"]`);
    if(!el) return;
    const fn = ACTIONS[el.dataset.act];
    if(!fn){ console.warn('[事件委派] 沒有登記的動作：', el.dataset.act); return; }
    let args = [];
    if(el.dataset.args){
      try{ args = JSON.parse(el.dataset.args); }
      catch(err){ console.warn('[事件委派] data-args 不是合法 JSON：', el.dataset.args); return; }
    }
    // 需要元素本身或事件物件的動作，統一收在這裡，其餘只拿自己宣告的參數
    if(el.dataset.needsEl === '1') fn(el, ...args, e);
    else fn(...args);
  });
}
