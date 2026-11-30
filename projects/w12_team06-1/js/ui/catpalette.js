// 오른쪽 아래 빈 공간의 고양이 버튼. 고양이를 부르는 유일한 입구다.

import { bitmapToCanvas } from '../bitmap.js';
import { element, canvasFor } from './dom.js';
import { CAT_ICON } from '../cat.js';

const LABELS = {
  idle: '고양이 부르기',
  busy: '그리는 중…',
  linger: '고양이 보내기',
  leaving: '돌아가는 중…',
};

export function createCatPalette(el, { onToggle }) {
  const icon = canvasFor(CAT_ICON, bitmapToCanvas);
  const label = element('span', 'cat-label', LABELS.idle);
  const key = element('span', 'cat-key', 'C');

  el.append(icon, label, key);
  el.title = '고양이를 부르면 그림을 그리고 캔버스에 앉아서 방해해요. 다시 누르면 보내요';
  el.setAttribute('role', 'button');

  el.addEventListener('click', () => {
    if (el.classList.contains('busy')) return;
    onToggle();
  });

  return {
    setStatus(status) {
      // 그리는 중/돌아가는 중에만 버튼을 잠근다. 앉아 있을 때는 눌러서 보낼 수 있다.
      el.classList.toggle('busy', status === 'busy' || status === 'leaving');
      label.textContent = LABELS[status];
    },
  };
}
