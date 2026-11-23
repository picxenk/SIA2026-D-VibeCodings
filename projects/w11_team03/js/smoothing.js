/**
 * 키포인트 지터(jitter)를 줄이는 지수 스무딩.
 * detectStart 콜백 결과를 그대로 그리면 손끝이 떨리므로, 이전 프레임과 섞습니다.
 */
(function (App) {
  "use strict";

  function createSmoother(factor = 0.5) {
    const strength = Math.min(0.95, Math.max(0, factor));
    const follow = 1 - strength;
    let previous = [];

    return function smooth(hands) {
      if (!hands || hands.length === 0) {
        previous = [];
        return [];
      }

      // 손 개수가 바뀌면 이전 좌표가 엉뚱한 손에 붙지 않도록 초기화
      if (previous.length !== hands.length) {
        previous = hands;
        return hands;
      }

      previous = hands.map((hand, index) => {
        const before = previous[index];
        if (!before || before.keypoints.length !== hand.keypoints.length) {
          return hand;
        }

        const keypoints = hand.keypoints.map((kp, j) => {
          const prev = before.keypoints[j];
          return {
            ...kp,
            x: prev.x + (kp.x - prev.x) * follow,
            y: prev.y + (kp.y - prev.y) * follow,
          };
        });

        return { ...hand, keypoints };
      });

      return previous;
    };
  }

  App.createSmoother = createSmoother;
})(window.HandPoseApp = window.HandPoseApp || {});
