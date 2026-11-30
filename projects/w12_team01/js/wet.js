// 물놀이 연출: 분무기(스프레이), 양동이(물벼락), 수건(닦기).
//
// 그림은 1-bit 문서이므로 물도 회색 대신 디더 패턴으로 표현한다.
// - wet[]: 픽셀별 젖은 정도 (0..1). 물이 마르면 사라진다.
// - drops[]: 공중에 뜬 물방울 / 종이에 맺힌 물방울
// - runs[]: 검은 페인트가 흘러내리는 줄기. 실제로 doc 픽셀을 바꾼다.
// - script: 분무기·양동이·수건 캐릭터의 짧은 연출 타임라인.
//
// main.js는 매 프레임 updateWet(dt)를 부르고, render()에서 paintWet(out)을 부른다.

import { Bitmap, BLACK, WHITE, CLEAR, PIXEL_BLACK, PIXEL_WHITE } from './bitmap.js';
import { doc, pushUndo, invalidate, DOC_WIDTH as W, DOC_HEIGHT as H } from './state.js';

const N = W * H;

// 4×4 Bayer 행렬: 물기를 매끄러운 회색처럼 보이게 하는 순서형 디더.
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

const wet = new Float32Array(N);
let baseWet = 0; // 화면 전체에 깔린 물기 (분무기·양동이가 올린다)
const drops = [];
const runs = [];
let script = null;
let actor = null; // { x, y, pose, frame }
let bottle = null; // { x, y }

let mistAcc = 0;
let splashAcc = 0;
let bleedAcc = 0;
let sparkleAcc = 0;

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rand = (a, b) => a + Math.random() * (b - a);
const randInt = (a, b) => Math.floor(rand(a, b + 1));
const ease = (t) => t * t * (3 - 2 * t);

function resetCounters() {
  mistAcc = 0;
  splashAcc = 0;
  bleedAcc = 0;
  sparkleAcc = 0;
}

// ---------- 물기 ----------

function addWet(x, y, radius, amount) {
  const cx = Math.round(x);
  const cy = Math.round(y);
  const r2 = radius * radius;
  for (let j = -radius; j <= radius; j++) {
    const py = cy + j;
    if (py < 0 || py >= H) continue;
    for (let i = -radius; i <= radius; i++) {
      const px = cx + i;
      if (px < 0 || px >= W) continue;
      const d2 = i * i + j * j;
      if (d2 > r2) continue;
      const k = py * W + px;
      wet[k] = Math.min(1, wet[k] + amount * (1 - d2 / r2));
    }
  }
}

function wetAt(x, y) {
  const px = Math.round(x);
  const py = Math.round(y);
  if (px < 0 || py < 0 || px >= W || py >= H) return 0;
  return Math.max(baseWet, wet[py * W + px]);
}

// 분무기가 뿌린 물방울: 지나간 자리를 조금씩 적신다.
function tintPath(d, radius, amount) {
  addWet(d.x, d.y, radius, amount);
}

// ---------- 물방울 ----------

function spawnDrop(x, y, vx, vy, life, kind, gravity = 0, size = 0) {
  drops.push({
    x, y, vx, vy, life, maxLife: life, kind, gravity, size,
    seed: Math.random() * 1000,
  });
}

function spawnBead(x, y, size = 1) {
  drops.push({
    x, y, vx: 0, vy: 0, life: 1e9, maxLife: 1e9, kind: 'bead',
    gravity: 0, size, seed: Math.random() * 1000,
  });
}

// 물이 닿은 곳을 닦아낸다. 양동이의 "지우개" 역할.
function wash(cx, cy, radius, power = 0.9) {
  const r2 = radius * radius;
  const left = Math.max(0, Math.floor(cx - radius));
  const right = Math.min(W - 1, Math.ceil(cx + radius));
  const top = Math.max(0, Math.floor(cy - radius));
  const bottom = Math.min(H - 1, Math.ceil(cy + radius));
  for (let y = top; y <= bottom; y++) {
    for (let x = left; x <= right; x++) {
      const dx = x - cx;
      const dy = y - cy;
      if (dx * dx + dy * dy > r2) continue;
      if (Math.random() < power) doc.set(x, y, WHITE);
    }
  }
}

