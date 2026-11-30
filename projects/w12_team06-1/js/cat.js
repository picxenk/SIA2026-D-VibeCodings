// 고양이 이스터에그.
// "고양이 부르기"를 누르면 고양이가 화면 오른쪽 밖에서 걸어 들어와
// 캔버스 위에 자기 초상화를 한 점씩 그린 뒤, 캔버스에 계속 앉아서
// 그리려는 곳으로 따라와 방해한다. "고양이 보내기"를 누르면 돌아간다.
// 그림은 문서 픽셀을 직접 채우므로 Undo도 다른 도구와 똑같이 동작한다.

import { Bitmap, BLACK } from './bitmap.js';
import { doc, pushUndo, invalidate, dropSelection, state, DOC_WIDTH, DOC_HEIGHT } from './state.js';

const VIEW_WIDTH = 512;
const VIEW_HEIGHT = 342;

// ---------- 스프라이트 (문자열 비트맵, '#' = 검정) ----------

const WALK_A = [
  '...#....#...............',
  '..##....##..............',
  '..###..###..............',
  '.##########.............',
  '.##########.............',
  '.####.#####..........#..',
  '.###########........##..',
  '.#############.....##...',
  '.##############...##....',
  '.###############.##.....',
  '..##############.#......',
  '..#######.###....#......',
  '...####...###....#......',
  '...##.....###...#.......',
  '...##.....###..##.......',
  '..###.....###...........',
];

const WALK_B = [
  '........................',
  '...#....#...............',
  '..##....##..............',
  '..###..###..............',
  '.##########.............',
  '.####.#####.......#.....',
  '.###########.....##.....',
  '.#############..##......',
  '.##############.##......',
  '.###############.#......',
  '..##############.#......',
  '..#######.###....#......',
  '..###.....###...##......',
  '..##......###..##.......',
  '.###......###...........',
  '........................',
];

// 앉아 있는 고양이. 캔버스에 그려지는 그림이기도 하다.
const SIT = [
  '........#................#..........',
  '.......#.#..............#.#.........',
  '......#...#............#...#........',
  '.....#.....#..........#.....#.......',
  '....#.......#........#.......#......',
  '...##############################...',
  '...#............................#...',
  '..#..............................#..',
  '..#..............................#..',
  '..#..............................#..',
  '..#..............................#..',
  '..#........##...........##.......#..',
  '..#........##...........##.......#..',
  '..#..............................#..',
  '.###............................###.',
  '..#..............##..............#..',
  '..#.............#..#.............#..',
  '..#..............##..............#..',
  '..#..............................#..',
  '..#..............................#..',
  '..#..............................#..',
  '..#..............................#..',
  '..##............................##..',
  '...##..........................##...',
  '....##########################......',
  '...##..........................##...',
  '..#..##....................##....#..',
  '..#....#..................#......#..',
  '..#....#..................#......#..',
  '..#....#..................#......#..',
  '..#....#..................#......#..',
  '..#....#..................#......#..',
  '..##..##..................##....##..',
  '...####......................####...',
];

const HEART_ROWS = [
  '.#.#.',
  '#####',
  '#####',
  '.###.',
  '..#..',
];

// 그리는 동안 픽셀 위를 오가는 연필 (오른쪽 위가 손잡이, 왼쪽 아래가 심)
const PENCIL_ROWS = [
  '......##',
  '.....#.#',
  '....#.#.',
  '...#.#..',
  '..#.#...',
  '.#.#....',
  '##......',
  '#.......',
];

const WALK = [Bitmap.fromStrings(WALK_A), Bitmap.fromStrings(WALK_B)];
const SIT_BITMAP = Bitmap.fromStrings(SIT);

// 앉은 고양이의 몸통을 옅은 디더로 채워 캔버스를 실제로 가린다.
// 각 줄의 첫 검정 픽셀과 마지막 검정 픽셀 사이를 채우되, 귀(0~4행)는 비워 둔다.
const BODY_FILL = [];
for (let y = 0; y < SIT_BITMAP.height; y++) {
  const row = new Array(SIT_BITMAP.width).fill(false);
  let first = -1;
  let last = -1;
  for (let x = 0; x < SIT_BITMAP.width; x++) {
    if (SIT_BITMAP.get(x, y) !== BLACK) continue;
    if (first < 0) first = x;
    last = x;
  }
  if (y >= 5 && first >= 0) {
    for (let x = first; x <= last; x++) row[x] = true;
  }
  BODY_FILL.push(row);
}

