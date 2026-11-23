#!/bin/bash
# 더블클릭하면 로컬 서버를 띄우고 브라우저에서 "사랑해" 수화 앱을 엽니다.
cd "$(dirname "$0")" || exit 1

export LANG="${LANG:-ko_KR.UTF-8}"
export LC_ALL="${LC_ALL:-ko_KR.UTF-8}"

PORT=8010
while lsof -nP -iTCP:"$PORT" -sTCP:LISTEN >/dev/null 2>&1; do
  PORT=$((PORT + 1))
  if [ "$PORT" -gt 8030 ]; then
    echo "사용 가능한 포트를 찾지 못했습니다."
    read -r -p "Enter 키를 누르면 닫힙니다…" _
    exit 1
  fi
done

URL="http://localhost:$PORT/love.html"

echo "사랑해 · I Love You (Sign Language MVP)"
echo "  주소: $URL"
echo "  종료: 이 창에서 Control + C"
echo

( sleep 1; open "$URL" ) &

exec ruby -run -e httpd . -p "$PORT" -b 127.0.0.1
