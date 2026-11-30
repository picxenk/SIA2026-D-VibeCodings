import { bitmapToCanvas } from '../bitmap.js';
import { element, canvasFor } from './dom.js';

// 무늬 팔레트 옆의 작은 버튼 세 개: 분무기, 양동이, 수건 든 사람.
export function createEffectPalette(el, items) {
  const cells = new Map();

  for (const { name, icon, title, action } of items) {
    const cell = element('div', 'effect');
    cell.title = title;
    cell.append(canvasFor(icon, bitmapToCanvas));
    cell.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      action();
    });
    el.append(cell);
    cells.set(name, cell);
  }

  return {
    setBusy(name) {
      for (const [key, cell] of cells) cell.classList.toggle('selected', key === name);
    },
  };
}
