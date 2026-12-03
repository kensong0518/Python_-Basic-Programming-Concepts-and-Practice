/**
 * 啟動點：跑遷移，然後開始監聽。
 *
 * 伺服器的組裝在 app.js，這裡只負責啟動。分開是為了讓測試與模擬
 * 可以直接 import app 自己挑 port，不會因為 import 就佔住 3000。
 */
import app from './app.js';
import { runMigrations } from './db.js';

const PORT = process.env.PORT || 3000;
runMigrations()
  .catch(err => console.error('[migrate] 執行遷移時發生未預期錯誤：', err.message))
  .finally(() => {
    app.listen(PORT, () => {
      console.log(`後端已啟動：http://localhost:${PORT}`);
    });
  });
