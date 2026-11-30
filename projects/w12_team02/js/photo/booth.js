// 포토부스: 카메라 → 1-bit 디더링 → 캔버스에 인화지로 삽입.
//
// 카메라는 이 창이 열려 있는 동안에만 켜지고, 닫으면 즉시 끈다.
// 결과물은 Bitmap이므로 onInsert 콜백이 문서에 그대로 찍을 수 있다.

import { Bitmap, BLACK, WHITE, bitmapToCanvas } from '../bitmap.js';
import { PHOTO_CONFIG } from './config.js';
import { imageDataToBitmap } from './dither.js';
import { element } from '../ui/dom.js';

const {
  WIDTH,
  HEIGHT,
  CONTRAST,
  BRIGHTNESS,
  MIRROR,
  MARGIN,
  BORDER,
  CAPTION,
  CAPTION_HEIGHT,
  COUNTDOWN_STEP,
  FLASH_MS,
} = PHOTO_CONFIG;

const CAPTION_GLYPHS = {
  P: ['110', '101', '110', '100', '100'],
  I: ['111', '010', '010', '010', '111'],
  C: ['011', '100', '100', '100', '011'],
  O: ['010', '101', '101', '101', '010'],
  A: ['010', '101', '111', '101', '101'],
  B: ['110', '101', '110', '101', '110'],
  E: ['111', '100', '110', '100', '111'],
  H: ['101', '101', '111', '101', '101'],
  K: ['101', '101', '110', '101', '101'],
  L: ['100', '100', '100', '100', '111'],
  N: ['101', '111', '111', '111', '101'],
  S: ['011', '100', '010', '001', '110'],
  T: ['111', '010', '010', '010', '010'],
  U: ['101', '101', '101', '101', '111'],
  Y: ['101', '101', '010', '010', '010'],
};

let isOpen = false;

export function isPhotoBoothOpen() {
  return isOpen;
}

