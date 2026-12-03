/**
 * 題型分類。
 *
 * 用途是讓老師一眼看出「這份題庫涵蓋哪些題型、各佔多少」，
 * 以及確認學生實際抽到的卷沒有偏食。
 *
 * 做法是比對題幹的關鍵字，不是嚴謹的語意判斷——題目本身沒有標註題型，
 * 兩千多題也不可能一題一題手標。所以這是概覽用的估計值，不是精確統計；
 * 介面上要照實說明。排在前面的規則優先，所以順序有意義：
 * 「下列程式執行幾次」同時命中「執行次數」與「問輸出」，前者才是重點。
 */
export const QTYPES = [
  { id: 'count',   name: '執行次數',      re: /幾次|次數|執行多少|迴圈.*執行/,
    desc: '迴圈或某行程式碼總共執行幾次' },
  { id: 'fill',    name: '程式填空',      re: /填入|空格|應填|______|＿＿/,
    desc: '程式挖空，選出正確的填法' },
  { id: 'debug',   name: '找錯除錯',      re: /錯誤|有誤|除錯|修正|bug/i,
    desc: '找出程式的問題或可編譯期發現的錯誤' },
  { id: 'big_o',   name: '複雜度',        re: /複雜度|Big-?O/i,
    desc: '時間或空間複雜度' },
  { id: 'radix',   name: '進位與位元運算',  re: /進位|補數|位元運算|[（(][01]+[）)]₂|₂|₁₆|二進位|十六進位|八進位/,
    desc: '進位轉換、二補數、位元運算' },
  { id: 'equiv',   name: '程式碼等價判斷',  re: /等同於|等價|等效|相同的?效果|同義/,
    desc: '哪一段程式與題目給的寫法等價' },
  { id: 'addr',    name: '記憶體位址計算',  re: /位址|address/i,
    desc: '陣列元素的位址，含二維陣列 row-major 計算' },
  { id: 'ds',      name: '資料結構與演算法', re: /堆疊|佇列|串列|鏈結|二元樹|樹|雜湊|排序|搜尋|遞迴|push\(|pop\(|enqueue|dequeue|\bstack\b|\bqueue\b/i,
    desc: '堆疊、佇列、鏈結串列、樹、排序、搜尋、遞迴' },
  { id: 'concept', name: '觀念選擇',      re: /下列.*何者|以下.*何者|哪一?個|何者正確|屬於|稱為|是什麼|下列敘述/,
    desc: '定義、性質、特性的選擇題' },
  { id: 'output',  name: '程式輸出',      re: /輸出|印出|結果為何|執行結果|顯示什麼/,
    desc: '追程式碼，說出印出什麼' },
  { id: 'value',   name: '變數求值',      re: /值為|的值|回傳值|回傳[？?]|等於多少|是多少|最終值|為何[？?]?$/,
    desc: '追程式碼，說出某個變數的值' },
  { id: 'expr',    name: '運算式與公式',    re: /公式|運算式|表示式|寫法|如何表示/,
    desc: '選出正確的運算式或公式寫法' },
];

/** 回傳題型 id；都沒命中就是 other */
export function classify(q) {
  const text = String(q?.q || '');
  for (const t of QTYPES) if (t.re.test(text)) return t.id;
  return 'other';
}

export const OTHER = { id: 'other', name: '其他', desc: '未歸入上列任一類' };

/** 統計一批題目的題型分布，回傳由多到少排序 */
export function distribution(qs) {
  const n = {};
  for (const q of qs) { const k = classify(q); n[k] = (n[k] || 0) + 1; }
  const total = qs.length || 1;
  return [...QTYPES, OTHER]
    .filter(t => n[t.id])
    .map(t => ({ id: t.id, name: t.name, desc: t.desc, count: n[t.id],
                 pct: Math.round(n[t.id] / total * 1000) / 10 }))
    .sort((a, b) => b.count - a.count);
}
