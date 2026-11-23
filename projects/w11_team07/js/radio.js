/**
 * SpaceRadioGame
 * ----------------------------
 * "우주 라디오" — 외계 신호를 복원해 3개의 잠금을 해제하는 사운드 퍼즐.
 *
 * 각 잠금은 3단계로 이루어집니다.
 *   1) FILTER : 왼손 손가락 1~5로 고른 이펙트가 신호의 질감과 일치해야 함
 *   2) STRING : 6개 현 중 올바른 주파수(현)를 하나만 골라 튕겨야 함
 *   3) PULSE  : 같은 현을 정해진 횟수만큼 두드려야 함
 *
 * 실패하면 정전기 노이즈와 함께 힌트가 표시되고, 잠금은 유지됩니다.
 */

const RADIO_STEPS = ["filter", "string", "pulse"];
const RADIO_STEP_LABELS = ["FILTER", "STRING", "PULSE"];
const RADIO_PULSE_WINDOW = 3800;

const RADIO_FILTER_HINTS = [
  "깨끗한 반송파",
  "따뜻하게 눌린 신호",
  "금속성으로 찌그러진 신호",
  "반복되는 메아리",
  "넓게 퍼지는 잔향",
];

const RADIO_LOCKS = [
  { freq: "101.7 MHz", effect: 2, string: 2, pulses: 2 },
  { freq: "88.3 MHz", effect: 3, string: 4, pulses: 3 },
  { freq: "144.9 MHz", effect: 4, string: 1, pulses: 3 },
];

class SpaceRadioGame {
  constructor({ synth, guitar }) {
    this.synth = synth;
    this.guitar = guitar;

    this.state = "idle"; // idle | playing | transition | victory
    this.locks = [];
    this.lockIndex = 0;
    this.step = "filter";

    this.message = "";
    this.messageType = "info";

    this.attempts = 0;
    this.wrong = 0;
    this.filterAttempts = 0;

    this.pulseCount = 0;
    this.pulseDeadline = 0;
    this.evalCooldownUntil = 0;
    this.ignoreUntil = 0;
    this.flashUntil = 0;
    this.startedAt = 0;
    this.finishedAt = 0;
  }

  get lock() {
    return this.locks[this.lockIndex];
  }

  get stepIndex() {
    return RADIO_STEPS.indexOf(this.step);
  }

  begin() {
    this.locks = RADIO_LOCKS.map((lock) => ({ ...lock }));
    this.lockIndex = 0;
    this.state = "playing";
    this.attempts = 0;
    this.wrong = 0;
    this.startedAt = performance.now();
    this.finishedAt = 0;
    this.startLock(0);
  }

  startLock(index) {
    this.lockIndex = index;
    this.step = "filter";
    this.filterAttempts = 0;
    this.pulseCount = 0;
    this.pulseDeadline = 0;
    this.evalCooldownUntil = 0;
    this.ignoreUntil = 0;

    this.setMessage(
      "외계 신호를 수신했습니다. 왼손 필터를 맞추세요.",
      "info"
    );
    this.playSignalClue();
  }

  /**
   * 잠금의 정답 이펙트로 짧은 신호음을 재생해,
   * 플레이어가 귀로 질감을 비교할 수 있게 합니다.
   */
  playSignalClue() {
    if (!this.synth.ready || !this.lock) return;

    const note =
      this.guitar.chord.notes[this.lock.string] + this.guitar.transpose;
    const restoreEffect = this.synth.effectIndex;

    this.synth.setEffect(this.lock.effect);

    [120, 380, 640, 900].forEach((delay, index) => {
      setTimeout(() => {
        if (this.state !== "playing") return;
        this.synth.pluck(note + (index === 3 ? 12 : 0), 0.75);
      }, delay);
    });

    setTimeout(() => {
      if (this.state === "playing") {
        this.synth.setEffect(restoreEffect);
      }
    }, 1350);
  }

  setMessage(text, type = "info") {
    this.message = text;
    this.messageType = type;
  }

