# 삭제 포토부스 — CC2-w13-D-04

네 컷을 찍고, **반드시 한 컷을 지워야** 출력되는 셀프 포토부스.
순수 HTML/CSS/JS. 서버·빌드·외부 라이브러리 없음.

## 실행 방법

이 폴더에서 터미널을 열고:

```bash
cd ~/Desktop/CC2-w13-D-04
python3 -m http.server 8765
```

그다음 브라우저에서:

| 주소 | 용도 |
|---|---|
| <http://localhost:8765/click/> | **최종 버전** (픽셀 아트 · 패드 하나) |
| <http://localhost:8765/click/?demo=1> | 카메라 없이 데모 |
| <http://localhost:8765/> | 기본 버전 (키보드/다중 패드) |
| <http://localhost:8765/test.html> | CLICK 패드 입력 테스트 |

카메라는 `localhost` 또는 `https`에서만 열립니다. `file://`로 열면 동작하지 않습니다.
OpenCode 미리보기 창은 카메라를 차단하므로 **Safari나 Chrome**에서 열어주세요.

## 조작

| 입력 | 동작 |
|---|---|
| 짧게 누르기 | 시작 / 촬영 / 다음 컷 / 출력 / 처음으로 |
| 2초 이상 누르기 | 선택한 컷 삭제 |
| ESC | 처음으로 |
| A (인트로) | 봉인 아카이브 |

물리 패드: MaKey MaKey `CLICK` + `EARTH`. 자세한 제작은 `BUILD.md` 참고.

## 흐름

```text
INTRO → SHOT 1~4 → REVIEW(선택) → DELETE(2초) → DONE(출력) → INTRO
```

결과물: 사진 3장 + 검은 패널 1장 + 아카이브 번호.

## 문서

| 파일 | 내용 |
|---|---|
| `click/README.md` | 최종 버전 실행·조작·패드 설명 |
| `click/STATEMENT.md` | 작품 설명 (한/영, 전시 라벨용) |
| `click/STORY.md` | 《새벽 사진관》 세계관·5막 서사·화면 문구 |
| `BUILD.md` | 재료, 전도성 점토 레시피, 배선표, 전시 노트 |
| `README.md` | 기본 버전 설명 |
