// 음성 명령으로 도형을 그린다. 마우스 없이도 그림을 만들 수 있도록,
// 도구 선택·드래그 없이 문서에 바로 래스터화하고 도형 기록에 남긴다.

import { BLACK } from './bitmap.js';
import { FIGURES } from './figures.js';
import { patternAt } from './patterns.js';
import { shape, penLine, fillPolygon } from './raster.js';
import { doc, state, currentPattern, dropSelection, pushUndo, recordShape, invalidate } from './state.js';

const MARGIN = 16;

const SIZES = {
  small: { w: 52, h: 40, length: 64 },
  medium: { w: 96, h: 72, length: 120 },
  large: { w: 160, h: 120, length: 200 },
};

const FIGURE_SIZES = {
  small: { w: 64, h: 52 },
  medium: { w: 120, h: 96 },
  large: { w: 184, h: 144 },
};

function placeBox(w, h, anchor) {
  let x = Math.floor((doc.width - w) / 2);
  let y = Math.floor((doc.height - h) / 2);
  if (anchor.h === 'left') x = MARGIN;
  else if (anchor.h === 'right') x = doc.width - MARGIN - w;
  if (anchor.v === 'top') y = MARGIN;
  else if (anchor.v === 'bottom') y = doc.height - MARGIN - h;
  return { x, y, w, h };
}

function boxFor(anchor, size, kind) {
  const figure = FIGURES[kind];
  if (figure) {
    const preset = FIGURE_SIZES[size] || FIGURE_SIZES.medium;
    let w = Math.min(preset.w, doc.width - MARGIN * 2);
    let h = Math.min(preset.h, doc.height - MARGIN * 2);
    const aspect = figure.aspect || 1;
    if (w / h > aspect) w = Math.round(h * aspect);
    else h = Math.round(w / aspect);
    return { ...placeBox(w, h, anchor), length: w };
  }

  const preset = SIZES[size] || SIZES.medium;
  const w = Math.min(preset.w, doc.width - MARGIN * 2);
  const h = Math.min(preset.h, doc.height - MARGIN * 2);
  return { ...placeBox(w, h, anchor), length: preset.length };
}

// bbox 안에서 선의 시작점과 끝점을 정한다.
function linePoints(box, anchor, direction) {
  const { x, y, w, h } = box;
  if (direction === 'vertical') {
    const lx = anchor.h === 'left' ? x : anchor.h === 'right' ? x + w - 1 : x + Math.floor(w / 2);
    return { x0: lx, y0: y, x1: lx, y1: y + Math.min(h, box.length) - 1 };
  }
  if (direction === 'diagonal') {
    return { x0: x, y0: y, x1: x + w - 1, y1: y + h - 1 };
  }
  const ly = anchor.v === 'top' ? y : anchor.v === 'bottom' ? y + h - 1 : y + Math.floor(h / 2);
  return { x0: x, y0: ly, x1: x + Math.min(w, box.length) - 1, y1: ly };
}

function scaledPoint([x, y], box) {
  return [Math.round(box.x + x * (box.w - 1)), Math.round(box.y + y * (box.h - 1))];
}

// 그림 도형(별, 사람, 나무...)을 선·타원·다각형으로 그린다.
function drawFigure(figure, box, filled, plot, fillPlot) {
  const width = Math.max(1, Math.min(2, state.lineWidth));

  for (const [cx, cy, rx, ry] of figure.ovals || []) {
    const [left, top] = scaledPoint([cx - rx, cy - ry], box);
    const [right, bottom] = scaledPoint([cx + rx, cy + ry], box);
    shape(left, top, right, bottom, { kind: 'oval', lineWidth: width }, plot, null);
  }

  for (const [x1, y1, x2, y2] of figure.lines || []) {
    const [ax, ay] = scaledPoint([x1, y1], box);
    const [bx, by] = scaledPoint([x2, y2], box);
    penLine(ax, ay, bx, by, width, plot);
  }

  const fillPolygons = filled && figure.fillable;
  for (const points of figure.polygons || []) {
    const scaled = points.map((point) => scaledPoint(point, box));
    if (fillPolygons) fillPolygon(scaled, fillPlot);
    for (let i = 0; i < scaled.length; i++) {
      const [ax, ay] = scaled[i];
      const [bx, by] = scaled[(i + 1) % scaled.length];
      penLine(ax, ay, bx, by, width, plot);
    }
  }
}

// 음성 명령의 { shape, filled, anchor, size, direction }에 따라 도형을 그린다.
export function drawVoiceShape({ shape: kind, filled = false, anchor, size, direction }) {
  if (!anchor) return null;
  dropSelection();

  const box = boxFor(anchor, size, kind);
  const pixels = new Set();
  const mark = (x, y) => {
    if (doc.contains(x, y)) pixels.add(y * doc.width + x);
  };
  const plot = (x, y) => {
    doc.set(x, y, BLACK);
    mark(x, y);
  };

  pushUndo();
  const rows = currentPattern();
  const fillPlot = (x, y) => {
    doc.set(x, y, patternAt(rows, x, y));
    mark(x, y);
  };

  if (kind === 'line') {
    const { x0, y0, x1, y1 } = linePoints(box, anchor, direction);
    penLine(x0, y0, x1, y1, state.lineWidth, plot);
  } else if (FIGURES[kind]) {
    drawFigure(FIGURES[kind], box, filled, plot, fillPlot);
  } else {
    shape(
      box.x,
      box.y,
      box.x + box.w - 1,
      box.y + box.h - 1,
      { kind, lineWidth: state.lineWidth },
      plot,
      filled ? fillPlot : null,
    );
  }

  recordShape(kind, pixels);
  invalidate();
  return box;
}
