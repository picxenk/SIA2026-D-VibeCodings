# ml5.js HandPose 가위바위보 · 묵찌빠

웹캠에 비친 **두 사람의 손**을 ml5.js `handPose`로 추적해 즐기는 웹 게임입니다.
**가위바위보**와 **묵찌빠** 두 가지 버전이 있고, 손 위에 얼굴 이모티콘이
떠오릅니다. 빌드 도구 없이 브라우저에서 바로 실행됩니다.

- 가위바위보 → [`index.html`](index.html)
- 묵찌빠 → [`mukjjippa.html`](mukjjippa.html)

두 페이지는 같은 카메라·손 인식 엔진(`app.js`)과 판정 규칙(`game.js`)을
공유하고, `body[data-game]` 값으로 게임 규칙만 바꿔 끼웁니다.

## 실행 방법

카메라는 `file://`에서 동작하지 않습니다. **로컬 서버**로 열어주세요.

```bash
cd "창컴 2 D반 11주차 8조 안성균,김건호"
python3 -m http.server 8000
```

브라우저에서 <http://localhost:8000> 접속 → **카메라 시작** → 권한 허용.

> Python이 없다면 Ruby 내장 서버를 사용할 수 있습니다.
>
> ```bash
> LANG=en_US.UTF-8 ruby -run -e httpd . -p 8000
> ```

> 모델(MediaPipe Hands)을 CDN에서 내려받기 때문에 인터넷 연결이 필요합니다.

## 공통 진행 방식

1. **대결 시작** 버튼을 누릅니다. (손이 아직 안 보여도 됩니다)
2. **3 → 2 → 1** 카운트다운이 끝나고 **0**이 되는 순간, 두 사람이 각자
   한 손을 냅니다.
   - 화면 왼쪽 손 = PLAYER 1, 오른쪽 손 = PLAYER 2
3. 0이 된 뒤 약 0.9초 동안 손 모양을 읽어 결과를 판정합니다.

> 카운트다운 중에 미리 낸 손 모양은 결과에 반영되지 않습니다.
> 반드시 **0이 된 뒤** 손을 보여주세요.

### 카운트다운 속도 (3단계)

툴바의 **속도** 버튼으로 바꿀 수 있고, 선택한 속도는 브라우저에 저장됩니다.

| 단계 | 숫자 하나당 | 전체 (3 → 2 → 1) |
|---|---|---|
| 빠르게 | 0.45초 | 약 1.35초 |
| 중간 (기본) | 1초 | 약 3초 |
| 느리게 | 1.5초 | 약 4.5초 |

### 긴장감 배경 음악

외부 음원 파일 없이 **Web Audio API로 실시간 합성**한 음악이 흐릅니다.

- **카메라 시작 후**: 낮게 깔리는 드론 + 느린 심장 박동 + 바람 소리
- **카운트다운**: 박동이 빨라지고 상승하는 라이저가 긴장을 끌어올립니다.
- **3 · 2 · 1**: 숫자마다 점점 높아지는 비프음
- **0이 되는 순간**: 저역 붐 + 노이즈 임팩트
- **결과**: 승리(밝은 아르페지오) / 무승부(낮게 멈추는 두 음) / 실패(불협화음)

툴바의 **🔊 음악 켜짐 / 🔇 음악 꺼짐** 버튼으로 끄고 켤 수 있으며,
선택은 `localStorage`에 저장됩니다. 브라우저 정책상 첫 사용자 클릭
(카메라 시작) 이후에 소리가 시작됩니다.

## 가위바위보 모드

1. 0이 되는 순간 두 손으로 가위/바위/보를 냅니다.
2. 이긴 쪽에 점수가 올라가고 손 위 얼굴이 바뀝니다.
   - 이긴 손: 😄 / 진 손: 😭 / 무승부: 🤝 / 인식 실패: 😵
3. **다음 라운드**를 눌러 계속 대결합니다. (점수 누적)

## 묵찌빠 모드

1. 먼저 **가위바위보**로 공격자를 정합니다. (무승부면 다시)
2. 공격자가 정해지면 **묵찌빠**를 진행합니다.
   - 두 손이 **같은 모양** → 공격자 **최종 승리** (게임 종료)
   - 두 손이 **다른 모양** → 가위바위보 상성으로 이긴 쪽이 **공격권 획득**
     (공격자가 이기면 공격 유지, 지면 상대에게 공격권이 넘어감)
3. 공격자 카드에는 **🎯 공격** 표시가 붙고, 손 위 얼굴은 😎로 표시됩니다.
4. 최종 승리 후 **새 게임**을 누르면 점수는 유지한 채 공격자 결정부터 다시 시작합니다.
   - 공격자 결정 🎯 / 공격권 획득 😄 / 최종 승리 😄 / 패배 😭 / 무승부 🤝 / 실패 😵

## 손 모양 판정

| 손 모양 | 판정 기준 |
|---|---|
| ✊ 바위 | 펴진 손가락 0~1개 |
| ✌️ 가위 | 검지 + 중지만 펴짐 |
| ✋ 보 | 펴진 손가락 3개 이상 |
| ❓ 인식 중 | 위 조건에 해당하지 않음 |

엄지는 카메라 각도에 따른 오차가 커서 판정에서 제외했습니다.

## 파일 구조

