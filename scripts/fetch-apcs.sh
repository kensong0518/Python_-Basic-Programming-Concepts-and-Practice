#!/usr/bin/env bash
# 建置時從私有 repo 抓 APCS 教材。
#
# 教材是有版權的素材，不能放進公開 repo，所以存在私有 repo
# kensong0518/apcs-transfer-temp，部署時用 APCS_FETCH_TOKEN 抓下來。
# 那個私有 repo 是建置流程的固定相依，不能刪。
#
# 抓不到時不讓建置失敗：網站其他功能照常運作，只有教材路由會回 404。
# 建置日誌裡搜 APCS_FETCH 就知道這次有沒有抓到。

set -u
DEST="$(cd "$(dirname "$0")/.." && pwd)/server/private_content/apcs.html"
mkdir -p "$(dirname "$DEST")"

if [ -z "${APCS_FETCH_TOKEN:-}" ]; then
  echo "APCS_FETCH 略過：沒有設定 APCS_FETCH_TOKEN，教材路由會回 404"
  exit 0
fi

URL="https://api.github.com/repos/kensong0518/apcs-transfer-temp/contents/apcs.html"
CODE=$(curl -sS -w '%{http_code}' -o "$DEST.tmp" \
  -H "Authorization: Bearer $APCS_FETCH_TOKEN" \
  -H "Accept: application/vnd.github.raw" \
  "$URL" || echo 000)

if [ "$CODE" = "200" ] && [ -s "$DEST.tmp" ]; then
  mv "$DEST.tmp" "$DEST"
  echo "APCS_FETCH http=$CODE bytes=$(wc -c < "$DEST")"
else
  rm -f "$DEST.tmp"
  echo "APCS_FETCH 失敗 http=$CODE —— 權杖可能過期，或私有 repo 不在了。教材路由會回 404。"
fi
exit 0
