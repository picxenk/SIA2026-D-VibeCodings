// 카메라 프레임을 1-bit 비트맵으로 바꾼다.
// 회색은 4×4 Bayer 행렬로 디더링해 PicoPaint의 흑백 패턴 미학을 유지한다.

import { Bitmap, BLACK, WHITE } from '../bitmap.js';

const BAYER_4 = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];

// image: ImageData (RGBA). 대비와 밝기를 적용한 뒤 픽셀마다 검정/흰색을 정한다.
export function imageDataToBitmap(image, contrast = 1, brightness = 0) {
  const { width, height, data } = image;
  const bmp = new Bitmap(width, height);

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      // 사람 눈이 느끼는 밝기 (Rec. 601)
      let value = (data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114) / 255;
      value = (value - 0.5) * contrast + 0.5 + brightness;
      value = Math.max(0, Math.min(1, value));

      // Bayer 임계값보다 밝으면 흰색, 어두우면 검정.
      const threshold = (BAYER_4[y & 3][x & 3] + 0.5) / 16;
      bmp.pixels[y * width + x] = value > threshold ? WHITE : BLACK;
    }
  }

  return bmp;
}
