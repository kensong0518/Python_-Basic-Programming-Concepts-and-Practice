# -*- coding: utf-8 -*-
"""獨立驗證：不重用產生邏輯，直接重跑每題的程式碼，把輸出拿去跟標答比對。"""
import json, subprocess, sys, re, collections
Q = json.load(open(sys.argv[1] if len(sys.argv) > 1 else 'q.json', encoding='utf-8'))
bad, ok, skip = [], 0, 0

def run(code):
    r = subprocess.run([sys.executable, '-I', '-c', code],
                       capture_output=True, text=True, timeout=10)
    return (r.stdout.strip() if r.returncode == 0 else None), r.stderr.strip()

for i, q in enumerate(Q):
    out, err = run(q['pyCode'])
    if out is None:
        bad.append((i, q['topic'], '執行失敗', err[:70])); continue
    # 多行輸出的題目（可變預設參數）題幹說明用空白分隔
    cand = out if '\n' not in out else out.replace('\n', ' ')
    want = q['opts'][q['a']]
    if cand == want:
        ok += 1
    else:
        bad.append((i, q['topic'], f'實跑={cand!r}', f'標答={want!r}'))

print(f'驗證 {len(Q)} 題：相符 {ok}｜不符 {len(bad)}')
for b in bad[:12]:
    print('  ✗', b)

# 結構檢查
st = collections.Counter()
seen = set()
for q in Q:
    if len(q['opts']) != 4: st['選項不是四個'] += 1
    if len(set(q['opts'])) != 4: st['選項重複'] += 1
    if not 0 <= q['a'] <= 3: st['答案越界'] += 1
    if not q.get('exp'): st['缺詳解'] += 1
    if not q.get('pyCode'): st['缺程式碼'] += 1
    k = (q['q'] + '|' + q['pyCode']).replace(' ', '')
    if k in seen: st['重複題'] += 1
    seen.add(k)
    if max(len(o) for o in q['opts']) > 60: st['選項過長'] += 1
print('結構問題:', dict(st) if st else '✅ 零問題')
