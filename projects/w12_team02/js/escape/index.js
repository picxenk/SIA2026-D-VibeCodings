// 휴식 알림 + 도망 모드 + 관리자 상태 관리.
//
//   idle    : 아직 그림을 시작하지 않음
//   working : 캔버스에서 그림을 그리는 중 (작업 시간 누적)
//   ready   : 제한 시간 초과 → "TAKE A BREAK" 버튼만 나타난 상태
//   escape  : 사용자가 버튼을 눌러 도구 아이콘이 도망다니는 상태
//   manager : REST를 이행하지 않아 관리자가 문을 열고 들어온 상태
//
// 제한 시간이 지나도 도망 모드는 절대 자동으로 켜지지 않는다.
// 반드시 사용자가 버튼을 눌러야 시작된다.

import { CONFIG, workDuration, managerGrace } from './config.js';
import { createIconFlock } from './engine.js';
import { createManager } from './manager.js';

const READY_LABEL = 'TAKE A BREAK';
const STOP_LABEL = 'END BREAK';

// 관리자가 커서를 붙잡고 있는 동안 통과시키지 않을 입력.
const LOCKED_EVENTS = [
  'pointerdown',
  'pointermove',
  'pointerup',
  'pointercancel',
  'mousedown',
  'mousemove',
  'mouseup',
  'click',
  'dblclick',
  'contextmenu',
  'wheel',
];

