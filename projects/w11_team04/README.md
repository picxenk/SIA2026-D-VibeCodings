# HandPose Shooter ✋🔥

ml5.js 의 `handPose` 모델과 p5.js 로 만든 **손 제스처 슈팅 게임**입니다.
웹캠 앞에서 손을 움직이면 전투기가 따라오고, 검지 마법으로 적을 부수고, 핀치로 화면 전체 폭탄을 터뜨립니다.

- 참고 문서: <https://docs.ml5js.org/#/reference/handpose>
- 사용 라이브러리: p5.js 1.11.x, ml5.js 1.4.x (CDN)
- 별도 설치 없이 HTML 파일만으로 동작합니다.
- 카메라가 없어도 **키보드(←↑↓→ / WASD)** 로 플레이할 수 있습니다.

---

## 1. 실행 방법

### 🖱 가장 간단한 방법 — `HandPose-Shooter.html` 더블클릭

`HandPose-Shooter.html` 파일 하나에 CSS/JS 가 모두 들어 있습니다. **더블클릭하면 바로 게임이 열립니다.**

> ⚠️ 브라우저 보안 정책상 `file://` 로 연 페이지에서는 **웹캠을 쓸 수 없습니다.**
> 그래서 단일 파일 버전은 **마우스 / 키보드로 조종**하도록 만들어 두었습니다.
> 파일을 열면 안내 카드의 **`🎮 마우스로 게임하기`** 버튼을 누르거나, 캔버스를 클릭하면 시작합니다.
> p5.js / ml5.js 는 CDN 에서 받아오므로 **인터넷 연결은 필요**합니다.

원본 파일을 수정한 뒤 단일 파일을 다시 만들려면:

```bash
python3 build_single.py      # → HandPose-Shooter.html (약 115 KB)
```

### 🎥 웹캠(손 인식)으로 플레이 — 로컬 서버

웹캠은 보안 정책상 `file://` 로 열면 동작하지 않습니다. **로컬 서버**로 실행하세요.

```bash
# 프로젝트 폴더에서
python3 -m http.server 8000
```

그다음 브라우저에서 <http://localhost:8000> 접속 → 카메라 권한 허용.

> `npx serve` 등 다른 정적 서버도 사용 가능합니다.
> 카메라가 없는 환경이라면 하단의 **`데모 이미지`** 버튼으로 모델 동작을 바로 확인할 수 있습니다.

### 조종 방법 (우선순위)

| 순서 | 입력 | 동작 |
| --- | --- | --- |
| 1 | ✋ 손 (웹캠) | 손바닥 중심으로 전투기 이동 |
| 2 | ⌨ 방향키 / WASD | 손이 없을 때 이동 (마우스보다 우선) |
| 3 | 🖱 마우스 / 트랙패드 | 마지막 커서 위치를 계속 따라감 |
| — | 🤏 핀치 · `Space` · 클릭 | 폭탄 |

---

## 2. 파일 구조

```
.
├── HandPose-Shooter.html  # 더블클릭 실행용 단일 파일 (빌드 결과물)
├── build_single.py        # index.html + css/js → 단일 HTML 빌드 스크립트
├── index.html          # 화면 마크업 (캔버스, 분석 패널, 단축키 안내)
├── css/
│   └── style.css       # 다크 테마 + 반응형 레이아웃
├── js/
│   ├── config.js       # 모델 옵션 · 색상 · 제스처 · 마법 · 게임 설정
│   ├── gestures.js     # 랜드마크 → 손가락/핀치/제스처 계산 (순수 로직)
│   ├── magic.js        # 제스처로 불꽃/얼음 발사하는 이펙트 모듈
│   ├── game.js         # 손으로 하는 슈팅 게임 (웨이브 · 보스 · 점수)
│   ├── hud.js          # HTML 분석 패널 갱신
│   └── sketch.js       # p5.js 설정 · 웹캠 · ml5 감지 · 캔버스 그리기
└── README.md
```

### 역할 분리