function updateDrops(dt) {
  for (let i = drops.length - 1; i >= 0; i--) {
    const d = drops[i];

    if (d.kind === 'bead') continue; // 종이에 붙은 물방울은 수건이 닦을 때까지 그대로

    d.life -= dt;
    d.vy += d.gravity * dt;
    d.x += d.vx * dt;
    d.y += d.vy * dt;

    if (d.kind === 'mist') {
      tintPath(d, 6, 0.055);
    } else if (d.kind === 'splash') {
      tintPath(d, 5, 0.09);
      if (Math.random() < dt * 4) wash(d.x, d.y, 2, 0.45);
    }

    const outside = d.x < -20 || d.x > W + 20 || d.y > H + 20;
    if (d.life <= 0 || outside) {
      if (d.kind === 'mist') {
        addWet(d.x, d.y, 9, 0.28);
        if (Math.random() < 0.25) spawnBead(d.x, d.y, 1);
      } else if (d.kind === 'splash') {
        addWet(d.x, d.y, 18, 0.55);
        wash(d.x, d.y, randInt(4, 11), 0.8);
        if (Math.random() < 0.35) spawnRun(d.x, d.y);
      }
      drops.splice(i, 1);
    }
  }
}

// ---------- 흘러내리는 페인트 ----------

function spawnRun(x, y) {
  if (runs.length >= 90) return;
  runs.push({
    x,
    y,
    speed: rand(14, 34),
    life: rand(1.2, 3.8),
    seed: Math.random() * 100,
  });
}

function spawnRandomRun() {
  for (let tries = 0; tries < 24; tries++) {
    const x = randInt(2, W - 3);
    const y = randInt(2, H - 3);
    if (doc.get(x, y) === BLACK && wetAt(x, y) > 0.25) {
      spawnRun(x, y);
      return;
    }
  }
}

function updateRuns(dt) {
  for (let i = runs.length - 1; i >= 0; i--) {
    const r = runs[i];
    r.life -= dt;
    r.y += r.speed * dt;
    const x = Math.round(r.x + Math.sin(r.y * 0.14 + r.seed) * 1.4);
    const y = Math.round(r.y);
    if (doc.contains(x, y)) {
      doc.set(x, y, BLACK); // 페인트가 아래로 늘어난다
      if (Math.random() < 0.25) doc.set(x + 1, y, BLACK);
      addWet(x, y, 3, 0.2);
    }
    if (r.life <= 0 || r.y >= H) runs.splice(i, 1);
  }
}

// 젖은 검은 픽셀의 가장자리를 흐트러뜨린다 (글자가 번지는 느낌).
function updateBleed(dt, rate) {
  bleedAcc += dt * rate;
  let count = Math.min(80, Math.floor(bleedAcc));
  bleedAcc -= count;

  for (; count > 0; count--) {
    const x = randInt(1, W - 2);
    const y = randInt(1, H - 2);
    if (wetAt(x, y) < 0.28) continue;
    if (doc.get(x, y) !== BLACK) continue;

    const ox = x + (Math.random() < 0.5 ? -1 : 1);
    const oy = y + (Math.random() < 0.6 ? 1 : -1);
    if (Math.random() < 0.55) doc.set(ox, oy, BLACK);
    if (Math.random() < 0.1) spawnRun(x, y);
  }
}

// ---------- 연출 타임라인 ----------

export function effectBusy() {
  return script !== null;
}

export function currentEffect() {
  return script ? script.kind : null;
}

function begin(kind, duration) {
  if (script) return false;
  pushUndo();
  script = { kind, t: 0, duration };
  resetCounters();
  invalidate();
  return true;
}

