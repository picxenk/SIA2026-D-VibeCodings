// AI 그림 룰렛의 핵심 데이터와 그림 생성.
// - 주제는 base64로 감춰 두고, 당첨된 하나만 풀어서 보여 준다.
// - 그림은 AI에게 52×30 "픽셀 격자"로 받아 문서(416×240)에 8배로 확대한다.
//   (8 × 52 = 416, 8 × 30 = 240 이라 딱 맞는다.)

import { Bitmap, BLACK, WHITE, PIXEL_BLACK, PIXEL_WHITE } from './bitmap.js';
import { line } from './raster.js';

export const GRID_WIDTH = 52;
export const GRID_HEIGHT = 30;

// 순서를 바꾸면 주제도 바뀐다. 화면에는 번호조차 보이지 않는다.
const TOPICS = [
  '7Jqw7KO8IOqzoOyWkeydtA==', // 우주 고양이
  '64us67mbIOyVhOuemCDshLE=', // 달빛 아래 성
  '6rGw64yA7ZWcIOusuOyWtA==', // 거대한 문어
  '7IKs66eJ7J2YIOuhnOu0hw==', // 사막의 로봇
  '64iIIOuCtOumrOuKlCDrp4jsnYQ=', // 눈 내리는 마을
  '7Ius7ZW07J2YIOuTseuMgA==', // 심해의 등대
  '64Kg7JWE64uk64uI64qUIOqzoOuemA==', // 날아다니는 고래
  '7ZWg66Gc7JyIIO2YuOuwlQ==', // 할로윈 호박
  '7ZS8652866+465Oc7J2YIOyZlQ==', // 피라미드의 왕
  '67Ka6r2D6rO8IOq4sOywqA==', // 벚꽃과 기차
  '6rWs66aEIOychOydmCDshLE=', // 구름 위의 성
  '64Sk7JioIOuPhOyLnA==', // 네온 도시
];

export const SEGMENTS = TOPICS.length;

