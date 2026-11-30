import { Bitmap, BLACK, bitmapToCanvas } from '../bitmap.js';
import { CHECK } from '../icons.js';
import { GRAY, patternAt } from '../patterns.js';
import { localPoint } from './dom.js';

const ROW_HEIGHT = 18;

// widths: [1, 2, 3, 4, 6, 8, 12, 16] 같은 크기 목록.
// 활성 도구가 크기를 쓰지 않으면 enabled = false로 그려서 클릭도 막는다.
export function createLineWidthPalette(canvas, widths, { onSelect }) {
  let enabled = true;

  canvas.addEventListener('pointerdown', (e) => {
    if (!enabled) return;
    const { y } = localPoint(canvas, e);
    const index = Math.max(0, Math.min(widths.length - 1, Math.floor(y / ROW_HEIGHT)));
    onSelect(widths[index]);
  });

  return {
    update(active, isEnabled = true) {
      enabled = isEnabled;
      canvas.classList.toggle('disabled', !isEnabled);
      const bmp = new Bitmap(canvas.width, canvas.height);
      widths.forEach((w, i) => {
        const center = i * ROW_HEIGHT + ROW_HEIGHT / 2;
        const top = center - (w >> 1);
        for (let y = 0; y < w; y++) {
          for (let x = 0; x < 30; x++) {
            const value = enabled ? BLACK : patternAt(GRAY, x + 17, y + top);
            bmp.set(17 + x, top + y, value);
          }
        }
        if (enabled && w === active) bmp.draw(CHECK, 4, center - 3);
      });
      bitmapToCanvas(bmp, canvas);
    },
  };
}