export function spray() {
  return begin('spray', 4.8);
}

export function bucket() {
  return begin('bucket', 5.4);
}

export function towel() {
  if (script) return false;
  // 화면 전체에 깔린 물기를 픽셀별 물기로 옮겨 두면, 수건이 지나가는 곳만 마른다.
  for (let i = 0; i < N; i++) wet[i] = Math.max(wet[i], baseWet);
  baseWet = 0;
  script = { kind: 'towel', t: 0, duration: 5.2 };
  resetCounters();
  invalidate();
  return true;
}

export function resetWet() {
  wet.fill(0);
  drops.length = 0;
  runs.length = 0;
  baseWet = 0;
  script = null;
  actor = null;
  bottle = null;
  resetCounters();
  invalidate();
}

function updateSpray(t, dt) {
  // 분무기는 왼쪽에서 나타나 위아래로 움직이며 오른쪽으로 물을 뿌린 뒤 퇴장한다.
  if (t < 0.55) {
    bottle = { x: -34 + (22 + 34) * ease(t / 0.55), y: 118 };
  } else if (t < 3.6) {
    const p = (t - 0.55) / 3.05;
    bottle = {
      x: 22 + Math.sin(t * 4) * 2,
      y: 38 + (H - 78) * (0.5 - 0.5 * Math.cos(p * Math.PI)),
    };
    baseWet = Math.max(baseWet, Math.min(0.62, (t - 0.55) * 0.36));

    mistAcc += dt * 190;
    let count = Math.floor(mistAcc);
    mistAcc -= count;
    for (; count > 0; count--) {
      spawnDrop(
        bottle.x + 27, bottle.y + 11,
        rand(170, 310), rand(-95, 55),
        rand(1.15, 1.9), 'mist', 26, 0,
      );
    }

    if (Math.random() < dt * 7) spawnRandomRun();
    updateBleed(dt, 150);
  } else {
    bottle = { x: 22 - (t - 3.6) * 120, y: 200 };
  }

  if (t < 3.7) {
    // 화면에 맺히는 물방울 몇 개
    if (Math.random() < dt * 12) spawnBead(rand(20, W - 20), rand(20, H - 20), 1);
  }
}

function updateBucket(t, dt) {
  const feetY = H - 5;
  const rightX = W - 68;

  let x;
  let pose = 'walk';
  let frame = Math.floor(t * 8) & 1;

  if (t < 1.0) {
    x = W + 60 + (rightX - (W + 60)) * ease(t / 1.0);
  } else if (t < 1.6) {
    x = rightX;
    pose = 'lift';
    frame = 0;
  } else if (t < 2.9) {
    x = rightX;
    pose = 'pour';
    frame = 0;
    baseWet = Math.max(baseWet, Math.min(1, 0.62 + (t - 1.6) * 0.7));

    splashAcc += dt * 260;
    let count = Math.floor(splashAcc);
    splashAcc -= count;
    for (; count > 0; count--) {
      spawnDrop(
        x - 16 + rand(-5, 5), feetY - 44 + rand(-6, 4),
        rand(-310, -130), rand(-170, 30),
        rand(1.2, 2.3), 'splash', 680, Math.random() < 0.5 ? 2 : 3,
      );
    }

    if (t < 2.0) for (let i = 0; i < 5; i++) spawnRandomRun();
    updateBleed(dt, 240);
    if (Math.random() < dt * 25) spawnBead(rand(20, W - 20), rand(20, H - 20), 1);
  } else if (t < 3.6) {
    x = rightX;
    pose = 'lift';
    frame = 0;
  } else {
    x = rightX + (W + 70 - rightX) * ease((t - 3.6) / 1.8);
  }

  actor = { x, y: feetY - 52, pose, frame };
}

