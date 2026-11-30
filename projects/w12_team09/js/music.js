// 분석 결과(분위기·템포·조성)를 바탕으로 Web Audio 칩튠을 즉석에서 만든다.
// 오디오 파일이나 외부 라이브러리가 필요 없다.

const SCALES = {
  major: [0, 2, 4, 5, 7, 9, 11],
  minor: [0, 2, 3, 5, 7, 8, 10],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  pentatonic: [0, 2, 4, 7, 9],
};

const PROGRESSIONS = {
  major: [0, 4, 5, 3],
  minor: [0, 5, 2, 6],
  dorian: [0, 3, 0, 6],
  pentatonic: [0, 3, 1, 3],
};

let active = null;
let audioCtx = null;

function getAudioContext() {
  if (!audioCtx || audioCtx.state === 'closed') {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) throw new Error('이 브라우저는 Web Audio를 지원하지 않습니다');
    audioCtx = new AudioCtx();
  }
  return audioCtx;
}

// AI 응답을 기다리는 동안에도 오디오가 잠기지 않도록, 클릭과 같은 사용자 제스처
// 안에서 미리 AudioContext를 깨워 둔다 (특히 Safari).
export function primeAudio() {
  try {
    const ctx = getAudioContext();
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  } catch {
    // 재생을 시도할 때 오류를 보여 준다.
  }
}

export function isPlaying() {
  return active !== null;
}

export function stopMusic() {
  if (!active) return;
  const { ctx, master, timer } = active;
  active = null;
  clearInterval(timer);

  const now = ctx.currentTime;
  master.gain.cancelScheduledValues(now);
  master.gain.setValueAtTime(master.gain.value, now);
  master.gain.linearRampToValueAtTime(0.0001, now + 0.2);
  setTimeout(() => {
    master.disconnect();
    // 그 사이에 새 곡이 시작되지 않았을 때만 잠시 재웠다가 다음 클릭에 다시 깨운다.
    if (active === null) ctx.suspend().catch(() => {});
  }, 300);
}

// mood: { tempo, scale, key, seed, energy }
export function playMusic(mood) {
  stopMusic();
  const ctx = getAudioContext();
  if (ctx.state === 'suspended') ctx.resume();
  const master = ctx.createGain();
  master.gain.value = 0.5;
  master.connect(ctx.destination);

  const scale = SCALES[mood.scale] || SCALES.major;
  const progression = PROGRESSIONS[mood.scale] || PROGRESSIONS.major;
  const rng = mulberry32(mood.seed || 1);
  const tempo = clamp(Math.round(mood.tempo || 96), 50, 160);
  const stepDur = 60 / tempo / 2; // 8분음표 길이
  const root = 57 + ((mood.key || 0) % 12); // A3부터 반음 12개
  const energy = mood.energy ?? 0.5;

  // 음계의 degree를 MIDI 음으로. degree는 음계 밖으로 나가도 옥타브로 이어진다.
  function midi(degree, octave = 0) {
    const len = scale.length;
    const oct = Math.floor(degree / len) + octave;
    const index = ((degree % len) + len) % len;
    return root + oct * 12 + scale[index];
  }

  // 4마디 × 8스텝 멜로디. 강박은 화음 구성음, 약박은 이웃 음으로 움직인다.
  const melody = [];
  let degree = 7;
  for (let bar = 0; bar < 4; bar++) {
    const chord = progression[bar];
    for (let s = 0; s < 8; s++) {
      if (s % 4 === 0) {
        degree = chord + 7 + [0, 2, 4][Math.floor(rng() * 3)];
      } else if (rng() > energy * 0.35 + 0.35) {
        degree = clamp(degree + [-2, -1, 1, 2][Math.floor(rng() * 4)], 4, 18);
      }
      melody.push({ degree, on: rng() < 0.62 + energy * 0.3 });
    }
  }

  const noise = createNoise(ctx);
  let step = 0;
  let nextTime = ctx.currentTime + 0.08;

  function scheduleStep(index, when) {
    const bar = Math.floor(index / 8) % 4;
    const chord = progression[bar];
    const s = index % 8;

    if (melody[index].on) {
      const jump = rng() < 0.12 ? 12 : 0; // 가끔 한 옥타브 위로
      tone(ctx, master, 'square', midi(melody[index].degree) + jump, when, stepDur * 0.85, 0.045 + energy * 0.02);
    }

    // 마디의 1·3박에 낮은 근음
    if (s === 0 || s === 4) {
      tone(ctx, master, 'triangle', midi(chord, -2), when, stepDur * 1.7, 0.08);
      kick(ctx, master, when);
    }

    // 에너지가 높으면 화음을 훑는 아르페지오를 더한다.
    if (energy > 0.35) {
      const arp = [0, 2, 4, 2][s % 4];
      tone(ctx, master, 'square', midi(chord + arp), when + stepDur * 0.02, stepDur * 0.4, 0.018);
    }

    if (s === 2 || s === 6) hat(ctx, master, noise, when, 0.035 + energy * 0.02);
    if (energy > 0.55 && s % 2 === 1) hat(ctx, master, noise, when, 0.012);
  }

  function tick() {
    // 0.25초 앞까지 미리 예약해 타이머 지연에도 끊기지 않게 한다.
    while (nextTime < ctx.currentTime + 0.25) {
      scheduleStep(step, nextTime);
      step = (step + 1) % 32;
      nextTime += stepDur;
    }
  }

  if (ctx.state === 'suspended') ctx.resume();
  active = { ctx, master, timer: setInterval(tick, 40) };
  tick();
}

// ---------- 소리 만들기 ----------

function tone(ctx, master, type, midiNote, when, duration, volume) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(midiToHz(midiNote), when);
  gain.gain.setValueAtTime(0.0001, when);
  gain.gain.linearRampToValueAtTime(volume, when + 0.006);
  gain.gain.exponentialRampToValueAtTime(0.0001, when + duration);
  osc.connect(gain).connect(master);
  osc.start(when);
  osc.stop(when + duration + 0.03);
}

function kick(ctx, master, when) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(150, when);
  osc.frequency.exponentialRampToValueAtTime(45, when + 0.11);
  gain.gain.setValueAtTime(0.16, when);
  gain.gain.exponentialRampToValueAtTime(0.0001, when + 0.16);
  osc.connect(gain).connect(master);
  osc.start(when);
  osc.stop(when + 0.18);
}

function createNoise(ctx) {
  const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.4), ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return buffer;
}

function hat(ctx, master, buffer, when, volume) {
  const source = ctx.createBufferSource();
  const filter = ctx.createBiquadFilter();
  const gain = ctx.createGain();
  source.buffer = buffer;
  filter.type = 'highpass';
  filter.frequency.value = 6000;
  gain.gain.setValueAtTime(volume, when);
  gain.gain.exponentialRampToValueAtTime(0.0001, when + 0.05);
  source.connect(filter).connect(gain).connect(master);
  source.start(when);
  source.stop(when + 0.06);
}

function midiToHz(note) {
  return 440 * 2 ** ((note - 69) / 12);
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

// 그림 해시로 멜로디를 재현 가능하게 만든다 (같은 그림 = 같은 곡).
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
