/**
 * gestures.js
 * ------------------------------------------------------------
 * ml5.handPose 가 돌려주는 21개 랜드마크를 이용해
 *  - 손가락이 펴졌는지
 *  - 핀치(엄지 + 검지) 거리
 *  - 간단한 제스처 이름
 * 을 계산합니다. (그리기와 분리된 "순수 계산" 영역)
 *
 * ml5 결과의 keypoints 이름:
 *  wrist,
 *  thumb_cmc / thumb_mcp / thumb_ip / thumb_tip,
 *  index_finger_mcp / _pip / _dip / _tip,
 *  middle_finger_* / ring_finger_* / pinky_*
 */

const HandMath = {
  /** 두 점 사이 거리 */
  distance(a, b) {
    return Math.hypot(a.x - b.x, a.y - b.y);
  },

  /** 세 점 A-B-C 에서 B에서의 각도(도). 일직선이면 180도 */
  angleAt(a, b, c) {
    const v1x = a.x - b.x;
    const v1y = a.y - b.y;
    const v2x = c.x - b.x;
    const v2y = c.y - b.y;
    const len1 = Math.hypot(v1x, v1y) || 1;
    const len2 = Math.hypot(v2x, v2y) || 1;
    const cos = (v1x * v2x + v1y * v2y) / (len1 * len2);
    return (Math.acos(Math.max(-1, Math.min(1, cos))) * 180) / Math.PI;
  },

  /** 0~1 사이로 제한 */
  clamp(value, min = 0, max = 1) {
    return Math.max(min, Math.min(max, value));
  },

  /** 0~1 값을 선형 보간 (화면 떨림 완화용) */
  lerp(from, to, amount) {
    return from + (to - from) * amount;
  },
};

const HandAnalyzer = {
  /** 손가락별 관절 이름 (판정에 사용, 버전별 이름 차이를 모두 지원) */
  joints: {
    thumb: {
      mcp: ["thumb_mcp"],
      pip: ["thumb_ip"],
      tip: ["thumb_tip"],
    },
    index: {
      mcp: ["index_finger_mcp"],
      pip: ["index_finger_pip"],
      tip: ["index_finger_tip"],
    },
    middle: {
      mcp: ["middle_finger_mcp"],
      pip: ["middle_finger_pip"],
      tip: ["middle_finger_tip"],
    },
    ring: {
      mcp: ["ring_finger_mcp"],
      pip: ["ring_finger_pip"],
      tip: ["ring_finger_tip"],
    },
    pinky: {
      mcp: ["pinky_finger_mcp", "pinky_mcp"],
      pip: ["pinky_finger_pip", "pinky_pip"],
      tip: ["pinky_finger_tip", "pinky_tip"],
    },
  },

  /** 이름 후보 중 실제로 존재하는 keypoint 를 반환 */
  point(hand, names) {
    const list = Array.isArray(names) ? names : [names];
    for (const name of list) {
      if (hand[name]) return hand[name];
    }
    return null;
  },

  /**
   * 손 하나를 분석합니다.
   * @param {object} hand - ml5 가 돌려준 손 객체
   * @returns {{fingers: object, extendedCount: number, pinch: number, isPinching: boolean, scale: number, gesture: object}}
   */
  analyze(hand) {
    // 손 크기 기준값 (손마다/카메라 거리마다 다르므로 정규화에 사용)
    const wrist = this.point(hand, "wrist");
    const middleBase = this.point(hand, "middle_finger_mcp");
    const scale =
      wrist && middleBase ? HandMath.distance(wrist, middleBase) || 1 : 1;

    const fingers = {};
    for (const key of FINGER_ORDER) {
      fingers[key] = this.isExtended(hand, key, scale);
    }

    const extendedCount = FINGER_ORDER.filter((key) => fingers[key]).length;

    // 엄지 끝과 검지 끝의 거리 → 손 크기로 나눠 0~1 스케일로 사용
    const thumbTip = this.point(hand, "thumb_tip");
    const indexTip = this.point(hand, "index_finger_tip");
    const pinch =
      thumbTip && indexTip ? HandMath.distance(thumbTip, indexTip) / scale : 1;
    const isPinching = pinch < CONFIG.gesture.pinchThreshold;

    return {
      fingers,
      extendedCount,
      pinch,
      isPinching,
      scale,
      gesture: this.classify(fingers, extendedCount, isPinching),
    };
  },

  /** 손가락 하나가 펴졌는지 판정 */
  isExtended(hand, finger, scale) {
    const { mcp, pip, tip } = this.joints[finger];
    const mcpPoint = this.point(hand, mcp);
    const pipPoint = this.point(hand, pip);
    const tipPoint = this.point(hand, tip);

    // 랜드마크가 일부 없더라도 앱이 멈추지 않도록 보호
    if (!mcpPoint || !pipPoint || !tipPoint) return false;

    const threshold =
      finger === "thumb"
        ? CONFIG.gesture.thumbAngle
        : CONFIG.gesture.extendAngle;

    // 관절이 거의 일직선이면 "편 상태"
    const straight = HandMath.angleAt(mcpPoint, pipPoint, tipPoint) > threshold;

    if (finger !== "thumb") return straight;

    // 엄지는 손바닥을 가로지른 경우도 일직선으로 보일 수 있어
    // 검지 밑동과의 거리를 추가로 확인합니다.
    const indexBase = this.point(hand, "index_finger_mcp");
    if (!indexBase) return straight;

    const spread = HandMath.distance(tipPoint, indexBase) / scale;
    return straight && spread > CONFIG.gesture.thumbSpread;
  },

  /** 펴진 손가락 조합으로 제스처 이름 붙이기 */
  classify(fingers, count, isPinching) {
    if (isPinching) return { id: "pinch", label: "핀치", emoji: "🤏" };
    if (count === 5) return { id: "open", label: "보자기", emoji: "✋" };
    if (count === 0) return { id: "fist", label: "주먹", emoji: "✊" };

    const { thumb, index, middle, ring, pinky } = fingers;

    if (index && middle && !ring && !pinky && !thumb)
      return { id: "peace", label: "브이", emoji: "✌️" };

    if (index && !middle && !ring && !pinky && !thumb)
      return { id: "point", label: "가리키기", emoji: "☝️" };

    if (thumb && !index && !middle && !ring && !pinky)
      return { id: "thumbs-up", label: "엄지 척", emoji: "👍" };

    if (thumb && index && !middle && !ring && !pinky)
      return { id: "gun", label: "권총", emoji: "🔫" };

    return { id: "partial", label: `${count}개 손가락`, emoji: "🖐️" };
  },

  /** 제스처별 안내 문구 (HUD 보조 설명) */
  hintFor(gesture) {
    switch (gesture.id) {
      case "pinch":
        return "엄지와 검지가 가까워요";
      case "open":
        return "손바닥이 활짝 펴졌어요";
      case "fist":
        return "손을 쥐고 있어요";
      case "peace":
        return "검지와 중지만 펴짐";
      case "point":
        return "검지로 가리키는 중";
      case "thumbs-up":
        return "엄지만 펴짐";
      case "gun":
        return "엄지 + 검지";
      default:
        return "손 모양을 조금 더 펴 보세요";
    }
  },
};