function updateTowel(t, dt) {
  const feetY = H - 5;
  const x = -52 + (W + 104) * (t / 5.2);
  const frame = Math.floor(t * 10) & 1;
  actor = { x, y: feetY - 52, pose: 'wipe', frame };

  // 수건이 지나간 세로 띠만 마른다.
  const left = Math.max(0, Math.floor(x - 58));
  const right = Math.min(W - 1, Math.ceil(x + 16));
  for (let py = 0; py < H; py++) {
    const row = py * W;
    for (let px = left; px <= right; px++) {
      const k = row + px;
      if (wet[k] > 0) wet[k] = Math.max(0, wet[k] - dt * 2.6);
    }
  }

  // 지나간 자리의 물방울과 흘러내린 물줄기도 함께 치운다.
  for (let i = drops.length - 1; i >= 0; i--) {
    if (drops[i].x < x + 10) drops.splice(i, 1);
  }
  for (let i = runs.length - 1; i >= 0; i--) {
    if (runs[i].x < x + 10) runs.splice(i, 1);
  }

  // 닦은 자리에 반짝임
  sparkleAcc += dt * 26;
  let count = Math.floor(sparkleAcc);
  sparkleAcc -= count;
  for (; count > 0; count--) {
    spawnDrop(
      x - rand(0, 50), rand(18, H - 18),
      0, -rand(2, 12), rand(0.35, 0.8), 'sparkle', 0, 0,
    );
  }
}

export function updateWet(dt) {
  dt = Math.min(dt, 0.05);

  if (script) {
    script.t += dt;
    const { kind, t } = script;
    if (kind === 'spray') updateSpray(t, dt);
    else if (kind === 'bucket') updateBucket(t, dt);
    else if (kind === 'towel') updateTowel(t, dt);

    if (t >= script.duration) {
      if (kind === 'towel') {
        // 마지막에 남은 물기까지 확실히 정리한다.
        wet.fill(0);
        drops.length = 0;
        runs.length = 0;
      }
      script = null;
      actor = null;
      bottle = null;
      invalidate();
    }
  }

  updateDrops(dt);
  updateRuns(dt);

  return script !== null || drops.length > 0 || runs.length > 0;
}

// ---------- 화면에 그리기 ----------

function plot(out, x, y, value) {
  if (x < 0 || y < 0 || x >= W || y >= H) return;
  out[y * W + x] = value;
}

// 물방울은 아래 그림과 반대 색으로 찍어 어떤 배경에서도 보이게 한다.
function waterPixel(out, x, y) {
  if (x < 0 || y < 0 || x >= W || y >= H) return;
  const i = y * W + x;
  out[i] = out[i] === PIXEL_BLACK ? PIXEL_WHITE : PIXEL_BLACK;
}

function drawDrop(out, d) {
  const x = Math.round(d.x);
  const y = Math.round(d.y);

  // 움직이는 물방울은 뒤로 짧은 물줄기를 남겨 스프레이처럼 보이게 한다.
  if (d.kind === 'mist') {
    waterPixel(out, x, y);
    waterPixel(out, Math.round(d.x - d.vx * 0.02), Math.round(d.y - d.vy * 0.02));
    waterPixel(out, Math.round(d.x - d.vx * 0.04), Math.round(d.y - d.vy * 0.04));
    return;
  }
  if (d.kind === 'splash') {
    waterPixel(out, Math.round(d.x - d.vx * 0.025), Math.round(d.y - d.vy * 0.025));
  }

  if (d.size <= 0) {
    waterPixel(out, x, y);
    return;
  }
  waterPixel(out, x, y);
  waterPixel(out, x - 1, y);
  waterPixel(out, x + 1, y);
  waterPixel(out, x, y - 1);
  if (d.size > 1) {
    waterPixel(out, x, y + 1);
    waterPixel(out, x, y + 2);
  }
  if (d.size > 2) {
    waterPixel(out, x - 2, y + 1);
    waterPixel(out, x + 2, y + 1);
  }
}

