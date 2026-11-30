// 도구 아이콘을 각각 독립된 물체처럼 움직이는 회피 엔진.
//
// 좌표는 모두 #app 기준(512×342)이다. 화면 확대는 main.js의 CSS transform이
// 담당하므로 여기서는 확대율을 신경 쓰지 않는다. 아이콘은 원래 그리드 칸에
// 그대로 두고 transform: translate 만 바꿔서 패널 밖으로 날아가게 한다.
//
// 아이콘 한 개의 상태:
//   homeX/homeY  원래 자리
//   x/y          현재 위치 (좌상단)
//   vx/vy        속도
//   radius       마우스 감지 거리
//   speed        속도 개성값
//   strength     회피 강도 개성값
//   wander       흔들림 정도
//   side         비켜 가는 방향 (+1 / -1)
//   heat         추격당한 정도 (0~1) — 오래 쫓기면 더 빨라진다
//   energy       모드 시작 직후 서서히 살아나는 정도 (0~1)

import { CONFIG } from './config.js';

const APP_WIDTH = 512;
const APP_HEIGHT = 342;
const CELL_WIDTH = 26;
const CELL_HEIGHT = 20;

// 메뉴 바(0~19)와 휴식 버튼을 가리지 않도록 위쪽 여백을 둔다.
const BOUNDS = {
  minX: 2,
  minY: 24,
  maxX: APP_WIDTH - CELL_WIDTH - 2,
  maxY: APP_HEIGHT - CELL_HEIGHT - 2,
};

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const random = (min, max) => min + Math.random() * (max - min);

