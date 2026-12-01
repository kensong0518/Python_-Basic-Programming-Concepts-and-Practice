# -*- coding: utf-8 -*-
"""獨立題目驗算：只看題幹文字，用與出題程式不同的方式重新算一次答案。
   每個 handler 回傳預期答案字串，或 None 表示這題不在能驗算的範圍。"""
import sys, json, re, math

def h_bin(t):
    m = re.search(r'二進位數\s*([01]+)\s*₂?\s*的十進位值', t)
    return str(int(m.group(1), 2)) if m else None

def h_hex(t):
    m = re.search(r'十六進位數\s*([0-9A-Fa-f]+)\s*₁₆?\s*的十進位值', t)
    return str(int(m.group(1), 16)) if m else None

def h_binsearch(t):
    m = re.search(r'N\s*=\s*(\d+).*?二元搜尋.*?最壞.*?比較幾次', t)
    if not m: return None
    return str(int(math.floor(math.log2(int(m.group(1))))) + 1)

def h_hanoi(t):
    m = re.search(r'河內塔.*?(\d+)\s*個盤子.*?至少需移動幾步', t)
    return str(2 ** int(m.group(1)) - 1) if m else None

def h_perfect_nodes(t):
    m = re.search(r'高度為\s*(\d+).*?完美二元樹.*?共有幾個節點', t)
    return str(2 ** (int(m.group(1)) + 1) - 1) if m else None

def h_perfect_leaves(t):
    m = re.search(r'高度為\s*(\d+).*?完美二元樹.*?共有幾個葉節點', t)
    return str(2 ** int(m.group(1))) if m else None

