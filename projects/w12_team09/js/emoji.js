// 그림 → 이모지. AI 비전이 있으면 그림 속 동물·사물을 묻고,
// 키가 없거나 실패하면 작은 1-bit 도식과 닮은 것을 골라 대신한다.
// 고른 이모지는 시스템 이모지 폰트를 1-bit 비트맵으로 다시 찍어 문서에 넣는다.

import { Bitmap, BLACK, WHITE, CLEAR, bitmapToCanvas, inkBounds, resizeBinary } from './bitmap.js';
import { requestVision } from './analysis.js';

const EMOJI_PROMPT = `You are helping a 1-bit black-and-white drawing app.
Look at the drawing and name the single animal or object it depicts.
Reply with ONLY a JSON object, no markdown:
{
  "emoji": "one single emoji character for it (no skin tone, no ZWJ sequence)",
  "name": "its name in Korean, 2 to 10 characters"
}
If the drawing is ambiguous, choose the closest everyday animal or object.`;

// ---------- AI 인식 ----------

export async function requestAIEmoji(region, settings, signal) {
  const text = await requestVision(regionDataURL(region), EMOJI_PROMPT, settings, signal);
  const match = text.match(/\{[\s\S]*\}/);
  if (!match) throw new Error('AI 응답에서 JSON을 찾지 못했습니다');
  const raw = JSON.parse(match[0]);
  const emoji = singleEmoji(raw.emoji);
  if (!emoji) throw new Error('AI가 이모지를 돌려주지 않았습니다');
  const name = typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim().slice(0, 12) : '이모지';
  return { emoji, name, source: 'ai' };
}

function singleEmoji(value) {
  if (typeof value !== 'string') return null;
  const text = value.trim();
  if (!text || text.length > 12) return null;
  const parts = Intl.Segmenter
    ? [...new Intl.Segmenter('ko', { granularity: 'grapheme' }).segment(text)].map((part) => part.segment)
    : Array.from(text);
  return parts.length === 1 && /\p{Extended_Pictographic}/u.test(parts[0]) ? parts[0] : null;
}

function regionDataURL(region) {
  const canvas = document.createElement('canvas');
  canvas.width = region.width;
  canvas.height = region.height;
  bitmapToCanvas(region, canvas);
  return canvas.toDataURL('image/png');
}

// ---------- 로컬 인식 ----------

