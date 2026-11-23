/**
 * 손가락 펴짐/접힘 판정과 간단한 제스처 분류.
 *
 * 완벽한 분류기가 아니라 "키포인트를 어떻게 조합하는지" 보여주는 예제입니다.
 * 임계값은 손 크기(손바닥 길이)로 나눈 비율을 사용해서 카메라 거리에 덜 민감합니다.
 */
(function (App) {
  "use strict";

  const { FINGERS, KEYPOINT_NAMES, angleAt, distance, keypointMap, palmLength } =
    App.keypoints;

  const THRESHOLDS = {
    // 관절이 이 각도보다 펴져 있으면 "곧은 손가락"
    straightAngle: 150,
    // 손끝이 손목에서 이만큼 멀어야 "편 손가락" (손바닥 길이 대비)
    reach: {
      thumb: 0.85,
      index: 1.45,
      middle: 1.55,
      ring: 1.45,
      pinky: 1.3,
    },
  };

  /** 손가락 5개 패턴(엄지→새끼)에 대한 제스처 이름 */
  const GESTURES = [
    { pattern: "11111", label: "보자기", en: "Open Palm" },
    { pattern: "00000", label: "주먹", en: "Fist" },
    { pattern: "11000", label: "총", en: "Gun" },
    { pattern: "01100", label: "브이", en: "Peace" },
    { pattern: "01000", label: "검지", en: "Point" },
    { pattern: "10001", label: "전화", en: "Call Me" },
    { pattern: "10000", label: "엄지", en: "Thumb Up" },
  ];

  /**
   * @param {{keypoints: Array<{x:number,y:number,name:string}>}} hand
   * @returns {{fingers: Object<string, boolean>, count: number, gesture: {label: string, en: string, matched: boolean}}}
   */
  function analyzeHand(hand) {
    const kp = keypointMap(hand.keypoints);
    const wrist = kp.wrist;
    const palm = palmLength(hand.keypoints);
    const fingers = {};

    for (const finger of FINGERS) {
      const tip = kp[KEYPOINT_NAMES[finger.tip]];
      const pip = kp[KEYPOINT_NAMES[finger.pip]];
      const mcp = kp[KEYPOINT_NAMES[finger.mcp]];

      if (!wrist || !tip || !pip || !mcp) {
        fingers[finger.id] = false;
        continue;
      }

      const straight = angleAt(mcp, pip, tip) > THRESHOLDS.straightAngle;
      const reach = distance(wrist, tip) / palm > THRESHOLDS.reach[finger.id];
      fingers[finger.id] = straight && reach;
    }

    const pattern = FINGERS.map((f) => (fingers[f.id] ? "1" : "0")).join("");
    const count = pattern.split("").filter((bit) => bit === "1").length;
    const matched = GESTURES.find((g) => g.pattern === pattern);

    return {
      fingers,
      count,
      gesture: matched
        ? { label: matched.label, en: matched.en, matched: true }
        : { label: `${count}개 손가락`, en: "Unknown", matched: false },
    };
  }

  App.gestures = { THRESHOLDS, GESTURES, analyzeHand };
})(window.HandPoseApp = window.HandPoseApp || {});
