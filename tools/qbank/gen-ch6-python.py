# -*- coding: utf-8 -*-
"""產生 Python 模式第 6 章（參考語意）題目。

    python3 -I tools/qbank/gen-ch6-python.py > /tmp/ch6.json
    python3 -I tools/qbank/verify-ch6-python.py /tmp/ch6.json


C 的第 6 章是指標；Python 沒有指標，對應的概念是「名稱綁到物件」：
別名、可變與不可變、淺拷貝與深拷貝、傳參、切片複製。
每一題的答案都由實際執行 Python 算出，不手寫。"""
import json, subprocess, itertools, random, textwrap, sys

random.seed(20261203)
OUT = []

def run(code):
    r = subprocess.run([sys.executable, '-I', '-c', code],
                       capture_output=True, text=True, timeout=10)
    if r.returncode != 0:
        raise RuntimeError(f'執行失敗:\n{code}\n{r.stderr}')
    return r.stdout.strip()

def add(topic, diff, q, code, opts, ans, exp):
    """ans 是正解字串，必須在 opts 裡且只出現一次；選項會打亂，正解不固定在第一格"""
    opts = [str(o) for o in opts]
    assert len(opts) == 4, (topic, opts)
    assert len(set(opts)) == 4, ('選項重複', topic, opts)
    assert opts.count(str(ans)) == 1, ('正解不在選項或重複', topic, ans, opts)
    random.shuffle(opts)
    OUT.append({'topic': topic, 'diff': diff, 'q': q, 'pyCode': code,
                'opts': opts, 'a': opts.index(str(ans)), 'exp': exp})

FALLBACK = ['None', '[]', 'TypeError', 'AttributeError', '0', 'True', 'False',
            '[0]', '[1]', '(1,)', "''", '{}']

def wrongs(ans, pool, n=3):
    """從候選裡挑 n 個與正解不同的誘答；候選不足就用通用誘答補齊"""
    seen, out = {str(ans)}, []
    for x in [str(v) for v in pool] + FALLBACK:
        if x in seen:
            continue
        seen.add(x); out.append(x)
        if len(out) == n:
            return out
    raise AssertionError(('誘答不足', ans, pool))

# ── 1. 別名：改 b 會不會動到 a ──────────────────────────────
for base, extra in [([1,2,3], 4), ([5,6], 7), ([10,20,30,40], 50), ([0], 1),
                    ([2,4,6], 8), ([9], 3), ([1,1,2], 3), ([7,8,9], 10),
                    ([11,12], 13), ([6], 6), ([3,3,3], 4), ([20,10], 30)]:
    code = f'a = {base}\nb = a\nb.append({extra})\nprint(a)'
    ans = run(code)
    add('別名', 1, 'Python 中 <code>b = a</code> 之後，下列程式輸出為何？', code,
        [ans] + wrongs(ans, [str(base), f'[{extra}]', str(base + [extra, extra])]),
        ans,
        f'<code>b = a</code> 只是讓 b 這個名稱綁到同一個 list 物件，不是複製。'
        f'透過 b 呼叫 append 改的就是同一個物件，所以 a 看到的也是 {ans}。')

# ── 2. 切片複製：改 b 不會動到 a ─────────────────────────────
for base, extra in [([1,2,3], 9), ([4,5], 6), ([7,8,9,10], 11), ([0,0], 1),
                    ([3,1,4], 1), ([2], 5), ([8,9], 10), ([1], 2), ([5,5,5], 6)]:
    code = f'a = {base}\nb = a[:]\nb.append({extra})\nprint(a)'
    ans = run(code)
    add('切片複製', 1, '下列程式輸出為何？', code,
        [ans] + wrongs(ans, [str(base + [extra]), f'[{extra}]', '[]', 'None']),
        ans,
        f'<code>a[:]</code> 會產生一個新的 list，b 和 a 是兩個不同的物件。'
        f'改 b 不影響 a，所以輸出還是 {ans}。')

# ── 3. is 與 == ────────────────────────────────────────────
for v in [[1,2,3], [4,5], [0], [7,8,9], [2,2], [10], [3,6,9]]:
    code = f'a = {v}\nb = {v}\nprint(a == b, a is b)'
    ans = run(code)
    add('is 與 ==', 2, '下列程式輸出為何？', code,
        [ans] + wrongs(ans, ['True True', 'False False', 'False True']),
        ans,
        '<code>==</code> 比的是內容，兩個 list 內容一樣所以是 True；'
        '<code>is</code> 比的是不是同一個物件，這裡是分別建立的兩個 list，所以是 False。')
