/**
 * AirGuitar
 * ----------------------------
 * - 오른손(또는 오른쪽 영역의 손): 현을 좌우로 쓸어 연주
 * - 왼손: 손가락 개수 1~5로 이펙트 선택 (코드 선택 불필요)
 * - 코드는 스트럼에 맞춰 자동으로 진행됩니다. (C 키로 자동/고정 전환)
 *
 * 스트럼은 "현을 실제로 가로지른 경우"에만 발음되므로,
 * 손을 올려두거나 떨려도 소리가 나지 않습니다.
 */

const GUITAR_CHORDS = [
  { name: "Em", notes: [40, 47, 52, 55, 59, 64] },
  { name: "G", notes: [43, 47, 50, 55, 59, 67] },
  { name: "C", notes: [48, 52, 55, 60, 64, 67] },
  { name: "D", notes: [50, 57, 62, 66, 69, 74] },
  { name: "Am", notes: [45, 52, 57, 60, 64, 69] },
  { name: "F", notes: [41, 48, 53, 57, 60, 65] },
];

const STRING_NAMES = ["E", "A", "D", "G", "B", "E"]; // 표준 튜닝 E2 A2 D3 G3 B3 E4

const GESTURE_HOLD_MS = 450; // 손가락 개수를 유지해야 효과가 바뀜
const CHORD_CHANGE_PLUCKS = 12; // 12번 튕김(약 2회 스트럼)마다 코드 진행

class AirGuitar {
  constructor({ synth, transpose = 0 }) {
    this.synth = synth;
    this.transpose = transpose;
    this.chordIndex = 0;
    this.autoChord = true;
    this.plucksSinceChordChange = 0;

    this.fxZone = { x: 16, y: 112, w: 146, h: 356 };
    this.strumZone = { x: 178, y: 112, w: 446, h: 356 };
    this.fxHandMaxX = 185; // 이 x보다 왼쪽에 있는 손을 "이펙트 손"으로 봄

    const stringLeft = 216;
    const stringRight = 592;
    this.stringX = [];
    for (let i = 0; i < 6; i++) {
      this.stringX.push(
        stringLeft + ((stringRight - stringLeft) * i) / 5
      );
    }
    this.stringTop = 170;
    this.stringBottom = 452;

    // 현 진동/발음 상태
    this.energy = new Array(6).fill(0);
    this.lastPluckAt = new Array(6).fill(0);
    this.stringArmed = new Array(6).fill(true);
    this.pluckCount = 0;

    // 손끝 이전 위치: "handIndex:fingerIndex" -> { x, y }
    this.previousTips = new Map();

    // 손가락 개수 제스처 상태
    this.detectedCount = 0;
    this.gestureCandidate = null;
    this.gestureSince = 0;
    this.gestureProgress = 0;
  }

  get chord() {
    return GUITAR_CHORDS[this.chordIndex];
  }

  get chordName() {
    return this.chord.name;
  }

  get effectName() {
    return this.synth.effectName;
  }

  get transposeLabel() {
    if (this.transpose === 0) return "원음";
    return `${this.transpose > 0 ? "+" : ""}${this.transpose}반음`;
  }

  setTranspose(semitones) {
    this.transpose = Math.max(-24, Math.min(24, semitones));
  }

  setAutoChord(enabled) {
    this.autoChord = enabled;
  }

  reset() {
    this.previousTips.clear();
    this.gestureCandidate = null;
    this.gestureSince = 0;
    this.gestureProgress = 0;
    this.detectedCount = 0;
  }

  update(hands) {
    const now = performance.now();
    this.updateEffectGesture(hands, now);
    this.updateStrum(hands);

    if (this.autoChord && this.plucksSinceChordChange >= CHORD_CHANGE_PLUCKS) {
      this.chordIndex = (this.chordIndex + 1) % GUITAR_CHORDS.length;
      this.plucksSinceChordChange = 0;
    }
  }

  // ------------------------------------------------------------ 손가락 개수
  /**
   * 왼쪽 영역의 손을 찾아 손가락 개수(1~5)를 읽고,
   * 같은 개수가 450ms 이상 유지되면 해당 이펙트로 전환합니다.
   */
  updateEffectGesture(hands, now) {
    let chosenHand = null;
    let chosenX = Infinity;

    for (const hand of hands) {
      const palm = this.palmCenter(hand);
      if (!palm) continue;
      if (palm.x < this.fxHandMaxX && palm.x < chosenX) {
        chosenHand = hand;
        chosenX = palm.x;
      }
    }

    if (!chosenHand) {
      this.detectedCount = 0;
      this.gestureCandidate = null;
      this.gestureProgress = 0;
      return;
    }

    const count = this.countExtendedFingers(chosenHand);
    this.detectedCount = count;

    if (count < 1 || count > 5) {
      this.gestureCandidate = null;
      this.gestureProgress = 0;
      return;
    }

    if (this.gestureCandidate !== count) {
      this.gestureCandidate = count;
      this.gestureSince = now;
      this.gestureProgress = 0;
      return;
    }

    const elapsed = now - this.gestureSince;
    this.gestureProgress = Math.min(1, elapsed / GESTURE_HOLD_MS);

    if (
      elapsed >= GESTURE_HOLD_MS &&
      this.synth.effectIndex !== count - 1
    ) {
      this.synth.setEffect(count - 1);
    }
  }