  update() {
    if (this.state !== "playing") return;

    const now = performance.now();

    if (
      this.step === "pulse" &&
      this.pulseCount > 0 &&
      now > this.pulseDeadline
    ) {
      this.pulseCount = 0;
      this.wrong++;
      this.synth.staticBurst();
      this.setMessage(
        "펄스가 끊겼습니다. 같은 현을 다시 두드리세요.",
        "error"
      );
    }
  }

  /** 기타에서 현이 튕길 때마다 호출됩니다. */
  onPluck(stringIndex) {
    if (this.state !== "playing" || !this.lock) return;

    const now = performance.now();
    if (now < this.ignoreUntil) return;

    if (this.step === "filter") {
      if (now < this.evalCooldownUntil) return;
      this.evalCooldownUntil = now + 550;
      this.attempts++;

      if (this.synth.effectIndex === this.lock.effect) {
        this.successStep();
      } else {
        this.filterAttempts++;
        this.wrong++;
        this.synth.staticBurst();
        this.flashUntil = now + 280;

        const hint =
          this.filterAttempts >= 2
            ? `힌트: ${RADIO_FILTER_HINTS[this.lock.effect]}`
            : "필터가 맞지 않습니다. 신호를 다시 들어 보세요.";
        this.setMessage(hint, "error");
      }
      return;
    }

    if (this.step === "string") {
      if (now < this.evalCooldownUntil) return;
      this.evalCooldownUntil = now + 500;
      this.attempts++;

      if (stringIndex === this.lock.string) {
        this.successStep();
      } else {
        this.wrong++;
        this.synth.staticBurst();
        this.flashUntil = now + 280;

        const hint =
          stringIndex < this.lock.string
            ? "주파수가 더 높습니다. 위쪽 현을 시도하세요."
            : "주파수가 더 낮습니다. 아래쪽 현을 시도하세요.";
        this.setMessage(hint, "error");
      }
      return;
    }

    // pulse: 정답 현만 카운트하고, 다른 현은 조용히 무시합니다.
    if (stringIndex !== this.lock.string) return;

    this.attempts++;
    this.pulseCount++;
    this.pulseDeadline = now + RADIO_PULSE_WINDOW;

    if (this.pulseCount >= this.lock.pulses) {
      this.successStep();
    } else {
      this.setMessage(
        `펄스 ${this.pulseCount} / ${this.lock.pulses} — 같은 현을 계속 두드리세요.`,
        "info"
      );
    }
  }

  successStep() {
    const now = performance.now();
    this.synth.lockClick();
    this.flashUntil = now + 350;

    if (this.step === "filter") {
      this.step = "string";
      this.evalCooldownUntil = now + 500;
      this.setMessage(
        "필터 일치. 현 하나만 골라 주파수를 찾으세요.",
        "success"
      );
      return;
    }

    if (this.step === "string") {
      this.step = "pulse";
      this.pulseCount = 0;
      this.pulseDeadline = 0;
      this.ignoreUntil = now + 450;
      this.setMessage(
        `주파수 일치. 같은 현을 ${this.lock.pulses}번 두드리세요.`,
        "success"
      );
      return;
    }

    // 잠금 하나 완료
    this.setMessage("잠금 해제. 격벽이 열립니다.", "success");
    this.state = "transition";

    setTimeout(() => {
      if (this.state !== "transition") return;

      if (this.lockIndex + 1 < this.locks.length) {
        this.state = "playing";
        this.startLock(this.lockIndex + 1);
      } else {
        this.state = "victory";
        this.finishedAt = performance.now();
        this.playVictory();
      }
    }, 1200);
  }

  playVictory() {
    if (!this.synth.ready) return;
    this.synth.setEffect(4); // 마지막은 넓은 잔향으로
    const notes = [60, 64, 67, 72, 76, 79];
    notes.forEach((note, index) => {
      setTimeout(() => this.synth.pluck(note, 0.8), index * 160);
    });
  }

