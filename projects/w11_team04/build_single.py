#!/usr/bin/env python3
"""
build_single.py
------------------------------------------------------------
index.html + css/js 파일을 하나의 HTML 로 묶어
더블클릭으로 실행할 수 있는 HandPose-Shooter.html 을 만듭니다.

p5.js / ml5.js 는 CDN(인터넷)에서 불러옵니다.
웹캠은 브라우저 보안 정책상 file:// 에서 차단되므로,
단일 파일 버전은 마우스/키보드로도 플레이할 수 있습니다.

사용법:
    python3 build_single.py
"""

from pathlib import Path

ROOT = Path(__file__).resolve().parent
OUTPUT = ROOT / "HandPose-Shooter.html"

SCRIPTS = ["config", "gestures", "magic", "game", "hud", "sketch"]


def main() -> None:
    html = (ROOT / "index.html").read_text(encoding="utf-8")
    css = (ROOT / "css" / "style.css").read_text(encoding="utf-8")

    html = html.replace(
        '<link rel="stylesheet" href="./css/style.css" />',
        f"<style>\n{css}\n</style>",
    )

    for name in SCRIPTS:
        source = (ROOT / "js" / f"{name}.js").read_text(encoding="utf-8")
        # </script> 가 코드 안에 있어도 HTML 이 깨지지 않도록 이스케이프
        source = source.replace("</script>", "<\\/script>")
        html = html.replace(
            f'<script src="./js/{name}.js"></script>',
            f"<script>\n{source}\n</script>",
        )

    if "./js/" in html or "./css/" in html:
        raise SystemExit("인라인되지 않은 로컬 파일 참조가 남아 있습니다.")

    OUTPUT.write_text(html, encoding="utf-8")
    size_kb = OUTPUT.stat().st_size / 1024
    print(f"만들었습니다: {OUTPUT.name} ({size_kb:.0f} KB)")


if __name__ == "__main__":
    main()