def h_complete_graph(t):
    m = re.search(r'n\s*=\s*(\d+)\s*個頂點.*?完全無向圖.*?幾條邊', t)
    if not m: return None
    n = int(m.group(1)); return str(n * (n - 1) // 2)

def h_heap_index(t):
    m = re.search(r'index\s*為\s*(\d+).*?左子節點\s*index', t)
    if m: return str(int(m.group(1)) * 2)
    m = re.search(r'index\s*為\s*(\d+).*?右子節點\s*index', t)
    if m: return str(int(m.group(1)) * 2 + 1)
    m = re.search(r'(?:子節點|節點)\s*index\s*為\s*(\d+).*?父節點.*?index', t)
    if m: return str(int(m.group(1)) // 2)
    return None

def h_postfix(t):
    m = re.search(r'後序表示式\s*\(postfix\)\s*([0-9\s+\-*/]+?)\s*計算後的值', t)
    if not m: return None
    st = []
    for tok in m.group(1).split():
        if tok.lstrip('-').isdigit(): st.append(int(tok))
        else:
            b, a = st.pop(), st.pop()
            st.append(a + b if tok == '+' else a - b if tok == '-' else a * b if tok == '*' else int(a / b))
    return str(st[0])

def h_bitwise(t):
    m = re.search(r'unsigned char\s+x\s*=\s*(0x[0-9A-Fa-f]+|\d+)\s*[，,].*?運算式\s*(.+?)\s*的值', t)
    if not m: return None
    x = int(m.group(1), 0)
    expr = m.group(2).replace('～', '~').strip()
    if not re.fullmatch(r'[x0-9a-fA-Fx&|^~<>() ]+', expr): return None
    try: return str(eval(expr, {'__builtins__': {}}, {'x': x}) & 0xFF)
    except Exception: return None

def h_logic(t):
    m = re.search(r'邏輯運算\s*(true|false)\s*(&&|\|\|)\s*(true|false)', t)
    if not m: return None
    a, op, b = m.group(1) == 'true', m.group(2), m.group(3) == 'true'
    return 'true' if (a and b if op == '&&' else a or b) else 'false'

def h_greedy_coin(t):
    m = re.search(r'面額為\s*\{([\d,\s]+)\}.*?找\s*(\d+)\s*元.*?貪婪.*?幾', t)
    if not m: return None
    coins = sorted((int(c) for c in m.group(1).split(',')), reverse=True)
    amt, n = int(m.group(2)), 0
    for c in coins:
        n += amt // c; amt %= c
    return str(n)

def h_circular_queue(t):
    if re.search(r'環形佇列.*?保留一格判滿.*?最多可儲存', t): return 'N - 1'
    return None

def h_tree_edges(t):
    if re.search(r'包含\s*n\s*個節點的樹.*?邊.*?數為', t): return 'n - 1'
    return None

def h_bst_height(t):
    m = re.search(r'依序插入\s*([\d,\s]+?)\s*至原本空的\s*BST.*?高度', t)
    if not m: return None
    vals = [int(v) for v in m.group(1).split(',')]
    tree = {}
    def ins(root, v):
        if root is None: return {'v': v, 'l': None, 'r': None}
        if v < root['v']: root['l'] = ins(root['l'], v)
        else: root['r'] = ins(root['r'], v)
        return root
    root = None
    for v in vals: root = ins(root, v)
    def h(n): return -1 if n is None else 1 + max(h(n['l']), h(n['r']))
    return str(h(root))

def h_heap_root(t):
    # 注意要抓完整的數列（用全形逗號收尾），不能用非貪婪在第一個半形逗號就停
    m = re.search(r'Max-Heap\s*依序插入\s*([\d,\s]+?)\s*[，]\s*最後堆積的根節點', t)
    if not m: return None
    return str(max(int(v) for v in m.group(1).split(',') if v.strip()))

def h_hash_probe(t):
    m = re.search(r'雜湊表大小為\s*(\d+).*?k\s*mod\s*(\d+).*?依序插入\s*([\d,\s]+?)\s*並以', t)
    if not m: return None
    size, mod = int(m.group(1)), int(m.group(2))
    keys = [int(v) for v in m.group(3).split(',') if v.strip()]
    # 題目問的是「哪一把鍵」最終落在哪個索引，不是最後插入的那一把
    q = re.search(r'則\s*(\d+)\s*最終落在哪個索引', t)
    if not q: return None
    asked = int(q.group(1))
    table, where = [None] * size, {}
    for k in keys:
        i = k % mod
        while table[i] is not None: i = (i + 1) % size
        table[i] = k; where[k] = i
    return str(where.get(asked)) if asked in where else None

def h_strcmp(t):
    m = re.search(r'strcmp\("([^"]*)",\s*"([^"]*)"\)', t)
    if not m: return None
    a, b = m.group(1), m.group(2)
    return '正數' if a > b else ('負數' if a < b else '0')

def h_inorder_preorder(t):
    m = re.search(r'中序\s*\(inorder\)\s*走訪為\s*([A-Z ]+?)[，,].*?前序\s*\(preorder\)\s*為\s*([A-Z ]+?)[，,。]?\s*(?:則|$)', t)
    if m: ino, pre = m.group(1).split(), m.group(2).split()
    else:
        m = re.search(r'前序走訪為\s*([A-Z ]+?)[、，,].*?中序走訪為\s*([A-Z ]+?)[，,。]', t)
        if not m: return None
        pre, ino = m.group(1).split(), m.group(2).split()
    if not pre or not ino or sorted(pre) != sorted(ino): return None
    out = []
    def build(pre, ino):
        if not ino: return
        root = pre[0]; i = ino.index(root)
        build(pre[1:1+i], ino[:i]); build(pre[1+i:], ino[i+1:]); out.append(root)
    build(pre, ino)
    return ' '.join(out)

HANDLERS = [h_bin, h_hex, h_binsearch, h_hanoi, h_perfect_nodes, h_perfect_leaves,
            h_complete_graph, h_heap_index, h_postfix, h_bitwise, h_logic, h_greedy_coin,
            h_circular_queue, h_tree_edges, h_bst_height, h_heap_root, h_hash_probe,
            h_strcmp, h_inorder_preorder]



# ---------- 以下為模擬型驗算：照題幹描述重新跑一次流程 ----------

def h_addr2d(t):
    """int a[R][C], &a[0][0]=BASE, sizeof(int)=S, 求 &a[i][j]"""
    m = re.search(r'int\s+a\[(\d+)\]\[(\d+)\]\s*,?\s*&a\[0\]\[0\]\s*=\s*(\d+)\s*,?\s*sizeof\(int\)\s*=\s*(\d+).*?&a\[(\d+)\]\[(\d+)\]', t)
    if not m: return None
    R, C, base, sz, i, j = (int(m.group(k)) for k in range(1, 7))
    return str(base + (i * C + j) * sz)

CN_NUM = {'一':1,'兩':2,'二':2,'三':3,'四':4,'五':5,'六':6,'七':7,'八':8,'九':9,'十':10}

def _ops_body(t):
    """取出操作序列本體：去掉冒號前的描述，以及句尾的提問（例如「pop 出來的元素依序為何」）"""
    body = t.split('：', 1)[-1]
    for tail in ['pop 出來的元素', '由 front 到 rear', '此時堆疊', '，則', '?', '？']:
        i = body.find(tail)
        if i > 0: body = body[:i]
    return body

def _repeat(arg):
    """把「連續 pop 兩次 / pop 3 次」的次數解析出來"""
    m = re.match(r'\s*(?:出來)?\s*(\d+|[一兩二三四五六七八九十])\s*次', arg)
    if not m: return 1
    v = m.group(1)
    return int(v) if v.isdigit() else CN_NUM.get(v, 1)

def h_stack_seq(t):
    """堆疊：依序 push/pop，問 pop 出來的元素依序為何"""
    if ('堆疊' not in t and 'Stack' not in t) or 'pop 出來的元素依序' not in t: return None
    body = _ops_body(t)
    st, out = [], []
    for m in re.finditer(r'(push|pop)([^、，。]*)', body):
        op, arg = m.group(1), m.group(2)
        if op == 'push':
            for v in re.findall(r'[A-Za-z0-9]+', arg): st.append(v)
        else:
            for _ in range(_repeat(arg)):
                if st: out.append(st.pop())
    return ' '.join(out) if out else None

def h_stack_top(t):
    """依序 push(...)，連續 pop N 次，問堆疊頂端"""
    pushes = re.findall(r'push\((\d+)\)', t)
    m = re.search(r'連續\s*pop\s*(\d+|[一兩二三四五六七八九十])\s*次', t)
    if not pushes or not m or '頂端' not in t: return None
    st = [int(v) for v in pushes]
    v = m.group(1); n = int(v) if v.isdigit() else CN_NUM.get(v, 1)
    for _ in range(n):
        if st: st.pop()
    return str(st[-1]) if st else None

def h_queue_seq(t):
    """佇列：Enqueue / Dequeue 後，由 front 到 rear 的內容"""
    if not re.search(r'由\s*front\s*到\s*rear', t): return None
    body = _ops_body(t)
    q = []
    for m in re.finditer(r'(Enqueue|Dequeue)([^、，。]*)', body):
        op, arg = m.group(1), m.group(2)
        if op == 'Enqueue':
            for v in re.findall(r'[A-Za-z0-9]+', arg): q.append(v)
        else:
            for _ in range(_repeat(arg)):
                if q: q.pop(0)
    return ' '.join(q) if q else None

def _adj(t):
    """從題幹解析鄰接表：0: 1, 2  1: 0, 3, 4 ..."""
    g = {}
    for node, nbrs in re.findall(r'(\d+)\s*:\s*([\d,\s]+?)(?=\s*\d+\s*:|\s*由|\s*$)', t):
        g[int(node)] = [int(x) for x in re.findall(r'\d+', nbrs)]
    return g if len(g) >= 2 else None

def h_dfs(t):
    if 'DFS' not in t and '深度優先' not in t: return None
    m = re.search(r'由節點\s*(\d+)\s*開始', t)
    g = _adj(t)
    if not g or not m: return None
    start, seen, out = int(m.group(1)), set(), []
    def go(u):
        seen.add(u); out.append(u)
        for v in g.get(u, []):
            if v not in seen: go(v)
    go(start)
    return ' '.join(str(x) for x in out)

def h_bfs(t):
    if 'BFS' not in t and '廣度優先' not in t: return None
    m = re.search(r'由節點\s*(\d+)\s*開始', t)
    g = _adj(t)
    if not g or not m: return None
    start = int(m.group(1)); seen = {start}; q = [start]; out = []
    while q:
        u = q.pop(0); out.append(u)
        for v in g.get(u, []):
            if v not in seen:
                seen.add(v); q.append(v)
    return ' '.join(str(x) for x in out)

def h_heap_delete(t):
    """Max-Heap 陣列執行一次 deleteMax 後的內容"""
    m = re.search(r'Max-Heap\s*\[([\d,\s]+)\]\s*執行一次\s*deleteMax', t)
    if not m: return None
    a = [int(v) for v in m.group(1).split(',')]
    a[0] = a[-1]; a.pop()
    n, i = len(a), 0
    while True:
        l, r, big = 2 * i + 1, 2 * i + 2, i
        if l < n and a[l] > a[big]: big = l
        if r < n and a[r] > a[big]: big = r
        if big == i: break
        a[i], a[big] = a[big], a[i]; i = big
    return '[' + ', '.join(str(v) for v in a) + ']'

def h_bool_equiv(t):
    """x1..x3 已知真假，找出與目標運算式等值的選項（回傳目標運算式的真假值供比對用）"""
    return None   # 由 h_bool_equiv_opts 在有選項時處理

def expected_with_opts(t, opts):
    """需要選項才能驗算的題型"""
    m = re.search(r'x1\s*=\s*(true|false)\s*,\s*x2\s*=\s*(true|false)\s*,\s*x3\s*=\s*(true|false)\s*。?\s*下列何者與\s*(.+?)\s*結果相同', t)
    if m:
        env = {'x1': m.group(1) == 'true', 'x2': m.group(2) == 'true', 'x3': m.group(3) == 'true'}
        def ev(e):
            e = e.replace('&&', ' and ').replace('||', ' or ').replace('!', ' not ')
            if not re.fullmatch(r'[x123\s()andortTrueFalsenot]+', e.replace('and','').replace('or','').replace('not','') + 'x1'):
                pass
            try: return eval(e, {'__builtins__': {}}, dict(env))
            except Exception: return None
        target = ev(m.group(4))
        if target is None: return 'h_bool_equiv', None
        hits = [o for o in opts if ev(o) is not None and ev(o) == target]
        return ('h_bool_equiv', hits[0]) if len(hits) == 1 else ('h_bool_equiv', None)
    return None, None

HANDLERS += [h_addr2d, h_stack_seq, h_stack_top, h_queue_seq, h_dfs, h_bfs, h_heap_delete]



def h_loop_complexity(t):
    """題幹內嵌迴圈片段，問時間複雜度：實際數出 n=64,128,256 的迭代次數，
       再跟各個候選複雜度的成長比對，挑出相符的那一個。"""
    m = re.search(r'時間複雜度為何[？?]?\s*(for\s*\(.+)', t)
    if not m: return None
    src = m.group(1)
    heads = re.findall(r'for\s*\(\s*(\w+)\s*=\s*([^;]+);\s*([^;]+);\s*([^)]+)\)', src)
    if len(heads) < 1 or len(heads) > 3: return None
    def count(n):
        total = 0
        def rec(level, env):
            nonlocal total
            if level == len(heads):
                total += 1
                if total > 5_000_000: raise OverflowError
                return
            var, init, cond, step = heads[level]
            env = dict(env)
            try: env[var] = int(eval(init, {'__builtins__': {}}, dict(env, n=n)))
            except Exception: raise ValueError
            guard = 0
            while True:
                guard += 1
                if guard > 5_000_000: raise OverflowError
                try:
                    if not eval(cond, {'__builtins__': {}}, dict(env, n=n)): break
                except Exception: raise ValueError
                rec(level + 1, env)
                st = step.strip()
                mm = re.fullmatch(r'(\w+)\s*(\+\+|--)', st) or re.fullmatch(r'(\+\+|--)\s*(\w+)', st)
                if mm:
                    v = mm.group(1) if mm.group(1).isidentifier() else mm.group(2)
                    env[v] += 1 if '++' in st else -1
                else:
                    mm = re.fullmatch(r'(\w+)\s*([*+/-])=\s*(.+)', st)
                    if not mm: raise ValueError
                    v, op, rhs = mm.group(1), mm.group(2), eval(mm.group(3), {'__builtins__': {}}, dict(env, n=n))
                    if op == '*': env[v] *= rhs
                    elif op == '+': env[v] += rhs
                    elif op == '-': env[v] -= rhs
                    else: env[v] = int(env[v] / rhs)
        rec(0, {})
        return total
    try: c = {n: count(n) for n in (64, 128, 256)}
    except Exception: return None
    if c[64] == 0: return None
    cands = {
        'O(log n)': lambda n: math.log2(n),
        'O(n)': lambda n: n,
        'O(n log n)': lambda n: n * math.log2(n),
        'O(n²)': lambda n: n * n,
        'O(n² log n)': lambda n: n * n * math.log2(n),
        'O(n³)': lambda n: n ** 3,
        'O(log² n)': lambda n: math.log2(n) ** 2,
    }
    best, bestErr = None, None
    for name, f in cands.items():
        k = c[256] / f(256)
        err = max(abs(c[n] - k * f(n)) / max(c[n], 1) for n in c)
        if bestErr is None or err < bestErr: best, bestErr = name, err
    return best if bestErr is not None and bestErr < 0.12 else None

def h_nested_funcs(t):
    """題幹內嵌數個函式定義與一個呼叫，直接編譯執行求值"""
    if '已知函式定義' not in t: return None
    defs = re.findall(r'(int\s+\w+\s*\([^)]*\)\s*\{[^}]*\})', t)
    call = re.search(r'(?:則|求)?\s*(\w+\s*\([-\d,\s]*\))\s*的?(?:回傳值|值|結果)', t)
    if len(defs) < 2 or not call: return None
    import subprocess, tempfile, os
    src = '#include <cstdio>\n' + '\n'.join(defs) + '\nint main(){printf("%d", ' + call.group(1).replace(' ', '') + ');return 0;}\n'
    d = tempfile.mkdtemp()
    c, b = os.path.join(d, 'a.cpp'), os.path.join(d, 'a.out')
    open(c, 'w').write(src)
    try:
        subprocess.run(['g++', '-w', '-o', b, c], check=True, capture_output=True, timeout=25)
        return subprocess.run([b], capture_output=True, timeout=5).stdout.decode().strip()
    except Exception:
        return None

HANDLERS += [h_loop_complexity, h_nested_funcs]

def expected(text, opts=None):
    if opts:
        n, v = expected_with_opts(text, opts)
        if v is not None: return n, v
    for h in HANDLERS:
        try: v = h(text)
        except Exception: v = None
        if v is not None: return h.__name__, v
    return None, None

if __name__ == '__main__':
    qs = json.load(sys.stdin)
    checked = 0; bad = []; kinds = {}
    for q in qs:
        name, exp = expected(q['t'], q.get('opts'))
        if exp is None: continue
        checked += 1; kinds[name] = kinds.get(name, 0) + 1
        if str(exp).strip() != str(q['ans']).strip():
            bad.append({'gen': q['gen'], 'oracle': name, 'q': q['t'][:90], 'ans': q['ans'], 'expected': exp, 'opts': q['opts']})
    print(json.dumps({'checked': checked, 'kinds': kinds, 'failures': len(bad), 'bad': bad[:12]}, ensure_ascii=False, indent=1))