  // ------------------------------------------------------------ 그리기
  draw() {
    this.drawConsole();
    if (this.state === "victory") this.drawVictory();
  }

  drawConsole() {
    if (this.state === "idle") return;

    this.drawLockPanel();
    this.drawSignalPanel();
  }

  drawLockPanel() {
    const x = 16;
    const y = 12;
    const w = 214;
    const h = 92;
    const lock = this.lock;

    noStroke();
    fill(10, 12, 18, 215);
    rect(x, y, w, h, 14);

    fill(135, 145, 165);
    textSize(9);
    textAlign(LEFT, TOP);
    text("SIGNAL LOCK", x + 14, y + 9);

    fill(210, 225, 255);
    textSize(16);
    textStyle(BOLD);
    text(
      `${String(this.lockIndex + 1).padStart(2, "0")} / ${String(
        this.locks.length
      ).padStart(2, "0")}`,
      x + 14,
      y + 22
    );
    textStyle(NORMAL);

    if (lock) {
      fill(124, 200, 255);
      textSize(9);
      textAlign(RIGHT, TOP);
      text(lock.freq, x + w - 14, y + 28);
    }

    // 단계 칩
    const chipY = y + 46;
    const chipHeight = 18;
    const gap = 4;
    const chipWidth = (w - 28 - gap * 2) / 3;

    for (let i = 0; i < RADIO_STEP_LABELS.length; i++) {
      const chipX = x + 14 + i * (chipWidth + gap);
      const isDone = i < this.stepIndex || this.state === "victory";
      const isActive = i === this.stepIndex && this.state !== "victory";

      noStroke();
      fill(
        isDone
          ? color(90, 200, 150, 60)
          : isActive
          ? color(124, 156, 255, 70)
          : color(255, 255, 255, 8)
      );
      rect(chipX, chipY, chipWidth, chipHeight, 6);

      if (isActive) {
        noFill();
        stroke(160, 185, 255, 190);
        strokeWeight(1);
        rect(chipX, chipY, chipWidth, chipHeight, 6);
      }

      noStroke();
      fill(
        isDone
          ? color(140, 240, 190)
          : isActive
          ? color(210, 225, 255)
          : color(120, 128, 145)
      );
      textSize(8);
      textAlign(CENTER, CENTER);
      text(RADIO_STEP_LABELS[i], chipX + chipWidth / 2, chipY + chipHeight / 2);
    }

    // 하단 상태
    if (this.step === "pulse" && this.state === "playing") {
      const label = `PULSE  ${this.pulseCount} / ${lock.pulses}`;
      fill(190, 205, 230);
      textSize(9);
      textAlign(LEFT, CENTER);
      text(label, x + 14, y + 77);

      // 남은 시간 게이지
      const remaining = Math.max(
        0,
        (this.pulseDeadline - performance.now()) / RADIO_PULSE_WINDOW
      );
      noStroke();
      fill(255, 255, 255, 12);
      rect(x + 14, y + 85, w - 28, 2, 1);
      fill(124, 200, 255, 200);
      rect(x + 14, y + 85, (w - 28) * remaining, 2, 1);
    } else {
      fill(120, 128, 145);
      textSize(9);
      textAlign(LEFT, CENTER);
      text("왼손 1–5 · 필터 선택", x + 14, y + 77);
    }
  }

