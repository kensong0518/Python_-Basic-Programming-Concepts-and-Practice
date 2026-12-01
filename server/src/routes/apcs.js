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

// 說明：這層保護能擋掉「一般使用者隨手下載」，但無法做到滴水不漏——
// 任何能在瀏覽器顯示的內容，使用者原則上都能用瀏覽器自帶的開發者工具另存，
// 這是網頁技術的物理限制，不是本系統的漏洞。這裡做的是：
//   1. 原始檔完全不在 public 靜態目錄下，必須通過本路由＋登入＋審核才能拿到內容
//   2. 停用頁面內建的列印按鈕（#m4-printBtn / #m5-printBtn）與 Ctrl+P / 右鍵選單
//   3. 每個學生看到的版本都疊加專屬浮水印（姓名+學校），
//      若內容外流可追查來源，形成嚇阻力
router.get('/content', requireApproved, async (req, res) => {
  try {
    let html = fs.readFileSync(APCS_PATH, 'utf8');

    // 浮水印只放姓名與學校，不放時間戳記／信箱等帶數字的內容（瀏覽時間另記在 apcs_access_log）
    const stamp = req.user.school ? `${req.user.name}・${req.user.school}` : req.user.name;
    const protection = buildProtectionSnippet(stamp);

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
    // 避免瀏覽器／代理伺服器快取到含有他人浮水印的版本
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    res.send(html);
  } catch (err) {
    console.error('[apcs/content]', err.message);
    res.status(500).send('教材載入失敗');
  }
});

function buildProtectionSnippet(stamp) {
  const stampEscaped = stamp.replace(/</g, '&lt;').replace(/>/g, '&gt;');
  return `
<style>
  #__apcs_watermark {
    position: fixed; inset: 0; pointer-events: none; z-index: 999999;
    display: flex; flex-wrap: wrap; align-content: space-around; justify-content: space-around;
    opacity: 0.12; overflow: hidden;
  }
  #__apcs_watermark span {
    display: inline-block; transform: rotate(-28deg); font-size: 15px;
    color: #000; white-space: nowrap; margin: 28px;
    font-family: -apple-system, 'PingFang TC', 'Microsoft JhengHei', sans-serif;
  }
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

  // 浮水印
  document.addEventListener('DOMContentLoaded', function(){
    var wm = document.createElement('div');
    wm.id = '__apcs_watermark';
    for (var i = 0; i < 40; i++) {
      var s = document.createElement('span');
      s.textContent = ${JSON.stringify(stamp)};
      wm.appendChild(s);
    }
    document.body.appendChild(wm);
  });
})();
</script>
<!-- 浮水印內容： ${stampEscaped} -->
`;
}

export default router;
