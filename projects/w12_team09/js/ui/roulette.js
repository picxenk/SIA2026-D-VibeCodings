import { element } from './dom.js';
import { claimDialog, releaseDialog } from './dialog.js';
import { SEGMENTS, randomTopicIndex, renderWheel, topicAt } from '../roulette.js';

const TAU = Math.PI * 2;
const SPIN_MS = 3400;
const TURNS = 5;

// 비공개 주제 룰렛 대화상자.
// 바퀴에는 아무 글자도 없고, 멈춘 뒤에 당첨된 주제 하나만 공개한다.
// 그리기는 바깥(main.js)이 맡는다: onDraw(topic).
export function showRoulette(container, { onDraw }) {
  const overlay = element('div', 'overlay');
  if (!claimDialog(overlay)) return;

  const dialog = element('div', 'dialog');
  const body = element('div', 'dialog-body roulette');
  body.append(
    element('h1', '', 'AI 그림 룰렛'),
    element('p', 'hint', '12개의 주제는 비밀입니다. 룰렛을 돌려 당첨된 주제만 확인할 수 있어요.'),
  );

  const stage = element('div', 'roulette-stage');
  const wheel = document.createElement('canvas');
  wheel.width = wheel.height = 160;
  wheel.className = 'roulette-wheel';
  wheel.setAttribute('aria-hidden', 'true');
  stage.append(wheel);

  const verdict = element('p', 'roulette-verdict', '??? — 아직 비밀');
  verdict.setAttribute('aria-live', 'polite');

  const actions = element('div', 'roulette-actions');
  const spinButton = element('button', 'button', '돌리기');
  const drawButton = element('button', 'button', 'AI에게 그리기');
  const closeButton = element('button', 'button', '닫기');
  for (const button of [spinButton, drawButton, closeButton]) button.type = 'button';
  drawButton.disabled = true;
  actions.append(drawButton, spinButton, closeButton);

  body.append(stage, verdict, actions);
  dialog.append(body);
  overlay.append(dialog);
  container.append(overlay);

  let rotation = 0;
  let spinning = false;
  let winner = -1;
  let closed = false;

  renderWheel(wheel, rotation);

  function spin() {
    if (spinning) return;
    spinning = true;
    winner = randomTopicIndex();

    spinButton.disabled = true;
    drawButton.disabled = true;
    closeButton.disabled = true;
    verdict.classList.remove('won');
    verdict.textContent = '룰렛이 도는 중…';

    const segAngle = TAU / SEGMENTS;
    const start = rotation;
    const base = ((start % TAU) + TAU) % TAU;
    const target = (TAU - ((winner + 0.5) * segAngle) % TAU) % TAU;
    let delta = target - base;
    if (delta < 0) delta += TAU;
    const total = TAU * TURNS + delta;
    const startedAt = performance.now();

    function step(now) {
      if (closed) return;
      const t = Math.min(1, (now - startedAt) / SPIN_MS);
      const eased = 1 - Math.pow(1 - t, 4);
      rotation = start + total * eased;
      renderWheel(wheel, rotation, t < 1 ? -1 : winner);

      if (t < 1) {
        requestAnimationFrame(step);
        return;
      }
      spinning = false;
      reveal();
    }
    requestAnimationFrame(step);
  }

  function reveal() {
    verdict.textContent = `당첨! “${topicAt(winner)}”`;
    verdict.classList.add('won');
    spinButton.textContent = '한 번 더';
    spinButton.disabled = false;
    drawButton.disabled = false;
    closeButton.disabled = false;
  }

  function close() {
    if (closed) return;
    closed = true;
    overlay.remove();
    document.removeEventListener('keydown', onKey, true);
    releaseDialog(overlay);
  }

  function onKey(e) {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      close();
    }
  }

  spinButton.addEventListener('click', spin);
  drawButton.addEventListener('click', () => {
    if (winner < 0 || spinning) return;
    const topic = topicAt(winner);
    close();
    onDraw(topic);
  });
  closeButton.addEventListener('click', close);
  document.addEventListener('keydown', onKey, true);
}
