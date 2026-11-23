/**
 * 손의 원근(카메라와의 거리)을 추정합니다.
 *
 * MediaPipe의 keypoints3D z는 손목 기준 상대 깊이라 절대 거리로 쓰기 어렵습니다.
 * 대신 손바닥 길이(손목 → 중지 뿌리)가 화면 높이에서 차지하는 비율을 씁니다.
 * 손이 가까워지면 커지고, 멀어지면 작아지는 성질을 이용합니다.
 *
 * 처음 손이 안정적으로 잡히면 그 크기를 기준점(baseline)으로 삼고,
 * 그 이후의 상대 변화를 -1 ~ +1 깊이 값으로 돌려줍니다.
 *  - 뒤로(작아짐) → 음수
 *  - 앞으로(커짐)  → 양수
 */
(function (App) {
  "use strict";

  const { clamp, palmLength } = App.keypoints;

  class DepthTracker {
    constructor(options) {
      this.range = options.range ?? 0.35; // 손바닥 크기가 ±35% 변하면 최대
      this.semitones = options.semitones ?? 2; // 최대 ±2반음
      this.smoothingMs = options.smoothingMs ?? 90;
      this.deadzone = options.deadzone ?? 0.04;
      this.calibrationMs = options.calibrationMs ?? 320;

      this.side = null;
      this.samples = [];
      this.sampleStart = 0;
      this.baseline = 0;
      this.ratio = 0;
      this.depth = 0;
      this.cents = 0;
      this.idleSince = 0;
    }

    get calibrated() {
      return this.baseline > 0;
    }

    /** 기준점을 다시 잡습니다. (R 키 / 손이 바뀌었을 때) */
    reset() {
      this.samples = [];
      this.sampleStart = 0;
      this.baseline = 0;
      this.depth = 0;
      this.cents = 0;
      this.side = null;
      this.idleSince = 0;
    }

    idle(now) {
      if (!this.idleSince) this.idleSince = now;
      // 손이 1.2초 이상 사라지면 다음에 다시 기준점을 잡습니다.
      if (now - this.idleSince > 1200) this.reset();
    }

    /**
     * @param {{keypoints: Array<{x:number,y:number}>, handedness?: string}} hand
     * @param {number} sourceHeight 모델 입력(비디오/이미지)의 세로 픽셀
     * @param {number} now performance.now()
     * @param {number} dt 프레임 간격(ms)
     */
    update(hand, sourceHeight, now, dt) {
      this.idleSince = 0;

      if (this.side && hand.handedness && hand.handedness !== this.side) {
        this.reset();
      }
      this.side = hand.handedness ?? this.side;

      const ratio = palmLength(hand.keypoints) / Math.max(1, sourceHeight);
      this.ratio = ratio;

      // 처음 몇 프레임은 중앙값으로 기준점을 잡아 흔들림을 줄입니다.
      // (performance.now()가 0으로 시작하는 환경도 있어 샘플 개수도 함께 봅니다.)
      if (!this.calibrated) {
        if (!this.sampleStart && now > 0) this.sampleStart = now;
        this.samples.push(ratio);

        const enoughTime =
          this.sampleStart > 0 && now - this.sampleStart >= this.calibrationMs;
        const enoughSamples = this.samples.length >= 8;

        if ((enoughTime || enoughSamples) && this.samples.length) {
          const sorted = [...this.samples].sort((a, b) => a - b);
          this.baseline = sorted[Math.floor(sorted.length / 2)] || ratio;
        }
        return { depth: 0, cents: 0, ratio, calibrated: false };
      }

      const target = clamp(
        (ratio - this.baseline) / (this.baseline * this.range),
        -1,
        1
      );

      // 아주 작은 떨림은 0으로 (손을 멈췄을 때 음이 흔들리지 않게)
      const shaped = Math.abs(target) < this.deadzone ? 0 : target;

      // 지수 스무딩: 프레임레이트와 무관하게 같은 반응 속도
      const alpha = 1 - Math.exp(-Math.max(0, dt) / this.smoothingMs);
      this.depth += (shaped - this.depth) * alpha;
      this.ratio = ratio;
      this.cents = this.depth * this.semitones * 100;

      return {
        depth: this.depth,
        cents: this.cents,
        ratio,
        calibrated: true,
      };
    }
  }

  App.DepthTracker = DepthTracker;
})(window.HandPoseApp = window.HandPoseApp || {});
