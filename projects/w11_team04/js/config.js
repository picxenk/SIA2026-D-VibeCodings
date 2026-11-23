/**
 * config.js
 * ------------------------------------------------------------
 * 프로젝트 전체에서 쓰는 설정값을 한 곳에 모아 둡니다.
 * 수업/작업 중 모델 옵션이나 색을 바꾸고 싶다면 이 파일만 수정하세요.
 */

const CONFIG = {
  /** ml5.handPose() 에 넘기는 모델 옵션 */
  model: {
    maxHands: 2, // 동시에 인식할 손 개수 (1 ~)
    modelType: "lite", // "lite"(빠름) | "full"(정확)
    runtime: "tfjs", // "tfjs" | "mediapipe"
    flipped: true, // 거울처럼 좌우 반전된 웹캠에 맞춰 좌표를 뒤집음
  },

  /** 캔버스는 웹캠 해상도와 같게 맞춰야 좌표가 정확히 맞습니다. */
  canvas: { width: 640, height: 480 },

  /** 웹캠 요청 해상도 */
  video: { width: 640, height: 480 },

  /** 웹캠 요청 조건 (getUserMedia) */
  camera: {
    audio: false,
    video: {
      width: { ideal: 640 },
      height: { ideal: 480 },
      facingMode: "user",
    },
  },

  /** 카메라 없이 모델을 확인할 수 있는 데모 이미지 */
  demo: {
    imageUrl:
      "https://storage.googleapis.com/mediapipe-tasks/hand_landmarker/woman_hands.jpg",
  },

  /** 제스처 판정 임계값 */
  gesture: {
    pinchThreshold: 0.35, // 손 크기 대비 엄지-검지 거리. 작을수록 "꽉 집어야" 핀치
    extendAngle: 150, // 이 각도(도)보다 펴져 있으면 "편 손가락"
    thumbAngle: 140, // 엄지는 조금 느슨하게 판정
    thumbSpread: 0.72, // 엄지 끝이 검지 밑동에서 이만큼 떨어져야 폈다고 판정
  },

  /** 그리기 스타일 */
  style: {
    background: [9, 11, 17],
    skeletonAlpha: 190,
    jointSize: 9,
    tipSize: 15,
    labelSize: 12,
  },

  /** 손 제스처 마법(불꽃/얼음) 설정 */
  magic: {
    speed: 900, // 일반 발사체 속도 (px/s)
    chargedSpeed: 1350, // 핀치로 모은 강력한 발사체 속도
    cooldown: 0.07, // 연사 간격 (초)
    chargeTime: 0.9, // 핀치 충전이 가득 차는 시간 (초)
    minCharge: 0.18, // 이 정도 모아야 강력한 발사체 발사
    maxProjectiles: 48,
    maxParticles: 320,
    trailLength: 12,
  },

  /** 손으로 하는 슈팅 게임 설정 */
  game: {
    player: {
      hp: 3, // 실드(목숨) — 두 전투기 각각
      radius: 13, // 피격 판정 반지름
      fireInterval: 0.13, // 자동 연사 간격 (초)
      bulletSpeed: 580, // 내 탄환 속도 (px/s)
      follow: 12, // 손을 따라가는 부드러움 (클수록 즉각적)
      minYRatio: 0.2, // 전투기가 내려갈 수 있는 위쪽 한계
      maxYRatio: 0.92, // 아래쪽 한계
      /** 검지 기울기 조준 */
      aim: {
        maxTilt: 1.05, // 좌우로 기울일 수 있는 최대 각도 (라디안, 약 60도)
        spread: 0.05, // 두 갈래 탄 사이 각도 (라디안)
      },
    },
    bombs: {
      start: 3,
      max: 6,
      damage: 12, // 화면 전체 적에게 주는 피해
      cooldown: 0.9,
    },
    wave: {
      gap: 2.4, // 웨이브 사이 대기 (초)
      bossEvery: 5, // 5웨이브마다 보스
    },
    enemyBulletSpeed: 195,
    bestKey: "handpose-shooter-best",
  },

  /** 손가락별 색상 (엄지 → 새끼) */
  fingers: {
    thumb: { label: "엄지", color: "#ff8a8a", tipIndex: 4, range: [1, 2, 3, 4] },
    index: { label: "검지", color: "#ffd479", tipIndex: 8, range: [5, 6, 7, 8] },
    middle: { label: "중지", color: "#8ef0c8", tipIndex: 12, range: [9, 10, 11, 12] },
    ring: { label: "약지", color: "#8ab4ff", tipIndex: 16, range: [13, 14, 15, 16] },
    pinky: { label: "새끼", color: "#d4a5ff", tipIndex: 20, range: [17, 18, 19, 20] },
  },
};

/** HUD/분석 코드에서 반복해서 쓰는 손가락 순서 */
const FINGER_ORDER = ["thumb", "index", "middle", "ring", "pinky"];