// 그리기를 막는 영역: 채운 몸통 + 윤곽선.
function isCatCell(i, j) {
  if (i < 0 || j < 0 || i >= SIT_BITMAP.width || j >= SIT_BITMAP.height) return false;
  return BODY_FILL[j][i] || SIT_BITMAP.get(i, j) === BLACK;
}

// 버튼 아이콘은 고양이가 실제로 그리는 그림을 그대로 줄여 쓴다.
export const CAT_ICON = SIT_BITMAP;
const HEART = Bitmap.fromStrings(HEART_ROWS);
const PENCIL = Bitmap.fromStrings(PENCIL_ROWS);

// ---------- 무대 좌표 ----------

// #view 캔버스는 앱 좌표 (79, 47)에서 시작한다. (창 테두리 + 타이틀 바)
const VIEW_LEFT = 79;
const VIEW_TOP = 47;

const GROUND = 340; // 걷는 고양이의 발끝 (화면 y)
const STOP_X = 336; // 캔버스 아래에서 멈추는 곳 (화면 x, 고양이 중심)
const SIT_FEET = 285; // 앉았을 때 발끝 = 캔버스 아래 끝

// 화면 위 고양이는 2배(픽셀 2×2)로 그려 존재감을 키운다.
// 캔버스에 남는 초상화는 1배 그대로 두어 다른 그림과 같은 결을 유지한다.
const CAT_SCALE = 2;
const WALK_W = 24 * CAT_SCALE;
const WALK_H = 16 * CAT_SCALE;
const SIT_W = SIT_BITMAP.width * CAT_SCALE;
const SIT_H = SIT_BITMAP.height * CAT_SCALE;

const PHASE_MS = {
  walk: 950,
  jump: 340,
  sit: 240,
  draw: 1400,
  cheer: 650,
  drop: 200,
  leave: 750,
};

// 초상화는 앉은 고양이 머리 바로 위에 그린다 (문서 좌표).
const ART = {
  x: Math.round(STOP_X - VIEW_LEFT - SIT_BITMAP.width / 2),
  // 앉은 고양이 머리 위에 2px 여백을 두고 놓는다.
  y: SIT_FEET - VIEW_TOP - SIT_H - 2 - SIT_BITMAP.height,
};

// 픽셀을 한 줄씩 번갈아 가며 채운다. 연필이 왔다 갔다 하는 것처럼 보인다.
const DRAW_POINTS = [];
for (let y = 0; y < SIT_BITMAP.height; y++) {
  const xs = [];
  for (let x = 0; x < SIT_BITMAP.width; x++) {
    if (SIT_BITMAP.get(x, y) === BLACK) xs.push(x);
  }
  if (y % 2 === 1) xs.reverse();
  for (const x of xs) DRAW_POINTS.push({ x, y });
}

// ---------- 애니메이션 ----------

const easeInOut = (u) => (u < 0.5 ? 2 * u * u : 1 - 2 * (1 - u) * (1 - u));
const easeOut = (u) => 1 - (1 - u) * (1 - u);
const lerp = (a, b, u) => a + (b - a) * u;
const clamp = (v, min, max) => Math.max(min, Math.min(max, v));

let layer = null;
let ctx = null;
let onChange = () => {};
let phase = 'idle';
let elapsed = 0;
let lastTime = 0;

let cx = VIEW_WIDTH + 24; // 고양이 중심 x (화면 좌표)
let feet = GROUND; // 고양이 발끝 y
let drawn = 0; // 지금까지 찍은 초상화 픽셀 수

export function createCat(container, { onBusyChange } = {}) {
  onChange = onBusyChange || (() => {});

  layer = document.createElement('canvas');
  layer.className = 'cat-layer';
  layer.width = VIEW_WIDTH;
  layer.height = VIEW_HEIGHT;
  container.append(layer);
  ctx = layer.getContext('2d');

  return { summon, dismiss, toggle, isBusy, blocksInput, blocksPoint, icon: CAT_ICON };
}

