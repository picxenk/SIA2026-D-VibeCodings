// 휴식 알림과 도망 모드의 모든 조정 값.
// 이 파일의 숫자만 바꾸면 인터랙션의 강도·속도·타이밍이 달라진다.

export const CONFIG = {
  // true  : 테스트 모드 — 그림을 시작하고 10초 뒤에 휴식 버튼이 나타난다.
  // false : 실제 사용 모드 — 20분 뒤에 나타난다.
  TEST_MODE: true,

  // ---------- 시간 ----------
  WORK_DURATION: 20 * 60 * 1000, // 작업 제한 시간 20분
  REST_DURATION: 20 * 1000, // 휴식 권장 시간 20초
  TEST_WORK_DURATION: 10 * 1000, // 테스트용 작업 제한 시간 10초

  // ---------- 도망 모드 ----------
  ESCAPE_MODE: false, // 도망 모드가 켜져 있는가 (실행 중 값이 갱신된다)
  DETECTION_RADIUS: 74, // 마우스를 감지하는 반경 (아이콘 중심 기준, 앱 좌표)
  ESCAPE_SPEED: 330, // 기본 회피 속도 (px/초)
  MAX_SPEED: 520, // 최대 이동 속도 (px/초)
  ACCELERATION: 2600, // 초당 속도 변화량 (px/초²)
  FRICTION: 0.97, // 프레임당 감속 계수 (1에 가까울수록 미끄러진다)
  COLLISION_RADIUS: 31, // 아이콘끼리 밀어내는 거리 (px)

  // ---------- 움직임의 개성 ----------
  SPEED_VARIATION: 0.35, // 아이콘마다 속도를 ±35% 다르게
  STRENGTH_VARIATION: 0.4, // 아이콘마다 회피 강도를 ±40% 다르게
  WANDER: 0.6, // 불규칙하게 옆으로 흔들리는 정도
  EDGE_MARGIN: 40, // 가장자리에서 밀려나는 거리 (px)
  RETURN_STAGGER: 0.045, // 복귀 애니메이션 시작 간격 (초)

  // ---------- 관리자 (휴식을 거부할 때) ----------
  // 도망 모드에서 REST 시간을 채우지 않으면 캔버스 왼쪽의 문이 열리고
  // 관리자가 들어와 마우스 커서를 붙잡는다. 관리자가 붙잡고 있는 동안에는
  // 그림 그리기와 클릭이 모두 막힌다.
  MANAGER_ENABLED: true,
  MANAGER_ON_END_BREAK: true, // END BREAK를 눌러 휴식을 건너뛰려 하면 관리자 등장
  MANAGER_GRACE: 10 * 1000, // REST 시간이 지나도 이만큼 더 버티면 관리자 등장
  TEST_MANAGER_GRACE: 4 * 1000, // 테스트 모드에서의 추가 유예
  MANAGER_HOLD: 10 * 1000, // 관리자가 커서를 붙잡고 강제로 쉬게 하는 시간
  MANAGER_DOOR_OPEN: 420, // 문이 열리는 시간 (ms)
  MANAGER_WALK: 900, // 관리자가 캔버스로 걸어 들어오는 시간 (ms)
  MANAGER_LEASH: 320, // 커서까지 목줄이 뻗는 시간 (ms)
  MANAGER_RETURN: 900, // 목줄을 거두고 돌아가는 시간 (ms)
};

// 현재 모드에 맞는 작업 제한 시간.
export function workDuration() {
  return CONFIG.TEST_MODE ? CONFIG.TEST_WORK_DURATION : CONFIG.WORK_DURATION;
}

// REST를 채우지 않았을 때 관리자가 등장하기까지의 추가 유예 시간.
export function managerGrace() {
  return CONFIG.TEST_MODE ? CONFIG.TEST_MANAGER_GRACE : CONFIG.MANAGER_GRACE;
}
