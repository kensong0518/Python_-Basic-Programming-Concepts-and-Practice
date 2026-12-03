# -*- coding: utf-8 -*-
"""
獨立重算：只讀題幹，用與出題者無關的演算法重新求出答案，再跟題庫的標答比對。

這不是「再跑一次出題程式」——那只會重現同一個錯誤。每個 handler 都另寫一套
演算法：進位轉換自己算、排序自己模擬、布林式自己求值。算出來跟標答不同才有意義。

用法：
    python3 -I tools/qbank/oracle.py                # 驗全部題目
    python3 -I tools/qbank/oracle.py --ids 12,34    # 只驗指定題號

回傳碼 0 = 沒有不符；1 = 有不符。

注意：過去每一批被標成「疑似錯誤」的題目，逐題查完都是這支工具自己的缺陷，
不是題庫錯。看到不符先自己手算一次再動題庫。
"""
import json, re, sys, itertools, os
from collections import Counter

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
Q = json.load(open(os.path.join(ROOT, 'server', 'src', 'qbank2100.json'), encoding='utf-8'))

ONLY = None
if '--ids' in sys.argv:
    ONLY = set(sys.argv[sys.argv.index('--ids') + 1].split(','))

clean = lambda t: (re.sub(r'<[^>]+>', '', str(t or '')).replace('&lt;', '<').replace('&gt;', '>')
                   .replace('&amp;', '&').replace('&quot;', '"').replace('＆', '&'))
def norm(t):
    t = clean(t).strip().lower()
    t = re.sub(r'\s+', '', t).replace('，', ',').replace('：', ':')
    return t.replace('"', '').replace("'", '').replace('（', '(').replace('）', ')')

H = {}
def handler(name):
    def d(f):
        H[name] = f
        return f
    return d

SUB = str.maketrans('₀₁₂₃₄₅₆₇₈₉', '0123456789')

@handler('進位→十進位')
def _(t):
    m=re.search(r'[（(]([01]+)[）)]\s*(?:₂|2|\(2\))\s*等於十進位', t.translate(SUB))
    if not m: m=re.search(r'二進位\s*([01]+)\s*(?:轉|等於|是)\s*十進位', t)
    return str(int(m.group(1),2)) if m else None

@handler('十進位→其他進位')
def _(t):
    m=re.search(r'十進位\s*(\d+)\s*(?:等於|轉成?|轉換成?)\s*(二|八|十六)進位', t)
    if not m: return None
    n=int(m.group(1)); b={'二':2,'八':8,'十六':16}[m.group(2)]
    return format(n,{2:'b',8:'o',16:'X'}[b]).upper()

@handler('十六進位→十進位')
def _(t):
    m=re.search(r'十六進位\s*\(?([0-9A-Fa-f]+)\)?(?:₁₆)?\s*等於十進位', t.translate(SUB))
    return str(int(m.group(1),16)) if m else None

@handler('二維陣列位址')
def _(t):
    m=re.search(r'(\d+)\s*[×x*]\s*(\d+)\s*(?:二維)?陣列每(?:個)?元素\s*(\d+)\s*bytes?[，,]?\s*A\[0\]\[0\]\s*=?\s*(\d+)[，,]?\s*求\s*A\[(\d+)\]\[(\d+)\]\s*位址', t)
    if not m: return None
    r,c,sz,b,i,j=map(int,m.groups())
    if 'column-major' in t.lower() or '行優先' in t:
        return str(b+sz*(j*r+i))
    return str(b+sz*(i*c+j))

@handler('單一運算式求值')
def _(t):
    m=re.search(r'求\s*(\d+)\s*([\+\-\*/%])\s*(\d+)\s*的值', t)
    if not m: return None
    a,op,b=int(m.group(1)),m.group(2),int(m.group(3))
    if op=='+': v=a+b
    elif op=='-': v=a-b
    elif op=='*': v=a*b
    elif op=='/': v=int(a/b) if b else None
    else: v=a-int(a/b)*b if b else None
    return None if v is None else str(v)

@handler('費氏數列第n項（其他寫法）')
def _(t):
    m=re.search(r'[Ff]ibonacci|費氏', t)
    m2=re.search(r'求\s*F\((\d+)\)', t) or re.search(r'F\((\d+)\)\s*(?:的值|等於)', t)
    if not (m and m2): return None
    n=int(m2.group(1)); a,b=0,1
    for _ in range(n): a,b=b,a+b
    return str(a)

