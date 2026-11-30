// 선·타원·다각형을 조합한 그림 도형.
// 좌표는 0..1 정규화 값이라, 음성 명령의 위치와 크기에 맞춰 늘려 그린다.
// lines:    [x1, y1, x2, y2]
// ovals:    [cx, cy, rx, ry]
// polygons: [[x, y], ...] (닫힌 도형)

function starPolygon() {
  const points = [];
  for (let i = 0; i < 10; i++) {
    const angle = -Math.PI / 2 + (i * Math.PI) / 5;
    const radius = i % 2 === 0 ? 0.5 : 0.2;
    points.push([0.5 + Math.cos(angle) * radius, 0.5 + Math.sin(angle) * radius]);
  }
  return points;
}

function heartPolygon() {
  const raw = [];
  for (let i = 0; i < 40; i++) {
    const t = (i / 40) * Math.PI * 2;
    raw.push([
      16 * Math.sin(t) ** 3,
      13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t),
    ]);
  }
  const xs = raw.map((p) => p[0]);
  const ys = raw.map((p) => p[1]);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  return raw.map(([x, y]) => [
    0.05 + ((x - minX) / (maxX - minX)) * 0.9,
    0.05 + ((y - minY) / (maxY - minY)) * 0.9,
  ]);
}

function sunRays() {
  const lines = [];
  for (let i = 0; i < 8; i++) {
    const angle = (i * Math.PI) / 4;
    lines.push([
      0.5 + Math.cos(angle) * 0.32,
      0.5 + Math.sin(angle) * 0.32,
      0.5 + Math.cos(angle) * 0.47,
      0.5 + Math.sin(angle) * 0.47,
    ]);
  }
  return lines;
}

function flowerPetals() {
  const ovals = [];
  for (let i = 0; i < 6; i++) {
    const angle = (i * Math.PI) / 3 - Math.PI / 2;
    ovals.push([0.5 + Math.cos(angle) * 0.22, 0.34 + Math.sin(angle) * 0.16, 0.12, 0.1]);
  }
  return ovals;
}