export function openPhotoBooth(container, { onInsert } = {}) {
  if (isOpen) return;
  isOpen = true;

  let stream = null;
  let rafId = 0;
  let lastFrameAt = 0;
  let hasCamera = false;
  let counting = false;
  let captured = false;
  let still = null;
  const timers = new Set();

  // ---------- DOM ----------

  const overlay = element('div', 'overlay photo-overlay');
  const dialog = element('div', 'photo-dialog');
  const body = element('div', 'photo-body');

  const title = element('h1', '', 'Photo Booth');
  const subtitle = element('div', 'booth-sub', '1-BIT PORTRAIT');

  const screen = element('div', 'booth-screen');
  const preview = document.createElement('canvas');
  preview.width = WIDTH;
  preview.height = HEIGHT;
  preview.setAttribute('aria-label', '카메라 미리보기');
  const flash = element('div', 'booth-flash');
  const countdown = element('div', 'booth-count');
  countdown.hidden = true;
  screen.append(preview, flash, countdown);

  const status = element('div', 'booth-status', '카메라를 켜는 중…');

  const actions = element('div', 'booth-actions');
  const take = element('button', 'booth-btn', 'TAKE PHOTO');
  const insert = element('button', 'booth-btn', 'INSERT');
  const retake = element('button', 'booth-btn', 'RETAKE');
  const close = element('button', 'booth-btn', 'CLOSE');
  for (const b of [take, insert, retake, close]) b.type = 'button';
  insert.hidden = true;
  retake.hidden = true;
  take.disabled = true;
  actions.append(take, insert, retake, close);

  body.append(title, subtitle, screen, status, actions);
  dialog.append(body);
  overlay.append(dialog);

  // 실제 카메라가 붙는 <video>. 화면에는 보이지 않는다.
  const video = document.createElement('video');
  video.playsInline = true;
  video.muted = true;
  video.autoplay = true;
  video.style.cssText =
    'position:absolute;left:-2px;top:-2px;width:2px;height:2px;opacity:0;pointer-events:none;';
  overlay.append(video);

  // 카메라 프레임을 자르고 디더링할 작업용 캔버스
  const work = document.createElement('canvas');
  work.width = WIDTH;
  work.height = HEIGHT;
  const workCtx = work.getContext('2d', { willReadFrequently: true });

  container.append(overlay);

  // ---------- 타이머 ----------

  function later(fn, ms) {
    const id = setTimeout(() => {
      timers.delete(id);
      fn();
    }, ms);
    timers.add(id);
  }

  function clearTimers() {
    for (const id of timers) clearTimeout(id);
    timers.clear();
  }

  // ---------- 카메라 ----------

  function errorMessage(error) {
    switch (error && error.name) {
      case 'NotAllowedError':
      case 'SecurityError':
        return '카메라 권한이 거부되었습니다. 브라우저 설정에서 허용해 주세요.';
      case 'NotFoundError':
      case 'DevicesNotFoundError':
        return '사용 가능한 카메라를 찾지 못했습니다.';
      case 'NotReadableError':
        return '카메라가 다른 앱에서 사용 중입니다.';
      default:
        return '카메라를 열 수 없습니다.';
    }
  }

  function drawNoSignal() {
    const bmp = new Bitmap(WIDTH, HEIGHT, WHITE);

    // 화면 가장자리 테두리
    bmp.fillRect(0, 0, WIDTH, 2, BLACK);
    bmp.fillRect(0, HEIGHT - 2, WIDTH, 2, BLACK);
    bmp.fillRect(0, 0, 2, HEIGHT, BLACK);
    bmp.fillRect(WIDTH - 2, 0, 2, HEIGHT, BLACK);

    // 가운데 카메라 아이콘
    const cx = WIDTH / 2 - 14;
    const cy = HEIGHT / 2 - 9;
    bmp.fillRect(cx, cy + 4, 28, 16, BLACK);
    bmp.fillRect(cx + 3, cy + 5, 20, 12, WHITE);
    bmp.fillRect(cx + 4, cy, 9, 4, BLACK);

    // 렌즈 (검은 원 테두리)
    for (let y = -5; y <= 5; y++) {
      for (let x = -5; x <= 5; x++) {
        const d = x * x + y * y;
        if (d >= 16 && d <= 25) bmp.set(cx + 15 + x, cy + 10 + y, BLACK);
      }
    }

    bitmapToCanvas(bmp, preview);
    still = null;
  }

  function renderFrame() {
    const vw = video.videoWidth;
    const vh = video.videoHeight;
    if (!vw || !vh) return still;

    const scale = Math.max(WIDTH / vw, HEIGHT / vh);
    const dw = vw * scale;
    const dh = vh * scale;

    workCtx.save();
    if (MIRROR) {
      workCtx.translate(WIDTH, 0);
      workCtx.scale(-1, 1);
    }
    workCtx.drawImage(video, (WIDTH - dw) / 2, (HEIGHT - dh) / 2, dw, dh);
    workCtx.restore();

    const image = workCtx.getImageData(0, 0, WIDTH, HEIGHT);
    const bmp = imageDataToBitmap(image, CONTRAST, BRIGHTNESS);
    bitmapToCanvas(bmp, preview);
    return bmp;
  }

  function loop(now) {
    if (!isOpen || captured) return;
    if (hasCamera && video.readyState >= 2 && now - lastFrameAt > 66) {
      still = renderFrame();
      lastFrameAt = now;
    }
    rafId = requestAnimationFrame(loop);
  }

  async function startCamera() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      status.textContent = '이 브라우저에서는 카메라를 사용할 수 없습니다.';
      drawNoSignal();
      return;
    }

    try {
      const media = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: 'user' },
      });

      if (!isOpen) {
        for (const track of media.getTracks()) track.stop();
        return;
      }

      stream = media;
      video.srcObject = media;
      await video.play();

      hasCamera = true;
      take.disabled = false;
      status.textContent = 'SPACE: TAKE A PHOTO';
      lastFrameAt = 0;
      rafId = requestAnimationFrame(loop);
    } catch (error) {
      if (!isOpen) return;
      status.textContent = errorMessage(error);
      drawNoSignal();
    }
  }

  function stopCamera() {
    cancelAnimationFrame(rafId);
    rafId = 0;
    if (stream) {
      for (const track of stream.getTracks()) track.stop();
      stream = null;
    }
    video.srcObject = null;
    hasCamera = false;
  }

  // ---------- 촬영 ----------

  function fireFlash() {
    flash.classList.remove('fire');
    void flash.offsetWidth;
    flash.classList.add('fire');
    later(() => flash.classList.remove('fire'), FLASH_MS);
  }

  function capture() {
    if (!hasCamera) return;
    counting = false;
    captured = true;
    countdown.hidden = true;

    // 카운트다운 동안에도 미리보기가 갱신되므로, 마지막 프레임을 확정한다.
    if (video.readyState >= 2) still = renderFrame();
    if (!still) {
      drawNoSignal();
      counting = false;
      captured = false;
      take.disabled = !hasCamera;
      status.textContent = '프레임을 읽지 못했습니다. 다시 시도해 주세요.';
      return;
    }
    bitmapToCanvas(still, preview);

    fireFlash();
    take.hidden = true;
    insert.hidden = false;
    retake.hidden = false;
    status.textContent = 'INSERT INTO CANVAS?';
  }

  function startCountdown() {
    if (!hasCamera || counting || captured) return;
    clearTimers();
    counting = true;
    take.disabled = true;
    insert.hidden = true;
    retake.hidden = true;
    countdown.hidden = false;
    status.textContent = 'SMILE!';

    [3, 2, 1].forEach((number, index) => {
      later(() => {
        countdown.textContent = String(number);
      }, index * COUNTDOWN_STEP);
    });
    later(capture, 3 * COUNTDOWN_STEP);
  }

  function restartPreview() {
    captured = false;
    still = null;
    counting = false;
    insert.hidden = true;
    retake.hidden = true;
    take.hidden = false;
    take.disabled = !hasCamera;
    countdown.hidden = true;
    status.textContent = hasCamera ? 'SPACE: TAKE A PHOTO' : '카메라를 사용할 수 없습니다.';
    if (hasCamera) {
      cancelAnimationFrame(rafId);
      lastFrameAt = 0;
      rafId = requestAnimationFrame(loop);
    }
  }

  // ---------- 인화지 ----------

  function drawCaption(bmp, text, x, y) {
    let cx = x;
    for (const ch of text.toUpperCase()) {
      const glyph = CAPTION_GLYPHS[ch];
      if (glyph) {
        for (let row = 0; row < 5; row++) {
          for (let col = 0; col < 3; col++) {
            if (glyph[row][col] === '1') bmp.set(cx + col, y + row, BLACK);
          }
        }
      }
      cx += 4;
    }
  }

  // 사진에 흰 여백·검정 테두리·캡션을 붙여 "인화지"로 만든다.
  function makePrint(photo) {
    const inset = MARGIN + BORDER;
    const caption = CAPTION ? CAPTION_HEIGHT : 0;
    const width = photo.width + inset * 2;
    const height = photo.height + inset * 2 + caption;
    const print = new Bitmap(width, height, WHITE);

    // 바깥 테두리
    print.fillRect(0, 0, width, 1, BLACK);
    print.fillRect(0, height - 1, width, 1, BLACK);
    print.fillRect(0, 0, 1, height, BLACK);
    print.fillRect(width - 1, 0, 1, height, BLACK);

    print.draw(photo, inset, inset);

    if (CAPTION) {
      const text = CAPTION.toUpperCase();
      const textWidth = text.length * 4 - 1;
      drawCaption(print, text, Math.floor((width - textWidth) / 2), height - CAPTION_HEIGHT + 1);
    }

    return print;
  }

  function insertPrint() {
    if (!still) return;
    const print = makePrint(still);
    try {
      if (onInsert) onInsert(print);
    } finally {
      closeBooth();
    }
  }

  // ---------- 닫기 ----------

  function closeBooth() {
    if (!isOpen) return;
    isOpen = false;
    clearTimers();
    stopCamera();
    document.removeEventListener('keydown', onKey, true);
    overlay.remove();
    dialog.remove();
  }

  function onKey(e) {
    if (e.code === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      closeBooth();
      return;
    }

    if (e.target && e.target.closest && e.target.closest('button')) return;

    if (e.code === 'Space' || e.code === 'Enter') {
      e.preventDefault();
      e.stopPropagation();
      if (captured) insertPrint();
      else startCountdown();
    }
  }

  take.addEventListener('click', startCountdown);
  insert.addEventListener('click', insertPrint);
  retake.addEventListener('click', restartPreview);
  close.addEventListener('click', closeBooth);
  document.addEventListener('keydown', onKey, true);

  drawNoSignal();
  startCamera();
}