for v in [[1,2], [3], [4,5,6], [0,0], [8]]:
    code = f'a = {v}\nb = a\nprint(a == b, a is b)'
    ans = run(code)
    add('is 與 ==', 2, '下列程式輸出為何？', code,
        [ans] + wrongs(ans, ['True False', 'False False', 'False True']),
        ans,
        '<code>b = a</code> 讓兩個名稱綁到同一個物件，所以內容相同（==）'
        '而且是同一個物件（is）。')

# ── 4. 淺拷貝 vs 深拷貝 ─────────────────────────────────────
for nested, idx, val in [([[1,2],[3]], 0, 9), ([[4],[5,6]], 1, 7),
                         ([[0,0],[1]], 0, 8), ([[2],[3],[4]], 2, 5),
                         ([[7],[8,9]], 0, 1), ([[1],[2],[3]], 1, 6)]:
    for kind, fn in [('淺拷貝', 'copy.copy'), ('深拷貝', 'copy.deepcopy')]:
        code = (f'import copy\na = {nested}\nb = {fn}(a)\n'
                f'b[{idx}].append({val})\nprint(a)')
        ans = run(code)
        other = run(code.replace(fn, 'copy.deepcopy' if fn == 'copy.copy' else 'copy.copy'))
        add(kind, 2 if kind == '淺拷貝' else 3, '下列程式輸出為何？', code,
            [ans] + wrongs(ans, [other, str(nested), f'[{val}]', 'None']),
            ans,
            ('淺拷貝只複製最外層的 list，裡面的子 list 還是共用同一個物件，'
             f'所以改 b 的子 list 會反映到 a，輸出 {ans}。'
             if kind == '淺拷貝' else
             f'深拷貝把每一層都複製一份，a 和 b 完全獨立，所以 a 不變，輸出 {ans}。'))

# ── 5. 函式傳參：可變物件 vs 不可變物件 ───────────────────────
for base, extra in [([1,2], 3), ([5], 6), ([0,0,0], 1), ([9,8], 7), ([4], 5), ([2,2], 1)]:
    code = (f'def f(lst):\n    lst.append({extra})\n\n'
            f'a = {base}\nf(a)\nprint(a)')
    ans = run(code)
    add('傳參與可變物件', 2, '下列程式輸出為何？', code,
        [ans] + wrongs(ans, [str(base), f'[{extra}]', 'None']),
        ans,
        '函式參數拿到的是同一個 list 物件。<code>append</code> 是原地修改，'
        f'所以呼叫端看得到變化，輸出 {ans}。')
for base in [5, 10, 0, 7, 3, 12, 1]:
    code = (f'def f(n):\n    n += 1\n\n'
            f'x = {base}\nf(x)\nprint(x)')
    ans = run(code)
    add('傳參與不可變物件', 2, '下列程式輸出為何？', code,
        [ans] + wrongs(ans, [str(base+1), str(base-1), 'None']),
        ans,
        '整數是不可變物件。<code>n += 1</code> 是把 n 這個名稱重新綁到新的整數，'
        f'呼叫端的 x 沒有被動到，輸出 {ans}。')

# ── 6. 重新綁定 vs 原地修改 ─────────────────────────────────
for base, val in [([1,2,3], 9), ([4,5], 8), ([0], 7), ([6,6], 2), ([1], 4)]:
    code_rebind = (f'def f(lst):\n    lst = [{val}]\n\n'
                   f'a = {base}\nf(a)\nprint(a)')
    ans = run(code_rebind)
    add('重新綁定', 3, '下列程式輸出為何？', code_rebind,
        [ans] + wrongs(ans, [f'[{val}]', '[]', 'None']),
        ans,
        f'<code>lst = [{val}]</code> 只是把函式內的 lst 這個名稱改綁到新的 list，'
        f'原本那個 list 沒有被改，所以 a 還是 {ans}。'
        '想原地改要用 <code>lst[:] = [...]</code> 或 append 之類的方法。')
    code_inplace = (f'def f(lst):\n    lst[0] = {val}\n\n'
                    f'a = {base}\nf(a)\nprint(a)')
    ans2 = run(code_inplace)
    add('原地修改', 3, '下列程式輸出為何？', code_inplace,
        [ans2] + wrongs(ans2, [str(base), f'[{val}]', 'None']),
        ans2,
        f'<code>lst[0] = {val}</code> 是對同一個 list 物件做原地修改，'
        f'呼叫端看得到，輸出 {ans2}。')

