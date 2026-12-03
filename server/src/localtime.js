/**
 * 匯出給人看的時間一律用當地時區。
 *
 * 伺服器跑在 Render 上，行程時區是 UTC；資料庫的 submitted_at 也是 UTC。
 * 原本 CSV 直接 toISOString()、Excel 直接丟 JS Date 進去，兩邊都會顯示 UTC，
 * 比台灣時間早 8 小時——14:06 考的試，匯出來寫 06:06。
 * 更糟的是靠近午夜時連日期都會錯：早上 7 點的考試在匯出檔裡變成前一天 23 點，
 * 老師想看「今天誰考過」會抓錯一整批。
 *
 * 網頁上的時間沒有這個問題，因為那是瀏覽器用使用者自己的時區格式化的。
 *
 * 要換時區就設環境變數 REPORT_TZ（IANA 名稱，例如 Asia/Tokyo）。
 */
const TZ = process.env.REPORT_TZ || 'Asia/Taipei';

const FMT = new Intl.DateTimeFormat('en-CA', {
  timeZone: TZ, hour12: false,
  year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', second: '2-digit',
});

/** 把一個時刻拆成目標時區的「鐘面」數字 */
function wallClock(d) {
  const p = Object.fromEntries(FMT.formatToParts(d).map(x => [x.type, x.value]));
  return {
    y: +p.year, mo: +p.month, da: +p.day,
    // 有些 ICU 版本在 hour12:false 時會把午夜給成 24，取餘數轉回 0
    h: +p.hour % 24, mi: +p.minute, s: +p.second,
  };
}

const pad = n => String(n).padStart(2, '0');

/** 給 CSV 用：'2026-12-03 14:06:19'（當地時間，不帶時區後綴） */
export function localStamp(v) {
  if (v == null) return '';
  const d = v instanceof Date ? v : new Date(v);
  if (Number.isNaN(d.getTime())) return String(v);
  const c = wallClock(d);
  return `${c.y}-${pad(c.mo)}-${pad(c.da)} ${pad(c.h)}:${pad(c.mi)}:${pad(c.s)}`;
}

/**
 * 給 Excel 用：Excel 的日期格沒有時區概念，存的是一個「鐘面」序列值。
 * ExcelJS 由 JS Date 的 UTC 時刻換算序列，所以要先把時刻平移成當地鐘面，
 * Excel 打開才會顯示台灣時間。回傳的仍是真正的日期格，可以在 Excel 裡排序與篩選。
 */
export function excelDate(v) {
  if (v == null) return null;
  const d = v instanceof Date ? v : new Date(v);
  if (Number.isNaN(d.getTime())) return null;
  const c = wallClock(d);
  return new Date(Date.UTC(c.y, c.mo - 1, c.da, c.h, c.mi, c.s, d.getMilliseconds()));
}

export const REPORT_TZ = TZ;