// 16×16 도식. 흔하게 그리는 낙서와 얼마나 닮았는지 비교한다.
const TEMPLATES = [
  {
    emoji: '🐱', name: '고양이', rows: [
      '#..............#', '##............##', '###..........###', '####........####',
      '#####......#####', '################', '##.##......##.##', '##.##......##.##',
      '######.##.######', '#####.####.#####', '################', '####...##...####',
      '#####.####.#####', '######.##.######', '#####......#####', '................',
    ],
  },
  {
    emoji: '🐶', name: '강아지', rows: [
      '.##..........##.', '.###........###.', '.####......####.', '.#####....#####.',
      '.##############.', '##.##......##.##', '##.##......##.##', '################',
      '#####.####.#####', '################', '#######..#######', '################',
      '######....######', '#####......#####', '####........####', '................',
    ],
  },
  {
    emoji: '🐟', name: '물고기', rows: [
      '................', '.......##.......', '....########....', '..############..',
      '.###.####..##.#.', '################', '################', '.###.####..##.#.',
      '..############..', '....########....', '.......##.......', '................',
      '................', '................', '................', '................',
    ],
  },
  {
    emoji: '🐦', name: '새', rows: [
      '................', '......####......', '....########....', '..###########...',
      '.####.#######...', '################', '.##############.', '..############..',
      '...########.....', '....###.###.....', '.....#.#.#......', '................',
      '................', '................', '................', '................',
    ],
  },
  {
    emoji: '☀️', name: '해', rows: [
      '.......##.......', '.......##.......', '.##....##....##.', '..##...##...##..',
      '...##..##..##...', '....##.##.##....', '.....######.....', '################',
      '################', '.....######.....', '....##.##.##....', '...##..##..##...',
      '..##...##...##..', '.##....##....##.', '.......##.......', '................',
    ],
  },
  {
    emoji: '🌙', name: '달', rows: [
      '......####......', '....####........', '...###..........', '..###...........',
      '.###............', '.##.............', '##..............', '##..............',
      '##..............', '.##.............', '.###............', '..###...........',
      '...###..........', '....####........', '......####......', '................',
    ],
  },
  {
    emoji: '🏠', name: '집', rows: [
      '.......##.......', '......####......', '.....######.....', '....########....',
      '...##########...', '..############..', '.##############.', '################',
      '###..######..###', '###..######..###', '###..######..###', '###..######..###',
      '###..######..###', '###..######..###', '################', '................',
    ],
  },
  {
    emoji: '🌳', name: '나무', rows: [
      '......####......', '....########....', '...##########...', '..############..',
      '.##############.', '################', '################', '################',
      '.##############.', '......####......', '......####......', '......####......',
      '......####......', '......####......', '....########....', '................',
    ],
  },
  {
    emoji: '🌸', name: '꽃', rows: [
      '.....####.......', '...##....##.....', '..##..##..##....', '..##.####.##....',
      '...##....##.....', '.....####.......', '.......##.......', '.......##.......',
      '.....######.....', '.......##.......', '.......##.......', '....########....',
      '.......##.......', '.......##.......', '....########....', '................',
    ],
  },
  {
    emoji: '❤️', name: '하트', rows: [
      '..###....###....', '.#####..#####...', '###############.', '###############.',
      '###############.', '.#############..', '..###########...', '...#########....',
      '....#######.....', '.....#####......', '......###.......', '.......#........',
      '................', '................', '................', '................',
    ],
  },
  {
    emoji: '⭐', name: '별', rows: [
      '.......##.......', '.......##.......', '......####......', '......####......',
      '################', '.##############.', '..############..', '...##########...',
      '...#####..#####.', '..####....####..', '.####......####.', '###..........###',
      '................', '................', '................', '................',
    ],
  },
  {
    emoji: '🚗', name: '자동차', rows: [
      '................', '.....######.....', '...##########...', '..############..',
      '.##############.', '################', '###..####..#####', '###..####..#####',
      '################', '################', '##.##....##.##..', '##.##....##.##..',
      '................', '................', '................', '................',
    ],
  },
  {
    emoji: '🍎', name: '사과', rows: [
      '.......##.......', '......####......', '.....##..##.....', '...##########...',
      '..############..', '.##############.', '################', '################',
      '################', '.##############.', '..############..', '...##########...',
      '....########....', '.....######.....', '......####......', '................',
    ],
  },
].map((template) => ({ ...template, bitmap: Bitmap.fromStrings(template.rows) }));

// 두 비트맵이 얼마나 같은지: Dice 계수 (0 = 다름, 1 = 같음).
// 주변 픽셀까지 너그럽게 보면 무작위 낙서도 도식에 맞아떨어지므로 정확히 겹친 픽셀만 센다.
function score(a, b) {
  let overlap = 0;
  let inkA = 0;
  let inkB = 0;
  for (let i = 0; i < a.pixels.length; i++) {
    if (a.pixels[i] === BLACK) inkA++;
    if (b.pixels[i] === BLACK) inkB++;
    if (a.pixels[i] === BLACK && b.pixels[i] === BLACK) overlap++;
  }
  return (2 * overlap) / Math.max(1, inkA + inkB);
}