export const FIGURES = {
  star: { aspect: 1, fillable: true, polygons: [starPolygon()] },
  heart: { aspect: 1, fillable: true, polygons: [heartPolygon()] },
  triangle: { aspect: 1, fillable: true, polygons: [[[0.5, 0.06], [0.95, 0.94], [0.05, 0.94]]] },
  diamond: { aspect: 1, fillable: true, polygons: [[[0.5, 0.05], [0.95, 0.5], [0.5, 0.95], [0.05, 0.5]]] },
  arrow: {
    aspect: 1,
    fillable: true,
    polygons: [[[0.5, 0.05], [0.95, 0.4], [0.65, 0.4], [0.65, 0.95], [0.35, 0.95], [0.35, 0.4], [0.05, 0.4]]],
  },
  cross: {
    aspect: 1,
    fillable: true,
    polygons: [[
      [0.35, 0.05], [0.65, 0.05], [0.65, 0.35], [0.95, 0.35], [0.95, 0.65],
      [0.65, 0.65], [0.65, 0.95], [0.35, 0.95], [0.35, 0.65], [0.05, 0.65], [0.05, 0.35], [0.35, 0.35],
    ]],
  },
  lightning: {
    aspect: 0.8,
    fillable: true,
    polygons: [[[0.55, 0.05], [0.18, 0.56], [0.44, 0.56], [0.33, 0.95], [0.82, 0.4], [0.56, 0.4]]],
  },

  person: {
    aspect: 0.6,
    ovals: [[0.5, 0.16, 0.12, 0.12]],
    lines: [
      [0.5, 0.28, 0.5, 0.62],
      [0.3, 0.4, 0.7, 0.4],
      [0.5, 0.62, 0.34, 0.95],
      [0.5, 0.62, 0.66, 0.95],
      [0.34, 0.95, 0.26, 0.95],
      [0.66, 0.95, 0.74, 0.95],
    ],
  },
  tree: {
    aspect: 0.75,
    ovals: [[0.5, 0.28, 0.32, 0.22], [0.3, 0.42, 0.16, 0.12], [0.7, 0.42, 0.16, 0.12]],
    lines: [
      [0.46, 0.5, 0.46, 0.95],
      [0.54, 0.5, 0.54, 0.95],
      [0.46, 0.68, 0.34, 0.56],
      [0.54, 0.74, 0.66, 0.62],
      [0.24, 0.95, 0.76, 0.95],
    ],
  },
  house: {
    aspect: 1,
    polygons: [
      [[0.15, 0.5], [0.85, 0.5], [0.85, 0.95], [0.15, 0.95]],
      [[0.06, 0.5], [0.5, 0.1], [0.94, 0.5]],
      [[0.42, 0.95], [0.42, 0.7], [0.58, 0.7], [0.58, 0.95]],
      [[0.62, 0.58], [0.77, 0.58], [0.77, 0.73], [0.62, 0.73]],
    ],
  },
  sun: { aspect: 1, ovals: [[0.5, 0.5, 0.22, 0.22]], lines: sunRays() },
  flower: {
    aspect: 0.8,
    ovals: [[0.5, 0.34, 0.1, 0.1], ...flowerPetals()],
    lines: [[0.5, 0.5, 0.5, 0.98]],
    polygons: [[[0.5, 0.84], [0.3, 0.75], [0.36, 0.9]]],
  },
  cat: {
    aspect: 1,
    ovals: [[0.5, 0.42, 0.22, 0.18], [0.42, 0.36, 0.02, 0.03], [0.58, 0.36, 0.02, 0.03]],
    polygons: [[[0.3, 0.3], [0.36, 0.08], [0.48, 0.25]], [[0.7, 0.3], [0.64, 0.08], [0.52, 0.25]]],
    lines: [
      [0.3, 0.45, 0.1, 0.42], [0.3, 0.5, 0.1, 0.52],
      [0.7, 0.45, 0.9, 0.42], [0.7, 0.5, 0.9, 0.52],
      [0.5, 0.48, 0.46, 0.54], [0.5, 0.48, 0.54, 0.54],
    ],
  },
  fish: {
    aspect: 1.4,
    ovals: [[0.43, 0.5, 0.3, 0.2], [0.3, 0.44, 0.02, 0.03]],
    lines: [[0.55, 0.5, 0.7, 0.5]],
    polygons: [[[0.73, 0.5], [0.95, 0.28], [0.95, 0.72]]],
  },
  car: {
    aspect: 1.6,
    ovals: [[0.27, 0.79, 0.1, 0.1], [0.73, 0.79, 0.1, 0.1], [0.42, 0.79, 0.06, 0.06], [0.58, 0.79, 0.06, 0.06]],
    polygons: [
      [[0.06, 0.55], [0.2, 0.35], [0.78, 0.35], [0.94, 0.55], [0.94, 0.8], [0.06, 0.8]],
      [[0.25, 0.42], [0.45, 0.42], [0.45, 0.55], [0.21, 0.55]],
      [[0.5, 0.42], [0.74, 0.42], [0.84, 0.55], [0.5, 0.55]],
    ],
  },
  cloud: {
    aspect: 1.5,
    ovals: [[0.34, 0.5, 0.17, 0.14], [0.5, 0.4, 0.22, 0.18], [0.66, 0.5, 0.17, 0.14]],
    lines: [[0.18, 0.66, 0.82, 0.66]],
  },
  boat: {
    aspect: 1.3,
    polygons: [
      [[0.1, 0.62], [0.9, 0.62], [0.74, 0.88], [0.26, 0.88]],
      [[0.5, 0.18], [0.5, 0.58], [0.82, 0.58]],
    ],
    lines: [[0.5, 0.12, 0.5, 0.62], [0.5, 0.18, 0.3, 0.52]],
  },
  rocket: {
    aspect: 0.6,
    ovals: [[0.5, 0.34, 0.06, 0.08]],
    polygons: [
      [[0.5, 0.04], [0.66, 0.38], [0.66, 0.7], [0.34, 0.7], [0.34, 0.38]],
      [[0.34, 0.55], [0.18, 0.82], [0.34, 0.74]],
      [[0.66, 0.55], [0.82, 0.82], [0.66, 0.74]],
    ],
    lines: [[0.44, 0.7, 0.5, 0.96], [0.56, 0.7, 0.5, 0.96]],
  },
  mountain: {
    aspect: 1.5,
    polygons: [
      [[0.04, 0.92], [0.34, 0.28], [0.64, 0.92]],
      [[0.4, 0.92], [0.68, 0.42], [0.96, 0.92]],
    ],
    lines: [[0.25, 0.48, 0.34, 0.28], [0.34, 0.28, 0.43, 0.48]],
  },
};

export const FIGURE_PATTERNS = [
  ['star', /(별|star)/],
  ['heart', /(하트|마음|heart)/],
  ['triangle', /(세모|삼각형|triangle)/],
  ['diamond', /(마름모|다이아몬드|diamond)/],
  ['arrow', /(화살표|애로우|arrow)/],
  ['cross', /(십자|더하기|플러스|cross|plus)/],
  ['lightning', /(번개|lightning)/],
  ['person', /(사람|인간|남자|여자|person|human)/],
  ['tree', /(나무|tree)/],
  ['house', /(집|하우스|house|home)/],
  ['sun', /(태양|해(?!줘|서|보|당|결|제)|sun)/],
  ['flower', /(꽃|flower)/],
  ['cat', /(고양이|냥이|cat)/],
  ['fish', /(물고기|생선|fish)/],
  ['car', /(자동차|car)/],
  ['cloud', /(구름|cloud)/],
  ['boat', /(보트|배|boat)/],
  ['rocket', /(로켓|우주선|rocket)/],
  ['mountain', /(산|봉우리|mountain)/],
];

export const SHAPE_LABELS = {
  oval: '동그라미',
  rect: '네모',
  rrect: '둥근 네모',
  line: '선',
  star: '별',
  heart: '하트',
  triangle: '세모',
  diamond: '마름모',
  arrow: '화살표',
  cross: '십자',
  lightning: '번개',
  person: '사람',
  tree: '나무',
  house: '집',
  sun: '해',
  flower: '꽃',
  cat: '고양이',
  fish: '물고기',
  car: '자동차',
  cloud: '구름',
  boat: '배',
  rocket: '로켓',
  mountain: '산',
};
