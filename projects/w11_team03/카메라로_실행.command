#!/bin/bash
# 더블클릭하면 로컬 서버를 띄우고 브라우저에서 카메라 버전을 엽니다.
# (카메라는 localhost 또는 https 에서만 열립니다.)
cd "$(dirname "$0")" || exit 1

# 한국어 폴더 이름이 서버에서 깨지지 않도록 UTF-8 로케일 고정
export LANG="${LANG:-ko_KR.UTF-8}"
export LC_ALL="${LC_ALL:-ko_KR.UTF-8}"

PORT=8000
while lsof -nP -iTCP:"$PORT" -sTCP:LISTEN >/dev/null 2>&1; do
  PORT=$((PORT + 1))
  if [ "$PORT" -gt 8020 ]; then
    echo "사용 가능한 포트를 찾지 못했습니다."
    read -r -p "Enter 키를 누르면 닫힙니다…" _
    exit 1
  fi
done

URL="http://localhost:$PORT/"

echo "HandPose Chords"
echo "  주소: $URL"
echo "  종료: 이 창에서 Control + C"
echo

# 서버가 뜬 뒤 기본 브라우저로 열기
( sleep 1; open "$URL" ) &

exec ruby -run -e httpd . -p "$PORT" -b 127.0.0.1