```
├── index.html      가위바위보 화면
├── mukjjippa.html  묵찌빠 화면
├── styles.css      레이아웃, 카운트다운, 속도 선택, 결과 배너
├── app.js          카메라, ml5.handPose, 렌더링, 게임 진행 (모드 공용)
├── audio.js        긴장감 배경 음악 · 카운트다운 · 결과 효과음 (Web Audio)
├── game.js         손 모양 분류 · 가위바위보 / 묵찌빠 판정
└── README.md
```

## 동작 흐름

```js
// 1. WebGL 백엔드 고정 + 모델 로드
ml5.setBackend("webgl");
const pose = await ml5.handPose({ maxHands: 2, modelType: "lite" });

// 2. 웹캠 프레임을 복사한 캔버스로 연속 감지
pose.detectStart(detectCanvas, (hands) => {
  // hand.keypoints   → 21개의 { x, y, name }
  // hand.keypoints3D → 21개의 { x, y, z }
  // hand.handedness  → "Left" | "Right"
  // hand.confidence  → 0 ~ 1
});

// 3. 손 모양 분류와 승패 판정 (game.js)
const gesture = RPS.classify(hand.keypoints);    // "rock" | "scissors" | "paper"
const outcome = RPS.compare("rock", "scissors");  // { kind: "win", winner: 0 }

// 4. 묵찌빠 판정 (공격자 기준)
const muk = RPS.judgeMuk(["rock", "rock"], 0);
// → { kind: "match", winner: 0 }  (같은 모양 = 공격자 승리)
const pass = RPS.judgeMuk(["rock", "paper"], 0);
// → { kind: "pass", winner: 1 }   (다른 모양 = 이긴 쪽이 공격권)
```

- **손 모양 분류**: 각 손가락의 PIP 관절 각도와 손목에서의 거리로 펴짐을 판단합니다.
- **플레이어 구분**: 손목의 화면 x좌표를 기준으로 왼쪽부터 PLAYER 1·2를 정합니다.
- **판정 시점**: 카운트다운이 0이 된 직후 약 0.9초 동안의 손 모양을 사용합니다.
  현재 프레임을 우선하고, 인식 실패 시 최근 표본의 다수결로 보완합니다.
- **이모티콘**: 캔버스에 말풍선을 그리고 그 안에 이모지를 그립니다.
  결과 순간에는 팝 애니메이션이 적용됩니다.
- **카운트다운 속도**: `SPEEDS`의 단계별 시간을 사용하고, 선택값은
  `localStorage`에 저장됩니다.

> **왜 캔버스를 모델 입력으로 쓰나요?**
> ml5 v1.4+는 WebGPU를 우선 사용하는데, 일부 브라우저/GPU 조합에서
> `<video>`를 직접 넣으면 좌표가 `NaN`이 되거나 감지가 멈춥니다.
> WebGL 백엔드 + 캔버스 입력으로 바꾸면 안정적으로 동작합니다.

## 키포인트 21개

| # | 이름 | # | 이름 | # | 이름 |
|---|------|---|------|---|------|
| 0 | wrist | 7 | index_finger_dip | 14 | ring_finger_pip |
| 1 | thumb_cmc | 8 | index_finger_tip | 15 | ring_finger_dip |
| 2 | thumb_mcp | 9 | middle_finger_mcp | 16 | ring_finger_tip |
| 3 | thumb_ip | 10 | middle_finger_pip | 17 | pinky_mcp |
| 4 | thumb_tip | 11 | middle_finger_dip | 18 | pinky_pip |
| 5 | index_finger_mcp | 12 | middle_finger_tip | 19 | pinky_dip |
| 6 | index_finger_pip | 13 | ring_finger_mcp | 20 | pinky_tip |

## 커스터마이징 포인트

- **카운트다운 속도**: `app.js`의 `SPEEDS` (fast 450ms / normal 1000ms / slow 1500ms)
- **판정 유예 시간**: `app.js`의 `CAPTURE_MS` (기본 900ms)
- **모델 속도/정확도**: `modelType: "lite"` (빠름) ↔ `"full"` (정확)
- **손 모양 판정 민감도**: `game.js`의 `isExtended()` 각도(150°), 거리(1.08배) 조정
- **표시 옵션**: `골격선 / 키포인트 / 이름 표시` 토글
- **색상**: `app.js`의 `HAND_COLORS`, `styles.css`의 CSS 변수
- **이모티콘**: `app.js`의 `emojiForPlayer()`에서 교체
- **음악 볼륨**: `audio.js`의 `MASTER_VOLUME` (기본 0.85)
- **드론 음높이**: `audio.js` `startAmbient()`의 주파수 배열 (55 / 82.41 / 110Hz)
- **박동 속도**: `audio.js`의 `pulseInterval` (대기 1.05초 · 카운트다운 0.4초)

## 인식이 잘 안 될 때

1. **밝은 곳**에서 손바닥이 카메라를 향하도록 30~60cm 거리를 유지하세요.
2. 손가락이 서로 겹치지 않게 또렷하게 보여주세요.
3. 두 손이 화면 안에 충분히 크게 들어오도록 하고, 복잡한 배경은 피하세요.
4. 다른 앱(Zoom, 카메라 등)이 웹캠을 사용 중이면 종료하세요.
5. `정지` → `카메라 시작`으로 다시 연결해 보세요.
6. 개발자 도구 콘솔에서 `ml5.tf.getBackend()`가 `"webgl"`인지 확인하세요.

## 참고

- [ml5.js HandPose 문서](https://docs.ml5js.org/#/reference/handpose)
- Chrome / Edge / Safari 최신 버전 권장, `localhost` 또는 HTTPS에서만 카메라 허용