  palmCenter(hand) {
    const points = hand.keypoints;
    const indices = [0, 5, 9, 13, 17];
    let x = 0;
    let y = 0;
    let valid = 0;

    for (const index of indices) {
      const point = points[index];
      if (!point) continue;
      x += point.x;
      y += point.y;
      valid++;
    }

    return valid ? { x: x / valid, y: y / valid } : null;
  }

  /**
   * 손가락이 펴졌는지 판정합니다.
   * 손목에서 먼 쪽에 있는 관절(PIP)보다 손끝이 더 멀면 편 것으로 봅니다.
   * 엄지는 새끼손가락 뿌리(17)와의 거리로 판정합니다.
   */
  countExtendedFingers(hand) {
    const points = hand.keypoints;
    const wrist = points[0];
    if (!wrist) return 0;

    const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
    const isExtended = (tipIndex, pipIndex) => {
      const tip = points[tipIndex];
      const pip = points[pipIndex];
      if (!tip || !pip) return false;
      return distance(tip, wrist) > distance(pip, wrist) * 1.08;
    };

    let count = 0;

    const pinkyMcp = points[17];
    const thumbTip = points[4];
    const thumbIp = points[3];
    if (
      pinkyMcp &&
      thumbTip &&
      thumbIp &&
      distance(thumbTip, pinkyMcp) > distance(thumbIp, pinkyMcp) * 1.15
    ) {
      count++;
    }

    if (isExtended(8, 6)) count++; // 검지
    if (isExtended(12, 10)) count++; // 중지
    if (isExtended(16, 14)) count++; // 약지
    if (isExtended(20, 18)) count++; // 새끼

    return count;
  }

  // ------------------------------------------------------------ 스트럼
  /**
   * 손끝이 현을 "가로질러" 지나갈 때만 발음합니다.
   * 같은 현 위에서의 미세한 떨림은 교차 조건을 만족하지 않아 무시됩니다.
   */
  updateStrum(hands) {
    const zone = this.strumZone;
    const now = performance.now();
    const seenFingers = new Set();

    for (let handIndex = 0; handIndex < hands.length; handIndex++) {
      const hand = hands[handIndex];

      for (let fingerIndex = 0; fingerIndex < FINGERTIPS.length; fingerIndex++) {
        const point = hand.keypoints[FINGERTIPS[fingerIndex]];
        if (!point) continue;

        const fingerKey = `${handIndex}:${fingerIndex}`;
        const inZone =
          point.x >= zone.x &&
          point.x <= zone.x + zone.w &&
          point.y >= zone.y &&
          point.y <= zone.y + zone.h;

        if (!inZone) {
          this.previousTips.delete(fingerKey);
          continue;
        }

        seenFingers.add(fingerKey);
        const previous = this.previousTips.get(fingerKey);
        this.previousTips.set(fingerKey, { x: point.x, y: point.y });

        if (!previous) continue;

        // 현에서 충분히 멀어지면 다시 튕길 수 있도록 무장 해제를 갱신합니다.
        for (
          let stringIndex = 0;
          stringIndex < this.stringX.length;
          stringIndex++
        ) {
          if (Math.abs(point.x - this.stringX[stringIndex]) > 12) {
            this.stringArmed[stringIndex] = true;
          }
        }

        const dx = point.x - previous.x;
        // 프레임당 5px 미만의 느린 움직임/떨림은 스트럼으로 보지 않음
        if (Math.abs(dx) < 5) continue;

        for (
          let stringIndex = 0;
          stringIndex < this.stringX.length;
          stringIndex++
        ) {
          const stringX = this.stringX[stringIndex];
          if (!this.stringArmed[stringIndex]) continue;

          // 이전 위치와 현재 위치가 현의 양쪽에 있을 때만 "교차"로 판정
          const crossed =
            (previous.x - stringX) * (point.x - stringX) < 0;
          if (!crossed) continue;

          if (now - this.lastPluckAt[stringIndex] < 80) continue;

          this.lastPluckAt[stringIndex] = now;
          this.stringArmed[stringIndex] = false;
          this.energy[stringIndex] = 1;

          const velocity = Math.min(1, 0.4 + Math.abs(dx) / 40);
          const note = this.chord.notes[stringIndex] + this.transpose;
          this.synth.pluck(note, velocity);
          this.pluckCount++;
          this.plucksSinceChordChange++;

          if (typeof this.onPluck === "function") {
            this.onPluck(stringIndex, velocity);
          }
        }
      }
    }

    // 화면에서 사라진 손의 이전 위치는 지워, 다시 나타날 때
    // 먼 거리를 한 번에 이동한 것으로 오인하지 않게 합니다.
    for (const fingerKey of this.previousTips.keys()) {
      if (!seenFingers.has(fingerKey)) {
        this.previousTips.delete(fingerKey);
      }
    }
  }

