#!/usr/bin/env bash
# 建置時從私有 repo 抓 APCS 教材。
#
# 教材是有版權的素材，不能放進公開 repo，所以存在私有 repo
# kensong0518/apcs-transfer-temp，部署時用 APCS_FETCH_TOKEN 抓下來。
# 那個私有 repo 是建置流程的固定相依，不能刪。
#
# 抓不到就讓建置失敗。
# 原本是抓不到也照樣部署，想法是「其他功能還能用」，但實際後果是權杖過期那天
# 網站照常上線、只有教材悄悄變成 404，要等到有人點教材才會發現。
# 建置當場失敗，Render 會保留上一版繼續服務，而且你立刻就知道要換權杖。
#
# 真的想在沒有教材的情況下部署（例如先上線其他修正），把 ALLOW_NO_APCS 設成 1。

set -u
DEST="$(cd "$(dirname "$0")/.." && pwd)/server/private_content/apcs.html"
mkdir -p "$(dirname "$DEST")"

fail() {
  echo "APCS_FETCH 失敗：$1"
  if [ "${ALLOW_NO_APCS:-0}" = "1" ]; then
    echo "APCS_FETCH 已設定 ALLOW_NO_APCS=1，照樣繼續建置；教材路由會回 404。"
    exit 0
  fi
  echo
  echo "建置到此停止，Render 會保留上一版繼續服務。排除方式："
  echo "  1. 權杖過期 → 到 GitHub 重新產生，更新 Render 的 APCS_FETCH_TOKEN 後重新部署"
  echo "  2. 權杖權限不足 → 需要私有 repo kensong0518/apcs-transfer-temp 的 Contents 讀取權"
  echo "  3. 私有 repo 被刪或改名 → 教材要放回去，那個 repo 是建置流程的固定相依"
  echo "  4. 只是想先上線其他修正 → 暫時設 ALLOW_NO_APCS=1，但記得之後要補回來"
  exit 1
}

[ -n "${APCS_FETCH_TOKEN:-}" ] || fail "沒有設定 APCS_FETCH_TOKEN"

# 兩個端點都試。raw.githubusercontent 這個請求形狀（含 Authorization: token）
# 與 Render 原本內嵌的建置指令完全一樣，是已經驗證可行的那一個，所以放第一順位；
# api.github.com 當備援，細粒度權杖只給 Contents 讀取權時走得通。
#
# 註：在開發容器裡測不出認證是否正確，因為容器的 HTTPS 代理會自動補上 GitHub
# 認證，連假權杖都會成功。真正的驗證只能看 Render 的建置日誌。
RAW="https://raw.githubusercontent.com/kensong0518/apcs-transfer-temp/main/apcs.html"
API="https://api.github.com/repos/kensong0518/apcs-transfer-temp/contents/apcs.html"

fetch() {
  curl -sS -w '%{http_code}' -o "$DEST.tmp" \
    -H "Authorization: token $APCS_FETCH_TOKEN" \
    -H "Accept: $2" "$1" 2>/dev/null || echo 000
}

CODE=$(fetch "$RAW" 'application/vnd.github.raw')
if [ "$CODE" != "200" ]; then
  echo "APCS_FETCH raw 端點 http=$CODE，改試 API 端點"
  CODE=$(fetch "$API" 'application/vnd.github.raw')
fi

if [ "$CODE" != "200" ]; then
  rm -f "$DEST.tmp"
  case "$CODE" in
    401) fail "http=401，權杖無效或已過期" ;;
    403) fail "http=403，權杖沒有這個私有 repo 的讀取權，或已達 API 速率上限" ;;
    404) fail "http=404，找不到 kensong0518/apcs-transfer-temp 的 apcs.html（repo 被刪、改名，或權杖看不到它）" ;;
    000) fail "連不上 GitHub API" ;;
    *)   fail "http=$CODE" ;;
  esac
fi

BYTES=$(wc -c < "$DEST.tmp")
# 教材約 3.3 MB。明顯過小代表抓到的是錯誤頁或半截檔案，不要覆蓋上一版。
if [ "$BYTES" -lt 1000000 ]; then
  rm -f "$DEST.tmp"
  fail "只抓到 $BYTES 位元組，教材應該有 3 MB 以上，這多半是錯誤頁或傳輸中斷"
fi
if ! grep -qi '</html>' "$DEST.tmp"; then
  rm -f "$DEST.tmp"
  fail "抓到的檔案沒有結尾的 </html>，檔案不完整"
fi

mv "$DEST.tmp" "$DEST"
echo "APCS_FETCH http=$CODE bytes=$BYTES"