export function topicAt(index) {
  const bytes = Uint8Array.from(atob(TOPICS[index]), (ch) => ch.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

export function randomTopicIndex() {
  const value = crypto.getRandomValues(new Uint32Array(1))[0];
  return value % SEGMENTS;
}

// ---------- 룰렛 바퀴 ----------

const TAU = Math.PI * 2;

// 픽셀 단위로 직접 칠해 안티앨리어싱 없는 1-bit 바퀴를 만든다.
// rotation은 라디안(시계 방향), highlight는 당첨 칸을 검게 칠한다.
export function renderWheel(canvas, rotation, highlight = -1) {
  const size = canvas.width;
  const ctx = canvas.getContext('2d');
  const image = ctx.createImageData(size, size);
  const out = new Uint32Array(image.data.buffer);
  const center = size / 2;
  const radius = size * 0.44;
  const hub = size * 0.15;
  const segAngle = TAU / SEGMENTS;

  for (let y = 0; y < size; y++) {
    const dy = y + 0.5 - center;
    for (let x = 0; x < size; x++) {
      const dx = x + 0.5 - center;
      const distance = Math.hypot(dx, dy);
      let color = 0; // 투명

      if (distance <= radius) {
        if (distance > radius - 2.5) {
          color = PIXEL_BLACK; // 바깥 테두리
        } else {
          let angle = Math.atan2(dy, dx) + Math.PI / 2 - rotation;
          angle = ((angle % TAU) + TAU) % TAU;
          const index = Math.floor(angle / segAngle) % SEGMENTS;
          const edge = Math.min(angle - index * segAngle, (index + 1) * segAngle - angle) * distance;
          if (index === highlight) color = PIXEL_BLACK;
          else if (edge < 1.2) color = PIXEL_BLACK; // 칸 구분선
          else if (index % 2 === 1 && (x + y) & 1) color = PIXEL_BLACK; // 홀수 칸은 50% 회색
          else color = PIXEL_WHITE;
        }
      }

      if (distance <= hub) {
        if (distance > hub - 2.5) color = PIXEL_BLACK; // 중심 링
        else if (distance <= 2) color = PIXEL_BLACK;
        else color = PIXEL_WHITE;
      }

      out[y * size + x] = color;
    }
  }

  drawPointer(out, size);
  ctx.putImageData(image, 0, 0);
}

// 바퀴 위쪽의 고정된 삼각형 바늘. 검은 삼각형 둘레에 흰 테두리를 둘러 테두리 위에서도 보인다.
function drawPointer(out, size) {
  const center = size / 2;
  const tip = Math.round(size * 0.14);
  const half = size * 0.048;
  for (let y = 2; y <= tip; y++) {
    const t = (y - 2) / (tip - 2);
    const inner = Math.round(half * (1 - t));
    for (let x = Math.round(center - inner - 1); x <= Math.round(center + inner + 1); x++) {
      out[y * size + x] = PIXEL_WHITE;
    }
    for (let x = Math.round(center - inner); x <= Math.round(center + inner); x++) {
      out[y * size + x] = PIXEL_BLACK;
    }
  }
}

// ---------- AI 그림 ----------

// 52×30 격자를 요청한다. 격자가 크면 모델이 줄을 놓치기 쉬워서,
// 줄 수나 길이가 달라도 받은 그림을 52×30으로 다시 늘려 맞춘다.
const DRAW_PROMPT = `You are a pixel artist for a 1-bit (black and white) drawing app.
Draw the given Korean theme as ASCII pixel art on a 52-column by 30-row grid.

Rules:
- Output ONLY the grid. No explanation, no title, no code fence.
- Exactly 30 lines. Each line exactly 52 characters.
- Use '#' for a black pixel and '.' for a white pixel.
- Make the subject large, centered, and easy to recognize as a silhouette.
- Add a simple background so the picture fills the whole grid.
- Never draw letters, words, or a frame.`;

export async function requestAIPicture(theme, settings, signal) {
  const text =
    settings.provider === 'gemini'
      ? await callGemini(theme, settings, signal)
      : await callOpenAI(theme, settings, signal);
  return parseArt(text);
}

async function callOpenAI(theme, settings, signal) {
  const response = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${settings.key}`,
    },
    signal,
    body: JSON.stringify({
      model: settings.model || 'gpt-4o-mini',
      temperature: 0.85,
      max_tokens: 2000,
      messages: [
        { role: 'system', content: DRAW_PROMPT },
        { role: 'user', content: `Theme: ${theme}` },
      ],
    }),
  });

  if (!response.ok) throw new Error(await errorDetail(response, 'OpenAI'));
  const data = await response.json();
  return data.choices?.[0]?.message?.content || '';
}

async function callGemini(theme, settings, signal) {
  const model = settings.model || 'gemini-2.0-flash';
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': settings.key,
    },
    signal,
    body: JSON.stringify({
      contents: [{ role: 'user', parts: [{ text: `${DRAW_PROMPT}\n\nTheme: ${theme}` }] }],
      generationConfig: { temperature: 0.9, maxOutputTokens: 2048 },
    }),
  });

  if (!response.ok) throw new Error(await errorDetail(response, 'Gemini'));
  const data = await response.json();
  return data.candidates?.[0]?.content?.parts?.map((part) => part.text || '').join('') || '';
}

async function errorDetail(response, name) {
  let detail = '';
  try {
    const body = await response.json();
    detail = body.error?.message || '';
  } catch {
    // 응답이 JSON이 아닐 수 있다.
  }
  return detail || `${name} 오류 (${response.status})`;
}

const INK = new Set(['#', '█', '■', '◼', '▮', '@', 'X', 'x', '*', '●', '1']);
const PAPER = new Set(['.', '·', ' ', '□', '0', '-', '_']);

// AI 응답에서 "#/. 격자" 줄만 골라 낸다. 앞뒤 설명이나 코드 펜스는 버린다.
function parseArt(text) {
  const rows = [];
  for (const raw of String(text).split(/\r?\n/)) {
    if (raw.includes('```')) continue;
    const line = raw.trim();
    if (line.length < 12) continue;

    let ok = true;
    let converted = '';
    for (const ch of line) {
      if (INK.has(ch)) converted += '#';
      else if (PAPER.has(ch)) converted += '.';
      else {
        ok = false;
        break;
      }
    }
    if (ok && converted.includes('#')) rows.push(converted);
  }

  if (rows.length < 8) throw new Error('AI 응답에서 그림을 찾지 못했습니다');
  return resampleGrid(rows);
}

// 줄 수·길이가 제각각인 격자를 52×30으로 늘려 맞춘다 (가장 가까운 칸 복사).
function resampleGrid(rows) {
  const width = Math.max(...rows.map((row) => row.length));
  const source = rows.map((row) => row.padEnd(width, '.'));
  const bmp = new Bitmap(GRID_WIDTH, GRID_HEIGHT);
  let black = 0;

  for (let y = 0; y < GRID_HEIGHT; y++) {
    const sy = Math.min(source.length - 1, Math.floor(((y + 0.5) * source.length) / GRID_HEIGHT));
    const row = source[sy];
    for (let x = 0; x < GRID_WIDTH; x++) {
      const sx = Math.min(width - 1, Math.floor(((x + 0.5) * width) / GRID_WIDTH));
      if (row[sx] === '#') {
        bmp.set(x, y, BLACK);
        black++;
      }
    }
  }

  const total = GRID_WIDTH * GRID_HEIGHT;
  if (black < total * 0.01 || black > total * 0.8) {
    throw new Error('AI가 그린 그림이 비어 있습니다');
  }
  return bmp;
}

// ---------- AI가 없을 때의 대체 그림 ----------

// 주제 글자에서 시드를 뽑아 별·달·산·오두막이 있는 1-bit 풍경을 그린다.
export function paintFallback(theme) {
  const rand = mulberry32(hashString(theme));
  const bmp = new Bitmap(GRID_WIDTH, GRID_HEIGHT);
  const horizon = 18 + Math.floor(rand() * 5);

  for (let i = 0; i < 24; i++) {
    bmp.set(Math.floor(rand() * GRID_WIDTH), Math.floor(rand() * (horizon - 4)), BLACK);
  }

  const moonX = 6 + Math.floor(rand() * (GRID_WIDTH - 12));
  const moonY = 3 + Math.floor(rand() * Math.max(1, horizon - 9));
  const moonR = 2 + Math.floor(rand() * 2);
  for (let dy = -moonR; dy <= moonR; dy++) {
    for (let dx = -moonR; dx <= moonR; dx++) {
      if (dx * dx + dy * dy <= moonR * moonR) bmp.set(moonX + dx, moonY + dy, BLACK);
    }
  }

  const ridge = new Array(GRID_WIDTH).fill(horizon);
  for (let p = 0, peaks = 2 + Math.floor(rand() * 3); p < peaks; p++) {
    const peakX = Math.floor(rand() * GRID_WIDTH);
    const height = 4 + Math.floor(rand() * 6);
    const spread = 5 + Math.floor(rand() * 9);
    for (let x = Math.max(0, peakX - spread); x <= Math.min(GRID_WIDTH - 1, peakX + spread); x++) {
      const y = horizon - Math.round(height * (1 - Math.abs(x - peakX) / spread));
      if (y < ridge[x]) ridge[x] = y;
    }
  }
  for (let x = 0; x < GRID_WIDTH; x++) {
    bmp.set(x, ridge[x], BLACK);
    bmp.set(x, horizon, BLACK);
    for (let y = ridge[x] + 1; y < horizon; y++) if ((x + y) & 1) bmp.set(x, y, BLACK);
  }

  for (let y = horizon + 1; y < GRID_HEIGHT; y++) {
    for (let x = 0; x < GRID_WIDTH; x++) if ((x + y) & 1) bmp.set(x, y, BLACK);
  }

  const cabinW = 8;
  const cabinH = 5;
  const cabinX = 3 + Math.floor(rand() * Math.max(1, GRID_WIDTH - cabinW - 6));
  const cabinY = horizon - cabinH + 1;
  for (let y = 0; y < cabinH; y++) {
    bmp.set(cabinX, cabinY + y, BLACK);
    bmp.set(cabinX + cabinW - 1, cabinY + y, BLACK);
  }
  for (let x = 0; x < cabinW; x++) bmp.set(cabinX + x, cabinY + cabinH - 1, BLACK);
  const roofX = cabinX + Math.floor(cabinW / 2);
  line(cabinX - 1, cabinY - 1, roofX, cabinY - 4, (x, y) => bmp.set(x, y, BLACK));
  line(cabinX + cabinW, cabinY - 1, roofX, cabinY - 4, (x, y) => bmp.set(x, y, BLACK));
  bmp.fillRect(cabinX + 3, cabinY + 2, 2, 3, BLACK);
  bmp.set(cabinX + 1, cabinY + 2, WHITE);

  return bmp;
}

function hashString(text) {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function mulberry32(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
