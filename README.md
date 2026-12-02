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

我試過用 Replit 直接幫你把這個網站架起來，但你的 Replit 帳號目前沒有有效訂閱（Replit 回報 `requires_active_subscription`），所以沒辦法由我這邊直接產生網址——這不是程式碼的問題，是帳號權限問題。

我手上能做、而且已經做的事：**把完整程式碼推上你原本那個 GitHub repo**（`kensong0518/Python_-Basic-Programming-Concepts-and-Practice`），這樣任何支援「連 GitHub 自動部署」的平台都能直接接手。接下來這一步需要你自己的帳號登入／授權，我沒辦法代替你做（這涉及你個人的登入憑證）。我推薦 **Render.com**（免費方案、不需要信用卡），步驟如下，大約 10 分鐘：

1. 到 https://render.com 用 GitHub 帳號登入（免費）。
2. 右上角 **New +** → **Web Service**，選擇 repo `kensong0518/Python_-Basic-Programming-Concepts-and-Practice`。
3. 設定：
   - **Root Directory**：`server`
   - **Build Command**：`npm install`
   - **Start Command**：`npm start`
   - **Instance Type**：Free
4. 在 **Environment Variables** 區塊，把 `server/.env.example` 裡的每一項都加進去（填你自己申請到的 TiDB／Google OAuth 實際值；`PORT` 可以不用填，Render 會自動指定）。
5. 按 **Create Web Service**，等它跑完 build（第一次大約 1-2 分鐘），Render 會給你一個固定網址，例如 `https://xxx.onrender.com`，這就是你要的實際能跑的網址。
6. 回到 Google Cloud Console，把這個 `https://xxx.onrender.com` 加進 OAuth 用戶端的「已授權的 JavaScript 來源」。
7. 把 `apcs.html`（你的 APCS 教材原始檔，**不在這個公開 repo 裡**，見上一節說明）上傳到 Render 的
   **Environment → Secret Files**，檔名就填 `apcs.html`（Render 的 Secret Files 不支援子目錄，會掛載在 `/etc/secrets/apcs.html`，程式會自動優先讀這個路徑）。
   教材更新時要回到這裡重新上傳覆蓋，它不會隨著 git push 一起部署。

完成以上，這個網址就是正式可用、同學可以直接打開來用的網站。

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
