// 1-bit 비트맵. 픽셀 하나 = 1바이트 (0 = 흰색, 1 = 검정).
// CLEAR는 미리보기 레이어에서만 쓰는 "투명" 값이다.

export const WHITE = 0;
export const BLACK = 1;
export const CLEAR = 255;

export class Bitmap {
  constructor(width, height, fill = WHITE) {
    this.width = width;
    this.height = height;
    this.pixels = new Uint8Array(width * height).fill(fill);
  }

  // "#"은 검정, 그 외 문자는 흰색인 문자열 배열로 비트맵을 만든다.
  static fromStrings(rows) {
    const bmp = new Bitmap(rows[0].length, rows.length);
    rows.forEach((row, y) => {
      for (let x = 0; x < row.length; x++) {
        if (row[x] === '#') bmp.set(x, y, BLACK);
      }
    });
    return bmp;
  }

  contains(x, y) {
    return x >= 0 && y >= 0 && x < this.width && y < this.height;
  }

  get(x, y) {
    return this.contains(x, y) ? this.pixels[y * this.width + x] : WHITE;
  }

  set(x, y, value) {
    if (this.contains(x, y)) this.pixels[y * this.width + x] = value;
  }

  fill(value) {
    this.pixels.fill(value);
  }

  fillRect(x, y, w, h, value) {
    for (let j = 0; j < h; j++) {
      for (let i = 0; i < w; i++) this.set(x + i, y + j, value);
    }
  }

  copyRect(x, y, w, h) {
    const out = new Bitmap(w, h);
    for (let j = 0; j < h; j++) {
      for (let i = 0; i < w; i++) out.pixels[j * w + i] = this.get(x + i, y + j);
    }
    return out;
  }

  // src를 (x, y)에 찍는다. CLEAR 픽셀은 건너뛴다.
  draw(src, x, y) {
    for (let j = 0; j < src.height; j++) {
      for (let i = 0; i < src.width; i++) {
        const value = src.pixels[j * src.width + i];
        if (value !== CLEAR) this.set(x + i, y + j, value);
      }
    }
  }
}

// 검은 픽셀을 감싼 가장 작은 사각형. 그림이 비어 있으면 null.
export function inkBounds(bmp) {
  let left = bmp.width;
  let top = bmp.height;
  let right = -1;
  let bottom = -1;

  for (let y = 0; y < bmp.height; y++) {
    for (let x = 0; x < bmp.width; x++) {
      if (bmp.pixels[y * bmp.width + x] !== BLACK) continue;
      if (x < left) left = x;
      if (x > right) right = x;
      if (y < top) top = y;
      if (y > bottom) bottom = y;
    }
  }
  if (right < 0) return null;
  return { x: left, y: top, w: right - left + 1, h: bottom - top + 1 };
}

// 1-bit 비트맵을 최근접(블록 평균) 방식으로 w×h로 다시 찍는다.
// 축소할 때 검은 픽셀이 사라지지 않도록 블록 안의 검정 비율로 판정한다.
export function resizeBinary(src, w, h, threshold = 0.3) {
  const out = new Bitmap(w, h);
  for (let y = 0; y < h; y++) {
    const y0 = Math.floor((y * src.height) / h);
    const y1 = Math.max(y0 + 1, Math.floor(((y + 1) * src.height) / h));
    for (let x = 0; x < w; x++) {
      const x0 = Math.floor((x * src.width) / w);
      const x1 = Math.max(x0 + 1, Math.floor(((x + 1) * src.width) / w));
      let black = 0;
      for (let j = y0; j < y1; j++) {
        for (let i = x0; i < x1; i++) {
          if (src.pixels[j * src.width + i] === BLACK) black++;
        }
      }
      if (black / ((x1 - x0) * (y1 - y0)) >= threshold) out.pixels[y * w + x] = BLACK;
    }
  }
  return out;
}

// ImageData의 RGBA 4바이트를 Uint32 하나로 다룬다 (리틀 엔디언: 0xAABBGGRR).
export const PIXEL_BLACK = 0xff000000;
export const PIXEL_WHITE = 0xffffffff;

export function bitmapToCanvas(bmp, canvas) {
  const ctx = canvas.getContext('2d');
  const image = ctx.createImageData(bmp.width, bmp.height);
  const out = new Uint32Array(image.data.buffer);
  for (let i = 0; i < bmp.pixels.length; i++) {
    const value = bmp.pixels[i];
    out[i] = value === BLACK ? PIXEL_BLACK : value === WHITE ? PIXEL_WHITE : 0;
  }
  ctx.putImageData(image, 0, 0);
}