# ── 7. 可變預設參數陷阱 ─────────────────────────────────────
for val, times in [(1, 2), (5, 3), (0, 2), (7, 4), (2, 3), (9, 2)]:
    calls = '\n'.join([f'print(f({val}))'] * times)
    code = f'def f(x, acc=[]):\n    acc.append(x)\n    return acc\n\n{calls}'
    ans = run(code).replace('\n', ' ')
    last = f'[{val}]'
    add('可變預設參數', 3, '下列程式依序輸出什麼？（每行一個結果，用空白分隔）', code,
        [ans] + wrongs(ans, [' '.join([last]*times), last, 'None']),
        ans,
        '預設值 <code>acc=[]</code> 只在定義函式時建立一次，之後每次呼叫共用同一個 list，'
        f'所以會愈累積愈多，輸出 {ans}。正確寫法是預設給 None，進函式再建新的 list。')

# ── 8. tuple 裡面放 list ───────────────────────────────────
for inner, extra in [([2], 3), ([5,6], 7), ([0], 1), ([9], 4), ([1,1], 2)]:
    code = f't = (1, {inner})\nt[1].append({extra})\nprint(t)'
    ans = run(code)
    add('不可變容器內的可變物件', 3, '下列程式輸出為何？', code,
        [ans] + wrongs(ans, [f'(1, {inner})', 'TypeError', 'None']),
        ans,
        'tuple 不可變指的是不能換掉它裝的是哪些物件，'
        f'但裡面那個 list 本身還是可變的，所以 append 成功，輸出 {ans}。')

# ── 9. 巢狀 list 用乘法複製的陷阱 ───────────────────────────
for rows, cols in [(2,3), (3,2), (2,2), (4,2), (3,3), (2,4)]:
    code = f'a = [[0] * {cols}] * {rows}\na[0][0] = 1\nprint(a)'
    ans = run(code)
    good = run(f'a = [[0] * {cols} for _ in range({rows})]\na[0][0] = 1\nprint(a)')
    add('乘法複製陷阱', 3, '下列程式輸出為何？', code,
        [ans] + wrongs(ans, [good, '[[1]]', 'IndexError']),
        ans,
        f'<code>[[0] * {cols}] * {rows}</code> 只建立一個內層 list，再把同一個參考重複 {rows} 次，'
        f'所以改其中一列等於每一列都改，輸出 {ans}。'
        f'要各自獨立請用 <code>[[0] * {cols} for _ in range({rows})]</code>。')

# ── 10. 字串不可變 ─────────────────────────────────────────
for s, add_s in [('abc', 'd'), ('hi', '!'), ('xy', 'z'), ('go', 'od'), ('a', 'b')]:
    code = f's = "{s}"\nt = s\ns += "{add_s}"\nprint(t)'
    ans = run(code)
    add('字串不可變', 2, '下列程式輸出為何？', code,
        [ans] + wrongs(ans, [s + add_s, add_s, 'None']),
        ans,
        f'字串是不可變物件。<code>s += "{add_s}"</code> 建立了新字串並讓 s 改綁過去，'
        f't 還指著原本那個字串，所以輸出 {ans}。')

# ── 11. dict 別名 ─────────────────────────────────────────
for d, k, v in [({'a':1}, 'b', 2), ({'x':9}, 'y', 8), ({'k':0}, 'j', 1), ({'m':3}, 'n', 4), ({'p':7}, 'q', 5)]:
    code = f'd1 = {d}\nd2 = d1\nd2["{k}"] = {v}\nprint(d1)'
    ans = run(code)
    add('字典別名', 2, '下列程式輸出為何？', code,
        [ans] + wrongs(ans, [str(d), f"{{'{k}': {v}}}", 'None']),
        ans,
        f'<code>d2 = d1</code> 沒有複製字典，兩個名稱指同一個物件，'
        f'所以透過 d2 新增的鍵 d1 也看得到，輸出 {ans}。')

# ── 12. list() 與 copy() 複製 ──────────────────────────────
for base, extra, how in [([1,2], 3, 'list(a)'), ([4,5,6], 7, 'a.copy()'),
                         ([0], 9, 'list(a)'), ([8,8], 1, 'a.copy()'),
                         ([3,4], 5, 'list(a)'), ([6], 2, 'a.copy()')]:
    code = f'a = {base}\nb = {how}\nb.append({extra})\nprint(a, b)'
    ans = run(code)
    add('複製方法', 2, '下列程式輸出為何？', code,
        [ans] + wrongs(ans, [f'{base + [extra]} {base + [extra]}', f'{base} {base}', 'None None']),
        ans,
        f'<code>{how}</code> 會產生新的 list，兩者獨立，'
        f'所以只有 b 多了元素，輸出 {ans}。')

