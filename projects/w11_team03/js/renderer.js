/**
 * 캔버스 렌더링: 웹캠(거울 모드) + 손 스켈레톤/키포인트/라벨.
 * p5 인스턴스를 주입받아 그리기만 담당합니다.
 */
(function (App) {
  "use strict";

  const {
    HAND_CONNECTIONS,
    boundingBox,
    clamp,
    handednessLabel,
    toCanvasPoint,
  } = App.keypoints;

  const TIP_INDICES = new Set([4, 8, 12, 16, 20]);

  class HandRenderer {
    constructor(p, config) {
      this.p = p;
      this.theme = config.theme;
    }

    /** 매 프레임 배경 + 손 전체를 그립니다. */
    drawScene(media, hands, analyses, view, show) {
      const p = this.p;

      p.background(8, 12, 19);

      if (media) {
        p.push();
        if (view.mirror) {
          p.translate(p.width, 0);
          p.scale(-1, 1);
        }
        p.image(media, 0, 0, p.width, p.height);
        p.pop();

        // 영상 위에 살짝 어두운 막을 깔아 오버레이 가독성 확보
        p.noStroke();
        p.fill(6, 10, 18, 45);
        p.rect(0, 0, p.width, p.height);
      }

      hands.forEach((hand, index) => {
        this.drawHand(hand, analyses[index], view, index, show);
      });
    }

    drawHand(hand, analysis, view, index, show) {
      const palette = this.theme.handColors;
      const color = palette[index % palette.length];
      const points = hand.keypoints.map((kp) => toCanvasPoint(kp, view));

      if (show.box) this.drawBox(points, color);
      if (show.skeleton) this.drawSkeleton(points, color);
      if (show.points) this.drawPoints(points, color);
      if (show.labels) this.drawLabels(points, hand.keypoints, color);
      if (show.gesture) this.drawGesturePill(hand, analysis, points, color, view);
    }

    drawSkeleton(points, color) {
      const p = this.p;
      const ctx = p.drawingContext;

      ctx.save();
      ctx.shadowColor = `rgba(${color[0]}, ${color[1]}, ${color[2]}, 0.9)`;
      ctx.shadowBlur = 14;

      p.stroke(...color, 210);
      p.strokeWeight(this.theme.lineWidth);
      p.strokeCap(p.ROUND);
      p.noFill();

      for (const [a, b] of HAND_CONNECTIONS) {
        const from = points[a];
        const to = points[b];
        if (!from || !to) continue;
        p.line(from.x, from.y, to.x, to.y);
      }

      ctx.restore();
    }

    drawPoints(points, color) {
      const p = this.p;

      points.forEach((point, index) => {
        const isTip = TIP_INDICES.has(index);
        const radius = isTip ? this.theme.tipRadius : this.theme.pointRadius;

        p.noStroke();
        p.fill(255, 255, 255, isTip ? 245 : 205);
        p.circle(point.x, point.y, radius * 2);

        if (isTip || index === 0) {
          p.noFill();
          p.stroke(...color, 220);
          p.strokeWeight(1.5);
          p.circle(point.x, point.y, radius * 2 + 8);
        }
      });
    }

    drawLabels(points, keypoints, color) {
      const p = this.p;

      p.push();
      p.noStroke();
      p.textSize(8);
      p.textAlign(p.LEFT, p.CENTER);

      points.forEach((point, index) => {
        const name = keypoints[index]?.name ?? String(index);
        const isTip = TIP_INDICES.has(index);

        p.fill(...color, isTip ? 255 : 160);
        p.text(name, point.x + 9, point.y - 9);
      });

      p.pop();
    }

    drawBox(points, color) {
      const p = this.p;
      const box = boundingBox(points);
      const pad = 16;

      p.push();
      p.noFill();
      p.stroke(...color, 70);
      p.strokeWeight(1);
      p.drawingContext.setLineDash([5, 6]);
      p.rect(
        box.x - pad,
        box.y - pad,
        box.width + pad * 2,
        box.height + pad * 2,
        14
      );
      p.drawingContext.setLineDash([]);
      p.pop();
    }

    drawGesturePill(hand, analysis, points, color, view) {
      const p = this.p;
      const box = boundingBox(points);
      const label = analysis?.gesture?.label ?? "—";
      const text = `${handednessLabel(hand)} · ${label}`;

      p.push();
      p.textSize(11);
      const width = p.textWidth(text) + 24;
      const height = 24;

      const x = clamp(box.x - 6, 8, view.width - width - 8);
      const y = clamp(box.y - height - 14, 8, view.height - height - 8);

      p.stroke(...color, 140);
      p.strokeWeight(1);
      p.fill(8, 12, 20, 205);
      p.rect(x, y, width, height, 12);

      p.noStroke();
      p.fill(...color, 255);
      p.textAlign(p.CENTER, p.CENTER);
      p.text(text, x + width / 2, y + height / 2 + 0.5);
      p.pop();
    }
  }

  App.HandRenderer = HandRenderer;
})(window.HandPoseApp = window.HandPoseApp || {});
