/**
 * 一口氣跑完所有檢查，給 CI 與推送前用。
 *
 *   node tools/check-all.mjs          完整檢查（含實跑，需要 g++，約 10 分鐘）
 *   node tools/check-all.mjs --fast   跳過實跑與產生器驗證，約 20 秒
 *
 * 任何一項失敗就回傳 1。各項的細節看各自的檔案開頭說明。
 */
import { spawnSync } from 'child_process';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const FAST = process.argv.includes('--fast');
const has = cmd => spawnSync(process.platform === 'win32' ? 'where' : 'which', [cmd]).status === 0;

const steps = [
  { name: '後端語法', cmd: 'node', args: ['--check', 'server/src/index.js'] },
  { name: '前端 HTML 與事件', cmd: 'node', args: ['tools/check-frontend.mjs'] },
  // 自動收集 tools/test 底下所有測試檔：寫死檔名的話，新增的測試會悄悄不被執行
  { name: '測試', cmd: 'node', summary: /^# (?:tests|pass|fail) \d+$/gm,
    args: ['--test', ...fs.readdirSync(path.join(ROOT, 'tools/test'))
      .filter(f => f.endsWith('.test.mjs')).sort().map(f => `tools/test/${f}`)] },
  { name: '題庫結構', cmd: 'node', args: ['tools/qbank/structure.mjs'] },
  { name: '盲測基準', cmd: 'node', args: ['tools/qbank/check-blind.mjs'] },
  { name: '獨立重算', cmd: 'python3', args: ['-I', 'tools/qbank/oracle.py'], need: 'python3' },
  { name: '題庫實跑', cmd: 'node', args: ['tools/qbank/execute.cjs'], need: 'g++', slow: true },
  { name: '產生器驗證', cmd: 'node', args: ['tools/verify-bank.mjs', '200', '1', '1'], need: 'g++', slow: true },
  { name: '產生器覆蓋', cmd: 'node', args: ['tools/qbank/generators.mjs', '8'], need: 'g++', slow: true },
];

// 後端每個檔案都要過語法檢查，不只進入點
for (const dir of ['server/src', 'server/src/routes']) {
  for (const f of fs.readdirSync(path.join(ROOT, dir))) {
    if (f.endsWith('.js') && `${dir}/${f}` !== 'server/src/index.js')
      steps.splice(1, 0, { name: `後端語法 ${f}`, cmd: 'node', args: ['--check', `${dir}/${f}`], quiet: true });
  }
}

let failed = 0, skipped = 0;
for (const s of steps) {
  if (s.need && !has(s.need)) { console.log(`— ${s.name}：沒有 ${s.need}，略過`); skipped++; continue; }
  if (FAST && s.slow) { console.log(`— ${s.name}：--fast 略過`); skipped++; continue; }
  const r = spawnSync(s.cmd, s.args, { cwd: ROOT, encoding: 'utf8' });
  const out = (r.stdout || '') + (r.stderr || '');
  if (r.status === 0) {
    console.log(`✓ ${s.name}`);
    const body = s.summary ? (out.match(s.summary) || []).join('\n') : out;
    if (!s.quiet && body.trim()) console.log(body.trimEnd().split('\n').map(l => '   ' + l).join('\n'));
  } else {
    failed++;
    console.log(`✗ ${s.name}`);
    console.log(out.trimEnd().split('\n').map(l => '   ' + l).join('\n'));
  }
}
console.log(`\n${failed ? `${failed} 項失敗` : '全部通過'}${skipped ? `，${skipped} 項略過` : ''}`);
process.exit(failed ? 1 : 0);
