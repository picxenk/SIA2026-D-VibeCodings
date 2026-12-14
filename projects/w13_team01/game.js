/* ═══════════════════════════════════════════════════════════════
   BEAT CLOSET · 비트 옷장
   100 BPM rhythm dress-up game
   ─────────────────────────────────────────────────────────────
   CONFIG is intentionally near the top. Tweak the timing here.
   ═══════════════════════════════════════════════════════════════ */
(() => {
  'use strict';

  const CONFIG = {
    bpm: 100,
    perfectMs: 90,
    goodMs: 180,
    countInBeats: 2,
    activeBeats: 3,
    stopMs: 760,
    nextSlotGapMs: 420,
    resultDelayMs: 940,
    resultInputGuardMs: 420,
    reelSpeed: 8.2,
    reelCells: 64
  };

  // Handy for tweaking in the console / during QA.
  window.BEAT_CLOSET_CONFIG = CONFIG;

  const BEAT = 60000 / CONFIG.bpm;
  const BEAT_SEC = BEAT / 1000;
  const PERFECT_SEC = CONFIG.perfectMs / 1000;
  const GOOD_SEC = CONFIG.goodMs / 1000;

  /* ── tiny canvas helpers ───────────────────────────────────── */
  const W = 72;
  const H = 108;
  const OUT = '#6c3b56';
  const SKIN = '#ffe3d3';
  const SKIN_SH = '#efb4aa';
  const SKIN_HI = '#fff5ec';
  const BABY_HAIR = '#c8afd8';

  const $ = (id) => document.getElementById(id);

  function getCtx(canvas) {
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    return ctx;
  }

  function clear(ctx, w = W, h = H) {
    ctx.clearRect(0, 0, w, h);
  }

  function px(ctx, x, y, w = 1, h = 1, color = OUT) {
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  }

  function outlinedRect(ctx, x, y, w, h, fill, outline = OUT, thickness = 1) {
    px(ctx, x - thickness, y - thickness, w + thickness * 2, h + thickness * 2, outline);
    px(ctx, x, y, w, h, fill);
  }

  function ellipseRows(cx, cy, rx, ry) {
    const rows = [];
    const yStart = Math.max(0, Math.floor(cy - ry));
    const yEnd = Math.min(H - 1, Math.ceil(cy + ry));
    for (let y = yStart; y <= yEnd; y++) {
      const dy = (y + 0.5 - cy) / ry;
      if (dy * dy > 1) continue;
      const half = rx * Math.sqrt(1 - dy * dy);
      const x0 = Math.ceil(cx - half - 0.5);
      const x1 = Math.floor(cx + half - 0.5);
      if (x1 >= x0) rows.push([x0, x1, y]);
    }
    return rows;
  }

  function ellipseFill(ctx, cx, cy, rx, ry, color) {
    const rows = ellipseRows(cx, cy, rx, ry);
    ctx.fillStyle = color;
    for (const [x0, x1, y] of rows) ctx.fillRect(x0, y, x1 - x0 + 1, 1);
  }

  function ellipse(ctx, cx, cy, rx, ry, fill, outline = null) {
    if (outline) ellipseFill(ctx, cx, cy, rx + 1, ry + 1, outline);
    ellipseFill(ctx, cx, cy, rx, ry, fill);
  }

  function shadedEllipse(ctx, cx, cy, rx, ry, base, shadow, outline = OUT, highlight = null) {
    ellipseFill(ctx, cx, cy, rx + 1, ry + 1, outline);
    const rows = ellipseRows(cx, cy, rx, ry);
    for (const [x0, x1, y] of rows) {
      for (let x = x0; x <= x1; x++) {
        const nx = (x + 0.5 - cx) / rx;
        const ny = (y + 0.5 - cy) / ry;
        let col = base;
        if (ny > 0.35 || nx < -0.54) col = shadow;
        if (highlight && nx < -0.25 && ny < -0.4) col = highlight;
        ctx.fillStyle = col;
        ctx.fillRect(x, y, 1, 1);
      }
    }
  }

  function fillPoly(ctx, points, color) {
    if (!points.length) return;
    const ys = points.map((p) => p[1]);
    const y0 = Math.floor(Math.min(...ys));
    const y1 = Math.ceil(Math.max(...ys));
    ctx.fillStyle = color;
    for (let y = y0; y <= y1; y++) {
      const sy = y + 0.5;
      const xs = [];
      for (let i = 0; i < points.length; i++) {
        const a = points[i];
        const b = points[(i + 1) % points.length];
        if ((a[1] <= sy && b[1] > sy) || (b[1] <= sy && a[1] > sy)) {
          xs.push(a[0] + ((sy - a[1]) / (b[1] - a[1])) * (b[0] - a[0]));
        }
      }
      xs.sort((a, b) => a - b);
      for (let k = 0; k + 1 < xs.length; k += 2) {
        const x0 = Math.ceil(xs[k] - 0.5);
        const x1 = Math.floor(xs[k + 1] - 0.5);
        if (x1 >= x0) ctx.fillRect(x0, y, x1 - x0 + 1, 1);
      }
    }
  }

  function outlinedPoly(ctx, points, fill, outline = OUT) {
    const dirs = [
      [-1, 0], [1, 0], [0, -1], [0, 1],
      [-1, -1], [1, -1], [-1, 1], [1, 1]
    ];
    for (const [dx, dy] of dirs) {
      fillPoly(ctx, points.map(([x, y]) => [x + dx, y + dy]), outline);
    }
    fillPoly(ctx, points, fill);
  }

  const STAR_ROWS = [
    '...#...',
    '...#...',
    '..###..',
    '#######',
    '.#####.',
    '..###..',
    '.##.##.',
    '##...##'
  ];

  const HEART_ROWS = [
    '.##.##.',
    '#######',
    '#######',
    '.#####.',
    '..###..',
    '...#...'
  ];

  function stampRows(ctx, rows, x, y, color, scale = 1) {
    ctx.fillStyle = color;
    for (let ry = 0; ry < rows.length; ry++) {
      for (let rx = 0; rx < rows[ry].length; rx++) {
        if (rows[ry][rx] === '#') {
          ctx.fillRect(x + rx * scale, y + ry * scale, scale, scale);
        }
      }
    }
  }

  function pixelStar(ctx, cx, cy, scale, color, outline = OUT) {
    const width = 7 * scale;
    const height = 8 * scale;
    const x = Math.round(cx - width / 2);
    const y = Math.round(cy - height / 2);
    const dirs = [[-1, 0], [1, 0], [0, -1], [0, 1]];
    for (const [dx, dy] of dirs) {
      stampRows(ctx, STAR_ROWS, x + dx, y + dy, outline, scale);
    }
    stampRows(ctx, STAR_ROWS, x, y, color, scale);
  }

  function pixelHeart(ctx, cx, cy, scale, color, outline = OUT) {
    const width = 7 * scale;
    const height = 6 * scale;
    const x = Math.round(cx - width / 2);
    const y = Math.round(cy - height / 2);
    const dirs = [[-1, 0], [1, 0], [0, -1], [0, 1]];
    for (const [dx, dy] of dirs) {
      stampRows(ctx, HEART_ROWS, x + dx, y + dy, outline, scale);
    }
    stampRows(ctx, HEART_ROWS, x, y, color, scale);
  }

  function drawFace(ctx, blink) {
    // softly curved brows
    px(ctx, 21, 26, 2, 1, '#9a5b66');
    px(ctx, 23, 25, 5, 1, '#9a5b66');
    px(ctx, 28, 26, 2, 1, '#9a5b66');
    px(ctx, 42, 26, 2, 1, '#9a5b66');
    px(ctx, 44, 25, 5, 1, '#9a5b66');
    px(ctx, 49, 26, 2, 1, '#9a5b66');

    if (blink) {
      px(ctx, 21, 36, 2, 1, OUT);
      px(ctx, 23, 37, 8, 1, OUT);
      px(ctx, 31, 36, 2, 1, OUT);
      px(ctx, 20, 35, 1, 1, OUT);
      px(ctx, 34, 35, 1, 1, OUT);
      px(ctx, 39, 36, 2, 1, OUT);
      px(ctx, 41, 37, 8, 1, OUT);
      px(ctx, 49, 36, 2, 1, OUT);
      px(ctx, 38, 35, 1, 1, OUT);
      px(ctx, 52, 35, 1, 1, OUT);
      px(ctx, 23, 38, 4, 1, '#e4a2b1');
      px(ctx, 41, 38, 4, 1, '#e4a2b1');
    } else {
      // rounded glassy left eye
      outlinedPoly(ctx, [
        [23, 31], [30, 31], [32, 33], [32, 38], [30, 42], [23, 42], [21, 38], [21, 33]
      ], '#fff9f2');
      ellipse(ctx, 27, 37, 3.7, 4.7, '#5fb9ff', '#2b66ad');
      ellipseFill(ctx, 27, 37, 2.8, 3.6, '#42a0ef');
      ellipseFill(ctx, 27, 38, 1.6, 2.7, '#1f68b6');
      px(ctx, 26, 39, 2, 2, '#103767');
      px(ctx, 24, 33, 2, 2, '#ffffff');
      px(ctx, 29, 40, 1, 1, '#d5f4ff');
      px(ctx, 23, 37, 1, 2, '#b9e9ff');
      px(ctx, 19, 29, 3, 1, OUT);
      px(ctx, 21, 30, 13, 1, OUT);
      px(ctx, 33, 30, 1, 1, OUT);
      px(ctx, 19, 28, 1, 1, OUT);
      px(ctx, 23, 42, 7, 1, '#e6a5b5');
      px(ctx, 21, 35, 1, 3, '#d28d9e');

      // rounded glassy right eye
      outlinedPoly(ctx, [
        [42, 31], [49, 31], [51, 33], [51, 38], [49, 42], [42, 42], [40, 38], [40, 33]
      ], '#fff9f2');
      ellipse(ctx, 45, 37, 3.7, 4.7, '#5fb9ff', '#2b66ad');
      ellipseFill(ctx, 45, 37, 2.8, 3.6, '#42a0ef');
      ellipseFill(ctx, 45, 38, 1.6, 2.7, '#1f68b6');
      px(ctx, 44, 39, 2, 2, '#103767');
      px(ctx, 42, 33, 2, 2, '#ffffff');
      px(ctx, 47, 40, 1, 1, '#d5f4ff');
      px(ctx, 41, 37, 1, 2, '#b9e9ff');
      px(ctx, 38, 29, 3, 1, OUT);
      px(ctx, 38, 30, 13, 1, OUT);
      px(ctx, 38, 30, 1, 1, OUT);
      px(ctx, 52, 28, 1, 1, OUT);
      px(ctx, 41, 42, 7, 1, '#e6a5b5');
      px(ctx, 50, 35, 1, 3, '#d28d9e');

      // tiny lower-lash sparkles
      px(ctx, 21, 43, 2, 1, '#f7d7df');
      px(ctx, 49, 43, 2, 1, '#f7d7df');
    }

    // blush
    ellipseFill(ctx, 21.5, 45, 5.2, 2.4, '#ffbecb');
    ellipseFill(ctx, 50.5, 45, 5.2, 2.4, '#ffbecb');
    px(ctx, 17, 44, 3, 1, '#ffaebf');
    px(ctx, 52, 44, 3, 1, '#ffaebf');
    px(ctx, 22, 44, 1, 1, '#ffd7df');
    px(ctx, 50, 44, 1, 1, '#ffd7df');
    px(ctx, 26, 46, 2, 1, '#ffd9e1');

    // nose + open glossy smile
    px(ctx, 35, 43, 2, 1, '#e7a49e');
    px(ctx, 36, 44, 1, 1, '#f5c6bb');
    px(ctx, 33, 46, 2, 1, '#dc7b96');
    px(ctx, 39, 46, 2, 1, '#dc7b96');
    px(ctx, 34, 47, 7, 1, '#b83d65');
    px(ctx, 35, 48, 5, 2, '#8d1f48');
    px(ctx, 36, 48, 3, 1, '#ff9db2');
    px(ctx, 35, 47, 1, 1, '#fff9f5');
    px(ctx, 40, 47, 1, 1, '#d76686');
    px(ctx, 33, 48, 1, 1, '#ed91a8');
    px(ctx, 41, 48, 1, 1, '#ed91a8');

    // cheek sticker + tiny beauty mark
    pixelStar(ctx, 50, 45, 0.45, '#f2ffad', null);
    px(ctx, 33, 41, 1, 1, '#a56a6d');
  }

  function drawBody(ctx, blink = false) {
    // legs
    for (const lx of [28, 36]) {
      px(ctx, lx, 77, 8, 27, OUT);
      px(ctx, lx + 1, 78, 6, 24, SKIN);
      px(ctx, lx + 1, 79, 1, 21, SKIN_HI);
      px(ctx, lx + 5, 80, 1, 20, SKIN_SH);
      px(ctx, lx + 2, 91, 4, 1, SKIN_SH);
      px(ctx, lx + 2, 92, 3, 1, '#f8c6bb');
    }
    // bare feet, hidden by shoes once a pair is locked in
    outlinedRect(ctx, 23, 100, 13, 7, SKIN, OUT);
    outlinedRect(ctx, 36, 100, 13, 7, SKIN, OUT);
    px(ctx, 24, 101, 9, 1, SKIN_HI);
    px(ctx, 38, 101, 9, 1, SKIN_HI);
    px(ctx, 24, 105, 3, 1, SKIN_SH);
    px(ctx, 41, 105, 3, 1, SKIN_SH);

    // slim arms and little hands
    outlinedRect(ctx, 17, 58, 10, 23, SKIN, OUT);
    outlinedRect(ctx, 45, 58, 10, 23, SKIN, OUT);
    px(ctx, 18, 60, 1, 18, SKIN_HI);
    px(ctx, 53, 60, 1, 18, SKIN_SH);
    px(ctx, 20, 78, 4, 1, SKIN_SH);
    px(ctx, 48, 78, 4, 1, SKIN_SH);
    outlinedRect(ctx, 17, 79, 8, 7, SKIN, OUT);
    outlinedRect(ctx, 47, 79, 8, 7, SKIN, OUT);
    px(ctx, 18, 80, 2, 1, SKIN_HI);
    px(ctx, 50, 80, 2, 1, SKIN_HI);
    px(ctx, 19, 84, 1, 1, SKIN_SH);
    px(ctx, 51, 84, 1, 1, SKIN_SH);

    // torso
    outlinedPoly(ctx, [
      [26, 55], [46, 55], [47, 65], [46, 76], [41, 79], [31, 79], [26, 76], [25, 65]
    ], SKIN);
    px(ctx, 27, 57, 1, 18, SKIN_HI);
    px(ctx, 45, 58, 1, 17, SKIN_SH);
    px(ctx, 29, 76, 14, 2, SKIN_SH);
    px(ctx, 34, 70, 4, 1, '#f7c9bd');
    // collarbone
    px(ctx, 31, 59, 4, 1, '#f8c3b6');
    px(ctx, 37, 59, 4, 1, '#f8c3b6');

    // neck
    outlinedRect(ctx, 32, 49, 9, 11, SKIN, OUT);
    px(ctx, 33, 50, 1, 8, SKIN_HI);
    px(ctx, 39, 52, 1, 7, SKIN_SH);
    px(ctx, 34, 55, 5, 1, '#f5c1b5');

    // ears
    ellipse(ctx, 13.5, 34, 4.5, 6, SKIN, OUT);
    ellipse(ctx, 58.5, 34, 4.5, 6, SKIN, OUT);
    px(ctx, 14, 33, 1, 3, SKIN_SH);
    px(ctx, 57, 33, 1, 3, SKIN_SH);
    px(ctx, 13, 36, 2, 1, '#ffb8c3');
    px(ctx, 57, 36, 2, 1, '#ffb8c3');
    // tiny heart earrings
    pixelHeart(ctx, 11, 39, 0.45, '#f3f7ff', OUT);
    pixelHeart(ctx, 61, 39, 0.45, '#f3f7ff', OUT);

    // oversized doll head
    shadedEllipse(ctx, 36, 31, 20.5, 22, SKIN, SKIN_SH, OUT, SKIN_HI);
    px(ctx, 19, 23, 3, 1, SKIN_HI);
    px(ctx, 17, 31, 1, 4, SKIN_HI);
    px(ctx, 52, 48, 2, 1, '#f3b9ae');

    // pastel base set: cute enough to show, easy to cover with the real outfit
    outlinedRect(ctx, 28, 57, 16, 17, '#ffd9ea', OUT);
    outlinedRect(ctx, 31, 53, 2, 5, '#ffd9ea', OUT);
    outlinedRect(ctx, 39, 53, 2, 5, '#ffd9ea', OUT);
    px(ctx, 29, 58, 1, 1, OUT);
    px(ctx, 30, 59, 1, 1, OUT);
    px(ctx, 32, 60, 1, 1, OUT);
    px(ctx, 35, 60, 2, 1, OUT);
    px(ctx, 39, 59, 1, 1, OUT);
    px(ctx, 40, 58, 1, 1, OUT);
    px(ctx, 29, 69, 14, 1, '#f4a9c8');
    for (let x = 29; x <= 42; x += 3) px(ctx, x, 70, 2, 1, '#fff8fc');
    px(ctx, 29, 72, 14, 1, '#ffeef6');
    outlinedRect(ctx, 27, 74, 18, 8, '#ffd9ea', OUT);
    px(ctx, 35, 77, 2, 5, OUT);
    px(ctx, 28, 75, 16, 1, '#f4a9c8');
    px(ctx, 29, 79, 4, 1, '#fff8fc');
    px(ctx, 39, 79, 4, 1, '#fff8fc');
    // tiny star print on the base cami
    pixelHeart(ctx, 36, 65, 0.65, '#ff8fbd', null);
    // lavender choker + star charm
    px(ctx, 33, 51, 8, 1, '#8e6bb8');
    px(ctx, 35, 52, 4, 1, '#cbb1e7');
    pixelStar(ctx, 37, 54, 0.45, '#f2ff96', OUT);
    // tiny wrist sparkles
    px(ctx, 18, 77, 4, 1, '#e7edff');
    px(ctx, 51, 77, 4, 1, '#e7edff');
    px(ctx, 19, 78, 1, 1, '#aeb9dd');
    px(ctx, 52, 78, 1, 1, '#aeb9dd');

    // baby-fine wisps on the base head
    px(ctx, 24, 11, 3, 1, BABY_HAIR);
    px(ctx, 29, 10, 2, 1, BABY_HAIR);
    px(ctx, 45, 10, 3, 1, BABY_HAIR);

    drawFace(ctx, blink);
  }

  // A honey-peach bob with a big candy bow: shown only until the first hair reel lands.
  function defaultHairBack(ctx) {
    outlinedPoly(ctx, [
      [13, 27], [15, 15], [23, 9], [49, 9], [58, 15], [61, 28],
      [59, 42], [57, 54], [53, 61], [48, 58], [46, 49], [26, 49],
      [24, 58], [19, 61], [15, 54], [13, 42]
    ], '#f0c16f');
    fillPoly(ctx, [[17, 24], [23, 13], [33, 10], [24, 22], [17, 38]], '#ffe5a3');
    fillPoly(ctx, [[45, 12], [55, 20], [58, 35], [51, 29], [41, 18]], '#d6974d');
    px(ctx, 59, 34, 2, 15, '#b97839');
    px(ctx, 14, 36, 2, 14, '#b97839');
    px(ctx, 20, 58, 4, 2, '#b97839');
    px(ctx, 50, 58, 4, 2, '#b97839');
    // little curled ends
    px(ctx, 16, 54, 3, 5, '#f0c16f');
    px(ctx, 54, 54, 3, 5, '#f0c16f');
  }

  function defaultHairFront(ctx) {
    outlinedPoly(ctx, [
      [15, 30], [16, 17], [22, 10], [31, 8], [36, 12], [42, 8],
      [51, 10], [57, 17], [58, 30], [53, 31], [50, 21], [47, 32],
      [42, 22], [38, 34], [34, 23], [30, 33], [26, 22], [22, 31]
    ], '#f4c97c');
    outlinedPoly(ctx, [[13, 23], [19, 18], [22, 31], [20, 45], [17, 55], [14, 51], [11, 38]], '#f4c97c');
    outlinedPoly(ctx, [[59, 23], [53, 18], [50, 31], [52, 45], [55, 55], [59, 51], [61, 38]], '#f4c97c');

    fillPoly(ctx, [[19, 15], [28, 10], [38, 11], [29, 18], [21, 23]], '#ffe7a6');
    fillPoly(ctx, [[40, 11], [50, 16], [54, 26], [47, 24], [39, 17]], '#ffe0a0');
    fillPoly(ctx, [[24, 26], [32, 23], [39, 26], [32, 29], [25, 28]], '#d6974d');
    px(ctx, 15, 37, 2, 11, '#b97839');
    px(ctx, 55, 37, 2, 11, '#b97839');
    px(ctx, 23, 13, 3, 1, '#fff5cb');
    px(ctx, 44, 13, 2, 1, '#fff5cb');

    // the big cherry-pink bow
    const bowBase = '#ff6db6';
    const bowShade = '#d72d83';
    const bowLight = '#ffc4df';
    outlinedPoly(ctx, [[47, 12], [52, 6], [59, 7], [61, 13], [56, 18], [50, 18]], bowBase);
    outlinedPoly(ctx, [[56, 9], [62, 5], [67, 10], [65, 17], [58, 18], [55, 14]], bowBase);
    outlinedPoly(ctx, [[55, 14], [61, 14], [61, 20], [55, 20]], bowShade);
    outlinedPoly(ctx, [[56, 19], [59, 19], [57, 29], [53, 25]], bowBase);
    outlinedPoly(ctx, [[58, 19], [61, 20], [63, 28], [58, 25]], bowShade);
    fillPoly(ctx, [[50, 8], [55, 8], [55, 13], [50, 15]], bowLight);
    fillPoly(ctx, [[59, 8], [63, 8], [63, 13], [59, 15]], bowLight);
    px(ctx, 56, 15, 2, 2, '#fff2af');
    pixelStar(ctx, 58, 17, 0.5, '#f2ffab', OUT);
    // star clip on the other side
    pixelStar(ctx, 17, 22, 0.7, '#e9ff8e', OUT);
  }

  /* ── hair palettes + sprites ───────────────────────────────── */
  const HAIR_PINK = { base: '#ff8fc8', shade: '#d34e94', light: '#ffcfe6', dark: '#a43069', shine: '#fff1f9' };
  const HAIR_CHERRY = { base: '#b53555', shade: '#81193a', light: '#e56882', dark: '#610f2b', shine: '#ffb5c2' };
  const HAIR_BLUE = { base: '#6b86ff', shade: '#4052bf', light: '#c7d6ff', dark: '#2b3185', shine: '#f0f4ff' };
  const HAIR_VIOLET = { base: '#8b63b7', shade: '#66428b', light: '#cba8e7', dark: '#4d2c6b', shine: '#f1e3ff' };

  function hairTwintailsBack(ctx) {
    ellipse(ctx, 36, 31, 22, 23, HAIR_PINK.base, OUT);
    px(ctx, 15, 34, 3, 12, HAIR_PINK.shade);
    px(ctx, 54, 34, 3, 12, HAIR_PINK.shade);

    // left candy twintail
    outlinedPoly(ctx, [
      [16, 28], [10, 27], [5, 33], [3, 42], [5, 51], [10, 59],
      [7, 67], [10, 74], [17, 73], [20, 64], [18, 55], [20, 45],
      [20, 34]
    ], HAIR_PINK.base);
    fillPoly(ctx, [[9, 30], [13, 29], [13, 44], [11, 53], [8, 45]], HAIR_PINK.light);
    fillPoly(ctx, [[17, 47], [19, 43], [18, 62], [16, 71], [12, 72], [14, 60]], HAIR_PINK.shade);
    fillPoly(ctx, [[7, 58], [11, 56], [12, 67], [10, 72], [7, 67]], HAIR_PINK.light);

    // right candy twintail
    outlinedPoly(ctx, [
      [56, 28], [62, 27], [67, 33], [69, 42], [67, 51], [62, 59],
      [65, 67], [62, 74], [55, 73], [52, 64], [54, 55], [52, 45],
      [52, 34]
    ], HAIR_PINK.base);
    fillPoly(ctx, [[63, 30], [59, 29], [59, 44], [61, 53], [64, 45]], HAIR_PINK.light);
    fillPoly(ctx, [[55, 47], [53, 43], [54, 62], [56, 71], [60, 72], [58, 60]], HAIR_PINK.shade);
    fillPoly(ctx, [[65, 58], [61, 56], [60, 67], [62, 72], [65, 67]], HAIR_PINK.light);

    // silver scrunchies + lime star pins
    px(ctx, 15, 27, 5, 2, '#eef3ff');
    px(ctx, 14, 29, 2, 3, '#b8c2df');
    px(ctx, 52, 27, 5, 2, '#eef3ff');
    px(ctx, 56, 29, 2, 3, '#b8c2df');
    pixelStar(ctx, 8, 37, 1, '#e8ff8e', OUT);
    pixelStar(ctx, 64, 37, 1, '#e8ff8e', OUT);
    px(ctx, 22, 30, 2, 1, HAIR_PINK.shade);
    px(ctx, 48, 30, 2, 1, HAIR_PINK.shade);
  }

  function hairTwintailsFront(ctx) {
    // face-framing locks and a fluffy bang
    outlinedPoly(ctx, [
      [14, 34], [15, 19], [20, 12], [29, 9], [36, 13], [43, 9],
      [52, 12], [57, 19], [58, 34], [53, 35], [51, 24], [48, 33],
      [45, 23], [42, 34], [38, 25], [35, 35], [31, 25], [28, 34],
      [25, 23], [22, 33], [19, 28]
    ], HAIR_PINK.base);
    outlinedPoly(ctx, [[13, 23], [19, 18], [22, 30], [20, 47], [17, 57], [13, 53], [11, 39]], HAIR_PINK.base);
    outlinedPoly(ctx, [[59, 23], [53, 18], [50, 30], [52, 47], [55, 57], [59, 53], [61, 39]], HAIR_PINK.base);

    fillPoly(ctx, [[20, 15], [28, 11], [37, 12], [28, 18], [21, 23]], HAIR_PINK.light);
    fillPoly(ctx, [[44, 12], [51, 18], [54, 27], [48, 25], [41, 17]], HAIR_PINK.light);
    fillPoly(ctx, [[35, 14], [42, 13], [38, 20], [36, 30], [32, 21]], HAIR_PINK.light);
    px(ctx, 39, 26, 6, 2, HAIR_PINK.shade);
    px(ctx, 27, 26, 6, 2, HAIR_PINK.shade);
    px(ctx, 18, 35, 2, 9, HAIR_PINK.shade);
    px(ctx, 53, 35, 2, 9, HAIR_PINK.shade);
    px(ctx, 24, 14, 2, 1, HAIR_PINK.shine);
    px(ctx, 47, 15, 2, 1, HAIR_PINK.shine);
    px(ctx, 18, 52, 1, 2, HAIR_PINK.light);
    px(ctx, 54, 52, 1, 2, HAIR_PINK.light);

    // matching star pins near the part
    pixelStar(ctx, 22, 20, 0.75, '#e8ff8e', OUT);
    pixelStar(ctx, 50, 20, 0.75, '#e8ff8e', OUT);
  }

  function hairCherryBack(ctx) {
    outlinedPoly(ctx, [
      [12, 28], [14, 15], [23, 9], [49, 9], [58, 15], [61, 28],
      [59, 43], [55, 55], [51, 63], [47, 62], [46, 54], [26, 54],
      [25, 62], [21, 63], [17, 55], [13, 43]
    ], HAIR_CHERRY.base);
    fillPoly(ctx, [[17, 24], [23, 12], [32, 10], [23, 23], [17, 38]], HAIR_CHERRY.light);
    fillPoly(ctx, [[46, 11], [55, 19], [57, 32], [50, 27], [41, 17]], HAIR_CHERRY.shade);
    px(ctx, 59, 34, 2, 13, HAIR_CHERRY.dark);
    px(ctx, 13, 34, 2, 13, HAIR_CHERRY.dark);
    px(ctx, 18, 56, 4, 2, HAIR_CHERRY.dark);
    px(ctx, 50, 56, 4, 2, HAIR_CHERRY.dark);
    // glassy strand highlights
    px(ctx, 20, 20, 2, 10, HAIR_CHERRY.shine);
    px(ctx, 50, 17, 1, 7, HAIR_CHERRY.light);
  }

  function hairCherryFront(ctx) {
    outlinedPoly(ctx, [
      [14, 33], [15, 19], [21, 11], [29, 8], [39, 9], [49, 12],
      [56, 20], [58, 33], [53, 34], [51, 24], [48, 33], [44, 23],
      [41, 34], [37, 25], [34, 35], [30, 25], [27, 34], [23, 23],
      [20, 32]
    ], HAIR_CHERRY.base);
    outlinedPoly(ctx, [[12, 23], [18, 18], [21, 31], [19, 47], [16, 57], [12, 52], [10, 39]], HAIR_CHERRY.base);
    outlinedPoly(ctx, [[60, 23], [54, 18], [51, 31], [53, 47], [56, 57], [60, 52], [62, 39]], HAIR_CHERRY.base);

    fillPoly(ctx, [[20, 14], [28, 10], [35, 11], [27, 17], [20, 23]], HAIR_CHERRY.light);
    fillPoly(ctx, [[36, 11], [45, 13], [53, 22], [47, 21], [39, 17]], HAIR_CHERRY.light);
    fillPoly(ctx, [[21, 26], [38, 21], [45, 25], [38, 27], [24, 29]], HAIR_CHERRY.shade);
    px(ctx, 22, 13, 3, 1, HAIR_CHERRY.shine);
    px(ctx, 49, 16, 2, 1, HAIR_CHERRY.shine);
    px(ctx, 17, 36, 2, 9, HAIR_CHERRY.dark);
    px(ctx, 54, 36, 2, 9, HAIR_CHERRY.dark);
    px(ctx, 15, 53, 3, 2, HAIR_CHERRY.light);
    px(ctx, 55, 53, 3, 2, HAIR_CHERRY.light);
    // little silver cherry pin
    px(ctx, 50, 20, 3, 3, '#f8fbff');
    px(ctx, 51, 21, 1, 1, '#a7b5d4');
    px(ctx, 49, 18, 1, 2, '#b8e96d');
  }

  function hairSpikyBack(ctx) {
    ellipse(ctx, 36, 30, 21, 21, HAIR_BLUE.base, OUT);
    outlinedPoly(ctx, [[13, 20], [8, 26], [10, 35], [16, 34], [18, 23]], HAIR_BLUE.base);
    outlinedPoly(ctx, [[59, 20], [64, 26], [62, 35], [56, 34], [54, 23]], HAIR_BLUE.base);
    px(ctx, 13, 25, 2, 6, HAIR_BLUE.light);
    px(ctx, 57, 25, 2, 6, HAIR_BLUE.light);
    px(ctx, 18, 34, 3, 1, HAIR_BLUE.shade);
    px(ctx, 51, 34, 3, 1, HAIR_BLUE.shade);
  }

  function hairSpikyFront(ctx) {
    // back tufts
    outlinedPoly(ctx, [[18, 17], [18, 7], [24, 13], [27, 18]], HAIR_BLUE.shade);
    outlinedPoly(ctx, [[54, 17], [54, 7], [48, 13], [45, 18]], HAIR_BLUE.shade);

    // electric spikes
    outlinedPoly(ctx, [[19, 17], [21, 2], [28, 12], [29, 18]], HAIR_BLUE.base);
    outlinedPoly(ctx, [[27, 13], [33, 1], [38, 12], [37, 18]], HAIR_BLUE.base);
    outlinedPoly(ctx, [[36, 12], [44, 3], [48, 14], [44, 19]], HAIR_BLUE.base);
    outlinedPoly(ctx, [[46, 15], [54, 8], [54, 21], [48, 22]], HAIR_BLUE.base);

    // cap and choppy fringe
    outlinedPoly(ctx, [
      [13, 30], [15, 17], [21, 12], [35, 10], [51, 12], [58, 17],
      [59, 30], [54, 32], [51, 22], [48, 33], [44, 22], [40, 33],
      [36, 23], [32, 33], [28, 22], [24, 33], [20, 24]
    ], HAIR_BLUE.base);
    outlinedPoly(ctx, [[11, 24], [17, 19], [19, 32], [17, 44], [13, 43], [10, 34]], HAIR_BLUE.base);
    outlinedPoly(ctx, [[61, 24], [55, 19], [53, 32], [55, 44], [59, 43], [62, 34]], HAIR_BLUE.base);

    fillPoly(ctx, [[20, 14], [28, 10], [38, 11], [28, 17], [21, 22]], HAIR_BLUE.light);
    fillPoly(ctx, [[42, 11], [51, 16], [54, 25], [47, 22], [40, 17]], HAIR_BLUE.light);
    px(ctx, 31, 11, 1, 5, HAIR_BLUE.shine);
    px(ctx, 45, 13, 2, 1, HAIR_BLUE.shine);
    px(ctx, 33, 25, 4, 2, HAIR_BLUE.shade);
    px(ctx, 15, 32, 2, 7, HAIR_BLUE.shade);
    px(ctx, 55, 32, 2, 7, HAIR_BLUE.shade);
    // silver bobby pin
    px(ctx, 18, 21, 5, 1, '#eef3ff');
    px(ctx, 20, 22, 1, 1, '#9caaca');
    pixelStar(ctx, 51, 17, 0.55, '#eaff9d', OUT);
  }

  function hairBunsBack(ctx) {
    // round double buns
    shadedEllipse(ctx, 15, 13, 8, 9, HAIR_VIOLET.base, HAIR_VIOLET.shade, OUT, HAIR_VIOLET.light);
    shadedEllipse(ctx, 57, 13, 8, 9, HAIR_VIOLET.base, HAIR_VIOLET.shade, OUT, HAIR_VIOLET.light);
    // lime ribbon ties
    outlinedRect(ctx, 10, 21, 9, 4, '#d7ff72', OUT);
    outlinedRect(ctx, 53, 21, 9, 4, '#d7ff72', OUT);
    px(ctx, 12, 22, 3, 1, '#f6ffcf');
    px(ctx, 55, 22, 3, 1, '#f6ffcf');
    px(ctx, 7, 23, 4, 2, '#a7d943');
    px(ctx, 61, 23, 4, 2, '#a7d943');

    ellipse(ctx, 36, 32, 21, 22, HAIR_VIOLET.base, OUT);
    fillPoly(ctx, [[14, 34], [18, 24], [20, 43], [18, 50], [13, 47]], HAIR_VIOLET.shade);
    fillPoly(ctx, [[58, 34], [54, 24], [52, 43], [54, 50], [59, 47]], HAIR_VIOLET.shade);
  }

  function hairBunsFront(ctx) {
    outlinedPoly(ctx, [[16, 33], [16, 19], [23, 12], [34, 10], [36, 16], [35, 25], [31, 32], [28, 23], [23, 33]], HAIR_VIOLET.base);
    outlinedPoly(ctx, [[56, 33], [56, 19], [49, 12], [38, 10], [36, 16], [37, 25], [41, 32], [44, 23], [49, 33]], HAIR_VIOLET.base);
    outlinedPoly(ctx, [[12, 23], [18, 18], [20, 32], [18, 47], [16, 60], [11, 54], [9, 39]], HAIR_VIOLET.base);
    outlinedPoly(ctx, [[60, 23], [54, 18], [52, 32], [54, 47], [56, 60], [61, 54], [63, 39]], HAIR_VIOLET.base);

    fillPoly(ctx, [[20, 15], [28, 11], [36, 12], [29, 19], [21, 23]], HAIR_VIOLET.light);
    fillPoly(ctx, [[52, 15], [44, 11], [36, 12], [43, 19], [51, 23]], HAIR_VIOLET.light);
    px(ctx, 24, 23, 6, 2, HAIR_VIOLET.shade);
    px(ctx, 42, 23, 6, 2, HAIR_VIOLET.shade);
    px(ctx, 16, 34, 2, 9, HAIR_VIOLET.shade);
    px(ctx, 54, 34, 2, 9, HAIR_VIOLET.shade);
    px(ctx, 14, 55, 2, 3, HAIR_VIOLET.light);
    px(ctx, 56, 55, 2, 3, HAIR_VIOLET.light);
    px(ctx, 24, 13, 2, 1, HAIR_VIOLET.shine);
    px(ctx, 46, 13, 2, 1, HAIR_VIOLET.shine);

    // shiny lime ribbon loops at the base of each bun
    outlinedRect(ctx, 10, 21, 9, 3, '#d7ff72', OUT);
    outlinedRect(ctx, 53, 21, 9, 3, '#d7ff72', OUT);
    px(ctx, 12, 22, 2, 1, '#f8ffd4');
    px(ctx, 57, 22, 2, 1, '#f8ffd4');
    pixelStar(ctx, 36, 14, 0.6, '#f5ffd0', OUT);
  }

  /* ── top sprites ───────────────────────────────────────────── */
  function topHeartCrop(ctx) {
    const base = '#d9b8ff';
    const shade = '#aa7ce0';
    const light = '#f6ecff';
    const cream = '#fffaf3';

    // milkmaid puff sleeves
    outlinedPoly(ctx, [[18, 57], [27, 56], [29, 62], [26, 68], [19, 66], [16, 62]], base);
    outlinedPoly(ctx, [[54, 57], [45, 56], [43, 62], [46, 68], [53, 66], [56, 62]], base);
    px(ctx, 19, 58, 3, 4, light);
    px(ctx, 50, 58, 3, 4, light);
    px(ctx, 19, 65, 7, 2, shade);
    px(ctx, 46, 65, 7, 2, shade);
    px(ctx, 19, 66, 7, 1, cream);
    px(ctx, 46, 66, 7, 1, cream);

    // fitted body
    outlinedPoly(ctx, [[25, 57], [47, 57], [47, 68], [45, 72], [27, 72], [25, 68]], base);
    fillPoly(ctx, [[31, 56], [41, 56], [39, 62], [36, 65], [33, 62]], SKIN);
    px(ctx, 31, 57, 1, 1, OUT);
    px(ctx, 32, 58, 1, 1, OUT);
    px(ctx, 33, 59, 1, 2, OUT);
    px(ctx, 38, 59, 1, 2, OUT);
    px(ctx, 39, 58, 1, 1, OUT);
    px(ctx, 40, 57, 1, 1, OUT);
    px(ctx, 30, 60, 1, 1, cream);
    px(ctx, 41, 60, 1, 1, cream);

    // ruffle neckline + crop hem
    for (let x = 29; x <= 41; x += 2) {
      px(ctx, x, 58, 1, 1, cream);
      px(ctx, x, 59, 1, 1, '#efd8f6');
    }
    px(ctx, 26, 71, 20, 2, shade);
    for (let x = 27; x <= 44; x += 3) px(ctx, x, 72, 2, 1, cream);
    // side shadows
    px(ctx, 26, 61, 1, 9, shade);
    px(ctx, 45, 61, 1, 9, shade);
    px(ctx, 28, 67, 2, 1, light);

    // lime heart print + tiny stars
    pixelHeart(ctx, 36, 67, 1, '#e8ff8b', OUT);
    px(ctx, 34, 65, 1, 1, '#fffed0');
    pixelStar(ctx, 43, 62, 0.45, '#fff2ba', null);
    pixelStar(ctx, 29, 64, 0.4, '#ffffff', null);
  }

  function topHoodieBack(ctx) {
    ellipse(ctx, 36, 55, 14, 9, '#c6bcff', OUT);
    ellipse(ctx, 36, 56, 10, 6, '#8c80d5', null);
    px(ctx, 25, 59, 4, 1, '#aaa0e8');
    px(ctx, 43, 59, 4, 1, '#aaa0e8');
  }

  function topHoodie(ctx) {
    const base = '#d9d0ff';
    const shade = '#a396df';
    const light = '#fbf7ff';
    const dark = '#7264b9';

    // roomy body
    outlinedPoly(ctx, [[21, 56], [51, 56], [52, 68], [49, 81], [23, 81], [20, 68]], base);
    outlinedPoly(ctx, [[13, 58], [23, 57], [25, 66], [24, 78], [14, 77], [11, 67]], base);
    outlinedPoly(ctx, [[59, 58], [49, 57], [47, 66], [48, 78], [58, 77], [61, 67]], base);
    px(ctx, 14, 67, 10, 2, shade);
    px(ctx, 48, 67, 10, 2, shade);
    px(ctx, 14, 75, 10, 3, '#b3a7e3');
    px(ctx, 48, 75, 10, 3, '#b3a7e3');
    px(ctx, 22, 58, 1, 21, shade);
    px(ctx, 49, 58, 1, 21, shade);
    px(ctx, 24, 58, 3, 1, light);
    px(ctx, 45, 58, 3, 1, light);

    // hood rim behind the neck
    outlinedPoly(ctx, [[25, 56], [30, 51], [42, 51], [47, 56], [45, 61], [41, 56], [31, 56], [27, 61]], '#c4b7f0');
    px(ctx, 27, 55, 4, 1, light);
    px(ctx, 41, 55, 4, 1, light);
    px(ctx, 33, 56, 6, 1, '#a99ddd');

    // drawstrings
    px(ctx, 32, 57, 1, 11, '#fdfbff');
    px(ctx, 40, 57, 1, 11, '#fdfbff');
    px(ctx, 32, 67, 1, 2, '#c2c9e7');
    px(ctx, 40, 67, 1, 2, '#c2c9e7');
    px(ctx, 31, 69, 3, 1, '#9aa4d0');
    px(ctx, 39, 69, 3, 1, '#9aa4d0');

    // kangaroo pocket + shaping
    px(ctx, 29, 72, 14, 1, dark);
    px(ctx, 30, 73, 12, 1, shade);
    px(ctx, 28, 73, 1, 5, shade);
    px(ctx, 43, 73, 1, 5, shade);
    px(ctx, 31, 76, 10, 1, '#b9afe8');

    // star print
    pixelStar(ctx, 36, 65, 0.8, '#f5ffc0', OUT);
    pixelStar(ctx, 25, 63, 0.55, '#ffffff', OUT);
    pixelStar(ctx, 46, 61, 0.6, '#caff8b', OUT);
    pixelStar(ctx, 43, 72, 0.45, '#fff3a6', null);
    pixelStar(ctx, 30, 69, 0.4, '#ffffff', null);

    // ribbed hem and cuffs
    px(ctx, 22, 78, 28, 3, shade);
    for (let x = 25; x < 48; x += 3) px(ctx, x, 78, 1, 3, '#c8bdf1');
    px(ctx, 13, 76, 11, 2, '#b6a9e6');
    px(ctx, 48, 76, 11, 2, '#b6a9e6');
    px(ctx, 26, 60, 3, 1, light);
  }

  function topDenim(ctx) {
    const denim = '#5b8fd8';
    const shade = '#3860a3';
    const light = '#a9ccf8';
    const cream = '#fff8e9';

    // inner cropped tee
    outlinedRect(ctx, 30, 56, 12, 19, cream, OUT);
    fillPoly(ctx, [[32, 56], [40, 56], [38, 60], [36, 62], [34, 60]], SKIN);
    px(ctx, 32, 57, 1, 1, OUT);
    px(ctx, 34, 58, 1, 1, OUT);
    px(ctx, 37, 58, 1, 1, OUT);
    px(ctx, 39, 57, 1, 1, OUT);
    px(ctx, 31, 63, 10, 1, '#f2d9bd');
    px(ctx, 33, 68, 6, 1, '#e7cfb5');
    px(ctx, 32, 69, 8, 1, '#c4a68c');

    // jacket sleeves
    outlinedPoly(ctx, [[16, 57], [26, 57], [27, 65], [25, 76], [16, 77], [14, 66]], denim);
    outlinedPoly(ctx, [[56, 57], [46, 57], [45, 65], [47, 76], [56, 77], [58, 66]], denim);
    px(ctx, 17, 59, 2, 14, light);
    px(ctx, 53, 59, 2, 14, shade);
    px(ctx, 16, 75, 10, 3, shade);
    px(ctx, 46, 75, 10, 3, shade);
    px(ctx, 16, 76, 10, 1, '#deedff');
    px(ctx, 46, 76, 10, 1, '#deedff');

    // open jacket panels
    outlinedPoly(ctx, [[22, 56], [30, 55], [29, 74], [22, 76], [20, 66]], denim, OUT);
    outlinedPoly(ctx, [[50, 56], [42, 55], [43, 74], [50, 76], [52, 66]], denim, OUT);
    px(ctx, 23, 58, 1, 15, light);
    px(ctx, 49, 58, 1, 15, shade);
    px(ctx, 28, 59, 1, 14, shade);
    px(ctx, 44, 59, 1, 14, shade);

    // collar flaps
    outlinedPoly(ctx, [[24, 56], [32, 56], [29, 61], [25, 60]], '#5180c2');
    outlinedPoly(ctx, [[48, 56], [40, 56], [43, 61], [47, 60]], '#5180c2');
    px(ctx, 26, 57, 5, 1, light);
    px(ctx, 42, 57, 5, 1, light);

    // silver buttons + pockets + stitching
    px(ctx, 30, 62, 2, 2, '#eef4ff');
    px(ctx, 40, 62, 2, 2, '#eef4ff');
    px(ctx, 30, 68, 2, 2, '#eef4ff');
    px(ctx, 40, 68, 2, 2, '#eef4ff');
    px(ctx, 22, 65, 6, 1, '#b9dbff');
    px(ctx, 22, 66, 6, 1, shade);
    px(ctx, 45, 65, 5, 1, '#b9dbff');
    px(ctx, 45, 66, 5, 1, shade);
    for (let x = 22; x < 29; x += 2) px(ctx, x, 71, 1, 1, '#d4e9ff');
    for (let x = 44; x < 51; x += 2) px(ctx, x, 71, 1, 1, '#d4e9ff');
    px(ctx, 20, 74, 9, 2, '#31538d');
    px(ctx, 43, 74, 9, 2, '#31538d');
    pixelStar(ctx, 26, 71, 0.5, '#e7ff9e', OUT);
    pixelStar(ctx, 47, 58, 0.45, '#ffffff', OUT);
  }

  function topStage(ctx) {
    const base = '#ff83bd';
    const shade = '#cf3c86';
    const light = '#ffd3e8';
    const silver = '#eff3ff';

    // metallic puff sleeves
    shadedEllipse(ctx, 22, 61, 7, 7, base, shade, OUT, light);
    shadedEllipse(ctx, 50, 61, 7, 7, base, shade, OUT, light);
    px(ctx, 18, 59, 1, 4, silver);
    px(ctx, 54, 59, 1, 4, silver);
    px(ctx, 20, 63, 2, 1, '#fff5cf');
    px(ctx, 50, 67, 2, 1, '#fff5cf');

    // corset crop top
    outlinedPoly(ctx, [[27, 57], [45, 57], [46, 67], [43, 72], [29, 72], [26, 67]], base);
    fillPoly(ctx, [[31, 56], [41, 56], [39, 61], [36, 64], [33, 61]], SKIN);
    px(ctx, 31, 57, 1, 1, OUT);
    px(ctx, 32, 58, 1, 1, OUT);
    px(ctx, 34, 60, 1, 1, OUT);
    px(ctx, 37, 60, 1, 1, OUT);
    px(ctx, 39, 58, 1, 1, OUT);
    px(ctx, 40, 57, 1, 1, OUT);
    px(ctx, 27, 60, 2, 10, light);
    px(ctx, 44, 60, 2, 10, shade);
    px(ctx, 29, 71, 14, 2, shade);

    // silver boning + chain belt
    px(ctx, 30, 61, 1, 9, silver);
    px(ctx, 33, 62, 1, 8, '#d2dcf5');
    px(ctx, 38, 62, 1, 8, '#d2dcf5');
    px(ctx, 41, 61, 1, 9, silver);
    px(ctx, 28, 71, 16, 1, silver);
    for (let x = 29; x <= 42; x += 3) px(ctx, x, 72, 2, 1, '#aebbd9');

    // sequins + chest star
    pixelStar(ctx, 36, 66, 0.9, '#e9ff91', OUT);
    px(ctx, 28, 58, 1, 1, '#fff9d5');
    px(ctx, 34, 59, 1, 1, silver);
    px(ctx, 43, 60, 1, 1, '#fff9d5');
    px(ctx, 30, 67, 1, 1, silver);
    px(ctx, 42, 68, 1, 1, silver);
    px(ctx, 35, 70, 1, 1, '#fff9d5');
    px(ctx, 38, 59, 1, 1, '#fff9d5');
    // dangling star charm
    px(ctx, 46, 72, 1, 3, '#dde5fb');
    pixelStar(ctx, 46, 76, 0.55, '#e9ff91', OUT);
  }

  /* ── bottom sprites ────────────────────────────────────────── */
  function bottomPlaid(ctx) {
    const base = '#ef9bc4';
    const shade = '#c65c96';
    const light = '#ffd4e8';
    const lilac = '#a986d6';

    outlinedPoly(ctx, [
      [27, 73], [45, 73], [52, 88], [49, 93], [36, 94], [23, 93], [20, 88]
    ], base);
    outlinedRect(ctx, 27, 73, 18, 4, light, OUT);
    px(ctx, 28, 74, 16, 1, '#fff3fa');
    px(ctx, 35, 73, 2, 4, '#d680ad');
    px(ctx, 29, 76, 2, 1, '#d680ad');

    // pleats
    for (const x of [23, 27, 31, 35, 39, 43, 47]) {
      const y0 = x === 23 || x === 47 ? 79 : 77;
      px(ctx, x, y0, 1, 93 - y0, x === 35 ? '#a94a80' : shade);
    }
    // plaid crossbars
    for (const y of [80, 84, 88, 92]) {
      const inset = y === 92 ? 4 : y === 88 ? 2 : 0;
      px(ctx, 21 + inset, y, 30 - inset * 2, 1, 'rgba(115,52,96,.55)');
      px(ctx, 23 + inset, y + 1, 26 - inset * 2, 1, 'rgba(255,228,242,.5)');
    }
    for (const [x, y] of [[25, 82], [38, 86], [45, 90], [30, 90]]) {
      px(ctx, x, y, 1, 1, lilac);
      px(ctx, x + 1, y, 1, 1, light);
    }

    // ruffled hem
    px(ctx, 22, 92, 28, 1, '#fff3f9');
    for (let x = 22; x <= 49; x += 2) px(ctx, x, 93, 1, 1, '#fff3f9');
    px(ctx, 21, 87, 2, 4, shade);
    px(ctx, 49, 87, 2, 4, shade);

    // belt + star charm
    px(ctx, 28, 73, 16, 1, '#6a4b72');
    px(ctx, 35, 73, 3, 2, '#f1f5ff');
    px(ctx, 36, 74, 1, 1, '#aab6d3');
    px(ctx, 46, 76, 1, 1, '#dde6ff');
    px(ctx, 47, 77, 1, 3, '#aebbd9');
    pixelStar(ctx, 47, 82, 0.45, '#f0ffb0', OUT);
  }

  function bottomCargo(ctx) {
    const base = '#c6ec67';
    const shade = '#87b63a';
    const light = '#f1ffbb';
    const olive = '#678f31';

    outlinedRect(ctx, 27, 73, 18, 5, base, OUT);
    px(ctx, 28, 74, 16, 1, light);
    px(ctx, 35, 73, 3, 3, '#d9f795');
    px(ctx, 36, 74, 1, 1, '#fbffdd');
    outlinedPoly(ctx, [[23, 78], [35, 78], [35, 90], [22, 90]], base);
    outlinedPoly(ctx, [[37, 78], [49, 78], [50, 90], [37, 90]], base);
    px(ctx, 23, 79, 1, 9, shade);
    px(ctx, 48, 79, 1, 9, shade);
    px(ctx, 23, 88, 12, 2, shade);
    px(ctx, 37, 88, 12, 2, shade);
    px(ctx, 24, 89, 10, 1, light);
    px(ctx, 38, 89, 10, 1, light);

    // cargo pockets and hardware
    outlinedRect(ctx, 18, 79, 6, 7, '#b4dc58', OUT);
    outlinedRect(ctx, 48, 79, 6, 7, '#b4dc58', OUT);
    px(ctx, 19, 80, 4, 1, light);
    px(ctx, 49, 80, 4, 1, light);
    px(ctx, 19, 83, 4, 1, olive);
    px(ctx, 49, 83, 4, 1, olive);
    px(ctx, 24, 82, 2, 2, olive);
    px(ctx, 46, 82, 2, 2, olive);

    // belt + chain
    px(ctx, 28, 73, 16, 1, '#56623e');
    px(ctx, 34, 73, 3, 2, '#f3f8ff');
    px(ctx, 35, 74, 1, 1, '#aebbd7');
    px(ctx, 50, 77, 1, 1, '#e6edff');
    px(ctx, 51, 78, 1, 2, '#a6b3d0');
    px(ctx, 50, 80, 1, 2, '#dce6ff');
    px(ctx, 49, 82, 1, 1, '#a6b3d0');
    pixelStar(ctx, 42, 84, 0.55, '#f3ffb8', OUT);
    px(ctx, 27, 88, 2, 1, olive);
    px(ctx, 44, 88, 2, 1, olive);
  }

  function bottomFlare(ctx) {
    const base = '#9b7ee2';
    const shade = '#6a4db6';
    const light = '#d0bbff';
    const stitch = '#f0e7ff';

    outlinedRect(ctx, 27, 73, 18, 6, base, OUT);
    px(ctx, 28, 74, 16, 1, light);
    px(ctx, 35, 74, 2, 4, shade);
    px(ctx, 32, 75, 1, 1, '#f7f1ff');
    px(ctx, 31, 73, 1, 3, '#5b3f9a');
    px(ctx, 40, 73, 1, 3, '#5b3f9a');

    outlinedPoly(ctx, [[27, 78], [35, 78], [35, 96], [34, 104], [17, 104], [22, 94], [25, 86]], base);
    outlinedPoly(ctx, [[37, 78], [45, 78], [47, 86], [50, 94], [55, 104], [38, 104], [37, 96]], base);
    px(ctx, 28, 80, 1, 14, light);
    px(ctx, 43, 80, 1, 14, shade);
    px(ctx, 22, 98, 3, 4, shade);
    px(ctx, 48, 98, 3, 4, shade);
    px(ctx, 18, 102, 15, 2, shade);
    px(ctx, 39, 102, 15, 2, shade);
    px(ctx, 33, 80, 1, 13, stitch);
    px(ctx, 39, 80, 1, 13, stitch);
    px(ctx, 30, 84, 1, 1, '#f4ffba');
    pixelStar(ctx, 28, 90, 0.5, '#eaff9f', OUT);
    pixelStar(ctx, 43, 96, 0.45, '#fff2bd', OUT);
    px(ctx, 18, 102, 15, 1, '#dfd2ff');
    px(ctx, 38, 102, 16, 1, '#dfd2ff');
    // low-slung star charm chain
    px(ctx, 46, 77, 1, 1, '#e3ebff');
    px(ctx, 47, 78, 1, 2, '#aab8d8');
    pixelStar(ctx, 47, 82, 0.4, '#f4ffbc', OUT);
  }

  function bottomDenim(ctx) {
    const denim = '#5382c8';
    const shade = '#335791';
    const light = '#a7cbf7';
    const stitch = '#d6eaff';

    outlinedPoly(ctx, [[27, 73], [45, 73], [49, 91], [23, 91]], denim);
    outlinedRect(ctx, 27, 73, 18, 4, denim, OUT);
    px(ctx, 28, 74, 16, 1, light);
    px(ctx, 35, 77, 1, 13, shade);
    px(ctx, 36, 77, 1, 13, '#2c4b82');

    // pockets and belt loops
    px(ctx, 27, 78, 7, 1, stitch);
    px(ctx, 27, 79, 1, 3, stitch);
    px(ctx, 33, 79, 1, 3, stitch);
    px(ctx, 38, 78, 7, 1, stitch);
    px(ctx, 38, 79, 1, 3, stitch);
    px(ctx, 44, 79, 1, 3, stitch);
    px(ctx, 29, 73, 1, 3, '#315487');
    px(ctx, 36, 73, 1, 3, '#315487');
    px(ctx, 42, 73, 1, 3, '#315487');
    px(ctx, 35, 75, 2, 2, '#eef4ff');
    // hem stitching + fray
    px(ctx, 24, 88, 24, 1, stitch);
    px(ctx, 24, 89, 23, 1, '#2f4e82');
    px(ctx, 23, 86, 1, 4, shade);
    px(ctx, 48, 84, 1, 6, shade);
    pixelStar(ctx, 41, 84, 0.55, '#e1efff', null);
    px(ctx, 26, 82, 1, 1, '#8fbdf0');
  }

  /* ── shoe sprites ──────────────────────────────────────────── */
  function shoePlatform(ctx) {
    const white = '#fffaff';
    const lilac = '#d9c8f6';
    const shade = '#a99bc0';
    const sole = '#c8b7ea';

    outlinedPoly(ctx, [[23, 96], [35, 96], [36, 102], [33, 104], [22, 104], [21, 100]], white, OUT);
    outlinedPoly(ctx, [[37, 96], [49, 96], [51, 100], [50, 104], [39, 104], [36, 102]], white, OUT);
    px(ctx, 24, 97, 1, 5, '#e9ddf7');
    px(ctx, 47, 97, 1, 5, '#e9ddf7');
    px(ctx, 26, 98, 5, 1, lilac);
    px(ctx, 40, 98, 5, 1, lilac);

    // laces
    for (let y = 99; y < 102; y += 2) {
      px(ctx, 26, y, 6, 1, shade);
      px(ctx, 41, y, 6, 1, shade);
    }
    px(ctx, 24, 100, 2, 1, '#ffffff');
    px(ctx, 47, 100, 2, 1, '#ffffff');
    pixelStar(ctx, 31, 101, 0.5, '#e9ff8c', OUT);
    pixelStar(ctx, 41, 101, 0.5, '#e9ff8c', OUT);

    // chunky platform soles
    outlinedRect(ctx, 20, 103, 15, 4, sole, OUT);
    outlinedRect(ctx, 37, 103, 15, 4, sole, OUT);
    px(ctx, 21, 104, 13, 1, '#f4edff');
    px(ctx, 38, 104, 13, 1, '#f4edff');
    px(ctx, 21, 106, 13, 1, '#9d8dbb');
    px(ctx, 38, 106, 13, 1, '#9d8dbb');
    px(ctx, 35, 104, 2, 3, '#8d7da9');
    // silver toe-cap details
    px(ctx, 26, 97, 3, 1, '#f7f9ff');
    px(ctx, 41, 97, 3, 1, '#f7f9ff');
  }

  function shoeFrog(ctx) {
    const green = '#76c858';
    const shade = '#4b9638';
    const light = '#c2f59d';
    const cream = '#f7ffd0';

    // shafts and rounded feet
    outlinedRect(ctx, 25, 87, 10, 15, green, OUT);
    outlinedRect(ctx, 37, 87, 10, 15, green, OUT);
    outlinedPoly(ctx, [[23, 100], [36, 100], [36, 106], [22, 106], [20, 103]], green);
    outlinedPoly(ctx, [[36, 100], [49, 100], [52, 103], [50, 106], [36, 106]], green);
    px(ctx, 26, 88, 8, 1, light);
    px(ctx, 38, 88, 8, 1, light);
    px(ctx, 25, 90, 10, 2, shade);
    px(ctx, 37, 90, 10, 2, shade);

    // frog-eye bumps
    for (const [x, y] of [[24, 86], [31, 86], [41, 86], [48, 86]]) {
      ellipse(ctx, x, y, 3.2, 3.2, green, OUT);
      px(ctx, x - 1, y - 1, 2, 2, '#fffdf2');
      px(ctx, x, y, 1, 1, OUT);
    }

    // belly, spots, stitches
    px(ctx, 27, 94, 6, 1, light);
    px(ctx, 39, 94, 6, 1, light);
    px(ctx, 24, 101, 10, 1, cream);
    px(ctx, 38, 101, 10, 1, cream);
    px(ctx, 29, 96, 2, 2, shade);
    px(ctx, 42, 97, 2, 1, shade);
    px(ctx, 27, 98, 1, 1, shade);
    px(ctx, 44, 99, 1, 1, shade);
    px(ctx, 27, 103, 5, 1, shade);
    px(ctx, 40, 103, 5, 1, shade);
    px(ctx, 23, 92, 4, 1, '#3f8732');
    px(ctx, 45, 92, 4, 1, '#3f8732');
  }

  function shoeMaryJane(ctx) {
    const base = '#7b294e';
    const shade = '#50162f';
    const light = '#c36082';
    const silver = '#edf2ff';

    outlinedPoly(ctx, [[23, 98], [35, 98], [36, 103], [33, 106], [22, 106], [20, 102]], base);
    outlinedPoly(ctx, [[37, 98], [49, 98], [52, 102], [50, 106], [39, 106], [36, 103]], base);
    px(ctx, 24, 99, 2, 1, light);
    px(ctx, 47, 99, 2, 1, light);
    px(ctx, 22, 104, 12, 2, shade);
    px(ctx, 38, 104, 12, 2, shade);

    // patent strap + silver buckle
    px(ctx, 24, 99, 8, 1, '#f0bca9');
    px(ctx, 39, 99, 8, 1, '#f0bca9');
    px(ctx, 29, 99, 3, 2, silver);
    px(ctx, 42, 99, 3, 2, silver);
    px(ctx, 30, 100, 1, 1, '#98a6c5');
    px(ctx, 43, 100, 1, 1, '#98a6c5');

    // rounded toe + heels
    px(ctx, 24, 104, 8, 1, '#f3b5c6');
    px(ctx, 40, 104, 8, 1, '#f3b5c6');
    px(ctx, 20, 104, 2, 3, shade);
    px(ctx, 50, 104, 2, 3, shade);
    px(ctx, 26, 102, 1, 1, '#ffe7ef');
    px(ctx, 44, 102, 1, 1, '#ffe7ef');
    px(ctx, 24, 98, 3, 1, '#a84b6b');
    px(ctx, 45, 98, 3, 1, '#a84b6b');
  }

  function shoeSilverBoots(ctx) {
    const silver = '#dfe7ff';
    const shade = '#96a4c9';
    const dark = '#6f7da4';
    const light = '#ffffff';

    outlinedRect(ctx, 25, 90, 10, 13, silver, OUT);
    outlinedRect(ctx, 37, 90, 10, 13, silver, OUT);
    outlinedPoly(ctx, [[23, 100], [36, 100], [36, 106], [22, 106], [20, 102]], silver);
    outlinedPoly(ctx, [[36, 100], [49, 100], [52, 102], [50, 106], [36, 106]], silver);

    // metallic bands + buckles
    for (const y of [91, 95, 99, 104]) {
      px(ctx, 26, y, 8, 1, y === 91 ? light : shade);
      px(ctx, 38, y, 8, 1, y === 91 ? light : shade);
    }
    for (const [x, y] of [[29, 92], [41, 92], [29, 96], [42, 96]]) {
      px(ctx, x, y, 3, 2, '#f9fbff');
      px(ctx, x + 1, y + 1, 1, 1, dark);
    }
    // star patch + toe shine
    pixelStar(ctx, 32, 98, 0.6, '#f3ffbd', OUT);
    pixelStar(ctx, 42, 94, 0.45, '#ffffff', OUT);
    px(ctx, 24, 102, 10, 1, '#f8fbff');
    px(ctx, 39, 102, 9, 1, '#f8fbff');
    px(ctx, 23, 104, 10, 1, shade);
    px(ctx, 38, 104, 10, 1, shade);
    px(ctx, 24, 105, 10, 1, dark);
    px(ctx, 38, 105, 10, 1, dark);
    // fold on shaft
    px(ctx, 27, 93, 6, 1, light);
    px(ctx, 39, 93, 6, 1, light);
    px(ctx, 27, 101, 1, 1, dark);
    px(ctx, 45, 101, 1, 1, dark);
  }

  /* ── item catalogue ────────────────────────────────────────── */
  const SLOTS = [
    { key: 'hair', label: '헤어', short: 'HAIR', crop: { x: 2, y: 1, w: 68, h: 76 } },
    { key: 'top', label: '상의', short: 'TOP', crop: { x: 11, y: 50, w: 50, h: 36 } },
    { key: 'bottom', label: '하의', short: 'BOTTOM', crop: { x: 14, y: 69, w: 44, h: 39 } },
    { key: 'shoes', label: '신발', short: 'SHOES', crop: { x: 17, y: 84, w: 39, h: 24 } }
  ];

  const ITEMS = {
    hair: [
      {
        id: 'twintails',
        name: '별핀 트윈테일',
        note: '스타핀 러블리 트윈',
        sparkle: { x: 76, y: 18 },
        back: hairTwintailsBack,
        front: hairTwintailsFront
      },
      {
        id: 'cherry-bob',
        name: '체리색 단발',
        note: '글로시 체리 보브',
        sparkle: { x: 77, y: 20 },
        back: hairCherryBack,
        front: hairCherryFront
      },
      {
        id: 'spiky-short',
        name: '삐죽한 숏컷',
        note: '일렉트릭 블루 컷',
        sparkle: { x: 74, y: 14 },
        back: hairSpikyBack,
        front: hairSpikyFront
      },
      {
        id: 'mini-bun',
        name: '미니 번',
        note: '라임 리본 미니 번',
        sparkle: { x: 23, y: 11 },
        back: hairBunsBack,
        front: hairBunsFront
      }
    ],
    top: [
      {
        id: 'heart-crop',
        name: '하트 크롭티',
        note: '라임 하트 밀크메이드',
        sparkle: { x: 66, y: 63 },
        front: topHeartCrop
      },
      {
        id: 'star-hoodie',
        name: '별무늬 후디',
        note: '스타 스프링클 후디',
        sparkle: { x: 65, y: 58 },
        back: topHoodieBack,
        front: topHoodie
      },
      {
        id: 'denim-jacket',
        name: '데님 재킷',
        note: '실버 버튼 데님',
        sparkle: { x: 37, y: 60 },
        front: topDenim
      },
      {
        id: 'stage-top',
        name: '반짝이 무대 상의',
        note: '스타 시퀸 코르셋',
        sparkle: { x: 67, y: 56 },
        front: topStage
      }
    ],
    bottom: [
      {
        id: 'plaid-skirt',
        name: '체크 스커트',
        note: '핑크 체크 플리츠',
        sparkle: { x: 33, y: 91 },
        front: bottomPlaid
      },
      {
        id: 'cargo-shorts',
        name: '카고 반바지',
        note: '라임 카고 포켓',
        sparkle: { x: 28, y: 84 },
        front: bottomCargo
      },
      {
        id: 'flare-pants',
        name: '나팔바지',
        note: '라일락 플레어 팬츠',
        sparkle: { x: 24, y: 98 },
        front: bottomFlare
      },
      {
        id: 'denim-skirt',
        name: '데님 스커트',
        note: '스티치 미니 스커트',
        sparkle: { x: 68, y: 82 },
        front: bottomDenim
      }
    ],
    shoes: [
      {
        id: 'platform-sneakers',
        name: '플랫폼 운동화',
        note: '통통 라일락 솔',
        sparkle: { x: 70, y: 100 },
        front: shoePlatform
      },
      {
        id: 'frog-boots',
        name: '개구리 장화',
        note: '눈알 개구리 부츠',
        sparkle: { x: 70, y: 90 },
        front: shoeFrog
      },
      {
        id: 'mary-janes',
        name: '메리제인',
        note: '체리 블랙 스트랩',
        sparkle: { x: 70, y: 99 },
        front: shoeMaryJane
      },
      {
        id: 'silver-boots',
        name: '은색 부츠',
        note: '메탈릭 미들 부츠',
        sparkle: { x: 68, y: 94 },
        front: shoeSilverBoots
      }
    ]
  };

  /* ── canvas composition ────────────────────────────────────── */
  function renderCharacterTo(canvas, outfit, options = {}) {
    const ctx = getCtx(canvas);
    clear(ctx);
    const { blink = false, perfectSlots = [] } = options;
    const hair = outfit.hair;
    const top = outfit.top;
    const bottom = outfit.bottom;
    const shoes = outfit.shoes;

    // back layers
    if (!hair) defaultHairBack(ctx);
    hair?.back?.(ctx);
    top?.back?.(ctx);

    // body
    drawBody(ctx, blink);

    // lower + top + shoes
    bottom?.front?.(ctx);
    shoes?.front?.(ctx);
    top?.front?.(ctx);

    // front hair sits above the face and the collar
    if (!hair) defaultHairFront(ctx);
    hair?.front?.(ctx);

    // draw a tiny pixel sparkle directly onto perfect items as well
    for (const key of perfectSlots) {
      const item = outfit[key];
      if (!item?.sparkle) continue;
      const sx = Math.round((item.sparkle.x / 100) * W);
      const sy = Math.round((item.sparkle.y / 100) * H);
      pixelStar(ctx, sx, sy, 0.55, '#e9ff91', OUT);
      px(ctx, sx - 6, sy - 2, 1, 1, '#ffffff');
      px(ctx, sx + 5, sy + 2, 1, 1, '#ffffff');
    }
  }

  function renderItemThumb(canvas, item, slot) {
    const crop = slot.crop;
    canvas.width = crop.w;
    canvas.height = crop.h;
    const ctx = getCtx(canvas);
    ctx.clearRect(0, 0, crop.w, crop.h);
    ctx.save();
    ctx.translate(-crop.x, -crop.y);
    item?.back?.(ctx);
    item?.front?.(ctx);
    ctx.restore();
  }

  function makeThumbCanvas(item, slot, className = '') {
    const canvas = document.createElement('canvas');
    canvas.className = className;
    canvas.setAttribute('aria-hidden', 'true');
    renderItemThumb(canvas, item, slot);
    return canvas;
  }

  /* ── UI references ─────────────────────────────────────────── */
  const els = {
    titleScreen: $('titleScreen'),
    playScreen: $('playScreen'),
    resultScreen: $('resultScreen'),
    titleCanvas: $('titleCanvas'),
    charCanvas: $('charCanvas'),
    resultCanvas: $('resultCanvas'),
    charSparkles: $('charSparkles'),
    resultSparkles: $('resultSparkles'),
    characterBob: $('characterBob'),
    charSpeech: $('charSpeech'),
    muteBtn: $('muteBtn'),
    muteLabel: $('muteLabel'),
    startBtn: $('startBtn'),
    retryBtn: $('retryBtn'),
    stopBtn: $('stopBtn'),
    stopStar: $('stopStar'),
    beatDot: $('beatDot'),
    guideStar: $('guideStar'),
    guideText: $('guideText'),
    rhythmLabel: $('rhythmLabel'),
    perfectWindow: $('perfectWindow'),
    slotStep: $('slotStep'),
    slotName: $('slotName'),
    slotHint: $('slotHint'),
    slotProgress: $('slotProgress'),
    slotCounter: $('slotCounter'),
    reelTrack: $('reelTrack'),
    reelWindow: $('reelWindow'),
    reelStatus: $('reelStatus'),
    reelItemName: $('reelItemName'),
    equippedStrip: $('equippedStrip'),
    countinOverlay: $('countinOverlay'),
    countinNumber: $('countinNumber'),
    judgmentPop: $('judgmentPop'),
    resultItems: $('resultItems'),
    perfectCount: $('perfectCount'),
    perfectHearts: $('perfectHearts'),
    photoDate: $('photoDate'),
    toast: $('toast'),
    srStatus: $('srStatus')
  };

  els.perfectWindow.textContent = String(CONFIG.perfectMs);

  /* ── sound engine (all sounds are synthesised locally) ─────── */
  class SoundEngine {
    constructor() {
      this.ctx = null;
      this.master = null;
      this.noise = null;
      this.muted = readMuted();
    }

    init() {
      if (this.ctx) {
        this.resume();
        return;
      }
      const AudioCtor = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtor) return;
      this.ctx = new AudioCtor();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.42;
      this.master.connect(this.ctx.destination);
      this.makeNoise();
    }

    resume() {
      if (this.ctx?.state === 'suspended') this.ctx.resume().catch(() => {});
    }

    makeNoise() {
      if (!this.ctx) return;
      const length = Math.floor(this.ctx.sampleRate * 0.14);
      const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i++) {
        data[i] = (Math.random() * 2 - 1) * (1 - i / length) ** 2;
      }
      this.noise = buffer;
    }

    setMuted(muted) {
      this.muted = muted;
      if (this.ctx && this.master) {
        const t = this.ctx.currentTime;
        this.master.gain.cancelScheduledValues(t);
        this.master.gain.setValueAtTime(this.master.gain.value, t);
        this.master.gain.linearRampToValueAtTime(muted ? 0 : 0.42, t + 0.045);
      }
    }

    tone(freq, start, duration, type = 'sine', volume = 0.13, endFreq = null) {
      if (!this.ctx || !this.master) return;
      const t = Math.max(start, this.ctx.currentTime);
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t);
      if (endFreq) osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t + duration);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(volume, t + 0.005);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
      osc.connect(gain);
      gain.connect(this.master);
      osc.start(t);
      osc.stop(t + duration + 0.02);
    }

    noiseBurst(start, volume = 0.16, highpass = 900, duration = 0.08) {
      if (!this.ctx || !this.master || !this.noise) return;
      const t = Math.max(start, this.ctx.currentTime);
      const src = this.ctx.createBufferSource();
      src.buffer = this.noise;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'highpass';
      filter.frequency.value = highpass;
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(volume, t);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.master);
      src.start(t);
      src.stop(t + Math.min(duration + 0.02, 0.14));
    }

    beatAt(timeMs, type = 'tick') {
      if (!this.ctx || !this.master) return;
      const delay = Math.max(0, (timeMs - performance.now()) / 1000);
      const when = this.ctx.currentTime + delay;
      let freq = 540;
      let vol = 0.08;
      let dur = 0.055;
      let wave = 'triangle';
      if (type === 'countin') {
        freq = 760;
        vol = 0.12;
        dur = 0.08;
        wave = 'sine';
      } else if (type === 'targetFirst') {
        freq = 1040;
        vol = 0.13;
        dur = 0.065;
        wave = 'triangle';
      } else if (type === 'target') {
        freq = 810;
        vol = 0.095;
        dur = 0.055;
        wave = 'triangle';
      } else if (type === 'tick') {
        freq = 430;
        vol = 0.05;
      }
      this.tone(freq, when, dur, wave, vol, type === 'tick' ? 380 : freq * 0.96);
      this.noiseBurst(when, type === 'tick' ? 0.018 : 0.035, 1800, 0.035);
    }

    uiClick() {
      if (!this.ctx) return;
      this.tone(820, this.ctx.currentTime, 0.05, 'triangle', 0.07, 690);
    }

    startChime() {
      if (!this.ctx) return;
      const t = this.ctx.currentTime;
      this.tone(660, t, 0.09, 'sine', 0.08);
      this.tone(990, t + 0.09, 0.12, 'sine', 0.075);
    }

    judge(type) {
      if (!this.ctx) return;
      const t = this.ctx.currentTime;
      if (type === 'PERFECT') {
        this.tone(1040, t, 0.075, 'triangle', 0.1);
        this.tone(1560, t + 0.045, 0.09, 'sine', 0.075);
      } else if (type === 'GOOD') {
        this.tone(820, t, 0.07, 'triangle', 0.085);
      } else {
        this.tone(240, t, 0.09, 'sawtooth', 0.055, 180);
      }
    }

    clack() {
      if (!this.ctx) return;
      const t = this.ctx.currentTime;
      this.noiseBurst(t, 0.19, 500, 0.055);
      this.tone(205, t, 0.085, 'square', 0.1, 72);
      this.tone(860, t + 0.012, 0.04, 'triangle', 0.045);
    }

    resultJingle() {
      if (!this.ctx) return;
      const t = this.ctx.currentTime + 0.04;
      [523, 659, 784, 1046].forEach((freq, i) => {
        this.tone(freq, t + i * 0.105, 0.17, 'triangle', 0.075);
      });
      this.tone(1318, t + 0.48, 0.22, 'sine', 0.055);
    }
  }

  function readMuted() {
    try {
      return localStorage.getItem('beat-closet-muted') === '1';
    } catch {
      return false;
    }
  }

  function writeMuted(muted) {
    try {
      localStorage.setItem('beat-closet-muted', muted ? '1' : '0');
    } catch {
      /* file:// may restrict storage; sound still works for this session. */
    }
  }

  const sound = new SoundEngine();

  /* ── game state ────────────────────────────────────────────── */
  const game = {
    scene: 'title',
    slotIndex: 0,
    phase: 'idle',
    origin: 0,
    slotStart: 0,
    activeStart: 0,
    targetTimes: [],
    missAt: 0,
    nextSlotAt: 0,
    nextSlotIndex: -1,
    finalAt: 0,
    lastBeat: -1,
    nextBeatToSchedule: 0,
    beatPlan: new Map(),
    results: [null, null, null, null],
    outfit: { hair: null, top: null, bottom: null, shoes: null },
    pending: null,
    reel: null,
    resultReadyAt: 0,
    resultShownAt: 0,
    lastStopAt: 0,
    blink: false,
    perfectSlots: [],
    screenshotId: 1
  };

  const titleOutfit = {
    hair: ITEMS.hair[0],
    top: ITEMS.top[3],
    bottom: ITEMS.bottom[0],
    shoes: ITEMS.shoes[0]
  };

  let rafId = 0;
  let lastFrame = 0;
  let spaceHeld = false;
  let lastActionAt = -9999;
  let lastSpaceActionAt = -9999;
  let toastTimer = 0;
  let blinkOutTimer = 0;
  let blinkLoopTimer = 0;
  let audioTimer = 0;

  /* ── small UI helpers ──────────────────────────────────────── */
  function setScreen(name) {
    game.scene = name;
    document.body.dataset.scene = name;
    const map = {
      title: els.titleScreen,
      playing: els.playScreen,
      result: els.resultScreen
    };
    for (const [key, el] of Object.entries(map)) {
      el.hidden = key !== name;
      el.classList.toggle('is-arriving', key === name);
      if (key === name) {
        requestAnimationFrame(() => el.classList.remove('is-arriving'));
      }
    }
    if (name === 'playing') els.playScreen.classList.add('is-arriving');
    if (name === 'result') els.resultScreen.classList.add('is-arriving');
    if (name === 'title') els.titleScreen.classList.add('is-arriving');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function safeText(el, text) {
    if (el) el.textContent = text;
  }

  function setSpeech(text) {
    if (!els.charSpeech) return;
    els.charSpeech.textContent = text;
    els.charSpeech.classList.remove('is-changing');
    void els.charSpeech.offsetWidth;
    els.charSpeech.classList.add('is-changing');
    window.setTimeout(() => els.charSpeech.classList.remove('is-changing'), 230);
  }

  function toast(text, duration = 1700) {
    els.toast.textContent = text;
    els.toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => els.toast.classList.remove('show'), duration);
  }

  function srSay(text) {
    els.srStatus.textContent = '';
    window.setTimeout(() => {
      els.srStatus.textContent = text;
    }, 20);
  }

  function updateMuteUI() {
    els.muteBtn.setAttribute('aria-pressed', String(sound.muted));
    els.muteBtn.setAttribute('aria-label', sound.muted ? '소리 켜기' : '소리 끄기');
    safeText(els.muteLabel, sound.muted ? '소리 꺼짐' : '소리 켜짐');
  }

  function toggleMute() {
    sound.init();
    sound.setMuted(!sound.muted);
    writeMuted(sound.muted);
    updateMuteUI();
    if (sound.muted) {
      toast('소리를 껐어요. 점과 박자 표시를 보고 맞춰요!', 2100);
      srSay('음소거. 시각 박자로 플레이할 수 있습니다.');
    } else {
      toast('소리를 켰어요!', 1100);
      srSay('소리 켬.');
    }
  }

  function flashPress() {
    const now = performance.now();
    const buttons = [els.stopBtn, els.startBtn, els.retryBtn].filter((b) => !b.hidden);
    for (const btn of buttons) {
      btn.classList.remove('is-pressed');
      void btn.offsetWidth;
      btn.classList.add('is-pressed');
      window.setTimeout(() => btn.classList.remove('is-pressed'), 155);
    }
    if (game.scene === 'playing') {
      els.stopStar.classList.remove('is-pressed');
      void els.stopStar.offsetWidth;
      els.stopStar.classList.add('is-pressed');
      window.setTimeout(() => els.stopStar.classList.remove('is-pressed'), 150);
    }
  }

  function lightBeatStar() {
    for (const el of [els.guideStar, els.stopStar]) {
      el.classList.remove('is-lit');
      void el.offsetWidth;
      el.classList.add('is-lit');
      window.setTimeout(() => el.classList.remove('is-lit'), 145);
    }
    const lane = $('beatLane');
    lane.classList.remove('is-thumping');
    void lane.offsetWidth;
    lane.classList.add('is-thumping');
    window.setTimeout(() => lane.classList.remove('is-thumping'), 160);
  }

  function spawnStarBurst(host, count = 7, options = {}) {
    if (!host) return;
    const colors = options.colors || ['lime', 'pink', 'white'];
    for (let i = 0; i < count; i++) {
      const star = document.createElement('span');
      star.className = `star-burst ${colors[i % colors.length]}`;
      star.style.left = `${options.x ?? 50 + (Math.random() - 0.5) * 38}%`;
      star.style.top = `${options.y ?? 52 + (Math.random() - 0.5) * 32}%`;
      star.style.width = `${7 + Math.random() * 7}px`;
      star.style.height = star.style.width;
      star.style.setProperty('--dx', `${(Math.random() - 0.5) * 84}px`);
      star.style.setProperty('--dy', `${-18 - Math.random() * 64}px`);
      star.style.setProperty('--rot', `${Math.random() * 90 - 45}deg`);
      host.appendChild(star);
      window.setTimeout(() => star.remove(), 760);
    }
  }

  function spawnDressSparkles() {
    spawnStarBurst($('charCanvas').parentElement.parentElement, 9, { x: 52, y: 55 });
    spawnStarBurst(els.stopBtn, 6, { x: 50, y: 45, colors: ['lime', 'white', 'pink'] });
  }

  function renderPerfectOverlay(host, results = game.results) {
    if (!host) return;
    host.replaceChildren();
    for (let i = 0; i < results.length; i++) {
      const result = results[i];
      if (!result || result.judgment !== 'PERFECT') continue;
      const item = result.item;
      const anchor = item.sparkle || SLOTS[i].sparkle || { x: 50, y: 50 };
      const star = document.createElement('span');
      star.className = 'perfect-sparkle';
      star.style.left = `${anchor.x}%`;
      star.style.top = `${anchor.y}%`;
      host.appendChild(star);
      // an extra tiny sparkle makes the perfect item feel special
      const tiny = document.createElement('span');
      tiny.className = 'perfect-sparkle tiny';
      tiny.style.left = `${Math.min(92, anchor.x + 4)}%`;
      tiny.style.top = `${Math.max(6, anchor.y - 3)}%`;
      host.appendChild(tiny);
    }
  }

  function updateProgress() {
    if (!els.slotProgress) return;
    els.slotProgress.replaceChildren();
    for (let i = 0; i < 4; i++) {
      const dot = document.createElement('span');
      dot.className = 'progress-dot';
      if (game.results[i]) dot.classList.add('is-done');
      if (i === game.slotIndex && game.phase !== 'ending' && game.phase !== 'idle') {
        dot.classList.add('is-current');
      }
      els.slotProgress.appendChild(dot);
    }
  }

  function updateSlotCounter() {
    safeText(els.slotCounter, String(game.slotIndex + 1).padStart(2, '0'));
    safeText(els.slotStep, `SLOT ${String(game.slotIndex + 1).padStart(2, '0')}`);
    safeText(els.slotName, SLOTS[game.slotIndex]?.label || '');
  }

  function renderEquippedStrip() {
    if (!els.equippedStrip) return;
    els.equippedStrip.replaceChildren();
    SLOTS.forEach((slot, index) => {
      const result = game.results[index];
      const mini = document.createElement('div');
      mini.className = 'equip-mini';
      if (result) {
        mini.classList.add('is-done');
        if (result.judgment === 'PERFECT') mini.classList.add('is-perfect');
      } else if (index === game.slotIndex && game.phase !== 'idle' && game.phase !== 'ending') {
        mini.classList.add('is-current');
      }
      mini.dataset.slot = slot.key;

      const thumb = document.createElement('div');
      thumb.className = 'mini-thumb-box';
      if (result) {
        thumb.appendChild(makeThumbCanvas(result.item, slot, 'mini-item-canvas'));
      } else {
        const empty = document.createElement('span');
        empty.className = 'mini-empty';
        empty.textContent = index === game.slotIndex ? '?' : '·';
        thumb.appendChild(empty);
      }

      const copy = document.createElement('div');
      copy.className = 'equip-mini-copy';
      const label = document.createElement('span');
      label.className = 'equip-mini-label';
      label.textContent = slot.short;
      const name = document.createElement('span');
      name.className = 'equip-mini-name';
      name.textContent = result ? result.item.name : (index === game.slotIndex ? '지금 코디 중' : '대기 중');
      copy.append(label, name);

      mini.append(thumb, copy);
      els.equippedStrip.appendChild(mini);
    });
  }

  function renderPlayCharacter() {
    renderCharacterTo(els.charCanvas, game.outfit, {
      blink: game.blink,
      perfectSlots: game.perfectSlots
    });
    const label = SLOTS.map((slot) => {
      const item = game.outfit[slot.key];
      return item ? `${slot.label} ${item.name}` : `${slot.label} 미정`;
    }).join(', ');
    els.charCanvas.setAttribute('aria-label', `현재 코디: ${label}`);
    renderPerfectOverlay(els.charSparkles, game.results);
  }

  function renderTitleCharacter() {
    if (!els.titleCanvas) return;
    renderCharacterTo(els.titleCanvas, titleOutfit, { blink: game.blink });
  }

  function renderResultCharacter() {
    renderCharacterTo(els.resultCanvas, game.outfit, {
      blink: game.blink,
      perfectSlots: game.perfectSlots
    });
    renderPerfectOverlay(els.resultSparkles, game.results);
  }

  function updateResult() {
    const perfects = game.results.filter((r) => r?.judgment === 'PERFECT').length;
    safeText(els.perfectCount, String(perfects));
    els.perfectHearts.replaceChildren();
    for (let i = 0; i < 4; i++) {
      const heart = document.createElement('span');
      heart.className = `heart${i < perfects ? '' : ' empty'}`;
      els.perfectHearts.appendChild(heart);
    }

    els.resultItems.replaceChildren();
    SLOTS.forEach((slot, index) => {
      const result = game.results[index];
      const row = document.createElement('div');
      row.className = 'result-item';
      const thumb = document.createElement('div');
      thumb.className = 'result-item-thumb';
      if (result) thumb.appendChild(makeThumbCanvas(result.item, slot));
      const copy = document.createElement('div');
      copy.className = 'result-item-copy';
      const slotName = document.createElement('span');
      slotName.className = 'result-item-slot';
      slotName.textContent = slot.label;
      const itemName = document.createElement('span');
      itemName.className = 'result-item-name';
      itemName.textContent = result?.item.name || '—';
      const judge = document.createElement('span');
      judge.className = `result-item-judge ${result?.judgment?.toLowerCase() || ''}`;
      judge.textContent = result?.judgment || '—';
      copy.append(slotName, itemName, judge);
      row.append(thumb, copy);
      els.resultItems.appendChild(row);
    });

    const now = new Date();
    const date = `${now.getFullYear()}.${String(now.getMonth() + 1).padStart(2, '0')}.${String(now.getDate()).padStart(2, '0')}`;
    safeText(els.photoDate, date);
    renderResultCharacter();
  }

  /* ── beat planner / audio scheduling ───────────────────────── */
  function beatIndexOf(time) {
    return Math.round((time - game.origin) / BEAT);
  }

  function addBeatPlan(slotStart, slotIndex) {
    const k = beatIndexOf(slotStart);
    for (let i = 0; i < CONFIG.countInBeats; i++) {
      game.beatPlan.set(k + i, 'countin');
    }
    for (let i = 0; i < CONFIG.activeBeats; i++) {
      game.beatPlan.set(k + CONFIG.countInBeats + i, i === 0 ? 'targetFirst' : 'target');
    }
    // Keep a tiny breadcrumb for QA/visual debugging without bloating the map.
    game.beatPlan.set(k + CONFIG.countInBeats + CONFIG.activeBeats, 'tick');
    return k;
  }

  function scheduleAudio() {
    if (!sound.ctx || game.scene !== 'playing') return;
    const horizon = performance.now() + 160;
    let guard = 0;
    while (
      game.origin + game.nextBeatToSchedule * BEAT <= horizon &&
      guard < 16
    ) {
      const t = game.origin + game.nextBeatToSchedule * BEAT;
      if (t >= performance.now() - 120) {
        sound.beatAt(t, game.beatPlan.get(game.nextBeatToSchedule) || 'tick');
      }
      game.nextBeatToSchedule++;
      guard++;
    }
  }

  /* ── reel ──────────────────────────────────────────────────── */
  function makeReelSequence(items) {
    const sequence = [];
    let previous = null;
    for (let block = 0; block < Math.ceil(CONFIG.reelCells / items.length) + 4; block++) {
      const shuffled = [...items].sort(() => Math.random() - 0.5);
      if (shuffled[0] === previous) {
        [shuffled[0], shuffled[1]] = [shuffled[1], shuffled[0]];
      }
      for (const item of shuffled) sequence.push(item);
      previous = shuffled[shuffled.length - 1];
    }
    return sequence.slice(0, CONFIG.reelCells);
  }

  function createReelCell(item, slot, index) {
    const cell = document.createElement('div');
    cell.className = 'reel-cell';
    cell.dataset.itemId = item.id;
    cell.dataset.index = String(index);

    const inner = document.createElement('div');
    inner.className = 'reel-cell-inner';

    const thumb = document.createElement('div');
    thumb.className = 'reel-thumb-box';
    const canvas = makeThumbCanvas(item, slot);
    canvas.dataset.itemId = item.id;
    thumb.appendChild(canvas);

    const copy = document.createElement('div');
    copy.className = 'reel-cell-copy';
    const kicker = document.createElement('span');
    kicker.className = 'reel-cell-kicker';
    kicker.textContent = `${slot.short} / ${item.note || 'SURPRISE'}`;
    const name = document.createElement('strong');
    name.className = 'reel-cell-name';
    name.textContent = item.name;
    const tag = document.createElement('span');
    tag.className = 'reel-cell-tag';
    tag.textContent = 'RANDOM PICK';
    copy.append(kicker, name, tag);

    inner.append(thumb, copy);
    cell.appendChild(inner);
    return cell;
  }

  function buildReel(slotIndex) {
    const slot = SLOTS[slotIndex];
    const sequence = makeReelSequence(ITEMS[slot.key]);
    const fragment = document.createDocumentFragment();
    sequence.forEach((item, index) => fragment.appendChild(createReelCell(item, slot, index)));
    els.reelTrack.replaceChildren(fragment);
    els.reelTrack.style.transform = 'translate3d(0, 0, 0)';

    game.reel = {
      slot,
      items: sequence,
      position: 2,
      stopAnim: null,
      finished: false,
      chosenIndex: -1
    };

    els.reelTrack.querySelectorAll('.reel-cell').forEach((cell, index) => {
      if (index === 2) cell.classList.add('active');
    });

    requestAnimationFrame(() => applyReelTransform());
  }

  function applyReelTransform() {
    const reel = game.reel;
    if (!reel) return;
    const cells = els.reelTrack.children;
    if (!cells.length) return;
    const cellHeight = cells[0].getBoundingClientRect().height || 104;
    const windowHeight = els.reelWindow.getBoundingClientRect().height || 208;
    const y = windowHeight / 2 - (reel.position + 0.5) * cellHeight;
    els.reelTrack.style.transform = `translate3d(0, ${y.toFixed(2)}px, 0)`;
  }

  function indicateReelCell(index) {
    if (!game.reel) return;
    [...els.reelTrack.children].forEach((cell, i) => {
      cell.classList.toggle('active', i === index);
    });
  }

  function updateReel(now, dt) {
    const reel = game.reel;
    if (!reel) return;

    if (reel.stopAnim) {
      const anim = reel.stopAnim;
      const t = Math.min(1, (now - anim.start) / anim.duration);
      const eased = 1 - (1 - t) ** 4;
      reel.position = anim.from + (anim.to - anim.from) * eased;
      if (t >= 1) {
        reel.position = anim.to;
        reel.stopAnim = null;
        reel.finished = true;
        indicateReelCell(anim.to);
      }
    } else if (!reel.finished) {
      reel.position += dt * CONFIG.reelSpeed;
    }
    applyReelTransform();
  }

  function startReelDeceleration(item, now) {
    const reel = game.reel;
    if (!reel) return;
    let target = -1;
    const start = Math.max(Math.ceil(reel.position) + 6, 8);
    for (let i = start; i < reel.items.length; i++) {
      if (reel.items[i].id === item.id) {
        target = i;
        break;
      }
    }
    if (target < 0) {
      // The shuffled sequence always contains every item, but keep a safe fallback.
      target = reel.items.length - 1;
      const last = reel.items[target];
      if (last.id !== item.id) {
        reel.items[target] = item;
        const canvases = els.reelTrack.children[target]?.querySelectorAll('canvas');
        canvases?.forEach((canvas) => {
          renderItemThumb(canvas, item, reel.slot);
        });
      }
    }
    reel.chosenIndex = target;
    reel.stopAnim = {
      start: now,
      duration: CONFIG.stopMs,
      from: reel.position,
      to: target
    };
  }

  /* ── timing / slot flow ────────────────────────────────────── */
  function beginSlot(index, startAt) {
    game.slotIndex = index;
    game.phase = 'countin';
    game.slotStart = startAt;
    game.activeStart = startAt + CONFIG.countInBeats * BEAT;
    game.targetTimes = Array.from(
      { length: CONFIG.activeBeats },
      (_, i) => game.activeStart + i * BEAT
    );
    game.missAt = game.targetTimes[game.targetTimes.length - 1] + CONFIG.goodMs + 70;
    game.lastBeat = -1;

    els.countinOverlay.hidden = false;
    safeText(els.countinNumber, String(CONFIG.countInBeats));
    els.countinNumber.style.animation = 'none';
    void els.countinNumber.offsetWidth;
    els.countinNumber.style.animation = '';

    updateSlotCounter();
    updateProgress();
    renderEquippedStrip();
    setSpeech(index === 0 ? '오늘은 뭘 입을까?' : `${SLOTS[index].label}, 가자!`);
    safeText(els.slotHint, '두 박자 카운트인 준비!');
    safeText(els.rhythmLabel, 'READY…');
    safeText(els.guideText, '박자에 맞춰 별 버튼을 두드려!');
    safeText(els.reelStatus, 'SPINNING…');
    safeText(els.reelItemName, '두근두근…');
    els.stopBtn.classList.remove('is-busy');
    els.stopBtn.disabled = false;
    els.judgmentPop.classList.remove('show', 'perfect', 'good', 'miss');
    buildReel(index);
    addBeatPlan(startAt, index);
    scheduleAudio();
  }

  function setActiveUI() {
    game.phase = 'active';
    els.countinOverlay.hidden = true;
    safeText(els.slotHint, '점이 가운데 선에 닿을 때!');
    safeText(els.rhythmLabel, 'TAP ON THE BEAT!');
    safeText(els.guideText, '박자에 맞춰 별 버튼을 두드려!');
    safeText(els.reelStatus, 'SPINNING…');
    els.stopBtn.classList.remove('is-busy');
  }

  function nearestTarget(now) {
    let nearest = game.targetTimes[0];
    let distance = Infinity;
    for (const t of game.targetTimes) {
      const d = Math.abs(t - now);
      if (d < distance) {
        distance = d;
        nearest = t;
      }
    }
    return { target: nearest, deltaMs: nearest - now, distance };
  }

  function judgeInput(now) {
    const { target, deltaMs } = nearestTarget(now);
    const absolute = Math.abs(deltaMs);
    let judgment = 'MISS';
    if (absolute <= CONFIG.perfectMs) judgment = 'PERFECT';
    else if (absolute <= CONFIG.goodMs) judgment = 'GOOD';
    return { judgment, target, deltaMs };
  }

  function judgmentSubtext(judgment, auto = false, deltaMs = null) {
    if (auto) return '입력이 없어 자동 확정!';
    if (judgment === 'PERFECT') return '완벽한 박자!';
    if (judgment === 'GOOD') {
      if (deltaMs !== null && deltaMs > 0) return '조금 빨라요 · 그래도 착용!';
      if (deltaMs !== null && deltaMs < 0) return '조금 느려요 · 그래도 착용!';
      return '좋아요 · 바로 착용!';
    }
    return '박자를 놓쳤지만 옷은 착용!';
  }

  function showJudgment(judgment, auto = false, deltaMs = null) {
    const pop = els.judgmentPop;
    pop.classList.remove('show', 'perfect', 'good', 'miss');
    pop.classList.add(judgment.toLowerCase());
    pop.innerHTML = `${judgment}<small>${judgmentSubtext(judgment, auto, deltaMs)}</small>`;
    void pop.offsetWidth;
    pop.classList.add('show');
    srSay(`${judgment}. ${judgmentSubtext(judgment, auto, deltaMs)}`);
  }

  function commitSlot(now, auto = false) {
    if (game.phase !== 'active') return;
    const judged = auto
      ? { judgment: 'MISS', target: null, deltaMs: null }
      : judgeInput(now);

    // Pick the item at input time. The reel then slows down and locks onto this exact item.
    const pool = ITEMS[SLOTS[game.slotIndex].key];
    const item = pool[Math.floor(Math.random() * pool.length)];

    game.phase = 'spinning';
    game.pending = {
      item,
      judgment: judged.judgment,
      deltaMs: judged.deltaMs,
      auto,
      stopAt: now + CONFIG.stopMs,
      slotIndex: game.slotIndex
    };

    flashPress();
    showJudgment(judged.judgment, auto, judged.deltaMs);
    sound.judge(judged.judgment);
    startReelDeceleration(item, now);

    safeText(els.rhythmLabel, 'LOCKING…');
    safeText(els.slotHint, auto ? '입력이 없어 자동 확정 중…' : '릴이 감속하는 중…');
    safeText(els.guideText, '찰칵! 옷이 확정되는 중…');
    safeText(els.reelStatus, 'SLOWING…');
    els.stopBtn.classList.add('is-busy');
    els.stopBtn.disabled = true;
    els.countinOverlay.hidden = true;
    setSpeech(judged.judgment === 'PERFECT' ? '완벽해!' : judged.judgment === 'GOOD' ? '좋아, 이걸로!' : '괜찮아, 이걸로!');
    if (judged.judgment === 'PERFECT') {
      spawnStarBurst(els.stopBtn, 5, { x: 50, y: 45 });
    }
  }

  function finalizeSlot(now) {
    const pending = game.pending;
    if (!pending || game.phase !== 'spinning') return;
    const slot = SLOTS[pending.slotIndex];
    const result = {
      item: pending.item,
      judgment: pending.judgment,
      auto: pending.auto,
      deltaMs: pending.deltaMs
    };

    game.phase = 'stopped';
    game.results[pending.slotIndex] = result;
    game.outfit[slot.key] = pending.item;
    if (pending.judgment === 'PERFECT') {
      game.perfectSlots = [...new Set([...game.perfectSlots, slot.key])];
    }

    // The reel and the body use the same chosen item.
    if (game.reel) {
      game.reel.position = game.reel.chosenIndex;
      game.reel.finished = true;
      indicateReelCell(game.reel.chosenIndex);
      applyReelTransform();
    }
    safeText(els.reelItemName, pending.item.name);
    safeText(els.reelStatus, 'LOCKED!');
    els.stopBtn.classList.add('is-busy');

    renderPlayCharacter();
    renderEquippedStrip();
    updateProgress();
    updateSlotCounter();
    spawnDressSparkles();
    sound.clack();

    if (pending.judgment === 'PERFECT') {
      els.characterBob.classList.add('is-perfect');
      window.setTimeout(() => els.characterBob.classList.remove('is-perfect'), 850);
    }
    els.characterBob.classList.remove('is-dressing');
    void els.characterBob.offsetWidth;
    els.characterBob.classList.add('is-dressing');
    window.setTimeout(() => els.characterBob.classList.remove('is-dressing'), 550);

    setSpeech(pending.judgment === 'PERFECT' ? '반짝반짝, 완벽해!' : '찰칵! 마음에 들어');

    if (pending.slotIndex >= SLOTS.length - 1) {
      game.phase = 'ending';
      game.finalAt = now + CONFIG.resultDelayMs;
      els.countinOverlay.hidden = true;
      safeText(els.rhythmLabel, 'COMPLETE!');
      safeText(els.slotHint, '네 조각 모두 완성!');
      safeText(els.guideText, '스티커 사진을 준비하고 있어요…');
      safeText(els.reelStatus, 'ALL LOCKED!');
      els.stopBtn.classList.add('is-busy');
      els.stopBtn.disabled = true;
      spawnStarBurst($('charCanvas').parentElement.parentElement, 18, { x: 50, y: 48 });
    } else {
      const earliest = now + CONFIG.nextSlotGapMs;
      const nextBeat = Math.ceil((earliest - game.origin) / BEAT);
      const nextStart = game.origin + nextBeat * BEAT;
      game.phase = 'between';
      game.nextSlotAt = nextStart;
      game.nextSlotIndex = pending.slotIndex + 1;
      addBeatPlan(nextStart, game.nextSlotIndex);
      safeText(els.rhythmLabel, 'NEXT SLOT…');
      safeText(els.slotHint, `다음은 ${SLOTS[game.nextSlotIndex].label}!`);
      safeText(els.guideText, '다음 슬롯을 준비해요!');
      safeText(els.reelStatus, 'NEXT LOOP…');
    }

    game.pending = null;
  }

  function finishGame(now) {
    if (game.scene !== 'playing') return;
    setScreen('result');
    game.phase = 'done';
    game.resultReadyAt = performance.now() + CONFIG.resultInputGuardMs;
    game.resultShownAt = performance.now();
    updateResult();
    sound.resultJingle();
    spawnStarBurst(document.querySelector('.result-stage'), 12, { x: 50, y: 52 });
    srSay('코디가 완성되었습니다. 다시 돌리려면 별 버튼을 두드리세요.');
    setTimeout(() => els.retryBtn.focus({ preventScroll: true }), 450);
  }

  function startGame() {
    sound.init();
    sound.resume();
    sound.startChime();

    game.results = [null, null, null, null];
    game.outfit = { hair: null, top: null, bottom: null, shoes: null };
    game.pending = null;
    game.perfectSlots = [];
    game.reel = null;
    game.phase = 'countin';
    game.lastBeat = -1;
    game.nextBeatToSchedule = 0;
    game.beatPlan.clear();
    game.resultReadyAt = 0;
    game.slotIndex = 0;
    game.origin = performance.now() + 170;

    setScreen('playing');
    els.characterBob.classList.remove('is-perfect', 'is-dressing');
    els.stopBtn.classList.remove('is-busy');
    els.stopBtn.disabled = false;
    renderPlayCharacter();
    renderEquippedStrip();
    updateSlotCounter();
    updateProgress();
    beginSlot(0, game.origin);

    // start the look-ahead metronome immediately
    scheduleAudio();
    clearInterval(audioTimer);
    audioTimer = window.setInterval(scheduleAudio, 28);
    srSay('게임 시작. 두 박자 카운트인 후 헤어 슬롯이 시작됩니다.');
  }

  function handleAction(source) {
    const now = performance.now();
    if (now - lastActionAt < 65) return;
    lastActionAt = now;

    if (source === 'space') lastSpaceActionAt = now;
    flashPress();

    if (game.scene === 'title') {
      startGame();
      return;
    }

    if (game.scene === 'result') {
      if (now < game.resultReadyAt) return;
      sound.init();
      sound.resume();
      startGame();
      return;
    }

    if (game.scene !== 'playing') return;

    if (game.phase === 'countin') {
      // The first target gets the same ±GOOD early grace as every other beat.
      if (now >= game.activeStart - CONFIG.goodMs) {
        setActiveUI();
        commitSlot(now, false);
        return;
      }
      toast('카운트인! 2, 1 뒤에 두드려요', 900);
      srSay('카운트인 중입니다. 아직 입력되지 않았습니다.');
      return;
    }

    if (game.phase === 'active') {
      commitSlot(now, false);
      return;
    }

    if (game.phase === 'spinning') {
      toast('릴이 멈추는 중! 다음 슬롯으로 넘어가지 않아요', 900);
      srSay('릴이 감속 중입니다. 입력이 무시되었습니다.');
      return;
    }

    if (game.phase === 'between') {
      toast('다음 슬롯 준비 중이에요', 700);
    }
  }

  /* ── main loop ─────────────────────────────────────────────── */
  function updateBeatVisual(now) {
    const beatFloat = (now - game.origin) / BEAT;
    const phase = ((beatFloat % 1) + 1) % 1;
    const side = Math.floor(beatFloat) % 2 === 0 ? 1 : -1;
    const x = 50 + side * 42 * Math.sin(Math.PI * phase);
    els.beatDot.style.left = `${Math.max(6, Math.min(94, x)).toFixed(3)}%`;

    if (now < game.origin) return;
    const beatIndex = Math.floor((now - game.origin) / BEAT);
    if (beatIndex > game.lastBeat) {
      game.lastBeat = beatIndex;
      onBeat(beatIndex, now);
    }
  }

  function onBeat(beatIndex, now) {
    lightBeatStar();

    if (game.phase === 'countin') {
      const remaining = Math.max(
        1,
        Math.round((game.activeStart - (game.origin + beatIndex * BEAT)) / BEAT)
      );
      safeText(els.countinNumber, String(remaining));
      els.countinNumber.style.animation = 'none';
      void els.countinNumber.offsetWidth;
      els.countinNumber.style.animation = '';
      safeText(els.rhythmLabel, `READY… ${remaining}`);
    }
  }

  function gameFrame(now) {
    const dt = Math.min(0.05, Math.max(0, (now - lastFrame) / 1000));
    lastFrame = now;

    if (game.scene === 'playing') {
      updateBeatVisual(now);
      updateReel(now, dt);

      if (game.phase === 'countin' && now >= game.activeStart) {
        setActiveUI();
      }

      if (game.phase === 'active' && now >= game.missAt) {
        commitSlot(now, true);
      }

      if (game.phase === 'spinning' && game.pending && now >= game.pending.stopAt) {
        finalizeSlot(now);
      }

      if (game.phase === 'between' && now >= game.nextSlotAt) {
        beginSlot(game.nextSlotIndex, game.nextSlotAt);
      }

      if (game.phase === 'ending' && now >= game.finalAt) {
        finishGame(now);
      }
    }

    rafId = requestAnimationFrame(gameFrame);
  }

  /* ── blink loop ────────────────────────────────────────────── */
  function scheduleBlink() {
    clearTimeout(blinkLoopTimer);
    blinkLoopTimer = setTimeout(() => {
      game.blink = true;
      if (game.scene === 'playing') {
        renderCharacterTo(els.charCanvas, game.outfit, {
          blink: true,
          perfectSlots: game.perfectSlots
        });
      } else if (game.scene === 'result') {
        renderCharacterTo(els.resultCanvas, game.outfit, {
          blink: true,
          perfectSlots: game.perfectSlots
        });
      } else {
        renderTitleCharacter();
      }
      clearTimeout(blinkOutTimer);
      blinkOutTimer = setTimeout(() => {
        game.blink = false;
        if (game.scene === 'playing') renderPlayCharacter();
        else if (game.scene === 'result') renderResultCharacter();
        else renderTitleCharacter();
      }, 145);
      scheduleBlink();
    }, 2600 + Math.random() * 2900);
  }

  /* ── input wiring ──────────────────────────────────────────── */
  function bindActionButton(button) {
    if (!button) return;
    button.addEventListener('pointerdown', (event) => {
      if (event.button !== undefined && event.button !== 0) return;
      event.preventDefault();
      handleAction('pointer');
    });
    button.addEventListener('click', (event) => {
      // Keyboard / assistive activation. Space is already handled globally.
      if (event.detail !== 0) return;
      if (performance.now() - lastSpaceActionAt < 500) return;
      handleAction('keyboard');
    });
  }

  function setupInput() {
    bindActionButton(els.startBtn);
    bindActionButton(els.retryBtn);
    bindActionButton(els.stopBtn);
    els.muteBtn.addEventListener('click', toggleMute);

    window.addEventListener('keydown', (event) => {
      if (event.code !== 'Space') return;
      // Stop the page from scrolling and stop Makey Makey auto-repeat.
      event.preventDefault();
      if (event.repeat || spaceHeld) return;
      spaceHeld = true;
      handleAction('space');
    });

    window.addEventListener('keyup', (event) => {
      if (event.code !== 'Space') return;
      event.preventDefault();
      spaceHeld = false;
    });

    window.addEventListener('blur', () => {
      spaceHeld = false;
    });

    window.addEventListener('resize', () => {
      if (game.reel) applyReelTransform();
    });

    // Recalculate the reel offset if the viewport or CSS cell size changes.
    if ('ResizeObserver' in window) {
      const observer = new ResizeObserver(() => {
        if (game.reel) applyReelTransform();
      });
      observer.observe(els.reelWindow);
    }
  }

  /* ── boot ──────────────────────────────────────────────────── */
  function boot() {
    renderTitleCharacter();
    game.slotIndex = 0;
    game.phase = 'idle';
    updateMuteUI();
    updateSlotCounter();
    setupInput();
    requestAnimationFrame((now) => {
      lastFrame = now;
      rafId = requestAnimationFrame(gameFrame);
    });
    scheduleBlink();

    // Public, read-only-ish debug surface for quick QA and timing tweaks.
    window.BEAT_CLOSET = {
      config: CONFIG,
      slots: SLOTS,
      items: ITEMS,
      getState() {
        return {
          scene: game.scene,
          slotIndex: game.slotIndex,
          phase: game.phase,
          origin: game.origin,
          now: performance.now(),
          activeStart: game.activeStart,
          targetTimes: [...game.targetTimes],
          missAt: game.missAt,
          results: game.results.map((r, i) => r && {
            slot: SLOTS[i]?.key,
            itemId: r.item.id,
            itemName: r.item.name,
            judgment: r.judgment
          }),
          outfit: Object.fromEntries(
            SLOTS.map((slot) => [slot.key, game.outfit[slot.key]?.id || null])
          ),
          perfectSlots: [...game.perfectSlots],
          beatMs: BEAT,
          perfectMs: CONFIG.perfectMs,
          goodMs: CONFIG.goodMs,
          muted: sound.muted,
          reelCenterItem: (() => {
            if (!game.reel) return null;
            const index = Math.round(game.reel.position);
            return game.reel.items[index]?.id || null;
          })()
        };
      },
      renderItem(canvas, slotKey, itemId) {
        const slot = SLOTS.find((s) => s.key === slotKey);
        const item = ITEMS[slotKey]?.find((i) => i.id === itemId);
        if (slot && item) renderItemThumb(canvas, item, slot);
      },
      renderCharacter(canvas, outfitIds = {}) {
        const outfit = {};
        for (const slot of SLOTS) {
          outfit[slot.key] = ITEMS[slot.key].find((i) => i.id === outfitIds[slot.key]) || null;
        }
        renderCharacterTo(canvas, outfit, {});
      },
      start: startGame
    };
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot, { once: true });
  } else {
    boot();
  }
})();