| 파일 | 역할 | 수정 예시 |
| --- | --- | --- |
| `config.js` | 모든 설정값 | 손 개수, 모델 정확도, 색상, 핀치 민감도, 마법/게임 밸런스 |
| `gestures.js` | 숫자 계산만 담당 | 새로운 제스처 규칙 추가 |
| `magic.js` | 마법 이펙트 + 발사 로직 | 속도, 파티클 양, 충전 시간 |
| `game.js` | 슈팅 게임 규칙/연출 | 적 종류, 웨이브 구성, 점수, 보스 |
| `hud.js` | HTML UI 갱신 | 패널에 값 추가 |
| `sketch.js` | p5 그리기 / ml5 연결 | 시각 효과, 인터랙션 |

---

## 3. 핵심 코드 흐름

```js
// sketch.js
handPose = ml5.handPose({ maxHands: 2, flipped: true, modelType: "lite" });
await handPose.ready;                        // ⚠️ 모델 로딩 완료는 ready 로 기다립니다
connections = handPose.getConnections();     // 뼈대 연결 정보 (21개 점의 쌍)

// 실시간 감지: 현재 웹캠 프레임을 캔버스로 캡처한 뒤 detect() 를 반복 호출
hands = await handPose.detect(captureCanvas);
```

> `handPose.detectStart(video, callback)` 한 줄로도 실시간 감지가 가능합니다.
> 다만 브라우저/가상 카메라 환경에서 `<video>` 프레임이 비어 감지되지 않는 경우가 있어,
> 이 프로젝트는 **화면 프레임을 캔버스에 복사 → `detect(canvas)`** 방식을 사용합니다.

- `flipped: true` : 거울처럼 좌우 반전된 웹캠에 맞춰 좌표를 뒤집습니다.
- `hand.keypoints[8]` 또는 `hand.index_finger_tip` 으로 같은 손끝에 접근할 수 있습니다.
- 랜드마크 21개 구성: 손목(0) + 손가락 5개 × 4관절.
- 새끼손가락 이름은 버전에 따라 `pinky_mcp` 또는 `pinky_finger_mcp` 이므로
  `gestures.js` 의 `HandAnalyzer.point()` 처럼 후보 이름을 모두 확인하는 것이 안전합니다.

### 제스처 판정 방식

1. **손가락 폄 여부** — `mcp → pip → tip` 세 관절의 각도가 150° 이상이면 편 상태.
   (엄지는 각도 + 검지 밑동과의 거리를 함께 확인)
2. **핀치 거리** — `엄지 끝 ↔ 검지 끝` 거리를 손 크기(손목↔중지 밑동)로 나눠 정규화.
   `0.35` 보다 작으면 핀치.
3. **제스처 이름** — 펴진 손가락 조합으로 주먹 / 보자기 / 브이 / 가리키기 / 엄지 척 등을 분류.

---

## 4. 손으로 하는 슈팅 게임 🚀

`게임 시작` 버튼 또는 `Enter` 키로 시작합니다. 손바닥 중심이 전투기 위치가 됩니다.

| 조작 | 동작 |
| --- | --- |
| 손 움직이기 | 전투기 이동 (부드럽게 따라옴) |
| (자동) | 위쪽으로 마법 연사 |
| 🤏 핀치 또는 `Space` | 화면 전체 **폭탄** (적 탄환 제거 + 전체 피해) |
| 🖱 마우스 이동 | 커서 위치로 전투기 이동 (파일 더블클릭 실행 시) |
| ←↑↓→ / WASD | 손/마우스 없이 키보드로 이동 |
| `P` | 일시정지 / 재개 |
| `Enter` | 게임 시작 / 다시 시작 |
| `G` | 게임을 대기 상태로 초기화 |

### 게임 규칙

- 적 편대(지그재그) → 저격형 거너 → 돌진형 다이버 순서로 웨이브가 구성됩니다.
- **5웨이브마다 보스**가 등장하고, 보스를 잡으면 폭탄을 2개 더 줍니다.
- 3웨이브마다 폭탄을 1개 보급합니다(최대 6개).
- 실드 3칸. 피격 시 1.6초 무적 + 깜빡임, 실드가 모두 사라지면 게임 오버.
- 점수는 적 종류에 따라 다르고, **최고 점수는 `localStorage`** 에 저장됩니다.
- 웹캠/데모 영상 위에 어두운 우주 배경 + 별 + 네온 전투기가 겹쳐 보입니다.

### 게임 설정 (`config.js`)

