/**
 * 가위바위보 / 묵찌빠 판정 유틸리티
 * ------------------------------------------------------------
 * ml5.handPose가 주는 21개 키포인트만으로 손 모양을 분류한다.
 * - 검지/중지/약지/새끼의 "곧은 정도 + 손목에서의 거리"로 펴짐 판단
 * - 엄지는 카메라 각도에 따라 오차가 커서 판정에서 제외
 */

window.RPS = (() => {
  const GESTURES = {
    rock: { label: "바위", emoji: "✊" },
    scissors: { label: "가위", emoji: "✌️" },
    paper: { label: "보", emoji: "✋" },
    unknown: { label: "인식 중", emoji: "❓" },
  };

  // MediaPipe Hands 키포인트 인덱스
  const FINGERS = {
    index: [5, 6, 7, 8], // mcp, pip, dip, tip
    middle: [9, 10, 11, 12],
    ring: [13, 14, 15, 16],
    pinky: [17, 18, 19, 20],
  };

  function distance(a, b) {
    return Math.hypot(a.x - b.x, a.y - b.y);
  }

  /** b를 꼭짓점으로 하는 a-b-c 각도 (0~180도) */
  function angleAt(a, b, c) {
    const abx = a.x - b.x;
    const aby = a.y - b.y;
    const cbx = c.x - b.x;
    const cby = c.y - b.y;
    const mag = Math.hypot(abx, aby) * Math.hypot(cbx, cby);
    if (!mag) return 0;
    const dot = abx * cbx + aby * cby;
    const cos = Math.max(-1, Math.min(1, dot / mag));
    return (Math.acos(cos) * 180) / Math.PI;
  }

  /** 손가락이 펴졌는지: 관절이 곧고, 손끝이 PIP보다 손목에서 멀다 */
  function isExtended(keypoints, joints) {
    const [mcp, pip, , tip] = joints;
    const wrist = keypoints[0];
    const straight = angleAt(keypoints[mcp], keypoints[pip], keypoints[tip]);
    const tipReach = distance(keypoints[tip], wrist);
    const pipReach = distance(keypoints[pip], wrist);
    return straight > 150 && tipReach > pipReach * 1.08;
  }

  function classify(keypoints) {
    if (!Array.isArray(keypoints) || keypoints.length < 21) return "unknown";

    const extended = {};
    let count = 0;

    Object.keys(FINGERS).forEach((name) => {
      extended[name] = isExtended(keypoints, FINGERS[name]);
      if (extended[name]) count += 1;
    });

    // 가위: 검지 + 중지만 펴짐
    if (extended.index && extended.middle && !extended.ring && !extended.pinky) {
      return "scissors";
    }

    // 보: 손가락 3개 이상 펴짐 (약지가 살짝 굽어도 허용)
    if (count >= 3) return "paper";

    // 바위: 모두 접힘 (한두 개가 살짝 펴져도 주먹으로 처리)
    if (count <= 1) return "rock";

    return "unknown";
  }

  /** 0 = PLAYER 1 승리, 1 = PLAYER 2 승리 */
  function compare(gestureA, gestureB) {
    if (
      !GESTURES[gestureA] ||
      !GESTURES[gestureB] ||
      gestureA === "unknown" ||
      gestureB === "unknown"
    ) {
      return { kind: "invalid", winner: null };
    }

    if (gestureA === gestureB) return { kind: "draw", winner: null };

    const beats = {
      rock: "scissors",
      scissors: "paper",
      paper: "rock",
    };

    return { kind: "win", winner: beats[gestureA] === gestureB ? 0 : 1 };
  }

  /**
   * 묵찌빠 판정
   * - 두 손이 같은 모양 → 공격자 승리 (게임 종료)
   * - 다른 모양 → 가위바위보 상성으로 이긴 쪽이 다음 공격자
   *
   * @param {string[]} gestures [PLAYER 1, PLAYER 2] 손 모양
   * @param {0|1} attacker 현재 공격자
   */
  function judgeMuk(gestures, attacker) {
    const [gestureA, gestureB] = gestures;

    if (gestureA === gestureB) {
      return {
        kind: "match",
        winner: attacker,
        nextAttacker: attacker,
        same: true,
      };
    }

    const outcome = compare(gestureA, gestureB);
    return {
      kind: "pass",
      winner: outcome.winner,
      nextAttacker: outcome.winner,
      same: false,
    };
  }

  return { GESTURES, classify, compare, judgeMuk };
})();
