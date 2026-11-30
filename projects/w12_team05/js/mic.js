// 마이크 입력 감지. Web Audio API로 소리 크기(0~1)를 재고,
// '소리로 그리기'가 켜져 있으면 마우스 위치에 소리 크기만큼 큰 점을 뿌린다.
// 길게 "후~" 하고 불면 마우스 주변의 그림이 물감처럼 번진다.

import { BLACK } from './bitmap.js';
import { state, doc, pushUndo, invalidate } from './state.js';

const FFT_SIZE = 1024;
const THRESHOLD = 0.12; // 이보다 조용하면 그리지 않는다
const QUIET_FRAMES = 8; // 이만큼 조용하면 한 획이 끝난 것으로 본다

// "후~" 같은 길고 고른 숨소리를 알아보기 위한 기준
const BLOW_LEVEL = 0.22; // 이보다 크면 부는 중으로 센다
const BLOW_ZCR = 0.06; // 숨소리처럼 파형이 자주 0을 넘어야 한다 (음정이 뚜렷한 소리 제외)
const BLOW_FRAMES = 10; // 이만큼 이어져야 실제로 분다고 본다 (~1/6초)
const BLEED_EVERY = 2; // 몇 프레임마다 잉크를 번지게 할지

// 음정 → 펜 굵기. 낮은 음은 굵게(4px), 높은 음은 얇게(1px).
const PITCH_LEVEL = 0.08; // 이보다 조용하면 음정을 재지 않는다
const PITCH_EVERY = 3; // 몇 프레임마다 음정을 잴지
const PITCH_LOW_HZ = 110; // 이보다 낮으면 가장 굵게
const PITCH_HIGH_HZ = 520; // 이보다 높으면 가장 얇게
const PITCH_MIN_HZ = 70;
const PITCH_MAX_HZ = 900;

