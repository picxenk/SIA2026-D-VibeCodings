// 하단의 "MIDI" 탭. 그림을 노트로 바꿔 피아노롤로 보여주고,
// 미리듣기와 .mid 내보내기를 담당한다.

import { Bitmap, BLACK, bitmapToCanvas } from '../bitmap.js';
import {
  imageToNotes,
  notesToMidi,
  midiFileName,
  NOTE_NAMES,
  SCALE_LABELS,
  LOW_PITCH,
  HIGH_PITCH,
  STEPS_PER_BAR,
} from '../midi.js';
import { playNotes } from '../audio.js';
import { element } from './dom.js';

const ROLL_WIDTH = 150;
const ROLL_HEIGHT = 26;

const SCALE_CHOICES = ['pentatonic', 'minor', 'major', 'chromatic'];
const BAR_CHOICES = [1, 2, 4, 8];
const BPM_CHOICES = [80, 90, 100, 110, 120, 128, 140, 160];

function makeCanvas(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

function makeSelect(label, choices, value, width, onChange) {
  const field = element('span', 'midi-field');
  field.title = label;

  const caption = element('span', 'midi-label', label);
  const select = document.createElement('select');
  select.className = 'midi-select';
  select.style.width = `${width}px`;

  for (const choice of choices) {
    const option = document.createElement('option');
    option.value = String(choice.value);
    option.textContent = choice.label;
    select.append(option);
  }
  select.value = String(value);
  select.addEventListener('change', () => onChange(select.value));

  field.append(caption, select);
  return field;
}

export function createMidiPalette(page, { getBitmap }) {
  const options = { scale: 'pentatonic', root: 0, bars: 4, bpm: 120 };
  let notes = [];
  let preview = null;
  let raf = 0;
  let statusTimer = 0;

  const roll = makeCanvas(ROLL_WIDTH, ROLL_HEIGHT);
  roll.className = 'midi-roll';
  roll.title = '생성된 노트 미리보기';

  const controls = element('div', 'midi-controls');
  const row1 = element('div', 'midi-row');
  const row2 = element('div', 'midi-row');

  const scaleField = makeSelect(
    'SCALE',
    SCALE_CHOICES.map((id) => ({ value: id, label: SCALE_LABELS[id] })),
    options.scale,
    46,
    (value) => updateOption('scale', value),
  );
  const keyField = makeSelect(
    'KEY',
    NOTE_NAMES.map((name, i) => ({ value: i, label: name })),
    options.root,
    30,
    (value) => updateOption('root', Number(value)),
  );
  const barsField = makeSelect(
    'BARS',
    BAR_CHOICES.map((bars) => ({ value: bars, label: String(bars) })),
    options.bars,
    28,
    (value) => updateOption('bars', Number(value)),
  );
  const bpmField = makeSelect(
    'BPM',
    BPM_CHOICES.map((bpm) => ({ value: bpm, label: String(bpm) })),
    options.bpm,
    34,
    (value) => updateOption('bpm', Number(value)),
  );

  const playButton = element('button', 'midi-button', '▶ PLAY');
  playButton.type = 'button';
  playButton.title = '현재 설정으로 미리듣기';
  const exportButton = element('button', 'midi-button', '↓ .MID');
  exportButton.type = 'button';
  exportButton.title = 'Ableton Live로 드래그할 MIDI 파일 내려받기';
  const status = element('span', 'midi-status');

  row1.append(scaleField, keyField, barsField, bpmField);
  row2.append(playButton, exportButton, status);
  controls.append(row1, row2);
  page.append(roll, controls);

  // ---------- 상태 표시 ----------

  function setStatus(text) {
    clearTimeout(statusTimer);
    status.textContent = text;
  }

  function flash(text) {
    setStatus(text);
    statusTimer = setTimeout(() => setStatus(`${notes.length} NOTES`), 1800);
  }

  // ---------- 미리보기 그리기 ----------

  function drawRoll(progress = -1) {
    const bmp = new Bitmap(ROLL_WIDTH, ROLL_HEIGHT);
    const steps = options.bars * STEPS_PER_BAR;

    // 마디 눈금은 점선, 박 눈금은 위/아래 1px만 찍어 노트가 잘 보이게 한다.
    for (let step = 4; step < steps; step += 4) {
      const x = Math.round((step / steps) * (ROLL_WIDTH - 1));
      if (step % STEPS_PER_BAR === 0) {
        for (let y = 0; y < ROLL_HEIGHT; y += 3) bmp.set(x, y, BLACK);
      } else {
        bmp.set(x, 0, BLACK);
        bmp.set(x, ROLL_HEIGHT - 1, BLACK);
      }
    }

    for (const note of notes) {
      const x0 = Math.floor((note.start / steps) * ROLL_WIDTH);
      const x1 = Math.max(x0 + 1, Math.ceil((note.end / steps) * ROLL_WIDTH));
      const span = HIGH_PITCH - LOW_PITCH;
      const y = Math.round(ROLL_HEIGHT - 1 - ((note.pitch - LOW_PITCH) / span) * (ROLL_HEIGHT - 1));
      for (let x = x0; x < x1 && x < ROLL_WIDTH; x++) {
        bmp.set(x, y, BLACK);
        if (y + 1 < ROLL_HEIGHT) bmp.set(x, y + 1, BLACK);
      }
    }

    if (progress >= 0) {
      const x = Math.min(ROLL_WIDTH - 1, Math.floor(progress * ROLL_WIDTH));
      for (let y = 0; y < ROLL_HEIGHT; y++) bmp.set(x, y, BLACK);
    }

    bitmapToCanvas(bmp, roll);
  }

  // ---------- 노트 다시 뽑기 ----------

  function refresh() {
    notes = imageToNotes(getBitmap(), options);
    drawRoll();
    setStatus(`${notes.length} NOTES`);
  }

  function updateOption(key, value) {
    if (options[key] === value) return;
    stop();
    options[key] = value;
    refresh();
  }

  // ---------- 미리듣기 ----------

  function stop() {
    if (preview) {
      preview.stop();
      preview = null;
    }
    cancelAnimationFrame(raf);
    raf = 0;
    playButton.textContent = '▶ PLAY';
    drawRoll();
  }

  function togglePreview() {
    if (preview) {
      stop();
      setStatus(`${notes.length} NOTES`);
      return;
    }
    refresh();
    if (!notes.length) {
      flash('DRAW FIRST');
      return;
    }

    const handle = playNotes(notes, { bpm: options.bpm, steps: options.bars * STEPS_PER_BAR });
    preview = handle;
    playButton.textContent = '■ STOP';
    setStatus('PLAYING');

    const started = performance.now();
    const tick = () => {
      if (!preview) return;
      const progress = Math.min(1, (performance.now() - started) / handle.durationMs);
      drawRoll(progress);
      if (progress < 1) {
        raf = requestAnimationFrame(tick);
      } else {
        preview = null;
        playButton.textContent = '▶ PLAY';
        raf = 0;
        drawRoll();
        setStatus(`${notes.length} NOTES`);
      }
    };
    tick();
  }

  // ---------- 내보내기 ----------

  function exportNow() {
    stop();
    refresh();
    if (!notes.length) {
      flash('DRAW FIRST');
      return false;
    }

    const bytes = notesToMidi(notes, { bpm: options.bpm });
    const blob = new Blob([bytes], { type: 'audio/midi' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = midiFileName(options);
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    flash('SAVED');
    return true;
  }

  playButton.addEventListener('click', togglePreview);
  exportButton.addEventListener('click', exportNow);

  drawRoll();

  return { refresh, stop, exportNow };
}
