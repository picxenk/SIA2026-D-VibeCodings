// 휴식을 거부한 사용자 앞에 나타나는 "관리자".
//
// 캔버스 왼쪽 벽의 문이 열리고, 1-bit 관리자가 걸어 들어와 목줄로
// 마우스 커서를 붙잡는다. 붙잡힌 동안 사용자는 그림을 그릴 수 없고,
// 커서는 제자리에 고정된 것처럼 보인다. 잠시 후 목줄을 풀고 돌아간다.
//
// 모든 좌표는 #app 기준(512×342)이고, overlay 캔버스에만 그리므로
// 문서 픽셀(그림 데이터)은 전혀 건드리지 않는다.

import { CONFIG } from './config.js';

const APP_WIDTH = 512;
const APP_HEIGHT = 342;
const DOOR_W = 24;
const DOOR_H = 54;
const MANAGER_W = 14;
const MANAGER_H = 28;

// 3×5 픽셀 글꼴. 말풍선의 "REST!"를 안티앨리어싱 없이 그린다.
const GLYPHS = {
  R: ['110', '101', '110', '101', '101'],
  E: ['111', '100', '110', '100', '111'],
  S: ['011', '100', '010', '001', '110'],
  T: ['111', '010', '010', '010', '010'],
  '!': ['1', '1', '1', '0', '1'],
};

// 고전적인 1-bit 화살표 커서. X = 검정.
const CURSOR = [
  'X...........',
  'XX..........',
  'X.X.........',
  'X..X........',
  'X...X.......',
  'X....X......',
  'X.....X.....',
  'X......X....',
  'X.......X...',
  'X....XXXXX..',
  'X...#...#...',
  'X..#....#...',
  'X.#.........',
  'XX..........',
  'X...........',
];

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const lerp = (a, b, t) => a + (b - a) * t;
const easeOut = (t) => 1 - (1 - t) * (1 - t);