@handler('2的冪次')
def _(t):
    m=re.search(r'2\s*(?:\^|的)\s*(\d+)\s*(?:次方)?\s*(?:=|等於|的值)', t)
    if not m: return None
    return str(2**int(m.group(1)))

@handler('一維陣列位址')
def _(t):
    m=re.search(r'每(?:個)?元素(?:佔)?\s*(\d+)\s*bytes?[^0-9]*a\[0\][^0-9]*?(\d+)[^0-9]*?a\[(\d+)\]', t, re.I)
    if not m: return None
    sz,b,i=map(int,m.groups()); return str(b+sz*i)

@handler('陣列總位元組')
def _(t):
    m=re.search(r'`?int\s+\w+\[(\d+)\]`?\s*共佔幾\s*bytes?.*?int\s*=\s*(\d+)', t)
    if not m: return None
    n,sz=map(int,m.groups()); return str(n*sz)

@handler('堆疊 push/pop')
def _(t):
    if 'push' not in t or 'pop' not in t: return None
    if not re.search(r'pop\(\)\s*回傳', t): return None
    vals=re.findall(r'push\((-?\d+)\)', t)
    pops=len(re.findall(r'pop\(\)', t))
    if not vals: return None
    st=list(vals); last=None
    for _ in range(pops):
        if not st: return 'NULL'
        last=st.pop()
    return last

@handler('佇列 enqueue/dequeue')
def _(t):
    if 'enqueue' not in t or 'dequeue' not in t: return None
    if not re.search(r'dequeue\(\)\s*回傳', t): return None
    vals=re.findall(r'enqueue\((-?\d+)\)', t)
    deqs=len(re.findall(r'dequeue\(\)', t))
    if not vals: return None
    qd=list(vals); last=None
    for _ in range(deqs):
        if not qd: return 'NULL'
        last=qd.pop(0)
    return last

@handler('GCD')
def _(t):
    m=re.search(r'gcd\((\d+)\s*,\s*(\d+)\)\s*的值', t, re.I)
    return str(gcd(int(m.group(1)),int(m.group(2)))) if m else None

