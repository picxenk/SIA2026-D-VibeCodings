/**
 * GameAudio — 긴장감 배경 음악 + 효과음 (Web Audio API)
 * ------------------------------------------------------------
 * 외부 오디오 파일 없이 오실레이터와 노이즈로 실시간 합성한다.
 *
 * - startAmbient()      : 낮게 깔리는 드론 + 느린 심장 박동 (대기/대결 배경)
 * - startCountdown(sec) : 박동 가속 + 상승 라이저 (3·2·1 카운트다운)
 * - countdownTick(n)    : 카운트 숫자마다 울리는 비프
 * - captureHit()        : 0이 되는 순간의 임팩트
 * - result(kind)        : 승리 / 무승부 / 실패 스팅어
 * - setMuted(on)        : 전체 음소거 (localStorage 저장)
 */

const GameAudio = (() => {
  const MUTE_KEY = "handpose-game-muted";
  const MASTER_VOLUME = 0.85;

  let ctx = null;
  let master = null;
  let noiseBuffer = null;
  let muted = false;

  let ambient = null;   // { gain, nodes }
  let pulseTimer = null;
  let nextPulseAt = 0;
  let pulseInterval = 1.05; // 심장 박동 간격(초)
  let riser = null;     // { osc, gain }

  // ── 기본 준비 ─────────────────────────────────────────────
  function isSupported() {
    return (
      typeof window !== "undefined" &&
      !!(window.AudioContext || window.webkitAudioContext)
    );
  }

  function loadMute() {
    try {
      muted = localStorage.getItem(MUTE_KEY) === "1";
    } catch (error) {
      muted = false;
    }
  }

  function ensure() {
    if (ctx) return ctx;
    if (!isSupported()) return null;

    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    ctx = new AudioCtor();

    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -16;
    compressor.knee.value = 22;
    compressor.ratio.value = 5;
    compressor.attack.value = 0.004;
    compressor.release.value = 0.25;

    master = ctx.createGain();
    master.gain.value = muted ? 0 : MASTER_VOLUME;

    master.connect(compressor);
    compressor.connect(ctx.destination);

    noiseBuffer = createNoise(2);
    return ctx;
  }

  /** 사용자 제스처에서 호출해 AudioContext 잠금을 해제한다. */
  function unlock() {
    const c = ensure();
    if (c && c.state === "suspended") c.resume().catch(() => {});
    return c;
  }

  function createNoise(seconds) {
    const length = Math.floor(ctx.sampleRate * seconds);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  // ── 음소거 ────────────────────────────────────────────────
  function setMuted(value) {
    muted = !!value;
    if (master && ctx) {
      const t = ctx.currentTime;
      master.gain.cancelScheduledValues(t);
      master.gain.setTargetAtTime(muted ? 0 : MASTER_VOLUME, t, 0.05);
    }
    try {
      localStorage.setItem(MUTE_KEY, muted ? "1" : "0");
    } catch (error) {
      /* localStorage를 쓸 수 없는 환경은 무시 */
    }
  }

  function isMuted() {
    return muted;
  }

  // ── 배경 긴장 음악 ────────────────────────────────────────
  function startAmbient() {
    const c = ensure();
    if (!c || ambient) return;
    if (c.state === "suspended") c.resume().catch(() => {});

    const t = c.currentTime;
    const gain = c.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.55, t + 2.2);
    gain.connect(master);

    const nodes = [];

    // 낮게 깔리는 드론 (A1 + E2 + A2)
    const droneFilter = c.createBiquadFilter();
    droneFilter.type = "lowpass";
    droneFilter.frequency.value = 300;
    droneFilter.Q.value = 3;
    droneFilter.connect(gain);
    nodes.push(droneFilter);

    [
      [55, "sawtooth", 0.16, -7],
      [82.41, "triangle", 0.12, 5],
      [110, "sine", 0.08, 0],
    ].forEach(([freq, type, level, detune]) => {
      const osc = c.createOscillator();
      osc.type = type;
      osc.frequency.value = freq;
      osc.detune.value = detune;

      const oscGain = c.createGain();
      oscGain.gain.value = level;

      osc.connect(oscGain);
      oscGain.connect(droneFilter);
      osc.start();
      nodes.push(osc, oscGain);
    });

    // 필터 컷오프를 천천히 흔드는 LFO
    const lfo = c.createOscillator();
    lfo.frequency.value = 0.11;
    const lfoGain = c.createGain();
    lfoGain.gain.value = 110;
    lfo.connect(lfoGain);
    lfoGain.connect(droneFilter.frequency);
    lfo.start();
    nodes.push(lfo, lfoGain);

    // 바람 같은 노이즈
    const noise = c.createBufferSource();
    noise.buffer = noiseBuffer;
    noise.loop = true;

    const noiseFilter = c.createBiquadFilter();
    noiseFilter.type = "bandpass";
    noiseFilter.frequency.value = 480;
    noiseFilter.Q.value = 0.7;

    const noiseGain = c.createGain();
    noiseGain.gain.value = 0.09;

    noise.connect(noiseFilter);
    noiseFilter.connect(noiseGain);
    noiseGain.connect(gain);
    noise.start();
    nodes.push(noise, noiseFilter, noiseGain);

    ambient = { gain, nodes };
    pulseInterval = 1.05;
    startPulse();
  }

  function stopAmbient() {
    stopPulse();
    stopRiser();

    if (!ambient || !ctx) {
      ambient = null;
      return;
    }

    const { gain, nodes } = ambient;
    ambient = null;

    const t = ctx.currentTime;
    gain.gain.cancelScheduledValues(t);
    gain.gain.setValueAtTime(Math.max(gain.gain.value, 0.0001), t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.7);

    setTimeout(() => {
      nodes.forEach((node) => {
        if (typeof node.stop === "function") {
          try {
            node.stop();
          } catch (error) {
            /* 이미 정지된 노드는 무시 */
          }
        }
        if (typeof node.disconnect === "function") {
          try {
            node.disconnect();
          } catch (error) {
            /* 이미 끊긴 노드는 무시 */
          }
        }
      });
      try {
        gain.disconnect();
      } catch (error) {
        /* 무시 */
      }
    }, 800);
  }

  // ── 심장 박동 ─────────────────────────────────────────────
  function startPulse() {
    if (!ctx || pulseTimer) return;
    nextPulseAt = ctx.currentTime + 0.15;

    const schedule = () => {
      if (!ctx) return;

      // 탭이 백그라운드였다가 돌아오면 밀린 박동을 몰아치지 않도록 보정
      if (nextPulseAt < ctx.currentTime - 0.5) {
        nextPulseAt = ctx.currentTime + 0.05;
      }

      while (nextPulseAt < ctx.currentTime + 0.3) {
        heartbeat(nextPulseAt);
        nextPulseAt += pulseInterval;
      }
      pulseTimer = setTimeout(schedule, 130);
    };

    schedule();
  }

  function stopPulse() {
    if (pulseTimer) {
      clearTimeout(pulseTimer);
      pulseTimer = null;
    }
  }

  function heartbeat(at) {
    const c = ctx;

    // 첫 박동
    const gain = c.createGain();
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(0.5, at + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.26);
    gain.connect(master);

    const osc = c.createOscillator();
    osc.type = "sine";
    osc.frequency.setValueAtTime(84, at);
    osc.frequency.exponentialRampToValueAtTime(40, at + 0.24);
    osc.connect(gain);
    osc.start(at);
    osc.stop(at + 0.3);

    // 살짝 뒤따르는 두 번째 박동
    const at2 = at + 0.13;
    const gain2 = c.createGain();
    gain2.gain.setValueAtTime(0.0001, at2);
    gain2.gain.exponentialRampToValueAtTime(0.22, at2 + 0.012);
    gain2.gain.exponentialRampToValueAtTime(0.0001, at2 + 0.18);
    gain2.connect(master);

    const osc2 = c.createOscillator();
    osc2.type = "sine";
    osc2.frequency.setValueAtTime(70, at2);
    osc2.frequency.exponentialRampToValueAtTime(38, at2 + 0.16);
    osc2.connect(gain2);
    osc2.start(at2);
    osc2.stop(at2 + 0.22);
  }

  // ── 카운트다운 ────────────────────────────────────────────
  function startCountdown(duration = 3) {
    const c = ensure();
    if (!c) return;
    if (c.state === "suspended") c.resume().catch(() => {});
    if (!ambient) startAmbient();

    // 대결 직전에는 박동이 빨라진다.
    pulseInterval = 0.4;
    stopRiser();

    const t = c.currentTime;
    const end = t + Math.max(1.2, duration);

    const osc = c.createOscillator();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(90, t);
    osc.frequency.exponentialRampToValueAtTime(360, end);

    const filter = c.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(500, t);
    filter.frequency.exponentialRampToValueAtTime(3200, end);
    filter.Q.value = 7;

    const gain = c.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.055, t + Math.min(0.6, duration * 0.3));
    gain.gain.exponentialRampToValueAtTime(0.11, end);
    gain.gain.exponentialRampToValueAtTime(0.0001, end + 0.25);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    osc.start(t);
    osc.stop(end + 0.35);

    riser = { osc, gain };
  }

  function stopRiser() {
    if (!riser || !ctx) {
      riser = null;
      return;
    }

    const { osc, gain } = riser;
    riser = null;
    const t = ctx.currentTime;
    try {
      gain.gain.cancelScheduledValues(t);
      gain.gain.setValueAtTime(Math.max(gain.gain.value, 0.0001), t);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
      osc.stop(t + 0.25);
    } catch (error) {
      /* 이미 정지된 노드는 무시 */
    }
  }

  function countdownTick(n) {
    const c = ensure();
    if (!c) return;

    const t = c.currentTime;
    const freq = n >= 3 ? 520 : n === 2 ? 620 : 740;

    const osc = c.createOscillator();
    osc.type = "square";
    osc.frequency.setValueAtTime(freq, t);

    const filter = c.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 2600;

    const gain = c.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.12, t + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    osc.start(t);
    osc.stop(t + 0.2);

    click(t + 0.005, 0.18);
  }

  function captureHit() {
    const c = ensure();
    if (!c) return;

    const t = c.currentTime;

    // 저역 붐
    const boom = c.createOscillator();
    boom.type = "sine";
    boom.frequency.setValueAtTime(130, t);
    boom.frequency.exponentialRampToValueAtTime(38, t + 0.5);

    const boomGain = c.createGain();
    boomGain.gain.setValueAtTime(0.0001, t);
    boomGain.gain.exponentialRampToValueAtTime(0.6, t + 0.01);
    boomGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.6);

    boom.connect(boomGain);
    boomGain.connect(master);
    boom.start(t);
    boom.stop(t + 0.65);

    // 노이즈 스매시
    const src = c.createBufferSource();
    src.buffer = noiseBuffer;

    const filter = c.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(2200, t);
    filter.frequency.exponentialRampToValueAtTime(320, t + 0.35);
    filter.Q.value = 1.2;

    const gain = c.createGain();
    gain.gain.setValueAtTime(0.28, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.45);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    src.start(t);
    src.stop(t + 0.5);

    tone(t + 0.02, 880, 0.3, "triangle", 0.08);
  }

  // ── 결과 스팅어 ───────────────────────────────────────────
  function result(kind) {
    const c = ensure();
    if (!c) return;

    const t = c.currentTime;
    stopRiser();
    pulseInterval = 1.05;

    if (kind === "win" || kind === "match" || kind === "pass") {
      // 승리: 밝은 아르페지오 + 지속 화음
      [523.25, 659.25, 783.99, 1046.5].forEach((freq, index) => {
        tone(t + index * 0.085, freq, 0.5, "triangle", 0.11);
      });
      [523.25, 659.25, 783.99].forEach((freq) => {
        tone(t + 0.34, freq, 0.8, "sine", 0.06);
      });
    } else if (kind === "draw") {
      // 무승부: 낮게 멈추는 두 음
      tone(t, 330, 0.5, "square", 0.07, 247);
      tone(t + 0.18, 247, 0.6, "triangle", 0.08, 196);
    } else {
      // 실패/인식 안 됨: 불협화음
      tone(t, 180, 0.45, "sawtooth", 0.06, 120);
      tone(t + 0.05, 191, 0.45, "sawtooth", 0.05, 127);
      click(t, 0.15);
    }
  }

  // ── 작은 헬퍼 ─────────────────────────────────────────────
  function tone(at, freq, duration, type = "sine", level = 0.15, endFreq = null) {
    const c = ctx;
    const osc = c.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, at);
    if (endFreq) {
      osc.frequency.exponentialRampToValueAtTime(endFreq, at + duration);
    }

    const gain = c.createGain();
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(level, at + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + duration);

    osc.connect(gain);
    gain.connect(master);
    osc.start(at);
    osc.stop(at + duration + 0.05);
  }

  function click(at, level = 0.2) {
    const c = ctx;
    const src = c.createBufferSource();
    src.buffer = noiseBuffer;

    const filter = c.createBiquadFilter();
    filter.type = "highpass";
    filter.frequency.value = 1400;

    const gain = c.createGain();
    gain.gain.setValueAtTime(level, at);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.05);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    src.start(at);
    src.stop(at + 0.08);
  }

  loadMute();

  return {
    isSupported,
    unlock,
    setMuted,
    isMuted,
    startAmbient,
    stopAmbient,
    stopAll: stopAmbient,
    startCountdown,
    countdownTick,
    captureHit,
    result,
  };
})();