# ── 13. id 判斷同一物件 ────────────────────────────────────
for v in [[1,2], [3], [4,5,6], [7,8], [0]]:
    code = f'a = {v}\nb = a\nc = a[:]\nprint(id(a) == id(b), id(a) == id(c))'
    ans = run(code)
    add('物件識別', 3, '下列程式輸出為何？', code,
        [ans] + wrongs(ans, ['True True', 'False False', 'False True']),
        ans,
        'b 是 a 的別名，兩者 id 相同；c 是切片產生的新 list，id 不同。'
        f'所以輸出 {ans}。')


# ── 14. sort() 原地 vs sorted() 回傳新的 ───────────────────
for base in [[3,1,2], [5,4], [9,7,8], [2,1], [6,3,9,1]]:
    code = f'a = {base}\nb = sorted(a)\nprint(a, b)'
    ans = run(code)
    add('sorted 與 sort', 2, '下列程式輸出為何？', code,
        [ans] + wrongs(ans, [f'{sorted(base)} {sorted(base)}', f'{base} {base}',
                             f'{sorted(base)} None']),
        ans,
        f'<code>sorted()</code> 回傳一個新的 list，原本的 a 不會被排序，輸出 {ans}。'
        '若要原地排序請用 <code>a.sort()</code>，它回傳 None。')
    code2 = f'a = {base}\nb = a.sort()\nprint(a, b)'
    ans2 = run(code2)
    add('sorted 與 sort', 3, '下列程式輸出為何？', code2,
        [ans2] + wrongs(ans2, [f'{sorted(base)} {sorted(base)}', f'{base} None',
                               f'{base} {sorted(base)}']),
        ans2,
        f'<code>a.sort()</code> 是原地排序，回傳 None，所以 b 是 None、a 變成 {sorted(base)}。')

# ── 15. += 與 + 在 list 上的差別 ───────────────────────────
for base, add_l in [([1,2], [3]), ([4], [5,6]), ([0,0], [1]), ([7], [8]), ([2,3], [4,5])]:
    code = (f'a = {base}\nb = a\na += {add_l}\nprint(b)')
    ans = run(code)
    code2 = (f'a = {base}\nb = a\na = a + {add_l}\nprint(b)')
    ans2 = run(code2)
    add('加等於與加號', 3, '下列程式輸出為何？', code,
        [ans] + wrongs(ans, [ans2, str(add_l), 'None']),
        ans,
        f'list 的 <code>+=</code> 是原地延伸（等同 extend），a 和 b 還是同一個物件，'
        f'所以 b 也跟著變成 {ans}。')
    add('加等於與加號', 3, '下列程式輸出為何？', code2,
        [ans2] + wrongs(ans2, [ans, str(add_l), 'None']),
        ans2,
        f'<code>a = a + {add_l}</code> 建立新的 list 再讓 a 改綁過去，'
        f'b 還指著原本那個，所以輸出 {ans2}。')

# ── 16. 函式回傳的是同一個物件 ─────────────────────────────
for base, extra in [([1,2], 3), ([4], 5), ([0,0], 9)]:
    code = (f'def f(lst):\n    return lst\n\n'
            f'a = {base}\nb = f(a)\nb.append({extra})\nprint(a, a is b)')
    ans = run(code)
    add('回傳同一物件', 3, '下列程式輸出為何？', code,
        [ans] + wrongs(ans, [f'{base} True', f'{base + [extra]} False', f'{base} False']),
        ans,
        '函式直接回傳參數本身，沒有複製，所以 a 和 b 是同一個物件，'
        f'改 b 等於改 a，輸出 {ans}。')

# ── 17. 多個名稱與 del ─────────────────────────────────────
for base in [[1,2,3], [4,5], [0]]:
    code = f'a = {base}\nb = a\ndel a\nprint(b)'
    ans = run(code)
    add('del 與名稱', 2, '下列程式輸出為何？', code,
        [ans] + wrongs(ans, ['NameError', 'None', '[]']),
        ans,
        '<code>del a</code> 只是把 a 這個名稱解除綁定，物件本身還有 b 指著，'
        f'不會被回收，所以輸出 {ans}。')

# ── 18. 迴圈中修改正在走訪的 list ──────────────────────────
for base in [[1,2,3,4], [5,6,7], [0,1,2,3]]:
    code = (f'a = {base}\nfor x in a[:]:\n    a.append(x)\nprint(len(a))')
    ans = run(code)
    add('走訪時修改', 3, '下列程式輸出為何？', code,
        [ans] + wrongs(ans, [str(len(base)), str(len(base) * 3), 'RuntimeError']),
        ans,
        f'<code>a[:]</code> 先複製一份來走訪，所以只跑原本的 {len(base)} 個元素，'
        f'append {len(base)} 次後長度變成 {ans}。'
        '若直接寫 <code>for x in a</code> 則會邊走邊長，變成無窮迴圈。')

print(json.dumps(OUT, ensure_ascii=False))