function isBusy() {
  return phase !== 'idle';
}

// 그림을 그리는 동안에는 입력을 막고, 앉아서 방해하는 동안에는 풀어 준다.
function blocksInput() {
  return phase !== 'idle' && phase !== 'linger' && phase !== 'drop' && phase !== 'leave';
}

// 앉아 있는 고양이의 몸 위에는 그리지 못하게 한다.
function blocksPoint(p) {
  if (phase !== 'linger') return false;
  const left = cx - SIT_W / 2;
  const top = feet - SIT_H;
  const i = Math.floor((p.x + VIEW_LEFT - left) / CAT_SCALE);
  const j = Math.floor((p.y + VIEW_TOP - top) / CAT_SCALE);
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      if (isCatCell(i + dx, j + dy)) return true;
    }
  }
  return false;
}

function summon() {
  if (phase !== 'idle') return false;
  phase = 'walk';
  elapsed = 0;
  lastTime = 0;
  drawn = 0;
  cx = VIEW_WIDTH + 24;
  feet = GROUND;
  onChange('busy');
  requestAnimationFrame(tick);
  return true;
}

// 앉아 있는 고양이를 다시 오른쪽 밖으로 보낸다.
function dismiss() {
  if (phase !== 'linger') return false;
  next('drop');
  return true;
}

// 버튼과 C 키가 부르기/보내기를 함께 처리한다.
function toggle() {
  if (phase === 'idle') return summon();
  if (phase === 'linger') return dismiss();
  return false;
}

function tick(now) {
  if (phase === 'idle') return;
  if (!lastTime) lastTime = now;
  const dt = Math.min(now - lastTime, 64);
  lastTime = now;
  elapsed += dt;
  update(dt);
  paint();
  if (phase !== 'idle') requestAnimationFrame(tick);
}

function next(nextPhase) {
  phase = nextPhase;
  elapsed = 0;
  if (nextPhase === 'draw') startDrawing();
  if (nextPhase === 'linger') onChange('linger');
  if (nextPhase === 'drop') onChange('leaving');
}

function startDrawing() {
  // 고른 영역이 떠 있으면 먼저 내려놓고, 그 상태를 Undo 지점으로 삼는다.
  dropSelection();
  pushUndo();
}

function finish() {
  phase = 'idle';
  lastTime = 0;
  ctx.clearRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
  onChange('idle');
  invalidate();
}

function update(dt) {
  switch (phase) {
    case 'walk': {
      const u = Math.min(elapsed / PHASE_MS.walk, 1);
      cx = lerp(VIEW_WIDTH + 24, STOP_X, easeInOut(u));
      feet = GROUND - Math.abs(Math.sin(elapsed / 90)) * 2;
      if (u >= 1) next('jump');
      break;
    }
    case 'jump': {
      const u = Math.min(elapsed / PHASE_MS.jump, 1);
      feet = lerp(GROUND, SIT_FEET, easeOut(u)) - Math.sin(Math.PI * u) * 26;
      if (u >= 1) {
        feet = SIT_FEET;
        next('sit');
      }
      break;
    }
    case 'sit':
      if (elapsed >= PHASE_MS.sit) next('draw');
      break;
    case 'draw': {
      const u = Math.min(elapsed / PHASE_MS.draw, 1);
      const target = Math.round(u * DRAW_POINTS.length);
      while (drawn < target) {
        const p = DRAW_POINTS[drawn++];
        doc.set(ART.x + p.x, ART.y + p.y, BLACK);
      }
      invalidate();
      if (u >= 1) next('cheer');
      break;
    }
    case 'cheer':
      if (elapsed >= PHASE_MS.cheer) next('linger');
      break;
    case 'linger': {
      // 떠나지 않고, 마우스가 있는 곳으로 미끄러져 가서 그리기를 가로막는다.
      const hover = state.hover;
      if (hover) {
        const targetX = clamp(
          hover.x + VIEW_LEFT,
          VIEW_LEFT + SIT_W / 2,
          VIEW_LEFT + DOC_WIDTH - SIT_W / 2,
        );
        const targetFeet = clamp(
          hover.y + VIEW_TOP + SIT_H * 0.45,
          VIEW_TOP + SIT_H * 0.7,
          VIEW_TOP + DOC_HEIGHT + 12,
        );
        const k = 1 - Math.exp(-dt / 70);
        cx += (targetX - cx) * k;
        feet += (targetFeet - feet) * k;
      }
      break;
    }
    case 'drop': {
      const u = Math.min(elapsed / PHASE_MS.drop, 1);
      feet = lerp(SIT_FEET, GROUND, easeOut(u));
      if (u >= 1) {
        feet = GROUND;
        next('leave');
      }
      break;
    }
    case 'leave': {
      const u = Math.min(elapsed / PHASE_MS.leave, 1);
      cx = lerp(STOP_X, VIEW_WIDTH + 30, u);
      feet = GROUND - Math.abs(Math.sin(elapsed / 80)) * 2;
      if (u >= 1) finish();
      break;
    }
  }
}