export function createBreakSystem(appEl) {
  const menubar = document.getElementById('menubar');
  const toolbox = document.getElementById('toolbox');
  const view = document.getElementById('view');

  const flock = createIconFlock(appEl, toolbox, [...toolbox.querySelectorAll('.tool')]);
  const manager = createManager(appEl, view);

  // ---------- 버튼 ----------

  const panel = document.createElement('div');
  panel.id = 'break-system';

  const restLabel = document.createElement('span');
  restLabel.className = 'rest-label';
  restLabel.hidden = true;

  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'break-button';
  button.textContent = READY_LABEL;
  button.title = '잠깐 쉬어 가세요';
  button.hidden = true;

  panel.append(restLabel, button);
  menubar.append(panel);

  // ---------- 상태 ----------

  let phase = 'idle';
  let workStartedAt = 0;
  let breakStartedAt = 0;
  let lastInputAt = 0;
  let lastRestText = '';
  let inputLocked = false;

  // 마지막으로 본 커서 위치 (#app 좌표). 관리자가 붙잡을 지점.
  const pointer = { x: 256, y: 147, seen: false };

  function showReady() {
    phase = 'ready';
    CONFIG.ESCAPE_MODE = false;
    button.textContent = READY_LABEL;
    button.title = '잠깐 쉬어 가세요';
    button.hidden = false;
  }

  function startBreak() {
    if (phase !== 'ready') return;
    phase = 'escape';
    CONFIG.ESCAPE_MODE = true;

    button.textContent = STOP_LABEL;
    button.title = '휴식 모드를 끝내고 원래대로 돌아갑니다';
    restLabel.hidden = false;

    lastInputAt = performance.now();
    breakStartedAt = lastInputAt;
    updateRest(CONFIG.REST_DURATION);
    flock.start();
  }

  // 휴식이 끝났을 때(20초 무입력, 또는 관리자의 강제 휴식) 공통 마무리.
  function finishBreak() {
    if (phase !== 'escape' && phase !== 'manager') return;
    phase = 'idle';
    CONFIG.ESCAPE_MODE = false;
    workStartedAt = 0;

    button.hidden = true;
    restLabel.hidden = true;
    lastRestText = '';

    unlockInput();
    flock.stop();
  }

  // 사용자가 휴식을 건너뛰려 할 때 관리자를 부른다.
  function skipBreak() {
    if (phase !== 'escape') return;
    if (CONFIG.MANAGER_ENABLED && CONFIG.MANAGER_ON_END_BREAK) summonManager();
    else finishBreak();
  }

  button.addEventListener('click', () => {
    if (phase === 'ready') startBreak();
    else if (phase === 'escape') skipBreak();
  });

  // ---------- 관리자 ----------

  function summonManager() {
    if (phase !== 'escape' || manager.isActive()) return;
    phase = 'manager';
    CONFIG.ESCAPE_MODE = false;

    button.hidden = true;
    restLabel.hidden = false;
    lastRestText = '';
    restLabel.textContent = 'REST!';

    const start = pointer.seen ? { x: pointer.x, y: pointer.y } : { x: 256, y: 147 };

    manager.summon(start, {
      onGrab() {
        // 잡히는 순간부터 마우스 입력이 먹통이 된다. 아이콘도 제자리로.
        lockInput();
        view.dispatchEvent(new PointerEvent('pointerleave'));
        flock.stop();
      },
      onRelease() {
        unlockInput();
      },
      onDone() {
        finishBreak();
      },
    });
  }

  // ---------- 입력 잠금 ----------

  function blockInput(e) {
    if (!inputLocked) return;
    e.preventDefault();
    e.stopImmediatePropagation();
  }

  function lockInput() {
    if (inputLocked) return;
    inputLocked = true;
    appEl.classList.add('manager-lock');
    for (const type of LOCKED_EVENTS) {
      window.addEventListener(type, blockInput, { capture: true, passive: false });
    }
  }

  function unlockInput() {
    if (!inputLocked) return;
    inputLocked = false;
    appEl.classList.remove('manager-lock');
    for (const type of LOCKED_EVENTS) {
      window.removeEventListener(type, blockInput, { capture: true });
    }
  }

  // ---------- 휴식 카운트다운 ----------

  function updateRest(remaining) {
    const seconds = Math.ceil(remaining / 1000);
    const text = `REST ${seconds}s`;
    if (text === lastRestText) return;
    lastRestText = text;
    restLabel.textContent = text;
  }

  // ---------- 입력 감지 ----------

  // 도망 모드 중에는 마우스·키보드가 조용해야 휴식이 인정된다.
  function noteInput() {
    if (phase === 'escape') lastInputAt = performance.now();
  }

  function trackPointer(e) {
    const rect = appEl.getBoundingClientRect();
    if (!rect.width) return;
    const scale = rect.width / 512;
    pointer.x = (e.clientX - rect.left) / scale;
    pointer.y = (e.clientY - rect.top) / scale;
    pointer.seen = true;
  }

  window.addEventListener('pointermove', trackPointer, { passive: true, capture: true });
  window.addEventListener('pointermove', noteInput, { passive: true, capture: true });
  window.addEventListener('pointerdown', noteInput, { passive: true, capture: true });
  window.addEventListener('wheel', noteInput, { passive: true, capture: true });
  window.addEventListener('keydown', noteInput, { capture: true });

  // 캔버스에 처음 그리기 시작한 순간부터 작업 시간을 잰다.
  view.addEventListener('pointerdown', () => {
    if (phase !== 'idle') return;
    phase = 'working';
    workStartedAt = performance.now();
  });

  // ---------- 타이머 루프 ----------

  function tick(now) {
    if (phase === 'working' && now - workStartedAt >= workDuration()) showReady();

    if (phase === 'escape') {
      const remaining = Math.max(0, CONFIG.REST_DURATION - (now - lastInputAt));
      updateRest(remaining);

      if (remaining <= 0) {
        finishBreak();
      } else if (
        CONFIG.MANAGER_ENABLED &&
        now - breakStartedAt >= CONFIG.REST_DURATION + managerGrace()
      ) {
        // 20초를 채우지 못한 채 계속 움직이고 있다 → 관리자 등장
        summonManager();
      }
    }

    requestAnimationFrame(tick);
  }

  requestAnimationFrame(tick);

  return {
    startBreak,
    skipBreak,
    summonManager,
    get phase() {
      return phase;
    },
  };
}
