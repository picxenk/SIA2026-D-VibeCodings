import { element } from './dom.js';

let toastEl = null;
let hideTimer = 0;

// 화면 아래에 잠깐 나타나는 한 줄 알림. 연속으로 부르면 내용만 바뀐다.
export function showToast(container, text, duration = 3200) {
  if (!toastEl) toastEl = element('div', 'toast');
  toastEl.textContent = text;
  if (!toastEl.isConnected) container.append(toastEl);

  clearTimeout(hideTimer);
  hideTimer = setTimeout(() => toastEl.remove(), duration);
}
