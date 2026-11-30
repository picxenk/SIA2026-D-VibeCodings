# PicoPaint
MacPaint를 오마주한 간단한 교육용 드로잉 웹앱

접속 : https://metakits.cc/PicoPaint/


![PicoPaint Screenshot](./PicoPaint.png)

## 휴식 알림 · 도망 모드 (커스터마이징)

작업자의 눈 건강을 위해 추가한 인터랙션입니다. 기존 그림판 기능과 디자인은 그대로 두고,
일정 시간이 지나면 도구 아이콘이 마우스 커서를 피해 도망다닙니다.

1. 캔버스에서 그림을 그리기 시작하면 작업 시간이 누적됩니다.
2. 제한 시간(기본 20분, 테스트 모드는 10초)이 지나면 메뉴 바 오른쪽에 **TAKE A BREAK** 버튼이 나타납니다.
3. 버튼을 누르면 도망 모드가 켜지고, 툴 팔레트의 12개 아이콘이 각각 독립적으로 움직이며 커서를 피합니다.
4. 마우스와 키보드를 20초 동안 멈추면(휴식) 아이콘이 원래 자리로 돌아오고 타이머가 초기화됩니다.
5. 도망 모드 중 **END BREAK**를 누르면 휴식을 건너뛰려는 것으로 보고 관리자를 부릅니다.

모든 수치는 `js/escape/config.js` 한 곳에서 바꿀 수 있습니다.

| 변수 | 의미 |
|---|---|
| `TEST_MODE` | `true`면 10초 테스트 모드, `false`면 20분 실제 모드 |
| `WORK_DURATION` / `TEST_WORK_DURATION` | 작업 제한 시간 |
| `REST_DURATION` | 휴식 인정 시간 (입력이 없어야 함) |
| `DETECTION_RADIUS` | 마우스를 감지하는 반경 |
| `ESCAPE_SPEED` / `MAX_SPEED` | 회피 속도와 최고 속도 |
| `ACCELERATION` / `FRICTION` | 가속도와 감속 |
| `COLLISION_RADIUS` | 아이콘끼리 밀어내는 거리 |
| `ESCAPE_MODE` | 도망 모드가 켜져 있는지 (실행 중 값이 갱신됨) |
| `MANAGER_ENABLED` | 관리자 등장 기능 사용 여부 |
| `MANAGER_ON_END_BREAK` | END BREAK를 눌러 휴식을 건너뛰면 관리자를 부를지 |
| `MANAGER_GRACE` / `TEST_MANAGER_GRACE` | REST 시간 이후 관리자가 등장하기까지의 추가 유예 |
| `MANAGER_HOLD` | 관리자가 커서를 붙잡고 강제로 쉬게 하는 시간 |
| `MANAGER_DOOR_OPEN` / `MANAGER_WALK` / `MANAGER_LEASH` / `MANAGER_RETURN` | 문 열기·걸어오기·목줄·복귀 모션 시간(ms) |

> 실제 사용 형태로 확인하려면 `js/escape/config.js`의 `TEST_MODE`를 `false`로 바꾸세요.

### 관리자 모드 (휴식을 거부하면)

REST 20초를 채우지 않거나 END BREAK로 건너뛰려 하면, 캔버스 왼쪽 벽의 문이 열리고
1-bit 관리자가 걸어 들어옵니다. 관리자는 목줄로 마우스 커서를 붙잡아 **10초 동안 그림 그리기와 클릭을 막습니다.**
이때 시스템 커서는 숨기고 고정된 픽셀 커서를 대신 보여 줍니다. (웹 페이지는 운영체제 커서 자체를
잠글 수 없으므로, 앱 안에서 커서를 고정하고 입력을 삼키는 방식으로 구현했습니다.)

- **END BREAK**를 누르면 관리자가 즉시 등장합니다.
- 도망 모드 시작 후 `REST_DURATION + MANAGER_GRACE`(테스트 모드 24초, 실제 30초) 동안
  쉬지 못해도 등장합니다.
- 관리자가 놓아주면 아이콘이 원래 자리로 돌아오고 작업 타이머가 초기화됩니다.
- 문·관리자·목줄은 별도 오버레이 캔버스에만 그리므로 **그림 데이터는 손상되지 않습니다.**

## 포토부스 · 카메라

메뉴 **Photo → Photo Booth…** 를 열면 카메라 미리보기가 1-bit 디더링되어 나타납니다.
MacPaint의 흑백 픽셀 감성을 유지하기 위해 4×4 Bayer 디더링을 사용합니다.

1. **TAKE PHOTO**(또는 `Space`) → 3·2·1 카운트다운 → 셔터 플래시.
2. 마음에 들면 **INSERT**(또는 `Space`)로 캔버스 중앙에 인화지를 삽입합니다.
3. 흰 여백, 검정 테두리, `PICO` 캡션이 함께 찍히며 **Undo(⌘Z)** 로 되돌릴 수 있습니다.
4. **RETAKE**로 다시 찍고, **CLOSE**(또는 `Esc`)로 닫습니다. 창을 닫으면 카메라 스트림은 즉시 종료됩니다.

카메라는 `localhost` 또는 HTTPS에서만 열립니다. 사진 크기·대비·거울 모드·캡션은
`js/photo/config.js`에서 바꿉니다.

전체 설계와 테스트 체크리스트는 [PROJECT_CUSTOM.md](./PROJECT_CUSTOM.md)에 정리되어 있습니다.
