#!/usr/bin/env python3
"""개발용 파일(index.html, css, js)을 하나의 실행 파일(handpose.html)로 합칩니다.

사용법:
    python3 build.py
"""

from pathlib import Path

ROOT = Path(__file__).parent
OUTPUT = ROOT / "handpose.html"
SOURCE_SCRIPTS = ["config", "audio", "detector", "drawer", "instrument", "sketch"]


def build() -> None:
    index = (ROOT / "index.html").read_text(encoding="utf-8")
    css = (ROOT / "css/style.css").read_text(encoding="utf-8")

    # index.html 의 <body> 안에서 CDN 스크립트 앞부분만 가져옵니다.
    body = index.split("<body>", 1)[1].split("<!-- p5.js 1.x + ml5.js 1.x -->", 1)[0]

    scripts = []
    for name in SOURCE_SCRIPTS:
        code = (ROOT / f"js/{name}.js").read_text(encoding="utf-8").strip()
        scripts.append(f"    <!-- js/{name}.js -->\n    <script>\n{code}\n    </script>")

    html = f"""<!DOCTYPE html>
<html lang="ko">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="color-scheme" content="dark" />
    <title>Pause Pose · ml5.js HandPose</title>
    <style>
{css}
    </style>
  </head>
  <body>
{body.strip()}

    <!-- p5.js 1.x + ml5.js 1.x (인터넷 연결 필요) -->
    <script src="https://cdn.jsdelivr.net/npm/p5@1.11.3/lib/p5.min.js"></script>
    <script src="https://unpkg.com/ml5@1/dist/ml5.js"></script>

    <!-- 이 파일 하나에 모든 앱 코드가 들어 있습니다. -->
{chr(10).join(scripts)}
  </body>
</html>
"""

    OUTPUT.write_text(html, encoding="utf-8")
    print(f"written: {OUTPUT.name} ({len(html):,} bytes)")


if __name__ == "__main__":
    build()
