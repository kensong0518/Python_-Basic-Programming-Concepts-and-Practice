# 程式能力自我檢測系統 — 後端 + 登入 + 審核 功能說明

## 目錄結構
```
proj/
├─ public/index.html      ← 原本的題庫前端（已加入登入/後台功能）
├─ server/                ← 新增的後端
│  ├─ src/index.js        ← 進入點（同時提供 API 與 public/ 靜態網站）
│  ├─ src/db.js           ← TiDB 連線池
│  ├─ src/auth.js         ← Google 登入驗證、session、權限中介層
│  ├─ src/routes/auth.js  ← /api/auth/*
│  ├─ src/routes/exam.js  ← /api/exam/*
│  ├─ src/routes/admin.js ← /api/admin/*
│  ├─ src/routes/apcs.js  ← /api/apcs/*（教材授權存取）
│  ├─ private_content/apcs.html ← 你的 APCS 教材原始檔（已移出 public，不會被直接下載）
│  ├─ schema.sql          ← TiDB 資料表結構
│  └─ .env.example        ← 環境變數範本
└─ tools/
   ├─ verify-bank.mjs          ← 題庫三層驗證（實跑 + 獨立驗算 + 結構）
   ├─ verify-oracle.py         ← 文字題的獨立算式（28 類）
   └─ verify-parameterized.py  ← 參數化題只讀題幹重算一次答案
```

## ⚠️ 重要：這個 repo 是公開的，教材原始檔不在這裡
`server/private_content/apcs.html`（你的 APCS 教材）已加入 `.gitignore`、**沒有**被推上這個公開 repo。
原因：這個 repo 任何人都看得到，如果把教材檔案推上來，就算網站程式碼有做存取控管，
別人還是能用 `https://raw.githubusercontent.com/.../apcs.html` 這種網址直接繞過登入/審核拿到完整檔案，
整個「核准學生才能看」的保護就形同虛設。

**部署到正式主機後，你需要把這個檔案另外、私下上傳到伺服器的 `server/private_content/apcs.html` 這個路徑**
（例如用該平台的檔案上傳功能，或透過 SFTP／平台自己的 Shell／Dashboard 上傳），
不要透過這個公開 GitHub repo 來帶這個檔案。

## 已完成項目
1. **題庫錯誤率 0%**：185 個產生器、抽樣數千題（C++／Python 兩種模式），全部用真實編譯執行（g++／python3）驗證答案正確，`node tools/verify-bank.mjs 350 1 5` 可重跑確認。
   其中 93 個產生器是「參數化」的（每次題目與數字都不同、答案由程式算出來），另外 92 個是觀念定義題（答案固定，性質上就只有一種問法）。
2. **TiDB 免費版**：採用 TiDB Cloud Starter（5GB 儲存 + 每月 5000 萬 Request Units，永久免費），`schema.sql` 已備好資料表。
3. **Google 登入**：`public/index.html` 右上角「使用 Google 登入」按鈕，後端驗證 ID Token 真偽後核發自家 session（httpOnly cookie，前端拿不到、不怕被偷）。
4. **管理員角色**：在 `.env`（Render 上是 Environment）的 `ADMIN_EMAILS` 填入 Google 信箱，該帳號登入後即為管理員，可見「🛠️ 管理後台」分頁。
   多個管理員用逗號分隔，例如 `ADMIN_EMAILS=a@gmail.com,b@school.edu.tw`，不分大小寫。
   白名單是**每次登入都檢查、兩個方向都同步**的：加進去 → 該帳號下次登入自動升級；從白名單移除 → 下次登入自動降回學生。
   保險機制：`ADMIN_EMAILS` 整個空掉時一律不降級，避免設錯時把自己鎖在管理後台外面。