// 외곽선으로 그린 낙서도 도식과 비교할 수 있도록 안쪽 빈 공간을 채운다.
function fillHoles(src) {
  const out = new Bitmap(src.width, src.height);
  for (let i = 0; i < src.pixels.length; i++) {
    if (src.pixels[i] === BLACK) out.pixels[i] = BLACK;
  }

  const seen = new Uint8Array(src.pixels.length);
  const stack = [];
  for (let x = 0; x < src.width; x++) stack.push([x, 0], [x, src.height - 1]);
  for (let y = 0; y < src.height; y++) stack.push([0, y], [src.width - 1, y]);

  while (stack.length) {
    const [x, y] = stack.pop();
    if (x < 0 || y < 0 || x >= src.width || y >= src.height) continue;
    const i = y * src.width + x;
    if (seen[i] || out.pixels[i] === BLACK) continue;
    seen[i] = 1;
    stack.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]);
  }

  for (let i = 0; i < out.pixels.length; i++) {
    if (!seen[i]) out.pixels[i] = BLACK;
  }
  return out;
}

function mirror(src) {
  const out = new Bitmap(src.width, src.height);
  for (let y = 0; y < src.height; y++) {
    for (let x = 0; x < src.width; x++) {
      if (src.get(x, y) === BLACK) out.set(src.width - 1 - x, y, BLACK);
    }
  }
  return out;
}

export function recognizeLocally(region) {
  const bounds = inkBounds(region);
  if (!bounds) return null;
  const cropped = region.copyRect(bounds.x, bounds.y, bounds.w, bounds.h);
  const normalize = (bmp) => {
    const box = inkBounds(bmp);
    return box ? resizeBinary(bmp.copyRect(box.x, box.y, box.w, box.h), 16, 16, 0.22) : null;
  };
  const candidates = [normalize(cropped), normalize(fillHoles(cropped))].filter(Boolean);
  const flipped = candidates.map(mirror);

  let best = null;
  for (const template of TEMPLATES) {
    let value = 0;
    for (const candidate of [...candidates, ...flipped]) {
      value = Math.max(value, score(candidate, template.bitmap));
    }
    if (!best || value > best.score) best = { emoji: template.emoji, name: template.name, score: value, source: 'local' };
  }
  return best && best.score >= 0.65 ? best : null;
}

// ---------- 이모지를 1-bit 그림으로 ----------

export async function emojiToBitmap(emoji, maxW, maxH) {
  if (document.fonts?.ready) await document.fonts.ready;

  const fontSize = 128;
  const padding = 24;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = fontSize + padding * 2;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.font = `${fontSize}px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(emoji, canvas.width / 2, canvas.height / 2);

  const rgba = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  const glyph = new Bitmap(canvas.width, canvas.height);
  for (let i = 0; i < rgba.length; i += 4) {
    const alpha = rgba[i + 3] / 255;
    if (alpha < 0.2) continue;
    const luminance = (0.299 * rgba[i] + 0.587 * rgba[i + 1] + 0.114 * rgba[i + 2]) * alpha + 255 * (1 - alpha);
    if (luminance < 175) glyph.pixels[i / 4] = BLACK;
  }

  const bounds = inkBounds(glyph);
  if (!bounds) return null;
  const cropped = glyph.copyRect(bounds.x, bounds.y, bounds.w, bounds.h);
  const scale = Math.min(maxW / cropped.width, maxH / cropped.height);
  const width = Math.max(1, Math.min(maxW, Math.round(cropped.width * scale)));
  const height = Math.max(1, Math.min(maxH, Math.round(cropped.height * scale)));
  return resizeBinary(cropped, width, height, 0.4);
}

// 선택 영역 마스크를 적용해 분석할 지역만 남긴 사본.
export function copyRegion(source, area, mask) {
  const region = source.copyRect(area.x, area.y, area.w, area.h);
  for (let y = 0; y < area.h; y++) {
    for (let x = 0; x < area.w; x++) {
      const i = y * area.w + x;
      const outside = mask ? mask.get(x, y) !== BLACK : false;
      if (outside || region.pixels[i] === CLEAR) region.pixels[i] = WHITE;
    }
  }
  return region;
}
