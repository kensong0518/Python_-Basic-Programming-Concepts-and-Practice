# -*- coding: utf-8 -*-
"""從 APCS 教材抽出練習題，供獨立盲測使用。

教材 apcs.html 有版權，不在這個 repo 裡（見 README 的教材章節），
所以這支工具不會進自動檢查流程，要用的時候手動跑：

    git clone <私有 repo> /tmp/apcs-src
    cd /tmp/apcs-src && python3 -I <本 repo>/tools/qbank/extract-apcs.py

輸出 /tmp/apcs-q.json（含答案，比對用）與
      /tmp/apcs-blind.json（不含答案，給獨立解題者作答）。

教材的題目物件有好幾種寫法（引號用 ' " ` 都有、欄位順序也不一致），
所以是從 options/correct 往回找題幹，而不是硬比對某一種格式。
"""
import re, json
h = open('apcs.html', encoding='utf-8').read()
unesc = lambda s: s.replace('\\n','\n').replace("\\'","'").replace('\\"','"').replace('\\`','`').replace('\\\\','\\')
strip = lambda s: re.sub(r'<[^>]+>','',s).replace('&lt;','<').replace('&gt;','>').replace('&amp;','&').strip()
Q = r"(?:'((?:[^'\\]|\\.)*)'|\"((?:[^\"\\]|\\.)*)\"|`((?:[^`\\]|\\.)*)`)"
pick = lambda m, base=0: next((m.group(base+i) for i in (1,2,3) if m.group(base+i) is not None), None)

qs=[]
for o in re.finditer(r"options:\s*\[((?:[^\]\\]|\\.)*)\]\s*,\s*correct:\s*(\d+)", h, re.S):
    opts=[unesc(pick(mm)) for mm in re.finditer(Q, o.group(1))]
    if len(opts)!=4: continue
    head = h[max(0,o.start()-7000):o.start()]
    def last(key):
        r=None
        for mm in re.finditer(key+r'\s*:\s*'+Q, head, re.S): r=mm
        return unesc(pick(r)) if r else None
    qid=None
    for mm in re.finditer(r"id\s*:\s*'(q\d+)'", head): qid=mm.group(1)
    stem = last('stem') or last('question') or last('title') or ''
    qs.append({'id': qid or f'x{len(qs)}', 'q': strip(stem),
               'code': last('cpp') or last(r'\bc\b'), 'pyCode': last('python'),
               'opts':[strip(x) for x in opts], 'a':int(o.group(2))})
seen=set(); out=[]
for q in qs:
    if q['id'] in seen or not q['q']: continue
    seen.add(q['id']); out.append(q)
print(f'抽出 {len(out)} 題（匹配 {len(qs)}）')
bad=sum(1 for q in out if len(set(q['opts']))!=4 or not 0<=q['a']<=3)
print('結構問題:', bad)
json.dump(out, open('/tmp/apcs-q.json','w',encoding='utf-8'), ensure_ascii=False, indent=1)
json.dump([{k: q[k] for k in ('id','q','code','pyCode','opts')} for q in out],
          open('/tmp/apcs-blind.json','w',encoding='utf-8'), ensure_ascii=False, indent=1)
import collections
print('有程式碼:', sum(1 for q in out if q['code']))
for q in out[-2:]:
    print('—'*50); print(q['id'], q['q'][:60]); print(q['opts'],'→',q['a'])
