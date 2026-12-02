# 只讀題幹，用與出題程式完全不同的方式重算一次答案
import json, re, sys, math
from html import unescape
def strip(h): return unescape(re.sub(r'<[^>]+>', '', str(h or '')))
qs = json.load(open(sys.argv[1] if len(sys.argv) > 1 else '/tmp/newq.json'))
stats, fails = {}, []

def ck(gi, ok, detail):
    d = stats.setdefault(gi, [0,0]); d[0]+=1
    if ok: d[1]+=1
    else: fails.append(f'#{gi}: {detail}')

# ── 由前序＋中序重建樹（標準遞迴法，跟出題用的「切串列」做法不同）→ 後序
def post_from(pre, ino):
    if not pre: return []
    r = pre[0]; i = ino.index(r)
    ln = i
    return post_from(pre[1:1+ln], ino[:i]) + post_from(pre[1+ln:], ino[i+1:]) + [r]

for it in qs:
    gi, t, ans = it['gi'], strip(it['q']), str(it['ans'])

    if gi in (72, 156):                       # 前序＋中序 → 後序
        m = re.search(r'中序[^為]*為\s*<?c?o?d?e?>?\s*([A-G](?:\s+[A-G])+)', t) or re.search(r'中序走訪為\s*([A-G](?:\s+[A-G])+)', t)
        m2 = re.search(r'前序[^為]*為\s*([A-G](?:\s+[A-G])+)', t)
        if not (m and m2): ck(gi, False, '題幹解析失敗: '+t[:90]); continue
        ino, pre = m.group(1).split(), m2.group(1).split()
        ck(gi, ' '.join(post_from(pre, ino)) == ans, f'pre={pre} in={ino} 應為 {" ".join(post_from(pre,ino))} 標答 {ans}')

    elif gi == 155:                           # 從 ASCII 樹圖算中序
        labs = re.findall(r'\b([A-G])\b', t)
        if len(labs) < 5: ck(gi, False, '圖解析失敗'); continue
        r, lc, rc, ll, lr = labs[0], labs[1], labs[2], labs[3], labs[4]
        ck(gi, f'{ll} {lc} {lr} {r} {rc}' == ans, f'圖 {labs[:5]} 應為 {ll} {lc} {lr} {r} {rc} 標答 {ans}')

    elif gi == 75:                            # BST 高度
        m = re.search(r'依序插入\s*([\d,\s]+?)\s*至', t)
        vals = [int(x) for x in m.group(1).replace(' ','').split(',')]
        root = None
        def ins(node, v):
            if node is None: return {'v':v,'l':None,'r':None}
            if v < node['v']: node['l'] = ins(node['l'], v)
            else: node['r'] = ins(node['r'], v)
            return node
        for v in vals: root = ins(root, v)
        def h(n): return 0 if n is None else 1 + max(h(n['l']), h(n['r']))
        ck(gi, str(max(0, h(root)-1)) == ans, f'{vals} 應為 {max(0,h(root)-1)} 標答 {ans}')

    elif gi == 80:                            # Max-Heap 插入後的根 = 最大值
        m = re.search(r'依序插入\s*([\d,\s]+?)，', t)
        vals = [int(x) for x in m.group(1).replace(' ','').split(',')]
        ck(gi, str(max(vals)) == ans, f'{vals} 最大 {max(vals)} 標答 {ans}')

    elif gi == 160:                           # deleteMax
        m = re.search(r'Max-Heap\s*\[([\d,\s]+)\]', t)
        h = [int(x) for x in m.group(1).replace(' ','').split(',')]
        last = h.pop()
        if h:
            h[0] = last; i = 0
            while True:
                mx, l, r = i, 2*i+1, 2*i+2
                if l < len(h) and h[l] > h[mx]: mx = l
                if r < len(h) and h[r] > h[mx]: mx = r
                if mx == i: break
                h[i], h[mx] = h[mx], h[i]; i = mx
        exp = '[' + ', '.join(map(str, h)) + ']'
        ck(gi, exp == ans, f'應為 {exp} 標答 {ans}')

    elif gi == 81:                            # 雜湊線性探測
        M = int(re.search(r'大小為\s*(\d+)', t).group(1))
        ks = [int(x) for x in re.search(r'依序插入\s*([\d,\s]+?)\s*並', t).group(1).replace(' ','').split(',')]
        askd = int(re.search(r'則\s*(\d+)\s*最終', t).group(1))
        tbl = [None]*M; at = {}
        for k in ks:
            i = k % M
            while tbl[i] is not None: i = (i+1) % M
            tbl[i] = k; at[k] = i
        ck(gi, str(at[askd]) == ans, f'M={M} ks={ks} 問{askd} 應為 {at[askd]} 標答 {ans}')

    elif gi == 103:                           # 貪婪找零
        amt = int(re.search(r'要找\s*(\d+)\s*元', t).group(1))
        left, n = amt, 0
        for c in (100,50,10,5,1):
            n += left // c; left %= c
        ck(gi, str(n) == ans, f'{amt} 元 應為 {n} 枚 標答 {ans}')

    elif gi == 137:                           # 二元搜尋迴圈次數
        arr = [int(x) for x in re.search(r'\{([\d,\s]+)\}', t).group(1).replace(' ','').split(',')]
        tgt = int(re.search(r'搜尋\s*(\d+)', t).group(1))
        lo, hi, c = 0, len(arr)-1, 0
        while lo <= hi:
            mid = (lo+hi)//2; c += 1
            if arr[mid] == tgt: break
            if arr[mid] < tgt: lo = mid+1
            else: hi = mid-1
        ck(gi, str(c) == ans, f'arr={arr} tgt={tgt} 應為 {c} 標答 {ans}')

    elif gi == 138:                           # 氣泡排序 pass 數 = n-1
        arr = [int(x) for x in re.search(r'\{([\d,\s]+)\}', t).group(1).replace(' ','').split(',')]
        ck(gi, str(len(arr)-1) == ans, f'n={len(arr)} 應為 {len(arr)-1} 標答 {ans}')

    elif gi == 140:                           # cnt = n-1
        n = int(re.search(r'n\s*=\s*(\d+)', t).group(1))
        ck(gi, str(n-1) == ans, f'n={n} 應為 {n-1} 標答 {ans}')

print('獨立重算結果（只讀題幹，算法與出題程式不同）')
for gi in sorted(stats):
    tot, ok = stats[gi]
    print(f'  #{gi:<4} 驗 {tot:>4} 題，正確 {ok:>4} 題  {"✓" if ok==tot else "✗ 有錯"}')
print(f'\n不符 {len(fails)} 件')
for f in fails[:12]: print('  •', f)
sys.exit(1 if fails else 0)
