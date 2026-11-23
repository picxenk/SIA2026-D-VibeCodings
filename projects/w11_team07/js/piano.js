/**
 * PianoKeyboard
 * ----------------------------
 * 화면 하단에 가상 피아노 건반을 그리고,
 * 손끝 좌표(x, y)로 어떤 건반을 눌렀는지 판정합니다.
 */

const WHITE_SEMITONES = [0, 2, 4, 5, 7, 9, 11];
const BLACK_AFTER = new Set([0, 2, 5, 7, 9]);
const NOTE_NAMES = [
  "C",
  "C#",
  "D",
  "D#",
  "E",
  "F",
  "F#",
  "G",
  "G#",
  "A",
  "A#",
  "B",
];

function midiToName(midi) {
  return NOTE_NAMES[midi % 12] + (Math.floor(midi / 12) - 1);
}

class PianoKeyboard {
  constructor({ x, y, width, height, startNote = 60, octaves = 2 }) {
    this.x = x;
    this.y = y;
    this.width = width;
    this.height = height;
    this.startNote = startNote;
    this.octaves = octaves;
    this.transpose = 0;
    this.pressed = new Set();

    this.whites = [];
    this.blacks = [];
    this.build();
  }

  build() {
    this.whites = [];
    this.blacks = [];

    const whiteCount = this.octaves * WHITE_SEMITONES.length;
    const keyWidth = this.width / whiteCount;
    let index = 0;

    for (let octave = 0; octave < this.octaves; octave++) {
      for (const semitone of WHITE_SEMITONES) {
        const note =
          this.startNote + octave * 12 + semitone + this.transpose;
        const white = {
          note,
          x: this.x + index * keyWidth,
          y: this.y,
          w: keyWidth,
          h: this.height,
          isBlack: false,
        };
        this.whites.push(white);

        if (BLACK_AFTER.has(semitone)) {
          const blackWidth = keyWidth * 0.62;
          this.blacks.push({
            note: note + 1,
            x: white.x + keyWidth - blackWidth / 2,
            y: this.y,
            w: blackWidth,
            h: this.height * 0.62,
            isBlack: true,
          });
        }

        index++;
      }
    }
  }

  setTranspose(semitones) {
    // 너무 멀리 이동해 음이 사라지지 않도록 2옥타브 범위로 제한
    this.transpose = Math.max(-24, Math.min(24, semitones));
    this.build();
  }

  get rangeLabel() {
    const first = this.whites[0]?.note;
    const last = this.whites[this.whites.length - 1]?.note;
    if (first === undefined) return "";
    return `${midiToName(first)}–${midiToName(last)}`;
  }

  /** 화면 좌표가 어떤 건반 위에 있는지 반환합니다. (검은 건반 우선) */
  noteAt(px, py) {
    if (
      px < this.x ||
      px > this.x + this.width ||
      py < this.y ||
      py > this.y + this.height
    ) {
      return null;
    }

    for (const key of this.blacks) {
      if (
        px >= key.x &&
        px <= key.x + key.w &&
        py >= key.y &&
        py <= key.y + key.h
      ) {
        return key.note;
      }
    }

    for (const key of this.whites) {
      if (
        px >= key.x &&
        px <= key.x + key.w &&
        py >= key.y &&
        py <= key.y + key.h
      ) {
        return key.note;
      }
    }

    return null;
  }

  setPressed(noteSet) {
    this.pressed = noteSet;
  }

  draw() {
    this.drawBackdrop();
    this.whites.forEach((key) => this.drawWhiteKey(key));
    this.blacks.forEach((key) => this.drawBlackKey(key));
  }

  drawBackdrop() {
    noStroke();
    fill(8, 10, 16, 235);
    rect(this.x, this.y - 30, this.width, this.height + 30);

    // 건반 위쪽의 은은한 하이라이트
    for (let i = 0; i < 8; i++) {
      fill(124, 156, 255, 10 - i);
      rect(this.x, this.y - 30 + i * 4, this.width, 2);
    }

    fill(180, 190, 210, 150);
    textSize(11);
    textAlign(LEFT, CENTER);
    text("PLAY ZONE", this.x + 12, this.y - 15);
  }

  drawWhiteKey(key) {
    const isPressed = this.pressed.has(key.note);
    const inset = 1.5;

    if (isPressed) {
      fill(124, 156, 255, 70);
      rect(key.x + 2, key.y - 4, key.w - 4, key.h + 4, 7, 7, 0, 0);
    }

    noStroke();
    fill(isPressed ? color(170, 195, 255) : color(238, 241, 248));
    rect(
      key.x + inset,
      key.y,
      key.w - inset * 2,
      key.h - 4,
      5,
      5,
      8,
      8
    );

    // 아래쪽 그라데이션 느낌의 음영
    fill(0, 0, 0, isPressed ? 8 : 14);
    rect(key.x + inset, key.y + key.h - 26, key.w - inset * 2, 22, 0, 0, 8, 8);

    if (key.note % 12 === 0) {
      fill(70, 78, 94);
      textSize(10);
      textAlign(CENTER, BOTTOM);
      text(midiToName(key.note), key.x + key.w / 2, key.y + key.h - 9);
    }
  }

  drawBlackKey(key) {
    const isPressed = this.pressed.has(key.note);
    const inset = 1;

    if (isPressed) {
      fill(124, 156, 255, 90);
      rect(key.x - 3, key.y - 3, key.w + 6, key.h + 6, 6, 6, 4, 4);
    }

    noStroke();
    fill(isPressed ? color(96, 126, 210) : color(22, 25, 33));
    rect(key.x + inset, key.y, key.w - inset * 2, key.h, 4, 4, 6, 6);

    // 윗면 하이라이트
    fill(255, 255, 255, isPressed ? 40 : 18);
    rect(key.x + 4, key.y + 3, key.w - 8, 5, 3);
  }
}