5. **成績查詢**：學生交卷後自動同步成績到後端；管理後台可看全體學生的所有成績，並一鍵匯出 CSV。
6. **學生審核流程**：新學生登入後狀態為「審核中」，在管理後台核准／拒絕；只有已核准的學生（及管理員）才能看到「📚 教材」分頁。
7. **APCS 教材保護**：原始檔移出 public 目錄、僅能透過已登入＋已核准的後端路由取得；已停用頁面內建列印按鈕與 Ctrl+P／右鍵選單；每次開啟都寫入 `apcs_access_log`（誰、何時、來源 IP），外流時可從紀錄追查。
8. **成績不可偽造**：考卷由伺服器出題並保管答案，前端拿不到答案，分數也由伺服器重算後才寫入；同一份考卷只能交一次。伺服器不接受前端上傳任何題目或答案。

## ⚠️ 誠實說明：保護限制
網頁內容只要能在瀏覽器顯示，技術上就不可能做到 100% 防下載（使用者仍可用瀏覽器開發者工具另存）。上述措施能擋掉「一般使用者隨手下載／列印」，並可用存取紀錄追查是誰在什麼時候開過，但無法防止蓄意繞過的人。這是網頁技術的物理限制，不是系統漏洞。

## 部署前你需要準備的 3 件事

### 1. 建立 TiDB Cloud 免費叢集
1. 到 https://tidbcloud.com 註冊，建立一個 **Starter**（永久免費）cluster。
2. 在 Connect 頁面取得連線資訊（host／user／password），填入 `server/.env` 對應欄位。
3. 用取得的連線資訊執行 `server/schema.sql` 建表：
   ```
   mysql -h <host> -P 4000 -u <user> -p --ssl-mode=VERIFY_IDENTITY quizapp < server/schema.sql
   ```
   （若資料庫 `quizapp` 還不存在，`schema.sql` 開頭已包含 `CREATE DATABASE IF NOT EXISTS`，可直接整份匯入，不需先手動建庫）

### 2. 建立 Google OAuth 用戶端 ID
1. 到 https://console.cloud.google.com/apis/credentials 建立「OAuth 用戶端 ID」，類型選「網頁應用程式」。
2. 在「已授權的 JavaScript 來源」填入你實際部署後的網址（例如 `https://your-domain.com`；本機測試加 `http://localhost:3000`）。
3. 把取得的 Client ID 填入兩個地方：
   - `server/.env` 的 `GOOGLE_CLIENT_ID`
   - `public/index.html` 裡的 `const GOOGLE_CLIENT_ID = '...'`（搜尋 `YOUR_GOOGLE_CLIENT_ID` 即可找到該行並換掉）

### 3. 設定 `.env` 並啟動
```bash
cd server
cp .env.example .env
# 編輯 .env：填入 TiDB 連線資訊、GOOGLE_CLIENT_ID、ADMIN_EMAILS（你自己的 Google 信箱）、JWT_SECRET（隨機字串）
npm install
npm start
```
啟動後瀏覽 `http://localhost:3000`（或你設定的 PORT）即可看到完整網站（題庫＋登入＋後台）。

## 部署到正式環境，取得一個實際能跑的網址

## 部署

網站跑在 Render.com 的免費方案上，網址是 `https://quiz-app-i9k4.onrender.com`。
原始碼放在 GitHub repo `kensong0518/Python_-Basic-Programming-Concepts-and-Practice`。

### Render 的設定

| 項目 | 值 |
| --- | --- |
| Root Directory | `server` |
| Build Command | `npm install && bash ../scripts/fetch-apcs.sh` |
| Start Command | `npm start` |
| Instance Type | Free |

環境變數除了 `server/.env.example` 裡那幾項（TiDB 連線、Google OAuth、`JWT_SECRET`、
`ADMIN_EMAILS`）之外，還需要 `APCS_FETCH_TOKEN`，說明見下一節。

Google Cloud Console 那邊要把 `https://quiz-app-i9k4.onrender.com` 加進 OAuth
用戶端的「已授權的 JavaScript 來源」。

### 教材 apcs.html 怎麼上去的