  drawSignalPanel() {
    const x = 238;
    const y = 12;
    const w = 386;
    const h = 92;

    noStroke();
    fill(10, 12, 18, 215);
    rect(x, y, w, h, 14);

    fill(135, 145, 165);
    textSize(9);
    textAlign(LEFT, TOP);
    text("INCOMING TRANSMISSION", x + 14, y + 9);

    fill(120, 128, 145);
    textSize(9);
    textAlign(RIGHT, TOP);
    text("TARGET SIGNAL", x + w - 14, y + 9);

    if (this.lock) {
      this.drawWaveform(x + 14, y + 22, w - 28, 38, this.lock.effect);
    }

    const colors = {
      info: [150, 180, 235],
      success: [130, 240, 185],
      error: [255, 135, 155],
    };
    const messageColor = colors[this.messageType] ?? colors.info;

    fill(messageColor);
    textSize(10);
    textAlign(LEFT, CENTER);
    text(this.message, x + 14, y + 74);

    // 성공/실패 플래시 테두리
    if (performance.now() < this.flashUntil) {
      noFill();
      stroke(
        this.messageType === "error"
          ? color(255, 120, 145, 200)
          : color(130, 240, 185, 200)
      );
      strokeWeight(2);
      rect(x, y, w, h, 14);
    }
  }

  drawWaveform(x, y, w, h, effect) {
    const t = millis() * 0.003;
    const midY = y + h / 2;
    const flash = performance.now() < this.flashUntil;
    const baseColor = flash ? [150, 240, 190] : [124, 200, 255];

    // 기준선
    stroke(255, 255, 255, 20);
    strokeWeight(1);
    line(x, midY, x + w, midY);

    const layers = effect === 3 ? 3 : effect === 4 ? 3 : 1;

    for (let layer = 0; layer < layers; layer++) {
      const alpha = 220 - layer * 65;
      stroke(baseColor[0], baseColor[1], baseColor[2], alpha);
      strokeWeight(1.5 - layer * 0.3);
      noFill();

      beginShape();
      for (let i = 0; i <= 64; i++) {
        const nx = (i / 64) * 2 - 1;
        let value =
          Math.sin(nx * 6 + t * 2 + layer * 0.6) * 0.55 +
          Math.sin(nx * 15 - t * 1.4) * 0.2;

        if (effect === 1) {
          value = Math.tanh(value * 2.2) * 0.85;
        } else if (effect === 2) {
          value = Math.tanh(value * 5) * 0.95;
          value += (Math.random() - 0.5) * 0.08;
        } else if (effect === 3) {
          value = Math.sin(nx * 6 + t * 2 - layer * 0.9) * 0.45;
          value *= 1 - layer * 0.28;
        } else if (effect === 4) {
          value =
            Math.sin(nx * 5 + t * 1.4 + layer) * 0.35 +
            (Math.random() - 0.5) * 0.3;
        }

        vertex(x + (i / 64) * w, midY + value * h * 0.42);
      }
      endShape();
    }
  }

  drawVictory() {
    fill(5, 8, 14, 220);
    noStroke();
    rect(0, 0, width, height);

    const panelWidth = 440;
    const panelHeight = 236;
    const x = (width - panelWidth) / 2;
    const y = (height - panelHeight) / 2;

    fill(12, 16, 26, 245);
    rect(x, y, panelWidth, panelHeight, 18);

    noFill();
    stroke(120, 220, 190, 160);
    strokeWeight(1.5);
    rect(x, y, panelWidth, panelHeight, 18);

    fill(120, 240, 190);
    textSize(22);
    textStyle(BOLD);
    textAlign(CENTER, TOP);
    text("SIGNAL DECODED", width / 2, y + 32);
    textStyle(NORMAL);

    fill(150, 165, 190);
    textSize(11);
    textAlign(CENTER, TOP);
    text("SIGNAL LOCK 03 / 03 — ALL BULKHEADS OPEN", width / 2, y + 66);

    fill(220, 230, 245);
    textSize(14);
    text("“우리는 너희의 노래를 들었다.”", width / 2, y + 96);

    fill(160, 175, 200);
    textSize(11);
    const seconds = Math.max(
      1,
      Math.round((this.finishedAt - this.startedAt) / 1000)
    );
    text(
      `TIME ${seconds}s   ·   ATTEMPTS ${this.attempts}   ·   STATIC ${this.wrong}`,
      width / 2,
      y + 138
    );

    fill(120, 200, 255);
    textSize(11);
    text("R 키로 다시 수신하기", width / 2, y + 190);
  }
}