```js
game: {
  player: {
    hp: 3,               // 실드 수
    radius: 13,          // 피격 판정
    fireInterval: 0.13,  // 자동 연사 간격
    bulletSpeed: 580,
    follow: 12,          // 손을 따라가는 정도 (클수록 즉각적)
    minYRatio: 0.2,
    maxYRatio: 0.92,
  },
  bombs: { start: 3, max: 6, damage: 12, cooldown: 0.9 },
  wave: { gap: 2.4, bossEvery: 5 },
  enemyBulletSpeed: 195,
  bestKey: "handpose-shooter-best",
},
```

### 게임 코드 흐름

```js
// sketch.js — draw() 안에서 매 프레임
Game.drawBackdrop();                                  // 어두운 우주 배경 + 별
renderHands(transform);
Game.update(deltaTime / 1000, latestHands, latestAnalyses);
Game.draw();                                          // 적 · 탄 · 전투기 · HUD
Magic.update(deltaTime / 1000, [], []);               // 폭발 파티클만 갱신
Magic.draw();
```

게임 중에는 손가락 자유 연사(마법 모드) 입력을 잠시 막아, 같은 손 제스처가
전투기 조종과 충돌하지 않도록 했습니다. 게임을 끄면(`G`) 다시 자유 연사가 됩니다.

`Game` 모듈 공개 API: `init()` · `start()` · `reset()` · `togglePause()` · `useBomb()` ·
`update(dt, hands, analyses)` · `draw()` · `drawBackdrop()` · `isActive()` · `isPlaying()`.

폭발 이펙트는 `Magic.burst(x, y, 개수, 속도, "fire"|"ice")` 를 호출해 재사용합니다.

---

## 5. 손에서 마법 쏘기 🔥❄️

오른쪽 패널의 **손에서 마법 쏘기**에서 모드를 고르면 제스처로 마법을 발사할 수 있습니다.

| 제스처 | 동작 |
| --- | --- |
| ☝️ 검지로 가리키기 (또는 🔫 엄지+검지) | 손끝에서 **연사** (0.07초 간격) |
| 🤏 핀치로 모았다가 **놓기** | 충전 세기에 비례한 **강력한 발사체** + 폭발 파티클 |
| ✋ 손을 치우기 | 충전은 자동으로 취소 (발사되지 않음) |

- 모드는 **🔥 불꽃 / ❄️ 얼음 / ✋ 끄기** 중 선택 (`1` / `2` / `0` 키).
- 발사 방향은 `index_finger_mcp → index_finger_tip` 벡터, 즉 **검지가 가리키는 방향**입니다.
- 핀치를 유지하면 손끝에 오브가 커지고 패널 힌트에 충전 % 가 표시됩니다.
  `CONFIG.magic.minCharge`(기본 0.18) 이상 모아야 발사됩니다.
- 모드는 바뀌어도 화면에 떠 있는 발사체는 각자의 색을 유지합니다.

### 마법 설정 (`config.js`)

```js
magic: {
  speed: 900,          // 일반 발사체 속도 (px/s)
  chargedSpeed: 1350,  // 충전 발사체 속도
  cooldown: 0.07,      // 연사 간격 (초)
  chargeTime: 0.9,     // 충전이 100% 가 되는 시간
  minCharge: 0.18,     // 이 정도 모아야 발사
  maxProjectiles: 48,  // 동시에 존재하는 발사체 수
  maxParticles: 320,   // 동시에 존재하는 파티클 수
  trailLength: 12,     // 궤적 점 개수
},
```

### 마법 코드 흐름

```js
// sketch.js — draw() 안에서 매 프레임 갱신
renderHands(transform);                              // latestHands / latestAnalyses 준비
Magic.update(deltaTime / 1000, latestHands, latestAnalyses);
Magic.draw();                                        // blendMode(ADD) 로 빛나는 이펙트
```

`Magic` 모듈은 `init()` · `setMode("fire"|"ice"|"off")` · `update(dt, hands, analyses)` ·
`draw()` · `reset()` 을 제공합니다. 손별 충전/쿨다운은 `handedness` 기준으로 관리합니다.

---

## 6. 단축키