export function createMic({ onLevel, onListening, onPitch, onBlowing, onError }) {
  let audio = null;
  let analyser = null;
  let stream = null;
  let timeData = null;
  let frame = 0;

  let listening = false;
  let level = 0;
  let drawEnabled = false;
  let windEnabled = false;
  let stroke = false; // 소리로 그리는 중인가 (Undo 한 번으로 묶는다)
  let quiet = 0;

  let sampleRate = 44100;
  let blowFrames = 0;
  let blowing = false;
  let bleedFrame = 0;
  let pitchFrame = 0;
  let pitchHz = 0;
  let pitchWidth = 0;

  async function start() {
    if (listening) return;

    if (!navigator.mediaDevices?.getUserMedia) {
      onError('이 브라우저는 마이크 입력을 지원하지 않습니다.');
      return;
    }

    try {
      // 브라우저의 자동 보정을 끄면 작은 소리도 그대로 잴 수 있다.
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
      });
    } catch (err) {
      onError(
        err?.name === 'NotAllowedError'
          ? '마이크 권한이 거부되었습니다. 주소창의 권한 설정에서 허용해 주세요.'
          : '마이크를 열 수 없습니다. 연결 상태를 확인해 주세요.',
      );
      return;
    }

    const AudioContext = window.AudioContext || window.webkitAudioContext;
    audio = new AudioContext();
    await audio.resume();
    sampleRate = audio.sampleRate || 44100;

    const source = audio.createMediaStreamSource(stream);
    analyser = audio.createAnalyser();
    analyser.fftSize = FFT_SIZE;
    source.connect(analyser); // 스피커로는 연결하지 않는다 (하울링 방지)
    timeData = new Uint8Array(analyser.fftSize);

    listening = true;
    level = 0;
    stroke = false;
    quiet = 0;
    blowFrames = 0;
    blowing = false;
    pitchFrame = 0;
    pitchHz = 0;
    pitchWidth = 0;
    onListening(true);
    frame = requestAnimationFrame(tick);
  }

  function stop() {
    cancelAnimationFrame(frame);
    for (const track of stream?.getTracks() ?? []) track.stop();
    audio?.close();
    audio = analyser = stream = timeData = null;
    listening = false;
    level = 0;
    stroke = false;
    quiet = 0;
    blowFrames = 0;
    blowing = false;
    pitchFrame = 0;
    pitchHz = 0;
    pitchWidth = 0;
    onLevel(0);
    onListening(false);
    onBlowing(false);
  }

  function tick() {
    analyser.getByteTimeDomainData(timeData);

    // 파형의 실효값(RMS)을 데시벨로 바꾸고, -55dB ~ 0dB를 0~1로 펼친다.
    // 동시에 0을 지나간 횟수(영교차율)를 세어 숨소리와 음정 있는 소리를 구분한다.
    let sum = 0;
    let crossings = 0;
    let above = timeData[0] > 128;
    for (let i = 0; i < timeData.length; i++) {
      const v = (timeData[i] - 128) / 128;
      sum += v * v;
      const now = timeData[i] > 128;
      if (now !== above) crossings++;
      above = now;
    }
    const rms = Math.sqrt(sum / timeData.length);
    const zcr = crossings / timeData.length;
    const target = Math.max(0, Math.min(1, (20 * Math.log10(rms + 1e-8) + 55) / 55));

    // 소리는 빠르게 올라가고 천천히 내려가게 해서 막대가 덜덜 떨리지 않게 한다.
    level = target > level ? target : level * 0.88;
    onLevel(level);

    // 소리가 이어지면 한 획으로 묶고, 잠잠해지면 획을 끝낸다.
    if (level > THRESHOLD) quiet = 0;
    else quiet++;
    if (quiet > QUIET_FRAMES) stroke = false;

    if (drawEnabled && level > THRESHOLD) paintSound();

    // 길고 고른 숨소리("후~")는 그림을 번지게 한다.
    if (level > BLOW_LEVEL && zcr > BLOW_ZCR) blowFrames++;
    else blowFrames = Math.max(0, blowFrames - 3);

    // WIND 버튼이 켜져 있으면 어떤 소리든 크기에 따라 번진다.
    const wind = windEnabled && level > THRESHOLD;
    const nowBleeding = blowFrames >= BLOW_FRAMES || wind;
    if (nowBleeding !== blowing) {
      blowing = nowBleeding;
      onBlowing(blowing);
    }

    // 음정이 뚜렷하면 펜 굵기를 바꾼다. 부는 소리(숨소리)는 음정이 아니므로 건너뛴다.
    if (level > PITCH_LEVEL && !blowing && ++pitchFrame % PITCH_EVERY === 0) {
      const freq = detectPitch(timeData, sampleRate);
      if (freq) updatePitch(freq);
    }

    if (nowBleeding && state.hover && ++bleedFrame % BLEED_EVERY === 0) bleed();

    frame = requestAnimationFrame(tick);
  }

  // 자기상관으로 기본 주파수를 찾는다. 신뢰도가 낮으면 null.
  function detectPitch(buf, sampleRate) {
    const step = 2; // 계산을 줄이려고 두 칸씩 건너뛴다
    const n = Math.floor(buf.length / step);
    const minLag = Math.max(2, Math.floor(sampleRate / step / PITCH_MAX_HZ));
    const maxLag = Math.min(n - 2, Math.floor(sampleRate / step / PITCH_MIN_HZ));

    let mean = 0;
    for (let i = 0; i < n; i++) mean += buf[i * step] - 128;
    mean /= n;

    const scores = new Float32Array(maxLag + 1);
    let bestScore = 0;
    for (let lag = minLag; lag <= maxLag; lag++) {
      let corr = 0;
      let energy = 0;
      for (let i = 0; i < n - lag; i++) {
        const a = buf[i * step] - 128 - mean;
        const b = buf[(i + lag) * step] - 128 - mean;
        corr += a * b;
        energy += a * a;
      }
      const score = corr / (energy + 1e-9);
      scores[lag] = score;
      if (score > bestScore) bestScore = score;
    }

    if (bestScore < 0.6) return null;

    // 가장 점수가 높은 lag 대신, 거의 같은 수준의 '가장 짧은' 주기를 고른다.
    // (두 배 주기, 세 배 주기를 골라 음이 한 옥타브 낮게 들리는 것을 막는다.)
    const threshold = bestScore * 0.85;
    for (let lag = minLag; lag <= maxLag; lag++) {
      if (scores[lag] >= threshold) return sampleRate / step / lag;
    }
    return null;
  }

  function updatePitch(freq) {
    // 음정이 갑자기 튀지 않게 조금씩 따라간다.
    pitchHz = pitchHz ? pitchHz * 0.7 + freq * 0.3 : freq;

    const t =
      (Math.log2(pitchHz) - Math.log2(PITCH_LOW_HZ)) /
      (Math.log2(PITCH_HIGH_HZ) - Math.log2(PITCH_LOW_HZ));
    const width = 4 - Math.round(Math.max(0, Math.min(1, t)) * 3);

    if (width !== pitchWidth) {
      pitchWidth = width;
      onPitch(width);
    }
  }

  // 마우스(문서 좌표) 주변에 소리 크기만큼 넓고 촘촘하게 점을 뿌린다.
  function paintSound() {
    const p = state.hover;
    if (!p) return;

    if (!stroke) {
      pushUndo(); // 소리 한 번 = Undo 한 단계
      stroke = true;
    }

    const radius = 2 + level * 22;
    const count = 6 + Math.round(level * 70);
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const r = Math.random() * radius;
      doc.set(Math.round(p.x + Math.cos(angle) * r), Math.round(p.y + Math.sin(angle) * r), BLACK);
    }
    invalidate();
  }

  // 그림이 번지는 효과: 마우스 주변의 검은 픽셀 밀도를 보고 흰 픽셀을
  // 확률적으로 검게 물들여, 가장자리가 흐물흐물 퍼지게 한다.
  function bleed() {
    const p = state.hover;
    if (!p) return;

    if (!stroke) {
      pushUndo(); // 한 번 분 것 = Undo 한 단계
      stroke = true;
    }

    const radius = Math.round(12 + level * 36);
    const x0 = Math.max(0, p.x - radius);
    const y0 = Math.max(0, p.y - radius);
    const x1 = Math.min(doc.width - 1, p.x + radius);
    const y1 = Math.min(doc.height - 1, p.y + radius);
    const w = x1 - x0 + 1;
    const h = y1 - y0 + 1;
    const src = doc.copyRect(x0, y0, w, h); // 이번 프레임의 원본

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (src.pixels[y * w + x] === BLACK) continue;

        const dx = x0 + x - p.x;
        const dy = y0 + y - p.y;
        const distance = Math.sqrt(dx * dx + dy * dy);
        if (distance > radius) continue;

        let neighbors = 0;
        for (let j = -1; j <= 1; j++) {
          for (let i = -1; i <= 1; i++) {
            if ((i || j) && src.get(x + i, y + j) === BLACK) neighbors++;
          }
        }
        if (!neighbors) continue;

        // 바깥쪽은 체커무늬로만 물들여 가장자리가 디더 패턴처럼 흐려진다.
        const far = distance / radius;
        if (far > 0.55 && ((x0 + x + y0 + y) & 1)) continue;

        // 가까울수록, 주변에 잉크가 많을수록 더 잘 번진다.
        const chance = (neighbors / 8) * (0.9 - 0.5 * far) * 0.9;
        if (Math.random() < chance) doc.set(x0 + x, y0 + y, BLACK);
      }
    }
    invalidate();
  }

  return {
    toggle() {
      if (listening) stop();
      else start();
    },
    setDraw(on) {
      drawEnabled = on;
      if (!on) stroke = false;
    },
    setWind(on) {
      windEnabled = on;
    },
    isListening() {
      return listening;
    },
  };
}
