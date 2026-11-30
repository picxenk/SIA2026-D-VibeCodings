// 그림(1-bit 비트맵)을 16분음표 그리드의 노트 목록으로 바꾸고,
// 그 노트를 표준 MIDI 파일(.mid)로 인코딩한다. 외부 라이브러리를 쓰지 않는다.
//
// 변환 규칙: 캔버스를 왼쪽→오른쪽으로 steps개 열로 나눠 스캔한다.
//   x(열)      → 시작 시점 (16분음표 단위)
//   y(세로 위치) → 음높이 (위쪽이 높은 음, 선택한 스케일로 스냅)
//   세로로 이어진 검은 픽셀 덩어리 → 하나의 음. 여러 덩어리면 화음.
//   선 두께와 주변 밀도 → 벨로시티.

import { BLACK } from './bitmap.js';

export const STEPS_PER_BAR = 16; // 4/4 기준 한 마디 = 16분음표 16개
export const PPQ = 480; // 한 박(4분음표)당 tick
export const TICKS_PER_STEP = PPQ / 4; // 16분음표 = 120 tick
export const LOW_PITCH = 48; // C3
export const HIGH_PITCH = 84; // C6

export const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

// 반음 오프셋. Ableton 사용자에게 익숙한 이름으로.
export const SCALES = {
  pentatonic: [0, 3, 5, 7, 10], // 마이너 펜타토닉
  minor: [0, 2, 3, 5, 7, 8, 10],
  major: [0, 2, 4, 5, 7, 9, 11],
  chromatic: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
};

export const SCALE_LABELS = {
  pentatonic: 'PENTA',
  minor: 'MINOR',
  major: 'MAJOR',
  chromatic: 'CHROM',
};

// 선택한 조성/스케일에서 사용할 수 있는 MIDI 음들을 낮은 순서로 모은다.
function scalePitches(root, scaleName) {
  const offsets = SCALES[scaleName] || SCALES.chromatic;
  const pitches = [];
  for (let pitch = LOW_PITCH; pitch <= HIGH_PITCH; pitch++) {
    const pc = ((pitch % 12) - root + 12) % 12;
    if (offsets.includes(pc)) pitches.push(pitch);
  }
  return pitches;
}

function pitchForY(y, height, pitches) {
  const t = 1 - Math.min(1, Math.max(0, y / (height - 1)));
  return pitches[Math.round(t * (pitches.length - 1))];
}

// 세로줄 하나가 검은 픽셀을 포함하는가 (열 폭 전체를 OR).
function columnHasBlack(bitmap, x0, x1, y) {
  for (let x = x0; x < x1; x++) {
    if (bitmap.get(x, y) === BLACK) return true;
  }
  return false;
}

// 음 하나 주변의 검은 픽셀 밀도 (0..1). 두꺼운 선/채운 영역일수록 크다.
function densityAround(bitmap, x0, x1, centerY, radius) {
  let black = 0;
  let total = 0;
  for (let y = centerY - radius; y <= centerY + radius; y++) {
    for (let x = x0; x < x1; x++) {
      total++;
      if (bitmap.get(x, y) === BLACK) black++;
    }
  }
  return total ? black / total : 0;
}

/**
 * 그림을 노트 배열로 변환한다.
 * @returns {{ pitch:number, start:number, end:number, velocity:number }[]}
 *          start/end는 16분음표 단위 (end는 exclusive).
 */