function paintWetness(out) {
  for (let y = 0; y < H; y++) {
    const row = y * W;
    const by = (y & 3) << 2;
    for (let x = 0; x < W; x++) {
      const i = row + x;
      const v = Math.max(baseWet, wet[i]);
      if (v < 0.02) continue;
      const b = BAYER[by + (x & 3)] / 16;
      const k = Math.max(0, v - 0.35) / 0.65;
      if (b < k * 0.13) {
        // 젖은 종이는 살짝 어두워진다.
        if (out[i] === PIXEL_WHITE) out[i] = PIXEL_BLACK;
      } else if (b >= 15 && v > 0.45) {
        // 젖은 검은 잉크 위에는 물빛이 반짝인다.
        if (out[i] === PIXEL_BLACK) out[i] = PIXEL_WHITE;
      }
    }
  }
}

// ---------- 캐릭터 비트맵 ----------

function ink(b, x, y) {
  b.set(Math.round(x), Math.round(y), BLACK);
}

function white(b, x, y) {
  b.set(Math.round(x), Math.round(y), WHITE);
}

function pen(b, x0, y0, x1, y1, size = 1) {
  // 2px 펜으로 짧은 팔다리를 그린다.
  const dx = x1 - x0;
  const dy = y1 - y0;
  const steps = Math.max(Math.abs(dx), Math.abs(dy), 1);
  for (let s = 0; s <= steps; s++) {
    const x = Math.round(x0 + (dx * s) / steps);
    const y = Math.round(y0 + (dy * s) / steps);
    for (let j = 0; j < size; j++) {
      for (let i = 0; i < size; i++) ink(b, x + i - (size - 1) / 2, y + j - (size - 1) / 2);
    }
  }
}

function drawHead(b, cx, cy) {
  const r = 6;
  for (let dy = -r; dy <= r; dy++) {
    for (let dx = -r; dx <= r; dx++) {
      const d2 = dx * dx + dy * dy;
      if (d2 > r * r) continue;
      if (d2 >= (r - 1) * (r - 1)) ink(b, cx + dx, cy + dy);
      else white(b, cx + dx, cy + dy);
    }
  }
  // 머리카락
  for (let dy = -r; dy <= -r + 3; dy++) {
    for (let dx = -r; dx <= r; dx++) {
      if (dx * dx + dy * dy <= r * r) ink(b, cx + dx, cy + dy);
    }
  }
  ink(b, cx - 1, cy - r - 1);
  ink(b, cx, cy - r - 2);
  // 눈
  ink(b, cx - 3, cy - 1);
  ink(b, cx - 3, cy);
  ink(b, cx + 3, cy - 1);
  ink(b, cx + 3, cy);
  // 웃는 입
  ink(b, cx - 2, cy + 3);
  ink(b, cx - 1, cy + 4);
  ink(b, cx, cy + 4);
  ink(b, cx + 1, cy + 4);
  ink(b, cx + 2, cy + 3);
  // 볼
  ink(b, cx - 4, cy + 2);
  ink(b, cx + 4, cy + 2);
}

function drawBucket(b, x, y, tilt = 0) {
  // 양동이: 위가 넓고 아래가 좁은 사다리꼴
  for (let j = 0; j < 9; j++) {
    const inset = Math.floor(j / 3);
    const left = x + inset;
    const right = x + 9 - inset;
    if (j === 0 || j === 8) {
      for (let i = left; i <= right; i++) ink(b, i, y + j);
    } else {
      ink(b, left, y + j);
      ink(b, right, y + j);
    }
  }
  // 손잡이
  ink(b, x + 1, y - 1);
  ink(b, x + 1, y - 2);
  ink(b, x + 2, y - 3);
  ink(b, x + 3, y - 3);
  ink(b, x + 5, y - 3);
  ink(b, x + 6, y - 3);
  ink(b, x + 7, y - 2);
  ink(b, x + 7, y - 1);
  // 물결무늬
  ink(b, x + 2, y + 3);
  ink(b, x + 4, y + 3);
  ink(b, x + 6, y + 3);
  ink(b, x + 3, y + 6);
  ink(b, x + 5, y + 6);
  if (tilt) {
    // 기울어진 양동이: 입구 쪽 물줄기
    ink(b, x - 1, y + 1);
    ink(b, x - 2, y + 2);
  }
}

