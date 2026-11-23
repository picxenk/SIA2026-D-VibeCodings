/**
 * ml5 handPose(MediaPipe Hands) 키포인트 정의와 기하 유틸리티.
 *
 * 키포인트는 손당 21개이며, 배열 인덱스는 항상 아래 순서를 따릅니다.
 * (모델 결과의 keypoints[i].name 도 같은 이름을 가집니다.)
 */
(function (App) {
  "use strict";

  const KEYPOINT_NAMES = Object.freeze([
    "wrist",
    "thumb_cmc",
    "thumb_mcp",
    "thumb_ip",
    "thumb_tip",
    "index_finger_mcp",
    "index_finger_pip",
    "index_finger_dip",
    "index_finger_tip",
    "middle_finger_mcp",
    "middle_finger_pip",
    "middle_finger_dip",
    "middle_finger_tip",
    "ring_finger_mcp",
    "ring_finger_pip",
    "ring_finger_dip",
    "ring_finger_tip",
    "pinky_finger_mcp",
    "pinky_finger_pip",
    "pinky_finger_dip",
    "pinky_finger_tip",
  ]);

  /** 손가락별 관절 인덱스 (엄지 → 새끼) */
  const FINGERS = Object.freeze([
    { id: "thumb", label: "엄지", base: 1, mcp: 2, pip: 3, dip: 3, tip: 4 },
    { id: "index", label: "검지", base: 5, mcp: 5, pip: 6, dip: 7, tip: 8 },
    { id: "middle", label: "중지", base: 9, mcp: 9, pip: 10, dip: 11, tip: 12 },
    { id: "ring", label: "약지", base: 13, mcp: 13, pip: 14, dip: 15, tip: 16 },
    { id: "pinky", label: "새끼", base: 17, mcp: 17, pip: 18, dip: 19, tip: 20 },
  ]);

  /** 뼈대 연결선 (ml5의 handPose.getConnections()와 동일) */
  const HAND_CONNECTIONS = Object.freeze([
    [0, 1], [1, 2], [2, 3], [3, 4],
    [0, 5], [5, 6], [6, 7], [7, 8],
    [5, 9], [9, 10], [10, 11], [11, 12],
    [9, 13], [13, 14], [14, 15], [15, 16],
    [13, 17], [17, 18], [18, 19], [19, 20],
    [0, 17],
  ]);

  /** 손바닥을 구성하는 키포인트 인덱스 */
  const PALM_INDICES = Object.freeze([0, 5, 9, 13, 17]);

  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

  function distance(a, b) {
    return Math.hypot(a.x - b.x, a.y - b.y);
  }

  /** b를 꼭짓점으로 하는 a-b-c 각도(도, 0~180) */
  function angleAt(a, b, c) {
    const v1x = a.x - b.x;
    const v1y = a.y - b.y;
    const v2x = c.x - b.x;
    const v2y = c.y - b.y;
    const len1 = Math.hypot(v1x, v1y);
    const len2 = Math.hypot(v2x, v2y);
    if (len1 === 0 || len2 === 0) return 0;
    const cos = clamp((v1x * v2x + v1y * v2y) / (len1 * len2), -1, 1);
    return (Math.acos(cos) * 180) / Math.PI;
  }

  /** keypoints 배열을 { 이름: {x, y, ...} } 형태로 변환 */
  function keypointMap(keypoints) {
    return Object.fromEntries(keypoints.map((kp) => [kp.name, kp]));
  }

  function findKeypoint(keypoints, name) {
    return keypoints.find((kp) => kp.name === name) ?? null;
  }

  /** 손바닥 중심 (손목 + 손가락 뿌리 4개의 평균) */
  function palmCenter(keypoints) {
    const points = PALM_INDICES.map((i) => keypoints[i]).filter(Boolean);
    if (points.length === 0) return { x: 0, y: 0 };
    return {
      x: points.reduce((sum, p) => sum + p.x, 0) / points.length,
      y: points.reduce((sum, p) => sum + p.y, 0) / points.length,
    };
  }

  /**
   * 손바닥 길이 (손목 → 중지 뿌리).
   * 손 크기와 카메라 거리에 상관없는 비율 계산의 기준값으로 씁니다.
   */
  function palmLength(keypoints) {
    const wrist = keypoints[0];
    const middleMcp = keypoints[9];
    if (!wrist || !middleMcp) return 1;
    return Math.max(1, distance(wrist, middleMcp));
  }

  function boundingBox(points) {
    const xs = points.map((p) => p.x);
    const ys = points.map((p) => p.y);
    return {
      x: Math.min(...xs),
      y: Math.min(...ys),
      maxX: Math.max(...xs),
      maxY: Math.max(...ys),
      width: Math.max(...xs) - Math.min(...xs),
      height: Math.max(...ys) - Math.min(...ys),
    };
  }

  /** 모델 좌표(비디오 픽셀) → 캔버스 좌표 (거울 모드/해상도 차이 반영) */
  function toCanvasPoint(keypoint, view) {
    const scaleX = view.sourceWidth ? view.width / view.sourceWidth : 1;
    const scaleY = view.sourceHeight ? view.height / view.sourceHeight : 1;
    const x = keypoint.x * scaleX;
    return {
      x: view.mirror ? view.width - x : x,
      y: keypoint.y * scaleY,
    };
  }

  function handednessLabel(hand) {
    if (hand.handedness === "Left") return "왼손";
    if (hand.handedness === "Right") return "오른손";
    return "손";
  }

  App.keypoints = {
    KEYPOINT_NAMES,
    FINGERS,
    HAND_CONNECTIONS,
    PALM_INDICES,
    clamp,
    distance,
    angleAt,
    keypointMap,
    findKeypoint,
    palmCenter,
    palmLength,
    boundingBox,
    toCanvasPoint,
    handednessLabel,
  };
})(window.HandPoseApp = window.HandPoseApp || {});