教材是有版權的教學素材，**不在這個公開 repo 裡**，也不是 Render 的 Secret File。
它存在另一個**私有** repo `kensong0518/apcs-transfer-temp`，由建置指令在部署時用
`APCS_FETCH_TOKEN` 這個權杖抓下來，放進 `server/private_content/apcs.html`。

這表示三件事：

1. **那個私有 repo 不能刪。** 刪掉之後每一次部署都會抓不到教材。
2. **權杖會過期。** 過期後建置會**直接失敗**，Render 保留上一版繼續服務。
   換發新權杖後回 Render 的 Environment 更新 `APCS_FETCH_TOKEN`，再重新部署。
   原本抓不到也照樣部署，結果是權杖過期那天網站照常上線、只有教材悄悄變成
   404，要等到有人點教材才會發現，所以改成當場失敗。
   真的想在沒有教材的情況下先上線其他修正，把環境變數 `ALLOW_NO_APCS` 設成
   `1`，部署完記得拿掉。
3. **教材更新**是推到那個私有 repo，然後重新部署，不是上傳到 Render。

建置日誌裡會有 `APCS_FETCH http=200 bytes=…` 這一行，看到它就表示抓成功了。
除了 HTTP 狀態，腳本還會檢查檔案大小至少 1 MB、結尾有 `</html>`，避免把錯誤頁
或半截檔案蓋到上一版教材上。

**權杖換發紀錄**（每次換發請更新這張表，到期前一個月換掉）：

| 換發日期 | 到期日期 | 備註 |
| --- | --- | --- |
| 待填 | 待填 | 目前這組權杖的換發與到期日尚未記錄，下次換發時補上 |

### 相依套件的已知通報

`npm audit` 會回報兩個中度風險，都來自同一條鏈：

```
exceljs → uuid   GHSA-w5hq-g745-h8pq（v3/v5/v6 傳 buf 參數時缺少邊界檢查）
```

**本站走不到這條路徑。** exceljs 只在 `lib/xlsx/xform/sheet/cf-ext/cf-rule-ext-xform.js`
用 `uuid.v4()`，沒有傳 `buf`，而通報針對的是 v3/v5/v6 帶 `buf` 的呼叫。
本站只用 exceljs 匯出成績 Excel（`server/src/routes/admin.js`）。

`npm audit fix --force` 會把 exceljs 降到 3.4.0，那是破壞性變更，不要跑。
等 exceljs 上游換掉 uuid 版本再升即可。

### 部署怎麼觸發

推上 `main` → `check.yml` 跑快速檢查 → 通過後 `deploy.yml` 呼叫 Render 的
Deploy Hook → 部署完再打 `/api/health` 比對 commit，確認新版真的上線。

需要兩個 Repository secret（都已設定，2026-12-03）：

| Secret | 哪裡拿 |
| --- | --- |
| `RENDER_DEPLOY_HOOK` | Render 服務頁 → Settings → Deploy Hook，右端的 Copy |
| `SITE_URL` | `https://quiz-app-i9k4.onrender.com` |

沒設的話 workflow 會直接略過，不會變紅燈，但就得自己按手動部署。

這條路比 Render 原生的自動部署多一層保障：檢查沒過就不會部署，而且部署後
會主動確認新版真的上線（手動部署曾經點擊落空而沒人發現）。

#### 遇過一次：Render 說部署成功，但線上跑的還是舊版

2026-12-03，commit `de8db51`：

* Render 的部署紀錄寫 **Deploy succeeded / Live**，TRIGGER 是 Deploy Hook
* 建置日誌確實 `Checking out commit de8db516...`，Build successful
* 但 `/api/health` 持續回報前一個 commit，`startedAt` 也固定不動，
  連按「Restart service」都沒讓它改變
* `/app.css` 還是舊的大小，新加的樣式完全不在

確認過不是快取：回應標頭 `cf-cache-status: DYNAMIC`、`date` 是當下時間，
是源站的即時回應。

