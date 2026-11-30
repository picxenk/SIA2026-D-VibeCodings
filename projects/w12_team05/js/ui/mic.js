import { Bitmap, BLACK, bitmapToCanvas } from '../bitmap.js';
import { MIC_ICON } from '../icons.js';
import { LIGHT, patternAt } from '../patterns.js';
import { element, canvasFor } from './dom.js';

const SEGMENTS = 8;
const PITCH = 3;
const BAR_HEIGHT = 2;

export function createMicPalette(el, { onToggle, onToggleDraw, onToggleWind }) {
  const label = element('div', 'mic-label', 'MIC');

  const button = element('div', 'mic-button');
  button.title = '마이크 켜기/끄기';
  button.append(canvasFor(MIC_ICON, bitmapToCanvas));
  button.addEventListener('pointerdown', onToggle);

  const meter = document.createElement('canvas');
  meter.className = 'mic-meter';
  meter.width = 44;
  meter.height = SEGMENTS * PITCH;
  meter.title = '입력 소리 크기';

  const drawButton = element('div', 'mic-draw', 'DRAW');
  drawButton.title = '소리로 그리기 (마우스 위치에 소리만큼 점 뿌리기)';
  drawButton.addEventListener('pointerdown', onToggleDraw);

  const windButton = element('div', 'mic-wind', 'WIND');
  windButton.title = '바람 (소리 크기만큼 마우스 주변 그림 번지기)';
  windButton.addEventListener('pointerdown', onToggleWind);

  el.append(label, button, meter, drawButton, windButton);

  let level = 0;

  function paintMeter() {
    const bmp = new Bitmap(meter.width, meter.height);
    for (let i = 0; i < SEGMENTS; i++) {
      const y = meter.height - (i + 1) * PITCH;
      const active = level * SEGMENTS > i;
      for (let yy = 0; yy < BAR_HEIGHT; yy++) {
        for (let x = 0; x < meter.width; x++) {
          // 꺼진 칸은 옅은 디더, 켜진 칸은 검정
          bmp.set(x, y + yy, active ? BLACK : patternAt(LIGHT, x, y + yy));
        }
      }
    }
    bitmapToCanvas(bmp, meter);
  }

  paintMeter();

  return {
    setLevel(value) {
      if (Math.abs(value - level) < 0.01 && value !== 0) return;
      level = value;
      paintMeter();
    },
    setListening(on) {
      button.classList.toggle('listening', on);
      button.title = on ? '마이크 끄기' : '마이크 켜기';
    },
    setDraw(on) {
      drawButton.classList.toggle('on', on);
    },
    setWind(on) {
      windButton.classList.toggle('on', on);
    },
    setBlowing(on) {
      el.classList.toggle('blowing', on);
      label.textContent = on ? 'BLOW' : 'MIC';
    },
  };
}