| 키 | 기능 |
| --- | --- |
| `S` | 뼈대(연결선) 표시 on/off |
| `K` | 관절점 표시 on/off |
| `L` | 손가락 이름 라벨 on/off |
| `1` / `2` | 불꽃 / 얼음 마법 모드 |
| `0` | 마법 끄기 |
| `C` | 화면의 이펙트 모두 지우기 |
| `Enter` | 게임 시작 / 다시 시작 |
| `Space` | 게임 중 폭탄 |
| `P` | 게임 일시정지 / 재개 |
| `G` | 게임을 대기 상태로 초기화 |
| `←↑↓→` / `WASD` | 손이 안 보일 때 전투기 이동 |
| `F` | 전체 화면 |

---

## 7. 자주 겪는 문제

| 증상 | 해결 |
| --- | --- |
| 카메라가 안 켜짐 | `http://localhost` 로 접속했는지 확인, 브라우저 카메라 권한 허용 |
| 단일 HTML 더블클릭 시 웹캠이 안 됨 | 정상입니다(`file://` 보안 제한). 마우스/키보드로 플레이하거나 `python3 -m http.server 8000` 후 `http://localhost:8000` 접속 |
| "카메라 권한이 차단되어 있어요" | 주소창의 자물쇠/카메라 아이콘 → 허용, 새로고침. OpenCode 미리보기 대신 Chrome/Safari에서 실행 |
| "카메라 장치를 찾을 수 없어요" | 웹캠 연결/덮개 셔터 확인, Zoom 등 카메라 사용 앱 종료 |
| 모델이 계속 로딩 중 | 인터넷 연결 확인 (CDN에서 ml5/tfjs 모델을 받아옵니다) |
| 인식이 느림 | `config.js` 에서 `modelType: "lite"`, `maxHands: 1` 로 변경 |
| 손이 반대로 그려짐 | `config.js` 의 `flipped` 값을 `false` 로 변경 (웹캠/브라우저 환경에 따라 다름) |
| 좌표가 어긋남 | `CONFIG.canvas` 크기와 `CONFIG.video` 크기를 같게 유지 |
| 뼈대가 전혀 안 보임 | 새끼손가락 keypoint 이름 확인 (`pinky_mcp` vs `pinky_finger_mcp`). `gestures.js` 가 두 이름을 모두 지원합니다 |
| 마법이 안 나감 | 검지 하나만 펴서 화면 쪽을 가리켜 보세요(다른 손가락이 펴지면 `가리키기` 로 인식되지 않음). 핀치 발사는 0.2초 이상 모아야 합니다 |
| 게임이 너무 어려움 | `config.js` 의 `game.player.hp` 를 늘리거나 `follow` 를 크게(즉각 반응), `bombs.start` 를 늘려 보세요 |
| 게임 중 손가락 마법이 안 나감 | 정상입니다. 게임 중에는 조종/폭탄 입력과 겹치지 않도록 자유 연사를 잠급니다. `G` 로 게임을 끄면 다시 됩니다 |

### 카메라 없이 확인하는 방법

하단 **`데모 이미지`** 버튼을 누르면 샘플 사진에서 손을 1회 분석해 뼈대를 그립니다.
이때도 결과가 나온다면 모델과 코드는 정상이고, 문제는 **카메라 권한/장치** 쪽입니다.
`카메라로 돌아가기` 를 누르면 실시간 모드로 복귀합니다.

카메라가 전혀 없어도 **`게임 시작` + 키보드(←↑↓→ / WASD, Space 폭탄)** 로 게임을 플레이할 수 있습니다.

---

## 8. 다음 단계 아이디어

- **파워업 아이템** (연사 강화, 3방향 탄, 실드 회복) — `Game` 에 아이템 배열 추가
- **양손 2인 플레이** — `hands[0]`/`hands[1]` 을 각각 전투기로
- **적 패턴 확장** — 웨이브별 편대 커브, 보스 부위 파괴
- 마법 발사/폭발에 **사운드** 연결 (p5.sound)
- 손끝 좌표로 **그림 그리기** (`index_finger_tip` 위치에 선 누적)
- `keypoints3D` 의 z 값을 이용한 **깊이 표현** (손이 가까워지면 폭탄 차지 등)
- 손동작 데이터를 모아 **teachable machine / neuralNetwork** 로 나만의 제스처 학습

---

## 라이선스 / 출처

- ml5.js: <https://ml5js.org> (ml5.js License)
- p5.js: <https://p5js.org> (LGPL-2.1)
- 손 인식 모델: MediaPipe Hands / TensorFlow.js hand-pose-detection