**解法：Manual Deploy → Clear build cache & deploy。** 清掉快取重新部署之後
立刻就正常了。沒有確切證據指向單一原因——建置日誌顯示快取是在 checkout
「之後」才解開的（`Checking out commit...` → `Downloaded and extracted 25 MiB
cache`），有可能舊的 public/ 檔案被蓋回去；但也可能只是免費方案的執行個體
沒有真的換過去。兩者都沒排除。

**這次是 `deploy.yml` 抓到的**：它在觸發部署後會輪詢 `/api/health` 比對
commit，等不到就讓 workflow 失敗。那一次 Actions 顯示 `deploy #24 failed`。
若沒有這一步，Render 綠燈、GitHub 綠燈，只有學生會發現網站沒更新。

所以：**看到 deploy workflow 紅字，先去 Render 清快取重新部署。**

#### Render 原生的自動部署為什麼不用

原生那條（Render 收到 GitHub push 通知自己部署）目前是壞的，而且壞得很安靜。

根因之一已經排除：Render 的 GitHub App 原本在 kensong0518 帳號下只被授權看
`yiju` 一個 repo，沒有這一個。2026-12-03 已在 github.com/settings/installations
→ Render → Configure → Repository access 加入本 repo（這一步會要求收信驗證
身分，只有帳號本人做得到），Render 的 Update Source 清單現在列得出這個 repo。

但授權之後 push 仍然不會觸發：又試過重選 Source（Render 當成「沒有變更」靜默
略過）、把 Auto-Deploy 關掉再開，推了三次測試，Render 的 Events **連一筆事件
都沒有**——不是被過濾，是根本沒收到。剩下的是 Render 內部看不到也清不掉的
狀態，要開 support ticket 才查得到。

判斷原生那條有沒有恢復：看部署紀錄的 TRIGGER 欄。`Deploy Hook` 是走上面這條
GitHub Actions，`Manual` 是手動按的，要變成 push 觸發的字樣才算原生恢復。
光看「有部署成功」不算數。

#### 手動部署

Render 服務頁 → **Manual Deploy → Deploy latest commit**。踩過一次坑：
按鈕位置會隨視窗寬度移動，點擊落空而沒人發現，新版整整沒上線。按完記得
打一次 `/api/health` 看 `commit` 對不對。

### 免費方案的兩個限制

- 閒置約 15 分鐘後服務會休眠，下一個人要等 50 秒以上。`keepalive.yml` 每 10 分鐘
  叫醒一次，但 GitHub Actions 的排程不保證準時，偶爾還是會遇到冷啟動。
- 每月 750 個免費執行小時，一個幾乎全天開著的服務就用掉約 730 小時。
  **同一個帳號不要再開第二個免費服務**，否則月底會被停掉。

## 我做過的驗證（誠實交代，哪些測過、哪些受限於沙盒環境無法測）
- ✅ 題庫產生器：185 個皆以真實編譯/執行驗證，0% 錯誤率（可重跑 `node tools/verify-bank.mjs` 確認）
- ✅ 所有後端檔案語法檢查通過；伺服器可正常啟動、提供靜態網站、健康檢查端點正常
- ✅ 權限中介層（未登入／審核中／已核准／管理員）邏輯以單元測試逐一驗證全部通過
- ✅ APCS 教材的列印按鈕停用邏輯，用 jsdom 實際載入注入後的 HTML 驗證兩個按鈕都被正確停用
- ✅ 前端新增的所有 JavaScript 語法檢查通過，且確認未影響原本題庫生成邏輯（仍 0% 錯誤率）
- ⚠️ **未測試**（沙盒環境連不到真實 TiDB、也沒有真實 Google 帳號可用）：
  - 與真實 TiDB Cloud 的實際連線與查詢
  - 真實 Google 登入的完整端對端流程
  這兩項需要你填好 `.env` 後，在你自己的環境實際跑一次登入＋交卷＋後台審核，確認一切如預期。若有任何錯誤訊息，回報給我即可排查。