export function createIconFlock(appEl, toolboxEl, cells) {
  const icons = cells.map((cell, index) => ({
    id: cell.dataset.tool || `tool-${index}`,
    cell,
    homeX: 0,
    homeY: 0,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    radius: CONFIG.DETECTION_RADIUS * random(0.85, 1.2),
    speed: random(1 - CONFIG.SPEED_VARIATION, 1 + CONFIG.SPEED_VARIATION),
    strength: random(1 - CONFIG.STRENGTH_VARIATION, 1 + CONFIG.STRENGTH_VARIATION),
    wander: random(0.35, 1) * CONFIG.WANDER,
    side: index % 2 === 0 ? 1 : -1,
    phase: random(0, Math.PI * 2),
    wobble: random(0.6, 1.5),
    heat: 0,
    energy: 0,
    returning: false,
    returnDelay: 0,
    settled: false,
  }));

  const mouse = { x: -9999, y: -9999, vx: 0, vy: 0, seen: false };
  let lastMoveAt = 0;

  let running = false;
  let lastTime = 0;
  let rafId = 0;
  let onSettled = null;

  // ---------- 위치 측정 ----------

  // 아이콘 칸의 원래 위치를 #app 기준 좌표로 계산한다.
  function locate(icon) {
    const box = icon.cell.parentElement;
    icon.homeX = box.offsetLeft + box.clientLeft + icon.cell.offsetLeft;
    icon.homeY = box.offsetTop + box.clientTop + icon.cell.offsetTop;
  }

  // ---------- 마우스 ----------

  function trackMouse(e) {
    const rect = appEl.getBoundingClientRect();
    if (!rect.width) return;
    const scale = rect.width / APP_WIDTH;
    const x = (e.clientX - rect.left) / scale;
    const y = (e.clientY - rect.top) / scale;
    const now = performance.now();

    if (mouse.seen) {
      const elapsed = Math.max(8, now - lastMoveAt) / 1000;
      const vx = (x - mouse.x) / elapsed;
      const vy = (y - mouse.y) / elapsed;
      // 속도를 조금 부드럽게 만든다.
      mouse.vx = mouse.vx * 0.55 + vx * 0.45;
      mouse.vy = mouse.vy * 0.55 + vy * 0.45;
      const magnitude = Math.hypot(mouse.vx, mouse.vy);
      if (magnitude > 3000) {
        mouse.vx = (mouse.vx / magnitude) * 3000;
        mouse.vy = (mouse.vy / magnitude) * 3000;
      }
    }

    mouse.x = x;
    mouse.y = y;
    mouse.seen = true;
    lastMoveAt = now;
  }

  // ---------- 움직임 계산 ----------

  // 화면 가장자리에서 안쪽으로 미는 힘. 모서리에 갇히지 않게 대각선으로 밀린다.
  function edgePush(icon) {
    const margin = CONFIG.EDGE_MARGIN;
    let x = 0;
    let y = 0;

    const left = icon.x - BOUNDS.minX;
    const right = BOUNDS.maxX - icon.x;
    const top = icon.y - BOUNDS.minY;
    const bottom = BOUNDS.maxY - icon.y;

    if (left < margin) x += ((margin - left) / margin) * 150;
    if (right < margin) x -= ((margin - right) / margin) * 150;
    if (top < margin) y += ((margin - top) / margin) * 150;
    if (bottom < margin) y -= ((margin - bottom) / margin) * 150;

    return { x, y };
  }

  // 화면 밖으로 나가지 않게 하고, 벽에 닿으면 살짝 튕긴다.
  function keepInside(icon) {
    if (icon.x < BOUNDS.minX) {
      icon.x = BOUNDS.minX;
      icon.vx = Math.abs(icon.vx) * 0.35;
    } else if (icon.x > BOUNDS.maxX) {
      icon.x = BOUNDS.maxX;
      icon.vx = -Math.abs(icon.vx) * 0.35;
    }

    if (icon.y < BOUNDS.minY) {
      icon.y = BOUNDS.minY;
      icon.vy = Math.abs(icon.vy) * 0.35;
    } else if (icon.y > BOUNDS.maxY) {
      icon.y = BOUNDS.maxY;
      icon.vy = -Math.abs(icon.vy) * 0.35;
    }
  }

  function stepEscape(icon, dt, now) {
    // 시작하자마자 우르르 튀지 않고 서서히 살아난다.
    icon.energy = Math.min(1, icon.energy + dt / 0.7);

    const cx = icon.x + CELL_WIDTH / 2;
    const cy = icon.y + CELL_HEIGHT / 2;
    const dx = cx - mouse.x;
    const dy = cy - mouse.y;
    const dist = mouse.seen ? Math.hypot(dx, dy) : Infinity;
    const reach = icon.radius * 1.5; // 여기부터 "경계" 상태

    let targetVx = 0;
    let targetVy = 0;

    if (dist < reach) {
      const prox = clamp(1 - dist / reach, 0, 1);
      const near = clamp(1 - dist / icon.radius, 0, 1);
      const nx = dist > 0.001 ? dx / dist : Math.cos(icon.phase);
      const ny = dist > 0.001 ? dy / dist : Math.sin(icon.phase);

      // 커서가 아이콘 쪽으로 파고드는 속도 → 빠르게 다가올수록 더 놀란다.
      const approach = Math.max(0, mouse.vx * nx + mouse.vy * ny);
      const rush = 1 + Math.min(1.4, approach / 260);

      // 추격 상태: 가까이서 계속 쫓기면 heat가 올라가 더 빨라진다.
      if (prox > 0.25) icon.heat = Math.min(1, icon.heat + dt * (0.4 + near));
      else icon.heat = Math.max(0, icon.heat - dt * 0.5);

      // 커서 반대 방향 + 아이콘마다 다른 옆걸음 + 느린 흔들림
      const sway = Math.sin(now * 0.001 * icon.wobble + icon.phase) * icon.wander;
      const cos = Math.cos(sway);
      const sin = Math.sin(sway);
      let dirX = nx * cos - ny * sin;
      let dirY = nx * sin + ny * cos;
      dirX += -ny * icon.side * icon.wander * 0.9;
      dirY += nx * icon.side * icon.wander * 0.9;
      const length = Math.hypot(dirX, dirY) || 1;

      const boost = (1 + icon.heat * 0.9) * rush * icon.strength * prox * prox;
      const speed = Math.min(CONFIG.MAX_SPEED * icon.speed, CONFIG.ESCAPE_SPEED * icon.speed * boost);

      targetVx = (dirX / length) * speed;
      targetVy = (dirY / length) * speed;
    } else {
      // 안정 상태: 마우스가 멀면 제자리에서 아주 미세하게만 움직인다.
      icon.heat = Math.max(0, icon.heat - dt * 0.3);
      const idle = Math.sin(now * 0.0006 * icon.wobble + icon.phase * 3) * 7;
      targetVx = Math.cos(icon.phase) * idle;
      targetVy = Math.sin(icon.phase) * idle;
    }

    // 가장자리 회피
    const edge = edgePush(icon);
    targetVx += edge.x;
    targetVy += edge.y;

    // 활성화 램프 적용
    targetVx *= icon.energy;
    targetVy *= icon.energy;

    // 가속도 제한: 방향이 급격히 바뀌어도 부드럽게
    let dvx = targetVx - icon.vx;
    let dvy = targetVy - icon.vy;
    const change = Math.hypot(dvx, dvy);
    const maxChange = CONFIG.ACCELERATION * dt;
    if (change > maxChange && change > 0) {
      dvx = (dvx / change) * maxChange;
      dvy = (dvy / change) * maxChange;
    }

    const friction = Math.pow(CONFIG.FRICTION, dt * 60);
    icon.vx = (icon.vx + dvx) * friction;
    icon.vy = (icon.vy + dvy) * friction;

    const speedNow = Math.hypot(icon.vx, icon.vy);
    const maxSpeed = CONFIG.MAX_SPEED * icon.speed;
    if (speedNow > maxSpeed) {
      icon.vx = (icon.vx / speedNow) * maxSpeed;
      icon.vy = (icon.vy / speedNow) * maxSpeed;
    }

    icon.x += icon.vx * dt;
    icon.y += icon.vy * dt;
    keepInside(icon);
  }

  function stepHome(icon, dt) {
    if (icon.returnDelay > 0) {
      icon.returnDelay -= dt;
      return;
    }

    // 목표 지점으로 부드럽게 감속하며 돌아간다 (지수 감쇠).
    const ease = 1 - Math.exp(-dt * 5.5);
    const dx = icon.homeX - icon.x;
    const dy = icon.homeY - icon.y;
    icon.x += dx * ease;
    icon.y += dy * ease;

    if (Math.hypot(dx, dy) < 0.4) {
      icon.x = icon.homeX;
      icon.y = icon.homeY;
      icon.settled = true;
    }
  }

  // 아이콘끼리 너무 겹치지 않도록 서로 밀어낸다.
  function separate() {
    const min = CONFIG.COLLISION_RADIUS;

    for (let i = 0; i < icons.length; i++) {
      for (let j = i + 1; j < icons.length; j++) {
        const a = icons[i];
        const b = icons[j];
        if (a.returning || b.returning) continue;

        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.hypot(dx, dy);
        if (dist <= 0.001 || dist >= min) continue;

        const nx = dx / dist;
        const ny = dy / dist;
        const push = (min - dist) / 2;

        a.x -= nx * push;
        a.y -= ny * push;
        b.x += nx * push;
        b.y += ny * push;

        // 서로 가까워지는 중이면 가볍게 튕겨 낸다.
        const rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
        if (rel < 0) {
          a.vx += nx * rel * 0.5;
          a.vy += ny * rel * 0.5;
          b.vx -= nx * rel * 0.5;
          b.vy -= ny * rel * 0.5;
        }
      }
    }

    for (const icon of icons) if (!icon.returning) keepInside(icon);
  }

  function paint(icon) {
    // 1-bit 화면처럼 정수 픽셀 단위로 움직인다.
    const dx = Math.round(icon.x - icon.homeX);
    const dy = Math.round(icon.y - icon.homeY);
    icon.cell.style.transform = `translate(${dx}px, ${dy}px)`;
  }

  // ---------- 루프 ----------

  function tick(now) {
    if (!running) return;

    const dt = clamp((now - lastTime) / 1000, 0, 0.04) || 0.016;
    lastTime = now;

    // 마우스가 멈추면 속도도 서서히 잊는다.
    if (now - lastMoveAt > 80) {
      mouse.vx *= 0.86;
      mouse.vy *= 0.86;
    }

    for (const icon of icons) {
      if (icon.returning) stepHome(icon, dt);
      else stepEscape(icon, dt, now);
    }

    separate();

    for (const icon of icons) paint(icon);

    if (icons.every((icon) => icon.returning && icon.settled)) {
      finish();
      return;
    }

    rafId = requestAnimationFrame(tick);
  }

  function finish() {
    running = false;
    cancelAnimationFrame(rafId);
    window.removeEventListener('pointermove', trackMouse);

    for (const icon of icons) {
      icon.cell.style.transform = '';
      icon.cell.classList.remove('escaping');
      icon.returning = false;
      icon.settled = false;
    }
    toolboxEl.classList.remove('escaping');

    const done = onSettled;
    onSettled = null;
    if (done) done();
  }

  // ---------- 공개 ----------

  function start() {
    if (running) return;

    for (const icon of icons) {
      locate(icon);
      icon.x = icon.homeX;
      icon.y = icon.homeY;
      icon.vx = 0;
      icon.vy = 0;
      icon.heat = 0;
      icon.energy = 0;
      icon.returning = false;
      icon.returnDelay = 0;
      icon.settled = false;
      icon.cell.classList.add('escaping');
      paint(icon);
    }

    toolboxEl.classList.add('escaping');
    window.addEventListener('pointermove', trackMouse, { passive: true });

    running = true;
    lastTime = performance.now();
    rafId = requestAnimationFrame(tick);
  }

  function stop(done) {
    if (!running) {
      if (done) done();
      return;
    }
    onSettled = done || null;
    icons.forEach((icon, index) => {
      icon.returning = true;
      icon.settled = false;
      icon.returnDelay = index * CONFIG.RETURN_STAGGER;
    });
  }

  return {
    start,
    stop,
    isRunning: () => running,
  };
}