function drawTowel(b, x, y, frame) {
  const wobble = frame ? 1 : 0;
  for (let j = 0; j < 9 + wobble; j++) {
    const left = x + (j > 5 ? 1 : 0);
    const right = x + 12 - (j > 6 ? 1 : 0);
    for (let i = left; i <= right; i++) {
      if (j === 0 || j === 8 + wobble || i === left || i === right) ink(b, i, y + j);
      else white(b, i, y + j);
    }
  }
  // 접힌 주름
  ink(b, x + 4, y + 2);
  ink(b, x + 4, y + 3);
  ink(b, x + 8, y + 4);
  ink(b, x + 8, y + 5);
}

function makePerson(pose, frame) {
  const b = new Bitmap(44, 52, CLEAR);
  const cx = 22;
  const headY = 18;
  const footY = 48;
  const bob = pose === 'walk' && frame ? -1 : 0;

  // 다리
  const stride = pose === 'walk' && frame ? 2 : 0;
  pen(b, cx - 3, 36 + bob, cx - 4 - stride, footY + bob, 2);
  pen(b, cx + 3, 36 + bob, cx + 4 + stride, footY + bob, 2);
  ink(b, cx - 6 - stride, footY + bob);
  ink(b, cx - 5 - stride, footY + bob);
  ink(b, cx + 4 + stride, footY + bob);
  ink(b, cx + 5 + stride, footY + bob);

  // 몸통 (흰 셔츠)
  for (let y = 24; y <= 37; y++) {
    const half = y < 27 ? 6 : 7;
    for (let x = cx - half; x <= cx + half; x++) {
      if (y === 24 || y === 37 || x === cx - half || x === cx + half) ink(b, x, y + bob);
      else white(b, x, y + bob);
    }
  }
  // 깃과 단추
  ink(b, cx - 1, 24 + bob);
  ink(b, cx + 1, 24 + bob);
  ink(b, cx, 28 + bob);
  ink(b, cx, 32 + bob);

  // 팔과 손
  const shoulderL = { x: cx - 6, y: 26 + bob };
  const shoulderR = { x: cx + 6, y: 26 + bob };
  let handL;
  let handR;
  if (pose === 'lift' || pose === 'pour') {
    handL = { x: cx - 8, y: 9 };
    handR = { x: cx + 8, y: 9 };
  } else if (pose === 'wipe') {
    handL = { x: cx - 8, y: 29 + bob };
    handR = { x: cx + 11, y: 26 + bob };
  } else {
    handL = { x: cx - 9, y: 30 + bob };
    handR = { x: cx + 9, y: 30 + bob };
  }
  pen(b, shoulderL.x, shoulderL.y, handL.x, handL.y, 2);
  pen(b, shoulderR.x, shoulderR.y, handR.x, handR.y, 2);
  ink(b, handL.x, handL.y);
  ink(b, handL.x + 1, handL.y);
  ink(b, handR.x, handR.y);
  ink(b, handR.x + 1, handR.y);

  // 머리
  drawHead(b, cx, headY + bob);

  // 소품
  if (pose === 'lift' || pose === 'pour') {
    drawBucket(b, cx - 5, 2, pose === 'pour' ? 1 : 0);
    if (pose === 'pour') {
      // 기울어진 양동이에서 떨어지는 물줄기
      for (let i = 0; i < 5; i++) ink(b, cx - 8 - i * 2, 6 + i * 3);
    }
  } else if (pose === 'wipe') {
    drawTowel(b, cx + 9, 22 + bob, frame);
  } else {
    drawBucket(b, cx + 7, 31 + bob);
  }

  return b;
}