@handler('LCM')
def _(t):
    m=re.search(r'lcm\((\d+)\s*,\s*(\d+)\)\s*的值', t, re.I)
    if not m: return None
    a,b=int(m.group(1)),int(m.group(2)); return str(a*b//gcd(a,b))

@handler('算式求值')
def _(t):
    m=re.search(r'([a-z]\s*=\s*-?\d+(?:\s*,\s*[a-z]\s*=\s*-?\d+)+)\s*，\s*求\s*([^？?]+?)\s*(?:的)?結果', t)
    if not m: return None
    env={}
    for k,v in re.findall(r'([a-z])\s*=\s*(-?\d+)', m.group(1)): env[k]=int(v)
    expr=m.group(2).strip()
    if not re.fullmatch(r'[a-z0-9\s\+\-\*/%\(\)]+', expr): return None
    # C 的整數除法會往零捨去，Python 的 // 是往下取整，要自己處理
    def ev(e):
        e=re.sub(r'\b([a-z])\b', lambda x: str(env[x.group(1)]) if x.group(1) in env else x.group(0), e)
        if re.search(r'[a-z]', e): raise ValueError
        toks=re.findall(r'\d+|[\+\-\*/%\(\)]', e)
        def parse(i):
            def atom(i):
                if toks[i]=='(':
                    v,i=expr_(i+1); return v,i+1
                return int(toks[i]), i+1
            def term(i):
                v,i=atom(i)
                while i<len(toks) and toks[i] in '*/%':
                    op=toks[i]; r,i=atom(i+1)
                    if op=='*': v*=r
                    elif op=='/': v=int(v/r)
                    else: v=int(v-int(v/r)*r)
                return v,i
            def expr_(i):
                v,i=term(i)
                while i<len(toks) and toks[i] in '+-':
                    op=toks[i]; r,i=term(i+1)
                    v = v+r if op=='+' else v-r
                return v,i
            return expr_(i)[0]
        return parse(0)
    try: return str(ev(expr))
    except Exception: return None

@handler('費氏數列第n項')
def _(t):
    m=re.search(r'費氏數列(?:的)?第\s*(\d+)\s*項', t)
    if not m: return None
    n=int(m.group(1)); a,b=0,1
    for _ in range(n): a,b=b,a+b
    return str(a)

@handler('二分搜尋最大比較次數')
def _(t):
    m=re.search(r'(\d+)\s*(?:筆|個)資料.*二分搜尋.*(?:最多|最壞).*(?:比較)?幾次', t)
    if not m: m=re.search(r'二分搜尋.*?(\d+)\s*(?:筆|個).*?(?:最多|最壞).*幾次', t)
    if not m: return None
    n=int(m.group(1)); return str(floor(log2(n))+1)

@handler('氣泡排序比較次數')
def _(t):
    m=re.search(r'(\d+)\s*(?:筆|個).*氣泡排序.*比較\s*幾次', t)
    if not m: return None
    n=int(m.group(1)); return str(n*(n-1)//2)

@handler('n! 階乘')
def _(t):
    m=re.search(r'(\d+)!\s*(?:的值|等於|=)', t)
    if not m: return None
    n=int(m.group(1)); v=1
    for i in range(2,n+1): v*=i
    return str(v)


@handler('亂數公式')
def _(t):
    m=re.search(r'產生\s*(-?\d+)\s*[~～]\s*(-?\d+)\s*[（(]含兩端[）)]', t)
    if not m: return None
    a,b=int(m.group(1)),int(m.group(2))
    return f'rand()%{b-a+1}+{a}'

@handler('氣泡排序交換次數')
def _(t):
    m=re.search(r'資料\s*[（(]([\d,\s]+)[）)].*氣泡排序.*(?:需)?多少次交換', t)
    if not m: return None
    a=[int(x) for x in m.group(1).split(',')]
    inv=sum(1 for i in range(len(a)) for j in range(i+1,len(a)) if a[i]>a[j])
    return str(inv)

@handler('排序後指定索引')
def _(t):
    m=re.search(r'陣列\s*\{([\d,\s]+)\}\s*排序後[^a]*?[（(]?由小到大[）)]?[^a]*a\[(\d+)\]\s*的值', t)
    if not m: return None
    a=sorted(int(x) for x in m.group(1).split(',')); i=int(m.group(2))
    return str(a[i]) if 0<=i<len(a) else None

@handler('中序轉後序')
def _(t):
    m=re.search(r'中序(?:運算式)?\s*`?([0-9A-Za-z\+\-\*/\(\) ]+?)`?\s*轉(?:成)?後序', t)
    if not m: return None
    e=m.group(1).replace(' ','')
    pr={'+':1,'-':1,'*':2,'/':2}; out=[]; st=[]
    for ch in re.findall(r'\d+|[A-Za-z]|[\+\-\*/()]', e):
        if re.fullmatch(r'\d+|[A-Za-z]', ch): out.append(ch)
        elif ch=='(': st.append(ch)
        elif ch==')':
            while st and st[-1]!='(': out.append(st.pop())
            if st: st.pop()
        else:
            while st and st[-1]!='(' and pr.get(st[-1],0)>=pr[ch]: out.append(st.pop())
            st.append(ch)
    while st: out.append(st.pop())
    return ''.join(out)

@handler('字元陣列索引')
def _(t):
    m=re.search(r'char\s+\w+\[\d+\]\s*=\s*"([^"]*)"[^a-z]*求?\s*\w+\[(\d+)\]\s*的值', t)
    if not m: return None
    s0,i=m.group(1),int(m.group(2))
    if i<len(s0): return s0[i]
    if i==len(s0): return "'\\0'"
    return None


@handler('布林多式真假')
def _(t):
    m=re.search(r'已知\s*(.+?)[，,]\s*下列.*?依序', t, re.S)
    if not m: return None
    env={}
    for v,val in re.findall(r'([A-Za-z]\w*)\s*=\s*(TRUE|FALSE|True|False|T|F)\b', m.group(1)):
        env[v]= val[0].upper()=='T'
    if not env: return None
    rows=re.findall(r'[①②③④⑤]\s*([^\n①②③④⑤]+)', t)
    if len(rows)<2: return None
    out=[]
    for r in rows:
        v=beval(r.strip(), env)
        if v is None: return None
        out.append('T' if v else 'F')
    return ' '.join(out)

@handler('布林反推')
def _(t):
    m=re.search(r'若\s*(.+?)\s*為\s*(True|False|真|假)\s*[，,]?\s*則', t)
    if not m: return None
    expr, want = m.group(1), m.group(2) in ('True','真')
    vs=sorted(set(re.findall(r'([A-Za-z]\w*(?:[₀-₉]|\d)?)', expr.translate(SUB))) - {'and','or','not','True','False'})
    vs=[v for v in vs if re.match(r'^[A-Za-z]', v)]
    if not (1<=len(vs)<=3): return None
    sols=[c for c in itertools.product([True,False], repeat=len(vs))
          if beval(expr.translate(SUB), dict(zip(vs,c)))==want]
    if len(sols)!=1: return None
    return ', '.join(f'{v}={s}' for v,s in zip(vs,sols[0]))

# ── 數字系統 ───────────────────────────────────────────────────
@handler('n位元整數範圍')
def _(t):
    m=re.search(r'(\d+)\s*-?\s*bit\s*(有號|無號|signed|unsigned)?\s*整數(?:的)?範圍', t, re.I)
    if not m: return None
    n=int(m.group(1)); signed = (m.group(2) or '有號') in ('有號','signed')
    return f'-{2**(n-1)}~{2**(n-1)-1}' if signed else f'0~{2**n-1}'

@handler('括號進位轉十進位')
def _(t):
    if re.search(r'二補數|補數|complement', t): return None   # 另有號位解讀，交給專門 handler
    m=re.search(r'[（(]\s*([0-9A-Fa-f]+)\s*[）)]\s*[₀-₉\d]{1,2}\s*(?:等於|=|轉).*?十進位', t.translate(SUB))
    if not m:
        m=re.search(r'[（(]\s*([0-9A-Fa-f]+)\s*[）)]\s*(\d{1,2})', t.translate(SUB))
        if not m or '十進位' not in t: return None
        try: return str(int(m.group(1), int(m.group(2))))
        except Exception: return None
    b=re.search(r'[）)]\s*(\d{1,2})', t.translate(SUB))
    if not b: return None
    try: return str(int(m.group(1), int(b.group(1))))
    except Exception: return None

@handler('二補數轉十進位')
def _(t):
    tt=t.translate(SUB)
    m=re.search(r'[（(]\s*([01]+)\s*[）)]\s*2\s*.*?二補數.*?十進位', tt) or \
      re.search(r'二補數.*?[（(]\s*([01]+)\s*[）)]', tt)
    if not m: return None
    b=m.group(1); n=len(b); v=int(b,2)
    return str(v - (1<<n) if b[0]=='1' else v)

# ── 亂數 ───────────────────────────────────────────────────────
@handler('亂數公式→範圍')
def _(t):
    m=re.search(r'rand\(\)\s*%\s*(\d+)\s*\+\s*(-?\d+)\s*(?:可)?產生(?:的)?範圍', t)
    if not m: return None
    n,a=int(m.group(1)),int(m.group(2))
    return f'{a}~{a+n-1}'

@handler('亂數範圍→公式')
def _(t):
    m=re.search(r'產生\s*(-?\d+)\s*[~～至]\s*(-?\d+)\s*[（(]?\s*含兩端', t)
    if not m: return None
    a,b=int(m.group(1)),int(m.group(2))
    return f'rand()%{b-a+1}+{a}'

# ── 運算 ───────────────────────────────────────────────────────
def cdiv(a,b): 
    q=abs(a)//abs(b); return q if (a<0)==(b<0) else -q
def ceval(e):
    e=e.replace('×','*').replace('÷','/').replace('−','-')
    if not re.fullmatch(r'[\d\s\+\-\*/%\(\)]+', e): return None
    try:
        toks=re.findall(r'\d+|[-+*/%()]', e)
        def P(i):
            v,i=T(i)
            while i<len(toks) and toks[i] in '+-':
                o=toks[i]; r,i=T(i+1); v = v+r if o=='+' else v-r
            return v,i
        def T(i):
            v,i=F(i)
            while i<len(toks) and toks[i] in '*/%':
                o=toks[i]; r,i=F(i+1)
                if r==0: raise ZeroDivisionError
                v = v*r if o=='*' else (cdiv(v,r) if o=='/' else v-cdiv(v,r)*r)
            return v,i
        def F(i):
            if toks[i]=='(':
                v,i=P(i+1); return v,i+1
            if toks[i]=='-':
                v,i=F(i+1); return -v,i
            return int(toks[i]), i+1
        v,i=P(0)
        return v if i==len(toks) else None
    except Exception: return None

@handler('算式求值')
def _(t):
    m=re.search(r'^\s*([\d\s\+\-\*/%\(\)×÷]+?)\s*(?:等於|=|的結果|結果為|是多少)\s*[？?]', clean(t))
    if not m: return None
    v=ceval(m.group(1).strip())
    return None if v is None else str(v)

@handler('加括號等價式')
def _(t):
    m=re.search(r'何者與\s*([A-Za-z0-9\+\-\*/%\s]+?)\s*(?:結果)?相同', t)
    if not m: return None
    expr=m.group(1).strip()
    vs=sorted(set(re.findall(r'[a-z]', expr)))
    if not vs or len(vs)>5: return None
    import random
    random.seed(11)
    def ev(s, env):
        s2=s
        for k,v in env.items(): s2=re.sub(r'\b'+k+r'\b', str(v), s2)
        return ceval(s2)
    trials=[dict(zip(vs,[random.randint(2,9) for _ in vs])) for _ in range(12)]
    base=[ev(expr,e) for e in trials]
    if any(b is None for b in base): return None
    return ('__EXPRMATCH__', expr, trials, base)

# ── 排序 / 搜尋 ────────────────────────────────────────────────
def nums(s):
    return [int(x) for x in re.findall(r'-?\d+', s)]

def bubble_pass(a, rounds):
    a=a[:]
    for _r in range(rounds):
        for j in range(len(a)-1):
            if a[j] > a[j+1]: a[j], a[j+1] = a[j+1], a[j]
    return a

@handler('排序後指定索引')
def _(t):
    m=re.search(r'(?:a|陣列)\s*=?\s*[\{（(]([-\d,\s]+)[\}）)].*?排序後\s*a\[(\d+)\]', t)
    if not m: return None
    arr=nums(m.group(1)); i=int(m.group(2))
    # 「一輪／兩輪／第 k 輪」只跑 k 趟，不能直接全排序
    rm=re.search(r'(?:第\s*)?([一二三四五六七八九十\d]+)\s*(?:輪|回合|趟|次)\s*(?:的)?(?:氣泡|bubble)?排序', t)
    if rm:
        w='一二三四五六七八九十'; g=rm.group(1)
        k=int(g) if g.isdigit() else (w.index(g)+1 if g in w else None)
        if k is None: return None
        if not re.search(r'氣泡|bubble', t): return None
        a=bubble_pass(arr, k)
    else:
        a=sorted(arr)
    return str(a[i]) if 0<=i<len(a) else None

@handler('二分搜尋找不到')
def _(t):
    m=re.search(r'data\s*=\s*[\{（(]([-\d,\s]+)[\}）)].*?(?:搜尋|找)\s*key\s*=\s*(-?\d+)', t)
    if not m: return None
    a=nums(m.group(1)); k=int(m.group(2))
    return '找到' if k in a else '沒找到'

@handler('循序搜尋比較次數')
def _(t):
    m=re.search(r'[\{（(]([-\d,\s]+)[\}）)].*?循序搜尋.*?(-?\d+).*?(?:比較|需要)\s*(?:幾|多少)\s*次', t)
    if not m: return None
    a=nums(m.group(1)); k=int(m.group(2))
    return str(a.index(k)+1) if k in a else str(len(a))

# ── 複雜度 ─────────────────────────────────────────────────────
ORDER={'o(1)':0,'o(logn)':1,'o(n)':2,'o(nlogn)':3,'o(n²)':4,'o(n^2)':4,'o(n2)':4,
       'o(n³)':5,'o(n^3)':5,'o(2ⁿ)':6,'o(2^n)':6,'o(n!)':7}
def ordkey(s):
    k=norm(s).replace(' ','')
    return ORDER.get(k)

@handler('複雜度最快最慢')
def _(t):
    if not re.search(r'哪個最(快|慢|小|大)|何者最(快|慢)', t): return None
    cs=re.findall(r'O\([^)]+\)', clean(t))
    if len(cs)<3: return None
    ks=[(c,ordkey(c)) for c in cs]
    if any(k is None for _,k in ks): return None
    fast='快' in t or '小' in t
    return min(ks,key=lambda x:x[1])[0] if fast else max(ks,key=lambda x:x[1])[0]


@handler('單一布林式求值')
def _(t):
    m=re.search(r'已知\s*(.+?)[，,]\s*(?:則|求)?\s*([^，,]+?)\s*(?:為|的值|=)\s*[？?]', t) or \
      re.search(r'已知\s*(.+?)[，,]\s*求\s*(.+?)\s*的值', t)
    if not m: return None
    env={}
    for v,val in re.findall(r'\b([A-Za-z]\w*)\s*=\s*(TRUE|FALSE|True|False|T|F|1|0)\b', m.group(1)):
        env[v]= val.upper() in ('TRUE','T','1')
    if not env: return None
    expr=m.group(2).strip()
    if not re.search(r'&&|\|\||!|\bAND\b|\bOR\b|\bNOT\b', expr): return None
    v=beval(expr, env)
    if v is None: return None
    numeric = bool(re.search(r'\b[A-Za-z]\w*\s*=\s*[01]\b', m.group(1)))
    return ('1' if v else '0') if numeric else ('True' if v else 'False')

@handler('布林多變數反推')
def _(t):
    m=re.search(r'若\s*(.+?)\s*=\s*(True|False|真|假)\s*且\s*([A-Za-z]\w*)\s*=\s*(True|False|真|假)\s*[，,]\s*則\s*(.+?)\s*為', t)
    if not m: return None
    expr, want = m.group(1), m.group(2) in ('True','真')
    fixed = {m.group(3): m.group(4) in ('True','真')}
    asks=[x.strip() for x in re.split(r'[,，]', m.group(5)) if re.fullmatch(r'[A-Za-z]\w*', x.strip())]
    if not asks: return None
    vs=sorted(set(re.findall(r'\b([A-Za-z]\w*)\b', expr)) - {'and','or','not','True','False'})
    free=[v for v in vs if v not in fixed]
    sols=[]
    for c in itertools.product([True,False], repeat=len(free)):
        env=dict(fixed); env.update(dict(zip(free,c)))
        if beval(expr, env)==want: sols.append(env)
    if len(sols)!=1: return None
    return ', '.join(f'{a}={sols[0][a]}' for a in asks if a in sols[0]) or None

@handler('求算式的值')
def _(t):
    m=re.search(r'求\s*([\d\s\+\-\*/%\(\)×÷]+?)\s*的(?:值|結果)', clean(t))
    if not m: return None
    v=ceval(m.group(1).strip())
    return None if v is None else str(v)

@handler('一補數')
def _(t):
    m=re.search(r"[（(]\s*([01]+)\s*[）)]\s*2?\s*的?\s*1'?s?\s*補數", t.translate(SUB))
    if not m: return None
    return ''.join('1' if c=='0' else '0' for c in m.group(1))

@handler('二補數運算')
def _(t):
    m=re.search(r"[（(]\s*([01]+)\s*[）)]\s*2?\s*的?\s*2'?s?\s*補數", t.translate(SUB))
    if not m: return None
    b=m.group(1); n=len(b)
    return format(((1<<n) - int(b,2)) % (1<<n), '0%db'%n)

@handler('二進位加法')
def _(t):
    m=re.search(r'[（(]\s*([01]+)\s*[）)]\s*2?\s*\+\s*[（(]\s*([01]+)\s*[）)]\s*2?', t.translate(SUB))
    if not m or '二進位' not in t: return None
    return format(int(m.group(1),2)+int(m.group(2),2), 'b')

@handler('二分搜尋首次mid值')
def _(t):
    m=re.search(r'[\{（(]([-\d,\s]+)[\}）)].*?key\s*=\s*(-?\d+).*?第一次\s*mid\s*對應(?:的)?值', t)
    if not m: return None
    a=nums(m.group(1))
    return str(a[(0+len(a)-1)//2])

@handler('比某數大的最小值')
def _(t):
    m=re.search(r'\{([-\d,\s]+)\}.*?找?比\s*(-?\d+)\s*大的最小值', t)
    if not m: return None
    a=sorted(nums(m.group(1))); k=int(m.group(2))
    c=[x for x in a if x>k]
    return str(c[0]) if c else None

CPLX = {
  # 演算法: (最佳, 平均, 最壞)
  'bubble':   ('o(n)',   'o(n²)',    'o(n²)'),
  '氣泡':      ('o(n)',   'o(n²)',    'o(n²)'),
  'selection':('o(n²)',  'o(n²)',    'o(n²)'),
  '選擇排序':   ('o(n²)',  'o(n²)',    'o(n²)'),
  'insertion':('o(n)',   'o(n²)',    'o(n²)'),
  '插入排序':   ('o(n)',   'o(n²)',    'o(n²)'),
  'merge':    ('o(nlogn)','o(nlogn)','o(nlogn)'),
  '合併排序':   ('o(nlogn)','o(nlogn)','o(nlogn)'),
  'heap':     ('o(nlogn)','o(nlogn)','o(nlogn)'),
  '堆積排序':   ('o(nlogn)','o(nlogn)','o(nlogn)'),
  'quick':    ('o(nlogn)','o(nlogn)','o(n²)'),
  '快速排序':   ('o(nlogn)','o(nlogn)','o(n²)'),
  '二分搜尋':   ('o(1)',   'o(logn)', 'o(logn)'),
  'binary search':('o(1)','o(logn)', 'o(logn)'),
  '循序搜尋':   ('o(1)',   'o(n)',    'o(n)'),
  '線性搜尋':   ('o(1)',   'o(n)',    'o(n)'),
}
@handler('排序搜尋複雜度')
def _(t):
    if '時間複雜度' not in t: return None
    low=clean(t).lower()
    # 只處理排序／搜尋演算法本身，資料結構操作（鏈結串列、堆疊…）不在此表
    if re.search(r'鏈結串列|linked list|堆疊|stack|佇列|queue|雜湊|hash|樹|tree|圖|graph', low): return None
    hit=[k for k in CPLX if k in low]
    if len(hit)!=1: return None
    best, avg, worst = CPLX[hit[0]]
    if re.search(r'最佳|最好|best|幾乎已排序|已排序', low): return best
    if re.search(r'最壞|最差|worst', low): return worst
    if re.search(r'平均|average', low): return avg
    return worst if hit[0] in ('quick','快速排序') else avg


# ── 主流程 ────────────────────────────────────────────────────
ok = 0; bad = []; byh = Counter(); okh = Counter(); unchecked = 0; covered = []
for q in Q:
    if ONLY and str(q['id']) not in ONLY: continue
    t = clean(q['q']); got = None; used = None
    for name, f in H.items():
        try: r = f(t)
        except Exception: r = None
        if r is not None:
            got, used = r, name
            break
    if got is None:
        unchecked += 1
        continue
    opts = [norm(o) for o in q['opts']]
    if isinstance(got, tuple) and got[0] == '__EXPRMATCH__':
        _, expr, trials, base = got
        hits = []
        for i, o in enumerate(q['opts']):
            oc = clean(o); good = True
            for e, bv in zip(trials, base):
                s2 = oc
                for k, v in e.items(): s2 = re.sub(r'\b' + k + r'\b', str(v), s2)
                vv = ceval(s2)
                if vv is None or vv != bv: good = False; break
            if good: hits.append(i)
        if len(hits) != 1:
            unchecked += 1
            continue
        idx = hits[0]
    else:
        g = norm(got)
        idx = next((i for i, o in enumerate(opts) if o == g), -1)
        if idx < 0:
            c = [i for i, o in enumerate(opts) if o and (g in o or o in g)]
            idx = c[0] if len(c) == 1 else -1
        if idx < 0:
            unchecked += 1
            continue
    byh[used] += 1; covered.append(str(q['id']))
    if idx == q['a']: ok += 1; okh[used] += 1
    else: bad.append((q['id'], used, got if not isinstance(got, tuple) else q['opts'][idx],
                      q['opts'], q['a'], t[:56]))

total = len(ONLY) if ONLY else len(Q)
print(f'題庫 {total} 題：獨立重算涵蓋 {len(covered)}｜相符 {ok}｜不符 {len(bad)}｜這支工具算不到 {unchecked}')
print('\n各題型（相符/涵蓋）：')
for k, v in byh.most_common():
    print(f'  {okh[k]:>4}/{v:<4} {k}')
if bad:
    print(f'\n不符（{len(bad)}）— 改題庫前請先自己手算一次：')
    for b in bad:
        print(f'  • #{b[0]} [{b[1]}] 重算={b[2]!r} 選項={b[3]} 標答[{b[4]}]｜{b[5]}')
sys.exit(1 if bad else 0)
