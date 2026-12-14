# 삭제 포토부스 — CLICK Edition

CLICK 패드 **하나**로 처음부터 끝까지 돌아가는 버전입니다.
짧게 누르면 넘어가고, 2초 이상 누르면 지워집니다.

## 실행

```bash
cd /Users/dia04/deleted-photobooth
python3 -m http.server 8765
```

- 앱: <http://localhost:8765/click/>
- 카메라 없이: <http://localhost:8765/click/?demo=1>
- 입력 테스트: <http://localhost:8765/test.html>

카메라는 `localhost` 또는 `https`에서만 열립니다. `file://`로 열면 동작하지 않습니다.
OpenCode 내부 미리보기 창은 카메라를 차단하므로 **Safari나 Chrome**에서 열어주세요.

## 조작

| 입력 | 동작 |
|---|---|
| 짧게 누르기 | 시작 / 촬영 / 다음 컷 / 출력 / 처음으로 |
| 2초 이상 누르기 | 선택한 컷 삭제 |
| ESC | 처음으로 |
| A (인트로) | 아카이브 |

패드는 마우스 왼쪽 버튼으로 인식됩니다. 화면 어디를 눌러도 동작하며,
상단의 DEMO / ARCHIVE / RESET 버튼만 예외입니다.

## 화면 흐름

```text
INTRO → SHOT 1~4 → REVIEW(선택) → DELETE(2초) → DONE(출력) → INTRO
```

- 촬영은 4번, 매번 3·2·1 카운트다운 후 플래시.
- 리뷰에서 짧게 누르면 다음 컷, 2초 이상 누르면 그 컷이 삭제됩니다.
- 삭제된 컷은 검은 패널 + 시간·컷 번호·상태 설명으로 스트립에 출력됩니다.
- 원본은 IndexedDB에 봉인되고, 아카이브에서는 설명문만 보입니다.

## 물리 패드

- MaKey MaKey `CLICK` ← 위 은박지, `EARTH` ← 아래 은박지 (또는 손/매트)
- 점토는 두 은박지 사이의 스페이서. 누르면 은박지끼리 닿아 CLICK이 눌립니다.
- 자세한 제작은 [`../BUILD.md`](../BUILD.md) 참고.

## 디자인

- 팔레트: 오렌지 벽 / 크림 콘솔 / 네이비 밤하늘 / 문 옐로 / 벽돌 레드
- 한글 픽셀 폰트 Galmuri11·9 (로컬 `fonts/`, OFL)
- CRT 모니터 프레임, 스캔라인, 하드 섀도, 픽셀 보더

## 파일

| 파일 | 역할 |
|---|---|
| `index.html` | 화면 5개 + 픽셀 룸 신 + 작품 설명 카드 |
| `style.css` | 픽셀 아트 테마, CRT 프레임, 인쇄 레이아웃 |
| `app.js` | 단일 버튼 상태 머신, 카메라, 삭제, 스트립 합성, 아카이브 |
| `STATEMENT.md` | 작품 설명 (한/영) |
| `STORY.md` | 《새벽 사진관》 세계관·5막 서사·화면 문구 |
| `fonts/` | Galmuri 11 / 11 Bold / 9 |
