/**
 * 앱 전체 설정.
 * 손 모양/크기/그리기 스타일을 한 곳에서 바꿀 수 있게 모아둡니다.
 */
(function (App) {
  "use strict";

  App.CONFIG = {
    // 캔버스 내부 해상도 (CSS로 반응형 확대/축소됨)
    canvas: { width: 640, height: 480 },

    // 거울 모드: 웹캠을 좌우 반전해서 보여주고, 키포인트도 같은 방향으로 매핑
    mirror: true,

    // 키포인트 스무딩 강도 (0 = 끔, 0.9 = 아주 부드러움)
    smoothing: 0.55,

    camera: {
      facingMode: "user",
    },

    // ml5.handPose() 옵션
    handPose: {
      maxHands: 2,
      modelType: "lite", // "lite" | "full" — full이 조금 더 정확하지만 느림
      runtime: "tfjs", // "tfjs" | "mediapipe"
    },

    // 손 원근(카메라와의 거리) → 피치 벤드
    expression: {
      range: 0.35, // 손바닥 크기가 기준점 대비 ±35% 변하면 최대 벤드
      semitones: 2, // 최대 ±2반음
      smoothingMs: 90, // 반응 속도 (작을수록 즉각적)
      deadzone: 0.04, // 이 이하의 미세한 변화는 무시
      calibrationMs: 320, // 손을 처음 잡았을 때 기준점을 잡는 시간
    },

    theme: {
      handColors: [
        [94, 242, 196], // 민트
        [125, 180, 255], // 블루
      ],
      lineWidth: 3,
      pointRadius: 3.5,
      tipRadius: 6.5,
    },

    // 처음 화면에 표시할 레이어 (키보드로 토글)
    render: {
      skeleton: true, // 뼈대 연결선
      points: true, // 키포인트 점
      labels: false, // 키포인트 이름
      box: true, // 바운딩 박스
      gesture: true, // 손 위 제스처 라벨
    },
  };
})(window.HandPoseApp = window.HandPoseApp || {});