export function imageToNotes(bitmap, { bars = 4, root = 0, scale = 'pentatonic' } = {}) {
  const steps = Math.max(1, bars * STEPS_PER_BAR);
  const pitches = scalePitches(root, scale);
  const width = bitmap.width;
  const height = bitmap.height;
  const done = [];
  const active = new Map(); // pitch → note

  for (let step = 0; step < steps; step++) {
    const x0 = Math.floor((step * width) / steps);
    const x1 = Math.max(x0 + 1, Math.floor(((step + 1) * width) / steps));

    // 이 열에서 세로로 이어진 검은 구간들을 찾는다.
    const runs = [];
    let runStart = -1;
    for (let y = 0; y <= height; y++) {
      const black = y < height && columnHasBlack(bitmap, x0, x1, y);
      if (black && runStart < 0) runStart = y;
      else if (!black && runStart >= 0) {
        runs.push([runStart, y - 1]);
        runStart = -1;
      }
    }

    // 동시에 너무 많은 음이 생기지 않도록 두꺼운 구간부터 최대 8개.
    runs.sort((a, b) => b[1] - b[0] - (a[1] - a[0]));

    // 같은 음높이로 스냅된 구간은 하나로 합치고, 더 센 벨로시티를 남긴다.
    const current = new Map();
    for (const [y0, y1] of runs.slice(0, 8)) {
      const pitch = pitchForY((y0 + y1) / 2, height, pitches);
      const thickness = y1 - y0 + 1;
      const density = densityAround(bitmap, x0, x1, Math.round((y0 + y1) / 2), 2);
      const velocity = Math.max(1, Math.min(127, Math.round(64 + thickness * 6 + density * 40)));
      const previous = current.get(pitch);
      if (!previous || velocity > previous.velocity) {
        current.set(pitch, { pitch, start: step, end: step + 1, velocity });
      }
    }

    // 이전 열에서 이어지던 음은 길이를 늘리고, 사라진 음은 마감한다.
    for (const [pitch, note] of active) {
      const candidate = current.get(pitch);
      if (candidate) {
        note.end = step + 1;
        note.velocity = Math.max(note.velocity, candidate.velocity);
      } else {
        done.push(note);
        active.delete(pitch);
      }
    }
    for (const [pitch, note] of current) {
      if (!active.has(pitch)) active.set(pitch, note);
    }
  }

  done.push(...active.values());
  done.sort((a, b) => a.start - b.start || a.pitch - b.pitch);
  return done;
}

// ---------- MIDI 파일 인코딩 ----------

function vlq(value) {
  const bytes = [value & 0x7f];
  value >>= 7;
  while (value > 0) {
    bytes.unshift((value & 0x7f) | 0x80);
    value >>= 7;
  }
  return bytes;
}

function ascii(text) {
  return [...text].map((char) => char.charCodeAt(0) & 0x7f);
}

/**
 * 노트 배열을 표준 MIDI 파일(SMF format 0)로 만든다.
 * @returns {Uint8Array}
 */
export function notesToMidi(notes, { bpm = 120, program = 0, name = 'PicoPaint' } = {}) {
  const events = [];
  const add = (tick, order, data) => events.push({ tick, order, data });

  for (const note of notes) {
    const startTick = note.start * TICKS_PER_STEP;
    const endTick = Math.max(startTick + 1, note.end * TICKS_PER_STEP);
    add(startTick, 1, [0x90, note.pitch, Math.max(1, Math.min(127, note.velocity))]);
    add(endTick, 0, [0x80, note.pitch, 0]);
  }
  // 같은 tick에서는 note-off가 note-on보다 먼저 오도록 정렬한다.
  events.sort((a, b) => a.tick - b.tick || a.order - b.order);

  const track = [];
  const write = (delta, data) => track.push(...vlq(delta), ...data);

  // 트랙 이름 + 템포 + 프로그램(0 = 피아노)
  write(0, [0xff, 0x03, ...vlq(name.length), ...ascii(name)]);
  const microsPerBeat = Math.round(60000000 / bpm);
  write(0, [0xff, 0x51, 0x03, (microsPerBeat >> 16) & 0xff, (microsPerBeat >> 8) & 0xff, microsPerBeat & 0xff]);
  write(0, [0xc0, program & 0x7f]);

  let lastTick = 0;
  for (const event of events) {
    write(event.tick - lastTick, event.data);
    lastTick = event.tick;
  }
  write(0, [0xff, 0x2f, 0x00]);

  const bytes = [
    ...ascii('MThd'), 0, 0, 0, 6,
    0, 0, // format 0
    0, 1, // 트랙 1개
    (PPQ >> 8) & 0xff, PPQ & 0xff,
    ...ascii('MTrk'),
    (track.length >>> 24) & 0xff,
    (track.length >>> 16) & 0xff,
    (track.length >>> 8) & 0xff,
    track.length & 0xff,
    ...track,
  ];
  return new Uint8Array(bytes);
}

export function midiFileName({ bars, root, scale }) {
  const key = NOTE_NAMES[root].replace('#', 'sharp');
  return `picopaint-${key}-${scale}-${bars}bar.mid`;
}
