import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { getPool } from '../db.js';
import { requireApproved } from '../auth.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const LOCAL_APCS_PATH = path.join(__dirname, '..', '..', 'private_content', 'apcs.html');
// Render 的 Secret Files 不支援子目錄檔名，一律掛載在 /etc/secrets/<filename>；
// 本機／其他平台則沿用 server/private_content/apcs.html。哪個存在就用哪個。
const SECRET_APCS_PATH = '/etc/secrets/apcs.html';
const APCS_PATH = fs.existsSync(SECRET_APCS_PATH) ? SECRET_APCS_PATH : LOCAL_APCS_PATH;

const router = express.Router();

// 教材有 3.8 MB，每次開啟都重讀一次檔案太浪費；啟動後讀一次放記憶體，
// 檔案被換掉（重新部署）時以 mtime 判斷並重讀。
let _apcsCache = null;
function readApcs() {
  const stat = fs.statSync(APCS_PATH);
  if (_apcsCache && _apcsCache.mtimeMs === stat.mtimeMs) return _apcsCache.html;
  const html = fs.readFileSync(APCS_PATH, 'utf8');
  _apcsCache = { mtimeMs: stat.mtimeMs, html };
  console.log(`[apcs] 已載入教材到記憶體：${(html.length / 1048576).toFixed(2)} MB`);
  return html;
}

// 說明：這層保護能擋掉「一般使用者隨手下載」，但無法做到滴水不漏——
// 任何能在瀏覽器顯示的內容，使用者原則上都能用瀏覽器自帶的開發者工具另存，
// 這是網頁技術的物理限制，不是本系統的漏洞。這裡做的是：
//   1. 原始檔完全不在 public 靜態目錄下，必須通過本路由＋登入＋審核才能拿到內容
//   2. 停用頁面內建的列印按鈕（#m4-printBtn / #m5-printBtn）與 Ctrl+P / 右鍵選單
//   3. 每次開啟都寫入 apcs_access_log（誰、何時、來源 IP），外流時可從紀錄追查
router.get('/content', requireApproved, async (req, res) => {
  try {
    let html = readApcs();

    const protection = buildProtectionSnippet();

    // 注入在 </head> 之前，若找不到就退而求其次插在檔案最前面
    if (html.includes('</head>')) {
      html = html.replace('</head>', protection + '</head>');
    } else {
      html = protection + html;
    }

    const pool = getPool();
    pool.query('INSERT INTO apcs_access_log (user_id, ip) VALUES (?, ?)',
      [req.user.id, req.ip]).catch(() => {}); // 稽核紀錄失敗不影響瀏覽

    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    // 教材不得被瀏覽器或代理伺服器留下副本
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    res.send(html);
  } catch (err) {
    console.error('[apcs/content]', err.message);
    res.status(500).send('教材載入失敗');
  }
});

function buildProtectionSnippet() {
  return `
<style>
  @media print {
    body::before {
      content: "本教材僅供授權學生線上閱讀，不提供列印／下載。";
      display: block; font-size: 20px; text-align: center; padding: 40px;
    }
    body * { visibility: hidden !important; }
    body::before { visibility: visible !important; }
  }
</style>
<script>
(function(){
  // 停用頁面內建列印按鈕
  function disablePrintButtons(){
    ['m4-printBtn','m5-printBtn'].forEach(function(id){
      var el = document.getElementById(id);
      if (el) { el.addEventListener('click', function(e){ e.preventDefault(); e.stopPropagation(); }, true); el.style.display = 'none'; }
    });
  }
  document.addEventListener('DOMContentLoaded', disablePrintButtons);
  // 保險：若按鈕是動態產生的，延遲再掃一次
  setTimeout(disablePrintButtons, 1000);

  // 擋 Ctrl+P / Cmd+P
  window.addEventListener('keydown', function(e){
    if ((e.ctrlKey || e.metaKey) && (e.key === 'p' || e.key === 'P')) { e.preventDefault(); e.stopPropagation(); }
    if ((e.ctrlKey || e.metaKey) && (e.key === 's' || e.key === 'S')) { e.preventDefault(); e.stopPropagation(); }
  }, true);
  window.addEventListener('contextmenu', function(e){ e.preventDefault(); }, true);

})();
</script>
`;
}

export default router;
