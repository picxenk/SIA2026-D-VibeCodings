# ml5 HandPose · Creep Chords

ml5.js의 `handPose`(MediaPipe Hands)로 **손 키포인트 21개**를 읽고,
펼친 손가락 개수에 따라 라디오헤드 **Creep**의 코드(G → B → C → Cm)를
Web Audio로 연주하는 MVP입니다.

스켈레톤 렌더링 · 손가락 상태 · 제스처 판정 · 코드 연주까지 한 파일 구조로 확인할 수 있습니다.

> **수화 버전도 있습니다.** `사랑해.html`을 더블클릭하면
> I → L → Y 수화로 "사랑해"를 만들고 wave to earth — **Love.** 코드
> (A → Aaug → Dmaj7 → Dm)를 연주하는 MVP가 바로 실행됩니다.
> 웹캠으로 하려면 `사랑해_실행.command`을 더블클릭하세요.
> 자세한 내용은 아래 [수화 "사랑해" MVP](#수화-사랑해-mvp) 참고.

## 실행

### 1) `creep-chords.html` 더블클릭 (가장 빠름 · 데모 자동 실행)

`creep-chords.html`을 더블클릭하면 브라우저에서 바로 열리고,
모델을 불러온 뒤 **데모 손 이미지로 자동 시작**합니다.
빌드나 서버가 필요 없습니다.

- CSS/JS/데모 이미지가 **한 파일에 모두 들어 있습니다.**
- 외부 스크립트(p5, ml5)와 모델은 CDN에서 내려받으므로 **인터넷 연결 필요**
- `file://`에서는 브라우저 보안 정책상 **웹캠이 막히므로** 데모 모드로 시작합니다.
  화면의 **🔊 사운드 켜기**를 누르면 G 코드가 울립니다.

### 2) `카메라로_실행.command` 더블클릭 (웹캠으로 연주)

카메라는 `localhost`(또는 `https`)에서만 안정적으로 열립니다.
폴더 안의 **`카메라로_실행.command`**를 더블클릭하면
로컬 서버가 뜨고 기본 브라우저에서 카메라 버전이 열립니다.
(터미널 창을 닫거나 `Control + C`로 종료)

> macOS에서 "확인되지 않은 개발자" 경고가 뜨면
> 파일을 **오른쪽 클릭 → 열기**로 한 번만 실행해 주세요.

### 3) 직접 서버를 띄우는 경우

```bash
cd 창컴_D
LANG=ko_KR.UTF-8 ruby -run -e httpd . -p 8000
# 브라우저에서 http://localhost:8000 접속
```

> 폴더 이름이 한글일 때 일부 서버가 `invalid byte sequence` 오류를 냅니다.
> 위처럼 `LANG=ko_KR.UTF-8`을 붙이면 해결됩니다.

> 처음 실행하면 모델(수 MB)과 CDN 스크립트를 내려받기 때문에 잠시 걸릴 수 있습니다.

> JS는 `type="module"` 없이 클래식 스크립트로 로드합니다. `file://`에서도
> 로컬 스크립트가 CORS로 막히지 않게 하기 위해서입니다.

`creep-chords.html`은 `index.html`과 `js/`, `css/`를 수정한 뒤 아래처럼 다시 만들 수 있습니다.

```bash
ruby build.rb
```

## 파일 구조

```
creep-chords.html        단일 파일 실행 버전 (더블클릭용 · build.rb가 생성)
카메라로_실행.command     로컬 서버 + 브라우저 실행 런처 (웹캠용)
build.rb                 단일 파일 빌드 스크립트
사랑해.html              수화 "사랑해" 단일 파일 (build-love.rb가 생성)
사랑해_실행.command       수화 앱 로컬 서버 런처
build-love.rb            수화 앱 단일 파일 빌드 스크립트
love.html                수화 앱 화면 골격
index.html               화면 골격 + CDN(p5, ml5) 로드
css/style.css            다크 테마 UI
css/love.css             수화 앱 전용 UI
assets/hand.jpg          데모 손 이미지 원본
assets/sign-i.svg        수화 I 손 모양
assets/sign-l.svg        수화 L 손 모양
assets/sign-y.svg        수화 Y 손 모양
js/
  config.js          캔버스/모델/스타일 설정 (여기서 대부분 조정)
  demo-image.js      데모 이미지를 data URI로 내장 (file:// 대응)
  chords.js          Creep 코드 진행 + 손가락 개수 → 코드 매핑
  love-chords.js     wave to earth "Love." 코드 진행
  signs.js           수화 I/L/Y 패턴과 시퀀스 정의
  audio.js           Web Audio 코드 신디사이저 (기타 느낌의 스트럼)
  keypoints.js       21개 키포인트 이름, 뼈대 연결, 기하 유틸리티
  gestures.js        손가락 펴짐 판정 + 제스처 분류
  smoothing.js       키포인트 지터 제거용 지수 스무딩
  depth.js           손바닥 크기(원근) → 피치 벤드 계산
  renderer.js        캔버스에 영상/스켈레톤/라벨 그리기
  hud.js             오른쪽 패널(손 카드, 코드 표시, 상태) 갱신
  main.js            p5 스케치: 카메라 → 모델 → detectStart → draw
  love-main.js       수화 앱 p5 스케치: I→L→Y 시퀀스 + 데모
```

> `demo-image.js`는 `assets/hand.jpg`를 base64로 넣은 파일입니다.
> `file://`에서 로컬 이미지 fetch가 차단되는 문제를 피하려고 내장했습니다.

## 동작 흐름

1. `p.createCapture()`로 웹캠을 준비하고, 동시에 `ml5.handPose()`로 모델을 로드합니다.
2. `handPose.detectStart(video, callback)`이 **연속 추론 루프**를 돌리고,
   콜백으로 매 프레임 `hands` 배열을 받습니다.
3. `draw()`에서
   - `smoothing.js`로 좌표를 부드럽게 만들고
   - `gestures.js`로 손가락 상태/제스처를 계산한 뒤
   - `renderer.js`로 캔버스에, `hud.js`로 DOM 패널에 그리고
   - 펼친 손가락 개수가 140ms 이상 유지되면 해당 코드를 연주합니다.

## Creep 코드 연주

라디오헤드 **Creep**의 반복 진행은 `G → B → C → Cm` 입니다.
손가락을 편 개수에 그대로 매핑했습니다.

| 펼친 손가락 | 코드 | 구성음 |
| --- | --- | --- |
| 1개 | **G** (G Major) | G2 · B2 · D3 · G3 · B3 |
| 2개 | **B** (B Major) | B2 · D#3 · F#3 · B3 · D#4 |
| 3개 | **C** (C Major) | C3 · E3 · G3 · C4 · E4 |
| 4개 | **Cm** (C Minor) | C3 · D#3 · G3 · C4 · D#4 |
| 5개 (보자기) | **G** (Full) | G2 · B2 · D3 · G3 · B3 · D4 |
| 0개 (주먹) | 무음 | — |

- 처음에는 소리가 나지 않습니다. 브라우저 정책상 **`🔊 사운드 켜기` 버튼을 한 번 눌러야** 합니다. (`M` 키로도 토글)
- 코드는 한 번 울린 뒤 **다음 코드로 바뀔 때까지 유지**됩니다.
- 손가락 판정이 흔들려도 코드가 깜빡이지 않도록 140ms 동안 같은 개수가 유지될 때만 전환합니다.
- 오디오 파일 없이 `audio.js`의 오실레이터(삼각파 + 톱니파, 로우패스, 딜레이)로 기타 느낌을 냅니다.
- `chords.js`의 `FINGER_MAP` / `CHORDS`를 고치면 다른 진행이나 코드로 바꿀 수 있습니다.

## 손 원근으로 피치 벤드 (비브라토)

손과 카메라의 거리를 **피치 벤드**로 씁니다. 손을 앞뒤로 움직이면
울리고 있는 코드 전체의 음정이 휘어지면서 자연스러운 비브라토가 생깁니다.

- **손을 뒤로** → 손바닥이 작아짐 → 음이 **내려감**
- **손을 앞으로** → 손바닥이 커짐 → 음이 **올라감**
- 최대 **±2반음**(±200 ¢), 손바닥 크기가 기준점 대비 ±35% 변할 때 최대
- 손을 멈추면 0 ¢로 돌아오고, 손이 1.2초 이상 사라지면 다음에 다시 기준점을 잡습니다.
- 기준점이 마음에 안 들면 **`R` 키**로 다시 잡을 수 있습니다.
- 패널의 **원근** 바가 현재 벤드 양을 보여줍니다 (왼쪽 파랑 = 내려감, 오른쪽 민트 = 올라감).

> `keypoints3D`의 z는 손목 기준 상대 깊이라 절대 거리로 쓰기 어렵습니다.
> 그래서 `depth.js`는 **손바닥 길이 / 화면 높이** 비율의 변화를 사용합니다.
> 처음 320ms 동안 중앙값으로 기준점을 잡아 손 크기·카메라 거리 차이를 흡수합니다.

```js
// config.js
expression: {
  range: 0.35,        // 기준점 대비 ±35% 크기 변화 = 최대 벤드
  semitones: 2,       // 최대 ±2반음
  smoothingMs: 90,    // 반응 속도
  deadzone: 0.04,     // 미세 떨림 무시
  calibrationMs: 320, // 기준점을 잡는 시간
}
```

- 벤드 범위를 넓히려면 `semitones`를 3~4로, 더 민감하게 하려면 `range`를 0.2 정도로 낮춥니다.
- `deadzone`을 키우면 손을 멈췄을 때 음이 더 단단하게 유지됩니다.

```js
// hands[i] 형태
{
  keypoints: [{ x, y, name: "index_finger_tip", ... }, ...], // 21개
  keypoints3D: [...],
  handedness: "Left" | "Right",
  confidence: 0.98,
}
```

키포인트 배열 인덱스는 항상 아래 순서입니다.

| 구간 | 인덱스 | 이름 |
| --- | --- | --- |
| 손목 | 0 | `wrist` |
| 엄지 | 1–4 | `thumb_cmc` → `thumb_tip` |
| 검지 | 5–8 | `index_finger_mcp` → `index_finger_tip` |
| 중지 | 9–12 | `middle_finger_mcp` → `middle_finger_tip` |
| 약지 | 13–16 | `ring_finger_mcp` → `ring_finger_tip` |
| 새끼 | 17–20 | `pinky_finger_mcp` → `pinky_finger_tip` |

## 좌표를 다루는 방법

- 키포인트 좌표는 **비디오 요소의 픽셀 좌표**입니다 (`video.size()`와 동일한 해상도).
- 화면은 거울처럼 보여주므로 캔버스에는 좌우 반전해서 그리고,
  점도 `x → width - x`로 변환합니다 (`keypoints.js`의 `toCanvasPoint`).
- 손 크기/카메라 거리에 영향을 받지 않게 하려면 **손바닥 길이로 나눈 비율**을 쓰세요.
  `palmLength()`가 그 기준값(손목 → 중지 뿌리)입니다.

```js
const scale = distance(wrist, indexTip) / palmLength(hand.keypoints);
```

## 제스처 로직

`gestures.js`는 학습 모델이 아니라 **기하학적 휴리스틱**입니다.

- 손가락이 펴졌다 = ① 관절 각도가 `150°` 이상이고 ② 손끝이 손목에서
  손바닥 길이 대비 일정 비율 이상 떨어져 있음
- 5개 손가락의 펴짐/접힘 패턴(`11111`, `01100`, …)을 제스처 표에 매핑

임계값은 `THRESHOLDS`, 제스처 표는 `GESTURES`에서 바로 튜닝할 수 있습니다.
더 정확한 분류가 필요하면 이 부분을 KNN(`ml5.neuralNetwork`)이나
`featureExtractor` + 분류기로 교체하면 됩니다.

## 커스터마이징

- 감지 손 개수/모델 크기: `config.js` → `handPose.maxHands`, `modelType`
- 그리기 색/굵기: `config.js` → `theme`
- 스무딩 정도: `config.js` → `smoothing` (0 = 끔)
- 코드 매핑/구성음: `chords.js` → `FINGER_MAP`, `CHORDS`
- 원근 벤드 범위/민감도: `config.js` → `expression` (`semitones`, `range`)
- 소리 크기/음색: `audio.js` → `volume`, 오실레이터 타입, 필터/딜레이 값
- 레이어 토글: 실행 중 `S` 스켈레톤, `K` 점, `L` 이름, `B` 박스, `G` 제스처
- 원근 기준점 다시 잡기: `R`
- 사운드 토글: `M` 또는 `🔊 사운드 켜기` 버튼

## 수화 "사랑해" MVP

`사랑해.html` / `love.html`은 손가락 패턴으로 **I → L → Y**를 순서대로 인식해
"사랑해(I Love You)"를 만드는 별도 MVP입니다.

| 순서 | 수화 | 손가락 패턴 | 코드 |
| --- | --- | --- | --- |
| 1 | **I** (나) | `00001` 새끼만 | **A** |
| 2 | **L** (사랑) | `11000` 엄지 + 검지 | **Aaug** |
| 3 | **Y** (너) | `10001` 엄지 + 새끼 | **Dmaj7** |
| 완성 | 🤟 (I Love You) | `10011` | **Dm** |

- wave to earth — **Love.** 인트로/벌스의 **A → Aaug → Dmaj7 → Dm** 진행을 사용합니다.
- 같은 수화를 **420ms** 유지하면 다음 단계로 넘어갑니다.
- 엉뚱한 수화를 보여주면 "지금은 L 차례"처럼 안내하고, 진행은 유지됩니다.
- 세 단계를 마치면 화면에 **사랑해**가 크게 뜨고 마지막 Dm 코드가 울립니다.
- 웹캠이 없거나 `file://`로 열면 **자동 데모**가 I → L → Y → 완성까지 재생됩니다.
- 단계 카드(1·2·3)를 클릭하거나 `1` `2` `3` 키로 미리 볼 수 있습니다.

### 실행

```bash
# 1) 데모 (더블클릭)
사랑해.html

# 2) 웹캠으로 하기 (더블클릭)
사랑해_실행.command
```

- `사랑해.html`은 CSS·JS·손 모양 SVG가 모두 들어간 단일 파일입니다.
- `love.html` + `js/`, `css/`, `assets/`를 수정한 뒤 `ruby build-love.rb`로 다시 만듭니다.
- 웹캠 모드에서는 `I` → `L` → `Y` 순서를 지켜야 합니다.
- 사운드는 `🔊 사운드 켜기` 또는 `M` 키로 켭니다.

### 수화 이미지 / 손가락 판정

`assets/sign-i.svg`, `sign-l.svg`, `sign-y.svg`는 각 수화의 손 모양 도식입니다.
판정은 `js/signs.js`의 패턴 표를 사용하고, 실제 손가락 펴짐은 기존
`js/gestures.js`가 계산합니다.

```js
// js/signs.js
const STEPS = [
  { letter: "I", pattern: "00001", chord: "A" },
  { letter: "L", pattern: "11000", chord: "Aaug" },
  { letter: "Y", pattern: "10001", chord: "Dmaj7" },
];
```

> 손가락 판정이 너무 엄격하거나 헐거우면 `js/gestures.js`의
> `THRESHOLDS.straightAngle`, `THRESHOLDS.reach`를 조정하세요.

## 다음 단계 아이디어

- 두 손으로 코드 + 멜로디 동시에 연주하기
- 손가락 끝 좌표로 그림판/파티클 만들기
- 두 손의 거리로 핀치 줌, 제스처로 슬라이드 넘기기
- 정규화된 키포인트 벡터를 `ml5.neuralNetwork`에 학습시켜 나만의 제스처 인식
- `keypoints3D`를 사용해 손의 깊이(Z) 기반 인터랙션 만들기