  // ------------------------------------------------------------ 그리기
  draw() {
    this.drawFxPanel();
    this.drawStrumArea();
  }

  drawFxPanel() {
    const zone = this.fxZone;

    noStroke();
    fill(10, 12, 18, 200);
    rect(zone.x, zone.y, zone.w, zone.h, 14);

    fill(140, 150, 170);
    textSize(10);
    textAlign(LEFT, TOP);
    text("FX", zone.x + 14, zone.y + 12);

    fill(170, 195, 255);
    textSize(15);
    textStyle(BOLD);
    text(this.effectName, zone.x + 14, zone.y + 26);
    textStyle(NORMAL);

    fill(120, 128, 145);
    textSize(9);
    textAlign(RIGHT, TOP);
    text("왼손 1–5", zone.x + zone.w - 12, zone.y + 30);

    const slotsTop = zone.y + 52;
    const slotsBottom = zone.y + zone.h - 42;
    const slotHeight = (slotsBottom - slotsTop) / EFFECT_PRESETS.length;

    for (let i = 0; i < EFFECT_PRESETS.length; i++) {
      const y = slotsTop + i * slotHeight;
      const isActive = i === this.synth.effectIndex;

      noStroke();
      fill(isActive ? color(124, 156, 255, 70) : color(255, 255, 255, 8));
      rect(zone.x + 8, y + 2, zone.w - 16, slotHeight - 6, 8);

      if (isActive) {
        noFill();
        stroke(160, 185, 255, 200);
        strokeWeight(1.5);
        rect(zone.x + 8, y + 2, zone.w - 16, slotHeight - 6, 8);
      }

      noStroke();
      fill(isActive ? color(210, 225, 255) : color(150, 158, 176));
      textSize(14);
      textStyle(BOLD);
      textAlign(LEFT, CENTER);
      text(`${i + 1}`, zone.x + 20, y + slotHeight / 2);
      textStyle(NORMAL);

      fill(isActive ? color(210, 225, 255) : color(165, 173, 190));
      textSize(10);
      textAlign(LEFT, CENTER);
      text(
        EFFECT_PRESETS[i].name,
        zone.x + 42,
        y + slotHeight / 2
      );
    }

    // 손가락 개수 인식 상태
    const footerY = zone.y + zone.h - 32;
    fill(140, 150, 170);
    textSize(9);
    textAlign(LEFT, CENTER);

    if (this.detectedCount >= 1 && this.detectedCount <= 5) {
      text(`손가락 ${this.detectedCount}개 감지`, zone.x + 14, footerY);
    } else {
      text("왼손을 보여 주세요", zone.x + 14, footerY);
    }

    // 유지 시간 프로그레스 바
    const barX = zone.x + 14;
    const barY = zone.y + zone.h - 18;
    const barWidth = zone.w - 28;

    noStroke();
    fill(255, 255, 255, 12);
    rect(barX, barY, barWidth, 3, 2);
    fill(124, 156, 255, 200);
    rect(barX, barY, barWidth * this.gestureProgress, 3, 2);
  }

  drawStrumArea() {
    const zone = this.strumZone;

    noStroke();
    fill(10, 12, 18, 70);
    rect(zone.x, zone.y, zone.w, zone.h, 14);

    fill(140, 150, 170);
    textSize(10);
    textAlign(LEFT, TOP);
    text("STRUM", zone.x + 16, zone.y + 12);

    fill(120, 128, 145);
    textSize(10);
    textAlign(RIGHT, TOP);
    text(
      "오른손으로 현을 좌우로 쓸어 보세요",
      zone.x + zone.w - 16,
      zone.y + 12
    );

    const now = millis();

    for (let i = 0; i < this.stringX.length; i++) {
      const x = this.stringX[i];
      const energy = this.energy[i];

      // 현 위 라벨
      fill(150, 160, 180, 210);
      textSize(10);
      textAlign(CENTER, BOTTOM);
      text(STRING_NAMES[i], x, this.stringTop - 10);

      // 현 진동 애니메이션
      stroke(
        200 + energy * 55,
        215 + energy * 40,
        245,
        100 + energy * 140
      );
      strokeWeight(1.2 + energy * 2.2);

      beginShape();
      for (let y = this.stringTop; y <= this.stringBottom; y += 10) {
        const wobble =
          Math.sin(y * 0.045 + now * 0.025 + i * 1.7) * energy * 7;
        vertex(x + wobble, y);
      }
      endShape();

      // 튕긴 순간의 빛
      if (energy > 0.35) {
        noStroke();
        fill(124, 156, 255, 60 * energy);
        circle(x, this.stringBottom - 20, 26 * energy);
      }

      // 감쇠
      this.energy[i] *= 0.93;
    }
  }
}
