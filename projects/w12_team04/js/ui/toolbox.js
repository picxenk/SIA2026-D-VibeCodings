import { bitmapToCanvas } from '../bitmap.js';
import { toolIcon } from '../icons.js';
import { element, canvasFor } from './dom.js';

// layout: [['lasso', 'select'], ...] — 2열 배치
export function createToolbox(el, layout, { onSelect, onDoubleClick }) {
  const cells = new Map();

  for (const row of layout) {
    for (const name of row) {
      const cell = element('div', 'tool');
      if (name === 'voice') {
        // 도구가 아니라 명령 버튼이라 두 칸을 다 쓰고 아이콘을 가운데 둔다.
        cell.classList.add('wide');
        cell.title = '음성 지우개 (V)';
      }
      cell.append(canvasFor(toolIcon(name), bitmapToCanvas));
      cell.addEventListener('pointerdown', () => onSelect(name));
      cell.addEventListener('dblclick', () => onDoubleClick(name));
      el.append(cell);
      cells.set(name, cell);
    }
  }

  return {
    // commandActive: 도구가 아닌 명령 버튼(음성)의 켜짐 상태
    update(active, commandActive) {
      for (const [name, cell] of cells) {
        cell.classList.toggle('selected', name === active || name === commandActive);
      }
    },
  };
}