export function createManager(appEl, viewEl) {
  const canvas = document.createElement('canvas');
  canvas.id = 'manager-layer';
  canvas.width = APP_WIDTH;
  canvas.height = APP_HEIGHT;
  canvas.hidden = true;
  appEl.append(canvas);

  const ctx = canvas.getContext('2d');

  let active = false;
  let rafId = 0;
  let startedAt = 0;
  let timeline = null;
  let door = null;
  let startX = 0;
  let endX = 0;
  let managerY = 0;
  let grabPoint = { x: APP_WIDTH / 2, y: APP_HEIGHT / 2 };
  let grabber = { x: 0, y: 0 };
  let callbacks = {};
  let grabbed = false;
  let released = false;

  // ---------- 그리기 도우미 ----------

  function black() {
    ctx.fillStyle = '#000';
  }

  function white() {
    ctx.fillStyle = '#fff';
  }

  function rect(x, y, w, h) {
    ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  }

  function ink(x, y, w = 1, h = 1) {
    black();
    rect(x, y, w, h);
  }

  function outline(x, y, w, h) {
    ink(x, y, w, 1);
    ink(x, y + h - 1, w, 1);
    ink(x, y, 1, h);
    ink(x + w - 1, y, 1, h);
  }

  function clear() {
    ctx.clearRect(0, 0, APP_WIDTH, APP_HEIGHT);
  }

  // #view의 위치를 #app 좌표로 환산한다. 창 크기가 바뀌어도 매번 다시 잰다.
  function viewRect() {
    const app = appEl.getBoundingClientRect();
    const view = viewEl.getBoundingClientRect();
    const scale = app.width / APP_WIDTH || 1;
    return {
      x: (view.left - app.left) / scale,
      y: (view.top - app.top) / scale,
      w: view.width / scale,
      h: view.height / scale,
    };
  }

  // ---------- 문 ----------

  function drawDoor(open) {
    const { x, y } = door;
    const panel = Math.round((DOOR_W - 6) * (1 - clamp(open, 0, 1)));

    // 문틀과 안쪽
    white();
    rect(x, y, DOOR_W, DOOR_H);
    black();
    outline(x, y, DOOR_W, DOOR_H);
    outline(x + 2, y + 2, DOOR_W - 4, DOOR_H - 4);

    // 열린 문 안쪽은 밝은 복도, 닫힌 문은 흰 패널.
    white();
    rect(x + 3, y + 3, DOOR_W - 6, DOOR_H - 6);

    if (panel > 0) {
      white();
      rect(x + 3, y + 3, panel, DOOR_H - 6);
      black();
      outline(x + 3, y + 3, panel, DOOR_H - 6);
      ink(x + 1 + panel, y + DOOR_H / 2 - 1, 2, 2); // 손잡이
    }

    // 문이 움직이는 동안의 속도선
    if (open > 0.05 && open < 0.95) {
      ink(x + DOOR_W + 3, y + 8, 3, 1);
      ink(x + DOOR_W + 2, y + 14, 2, 1);
      ink(x + DOOR_W + 4, y + DOOR_H - 12, 3, 1);
    }
  }

  // ---------- 관리자 ----------

  // mx, my = 관리자 좌상단. walkingFrame 0/1, grabbing이면 오른팔을 뻗는다.
  function drawManagerAt(mx, my, walking, frame, grabbing) {
    const x = Math.round(mx);
    const y = Math.round(my);

    black();

    // 모자
    rect(x + 3, y, 8, 1);
    rect(x + 2, y + 1, 10, 1);

    // 머리 (실루엣) + 흰 눈
    rect(x + 4, y + 2, 6, 5);
    white();
    rect(x + 5, y + 3, 1, 1);
    rect(x + 8, y + 3, 1, 1);

    // 목과 몸통
    black();
    rect(x + 6, y + 7, 2, 1);
    rect(x + 3, y + 8, 8, 10);

    // 와이셔츠와 넥타이
    white();
    rect(x + 5, y + 8, 4, 1);
    rect(x + 6, y + 9, 2, 4);
    black();
    rect(x + 7, y + 9, 1, 4);

    // 팔
    if (grabbing) {
      rect(x + 11, y + 8, 2, 3);
      rect(x + 13, y + 10, 4, 2);
    } else {
      const swing = walking ? (frame === 0 ? 1 : 0) : 0;
      rect(x + 1, y + 9 + swing, 2, 6);
      rect(x + 11, y + 9 + (1 - swing), 2, 6);
    }

    // 다리
    if (walking) {
      if (frame === 0) {
        rect(x + 2, y + 18, 3, 6);
        rect(x + 1, y + 24, 5, 2);
        rect(x + 9, y + 18, 3, 5);
        rect(x + 8, y + 23, 4, 2);
      } else {
        rect(x + 3, y + 18, 3, 5);
        rect(x + 2, y + 23, 4, 2);
        rect(x + 8, y + 18, 3, 6);
        rect(x + 8, y + 24, 5, 2);
      }
    } else {
      rect(x + 3, y + 18, 3, 7);
      rect(x + 8, y + 18, 3, 7);
      rect(x + 2, y + 25, 4, 2);
      rect(x + 8, y + 25, 4, 2);
    }

    // 사원증
    white();
    rect(x + 4, y + 11, 1, 1);
    black();
  }

  // ---------- 목줄과 커서 ----------

  function drawLeash(hand, point, progress, grabbing) {
    const dx = point.x - hand.x;
    const dy = point.y - hand.y;
    const ex = hand.x + dx * progress;
    const ey = hand.y + dy * progress;
    const dist = Math.hypot(ex - hand.x, ey - hand.y);
    const sag = Math.min(16, dist * 0.09);
    const steps = Math.max(2, Math.ceil(dist / 2));

    black();
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const x = lerp(hand.x, ex, t);
      const y = lerp(hand.y, ey, t) + Math.sin(t * Math.PI) * sag;
      if (i % 2 === 0) rect(x, y, 1, 1);
    }

    if (grabbing) {
      // 커서 주변의 압박 표시
      ink(point.x - 6, point.y + 2, 2, 1);
      ink(point.x + 7, point.y + 4, 2, 1);
      ink(point.x - 5, point.y + 12, 2, 1);
      ink(point.x + 6, point.y + 13, 2, 1);
    }
  }

  function drawCursor(point) {
    const px = Math.round(point.x);
    const py = Math.round(point.y);

    // 흰 테두리를 먼저 깔아 어떤 배경에서도 보이게 한다.
    white();
    for (const [ox, oy] of [
      [-1, 0],
      [1, 0],
      [0, -1],
      [0, 1],
      [1, 1],
    ]) {
      for (let row = 0; row < CURSOR.length; row++) {
        for (let col = 0; col < CURSOR[row].length; col++) {
          if (CURSOR[row][col] === 'X') rect(px + col + ox, py + row + oy, 1, 1);
        }
      }
    }

    black();
    for (let row = 0; row < CURSOR.length; row++) {
      for (let col = 0; col < CURSOR[row].length; col++) {
        if (CURSOR[row][col] === 'X') rect(px + col, py + row, 1, 1);
      }
    }
  }

  // ---------- 말풍선 ----------

  function drawText(text, x, y) {
    black();
    let cx = x;
    for (const ch of text) {
      const glyph = GLYPHS[ch];
      if (glyph) {
        for (let row = 0; row < 5; row++) {
          for (let col = 0; col < 3; col++) {
            if (glyph[row][col] === '1') rect(cx + col, y + row, 1, 1);
          }
        }
      }
      cx += 4;
    }
  }

  function drawBubble(mx, my, remaining, total) {
    const text = 'REST!';
    const textW = text.length * 4 - 1;
    const bw = textW + 6;
    const bh = 14;
    const bx = clamp(Math.round(mx + 12), door.x + 2, APP_WIDTH - bw - 2);
    const by = Math.max(4, Math.round(my - 20));

    white();
    rect(bx, by, bw, bh);
    black();
    outline(bx, by, bw, bh);
    drawText(text, bx + 3, by + 2);

    // 남은 시간이 줄어드는 막대
    const ratio = clamp(remaining / total, 0, 1);
    ink(bx + 3, by + 9, Math.max(1, Math.round((bw - 6) * ratio)), 2);
    white();
    rect(bx + 3, by + 11, bw - 6, 1);

    // 말풍선 꼬리
    black();
    ink(bx + 4, by + bh, 1, 1);
    ink(bx + 5, by + bh + 1, 1, 1);
  }

  // ---------- 타임라인 ----------

  function computeTimeline() {
    const open = CONFIG.MANAGER_DOOR_OPEN;
    const walk = CONFIG.MANAGER_WALK;
    const leash = CONFIG.MANAGER_LEASH;
    const hold = CONFIG.MANAGER_HOLD;
    const retract = Math.round(CONFIG.MANAGER_RETURN * 0.35);
    const leave = Math.round(CONFIG.MANAGER_WALK * 0.85);
    const close = Math.round(CONFIG.MANAGER_DOOR_OPEN * 0.85);
    const grab = open + walk + leash;
    const release = grab + hold;
    const leaveStart = release + retract;
    return {
      open,
      walk,
      leash,
      hold,
      retract,
      leave,
      close,
      grab,
      release,
      leaveStart,
      done: leaveStart + leave + close,
    };
  }

  function draw(t) {
    clear();
    const tl = timeline;

    let openAmount;
    if (t < tl.open) openAmount = t / tl.open;
    else if (t < tl.leaveStart + tl.leave) openAmount = 1;
    else openAmount = Math.max(0, 1 - (t - tl.leaveStart - tl.leave) / tl.close);

    const walkEnd = tl.open + tl.walk;
    let mx;
    let walking = false;
    let frame = 0;
    if (t < tl.open) mx = startX;
    else if (t < walkEnd) {
      const p = (t - tl.open) / tl.walk;
      mx = lerp(startX, endX, easeOut(p));
      walking = true;
      frame = Math.floor(t / 130) % 2;
    } else if (t < tl.leaveStart) mx = endX;
    else if (t < tl.leaveStart + tl.leave) {
      const p = (t - tl.leaveStart) / tl.leave;
      mx = lerp(endX, startX, easeOut(p));
      walking = true;
      frame = Math.floor(t / 130) % 2;
    } else mx = startX;

    let leashProgress = 0;
    if (t >= walkEnd && t < tl.grab) leashProgress = (t - walkEnd) / CONFIG.MANAGER_LEASH;
    else if (t >= tl.grab && t < tl.release) leashProgress = 1;
    else if (t >= tl.release && t < tl.leaveStart) leashProgress = 1 - (t - tl.release) / tl.retract;
    leashProgress = clamp(leashProgress, 0, 1);

    const grabbing = t >= walkEnd && t < tl.release;
    const held = t >= tl.grab && t < tl.release;

    drawDoor(openAmount);

    if (openAmount > 0.45) {
      drawManagerAt(mx, managerY, walking, frame, grabbing);
    }

    grabber = grabbing
      ? { x: mx + 17, y: managerY + 11 }
      : { x: mx + 13, y: managerY + 11 };

    if (leashProgress > 0) {
      drawLeash(grabber, grabPoint, leashProgress, grabbing && leashProgress > 0.98);
    }

    if (held) {
      drawCursor(grabPoint);
      drawBubble(mx, managerY, tl.release - t, tl.hold);
    }

    // 커서를 놓은 직후 아주 짧게 "풀렸다" 표시
    if (t >= tl.release && t < tl.release + 220) {
      const p = (t - tl.release) / 220;
      black();
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + 0.4;
        const r = 7 + p * 6;
        rect(grabPoint.x + Math.cos(a) * r, grabPoint.y + Math.sin(a) * r, 1, 1);
      }
    }
  }

  // ---------- 루프 ----------

  function finish() {
    active = false;
    cancelAnimationFrame(rafId);
    clear();
    canvas.hidden = true;
    grabbed = false;
    released = false;
    const done = callbacks.onDone;
    callbacks = {};
    if (done) done();
  }

  function tick(now) {
    if (!active) return;
    const t = now - startedAt;

    if (!grabbed && t >= timeline.grab) {
      grabbed = true;
      if (callbacks.onGrab) callbacks.onGrab();
    }
    if (grabbed && !released && t >= timeline.release) {
      released = true;
      if (callbacks.onRelease) callbacks.onRelease();
    }

    draw(t);

    if (t >= timeline.done) {
      finish();
      return;
    }
    rafId = requestAnimationFrame(tick);
  }

  // ---------- 공개 ----------

  function summon(point, handlers = {}) {
    if (active) return false;

    const view = viewRect();
    door = {
      x: Math.round(view.x) + 1,
      y: Math.round(view.y + view.h / 2 - DOOR_H / 2),
    };
    startX = door.x + 6;
    endX = door.x + DOOR_W + 4;
    managerY = door.y + DOOR_H - MANAGER_H - 2;

    grabPoint = {
      x: clamp(point.x, 6, APP_WIDTH - 22),
      y: clamp(point.y, 6, APP_HEIGHT - 22),
    };

    timeline = computeTimeline();
    callbacks = handlers;
    grabbed = false;
    released = false;
    active = true;
    canvas.hidden = false;
    clear();

    startedAt = performance.now();
    rafId = requestAnimationFrame(tick);
    return true;
  }

  function cancel() {
    if (!active) return;
    active = false;
    cancelAnimationFrame(rafId);
    clear();
    canvas.hidden = true;
    callbacks = {};
  }

  return {
    summon,
    cancel,
    isActive: () => active,
    isHolding: () => active && grabbed && !released,
  };
}