const personCache = new Map();
function personSprite(pose, frame) {
  const key = `${pose}:${frame}`;
  if (!personCache.has(key)) personCache.set(key, makePerson(pose, frame));
  return personCache.get(key);
}

function makeSprayer() {
  const b = new Bitmap(34, 42, CLEAR);

  // 손잡이
  ink(b, 2, 15);
  for (let y = 16; y <= 27; y++) {
    ink(b, 1, y);
    ink(b, 4, y);
  }
  ink(b, 2, 28);
  ink(b, 3, 28);

  // 병 몸통
  for (let y = 14; y <= 39; y++) {
    const inset = Math.max(0, y - 35);
    const left = 5 + inset;
    const right = 16 - inset;
    for (let x = left; x <= right; x++) {
      if (y === 14 || y === 39 || x === left || x === right) ink(b, x, y);
      else white(b, x, y);
    }
  }
  // 라벨
  for (let y = 24; y <= 33; y += 2) {
    for (let x = 8; x <= 13; x++) ink(b, x, y);
  }
  // 목과 방아쇠
  for (let y = 9; y <= 14; y++) {
    ink(b, 8, y);
    ink(b, 12, y);
  }
  for (let x = 12; x <= 17; x++) {
    ink(b, x, 14);
    ink(b, x, 17);
  }
  // 노즐
  for (let x = 14; x <= 26; x++) {
    ink(b, x, 9);
    ink(b, x, 12);
  }
  ink(b, 27, 9);
  ink(b, 27, 10);
  ink(b, 27, 11);
  ink(b, 27, 12);
  // 물방울 장식
  ink(b, 29, 7);
  ink(b, 31, 5);
  ink(b, 25, 6);
  ink(b, 30, 10);

  return b;
}

const SPRAYER = makeSprayer();

// 캐릭터가 어두운 그림 위에서도 보이도록 1px 흰 테두리를 두른다.
function drawSprite(out, bmp, x0, y0) {
  const solid = (x, y) => bmp.contains(x, y) && bmp.get(x, y) !== CLEAR;

  for (let y = 0; y < bmp.height; y++) {
    for (let x = 0; x < bmp.width; x++) {
      if (!solid(x, y)) continue;
      for (let j = -1; j <= 1; j++) {
        for (let i = -1; i <= 1; i++) {
          if (solid(x + i, y + j)) continue;
          plot(out, x0 + x + i, y0 + y + j, PIXEL_WHITE);
        }
      }
    }
  }

  for (let y = 0; y < bmp.height; y++) {
    for (let x = 0; x < bmp.width; x++) {
      const v = bmp.get(x, y);
      if (v === CLEAR) continue;
      plot(out, x0 + x, y0 + y, v === BLACK ? PIXEL_BLACK : PIXEL_WHITE);
    }
  }
}

function paintSparkles(out) {
  for (const d of drops) {
    if (d.kind !== 'sparkle') continue;
    const x = Math.round(d.x);
    const y = Math.round(d.y);
    waterPixel(out, x, y);
    waterPixel(out, x - 1, y);
    waterPixel(out, x + 1, y);
    waterPixel(out, x, y - 1);
    waterPixel(out, x, y + 1);
  }
}

export function paintWet(out) {
  if (baseWet <= 0 && !drops.length && !runs.length && !script) return;

  paintWetness(out);

  // 흘러내리는 페인트 줄기 끝의 물방울
  for (const r of runs) {
    const x = Math.round(r.x + Math.sin(r.y * 0.14 + r.seed) * 1.4);
    waterPixel(out, x, Math.round(r.y));
    waterPixel(out, x, Math.round(r.y) - 1);
  }

  for (const d of drops) {
    if (d.kind !== 'sparkle') drawDrop(out, d);
  }

  paintSparkles(out);

  if (bottle) drawSprite(out, SPRAYER, Math.round(bottle.x), Math.round(bottle.y));
  if (actor) {
    drawSprite(out, personSprite(actor.pose, actor.frame), Math.round(actor.x), Math.round(actor.y));
  }
}