function paint() {
  ctx.clearRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);

  if (phase === 'walk' || phase === 'jump' || phase === 'drop' || phase === 'leave') {
    const frame = Math.floor(elapsed / 110) % 2;
    const sprite = WALK[frame];
    drawSprite(sprite, cx - WALK_W / 2, feet - WALK_H, {
      flip: phase === 'leave',
      scale: CAT_SCALE,
    });
  } else {
    if (phase === 'linger') drawBodyFill(cx - SIT_W / 2, feet - SIT_H);
    drawSprite(SIT_BITMAP, cx - SIT_W / 2, feet - SIT_H, { scale: CAT_SCALE });
  }

  if (phase === 'draw' && drawn > 0) {
    const p = DRAW_POINTS[drawn - 1];
    drawSprite(PENCIL, VIEW_LEFT + ART.x + p.x + 2, VIEW_TOP + ART.y + p.y - 7);
  }

  if (phase === 'cheer') {
    const u = elapsed / PHASE_MS.cheer;
    const top = feet - SIT_H;
    // 초상화를 가리지 않도록 고양이 오른쪽에서 하트가 떠오른다.
    for (let i = 0; i < 3; i++) {
      const delay = i * 0.16;
      if (u < delay) continue;
      const t = (u - delay) / (1 - delay);
      const x = cx + SIT_W / 2 + 8 + (i % 2) * 12 + Math.sin(t * 6 + i) * 2;
      const y = top + 8 - t * 44;
      drawSprite(HEART, x - (HEART.width * CAT_SCALE) / 2, y, {
        halo: false,
        scale: CAT_SCALE,
      });
    }
  }
}

// 앉은 고양이 몸통을 25% 디더로 채운다. 캔버스를 가려 방해하는 느낌을 준다.
// 2배 확대된 스프라이트라 2×2 화면 픽셀마다 1px 점을 찍어 25% 회색을 만든다.
function drawBodyFill(x, y) {
  x = Math.round(x);
  y = Math.round(y);
  ctx.fillStyle = '#000';
  for (let j = 0; j < SIT_BITMAP.height; j++) {
    for (let i = 0; i < SIT_BITMAP.width; i++) {
      if (!BODY_FILL[j][i]) continue;
      ctx.fillRect(x + i * CAT_SCALE + (j & 1), y + j * CAT_SCALE, 1, 1);
    }
  }
}

function drawSprite(bmp, x, y, { flip = false, halo = true, scale = 1 } = {}) {
  x = Math.round(x);
  y = Math.round(y);

  // 1px 흰 테두리를 먼저 둘러 어떤 배경(디더 회색, 검은 버튼)에서도 보이게 한다.
  if (halo) {
    ctx.fillStyle = '#fff';
    for (let j = 0; j < bmp.height; j++) {
      for (let i = 0; i < bmp.width; i++) {
        if (bmp.get(i, j) !== BLACK) continue;
        const px = flip ? bmp.width - 1 - i : i;
        ctx.fillRect(x + px * scale - 1, y + j * scale - 1, scale + 2, scale + 2);
      }
    }
  }

  ctx.fillStyle = '#000';
  for (let j = 0; j < bmp.height; j++) {
    for (let i = 0; i < bmp.width; i++) {
      if (bmp.get(i, j) !== BLACK) continue;
      const px = flip ? bmp.width - 1 - i : i;
      ctx.fillRect(x + px * scale, y + j * scale, scale, scale);
    }
  }
}
