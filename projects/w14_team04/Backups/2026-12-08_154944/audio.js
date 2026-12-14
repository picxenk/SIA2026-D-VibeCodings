(function () {
  'use strict';

  // 한국 전통음악 느낌의 5음 음계 (거문고/가야금/해금 합성용)
  const SCALE = [293.66, 329.63, 392.00, 440.00, 493.88, 587.33, 659.25];

  let ctx = null;
  let master = null;
  let musicGain = null;
  let sfxGain = null;
  let on = false;
  let musicTimer = null;

  function init() {
    if (ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.9;
    master.connect(ctx.destination);

    musicGain = ctx.createGain();
    musicGain.gain.value = 0.16;
    musicGain.connect(master);

    sfxGain = ctx.createGain();
    sfxGain.gain.value = 0.55;
    sfxGain.connect(master);
  }

  function resume() {
    if (ctx && ctx.state === 'suspended') ctx.resume();
  }

  // 가야금/거문고 느낌의 뜯는 소리 (Karplus-Strong)
  function pluck(freq, when, dest, gain, dur) {
    if (!ctx) return;
    const t = when == null ? ctx.currentTime : when;
    const sr = ctx.sampleRate;
    const len = Math.max(1, Math.floor(sr * (dur || 1.1)));
    const buffer = ctx.createBuffer(1, len, sr);
    const data = buffer.getChannelData(0);

    const N = Math.max(2, Math.round(sr / freq));
    const ring = new Float32Array(N);
    for (let i = 0; i < N; i++) ring[i] = Math.random() * 2 - 1;

    let idx = 0;
    let prev = 0;
    for (let i = 0; i < len; i++) {
      const cur = ring[idx];
      const next = (cur + prev) * 0.5 * 0.997;
      ring[idx] = next;
      data[i] = cur;
      prev = cur;
      idx = (idx + 1) % N;
    }
    const fade = Math.min(len, Math.floor(sr * 0.06));
    for (let i = 0; i < fade; i++) data[len - 1 - i] *= i / fade;

    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = Math.min(6000, freq * 10);

    const g = ctx.createGain();
    g.gain.value = gain == null ? 0.2 : gain;

    src.connect(lp);
    lp.connect(g);
    g.connect(dest || sfxGain);
    src.start(t);
  }

  // 해금 느낌의 길게 우는 소리
  function haegeum(freq, when, dur, gain, dest) {
    if (!ctx) return;
    const t = when == null ? ctx.currentTime : when;
    const d = dur || 2.6;

    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.value = freq;

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 1300;

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain == null ? 0.08 : gain, t + 0.35);
    g.gain.setTargetAtTime(0.0001, t + d * 0.55, 0.6);

    const lfo = ctx.createOscillator();
    lfo.frequency.value = 5.1;
    const lg = ctx.createGain();
    lg.gain.value = 3.5;
    lfo.connect(lg);
    lg.connect(osc.frequency);

    osc.connect(lp);
    lp.connect(g);
    g.connect(dest || musicGain);

    osc.start(t);
    lfo.start(t);
    osc.stop(t + d);
    lfo.stop(t + d);
  }

  function startMusic() {
    init();
    resume();
    if (!ctx) return;
    if (musicTimer) { on = true; return; }

    on = true;
    master.gain.setTargetAtTime(0.9, ctx.currentTime, 0.05);

    const tick = () => {
      if (!on) return;
      const t = ctx.currentTime + 0.05;
      pluck(SCALE[Math.floor(Math.random() * SCALE.length)], t, musicGain, 0.24, 1.7);
      if (Math.random() < 0.45) {
        pluck(SCALE[Math.floor(Math.random() * SCALE.length)], t + 0.28, musicGain, 0.15, 1.5);
      }
      if (Math.random() < 0.3) {
        haegeum(SCALE[Math.floor(Math.random() * SCALE.length)] / 2, t + 0.1, 3.2, 0.075, musicGain);
      }
      musicTimer = setTimeout(tick, 1900 + Math.random() * 1500);
    };
    tick();
  }

  function stopMusic() {
    on = false;
    if (musicTimer) {
      clearTimeout(musicTimer);
      musicTimer = null;
    }
    if (ctx) master.gain.setTargetAtTime(0, ctx.currentTime, 0.08);
  }

  function toggle() {
    init();
    resume();
    if (!ctx) return false;
    if (on) {
      stopMusic();
      return false;
    }
    startMusic();
    return true;
  }

  function guard() {
    init();
    resume();
    return ctx && on;
  }

  function sfxPluck() {
    if (!guard()) return;
    pluck(SCALE[2 + Math.floor(Math.random() * 3)], ctx.currentTime, sfxGain, 0.3, 0.7);
  }

  function sfxHit() {
    if (!guard()) return;
    const t = ctx.currentTime;
    pluck(SCALE[4], t, sfxGain, 0.38, 0.8);
    pluck(SCALE[6], t + 0.09, sfxGain, 0.32, 0.9);
  }

  function sfxTrap() {
    if (!guard()) return;
    const t = ctx.currentTime;
    pluck(98, t, sfxGain, 0.5, 1.7);
    pluck(110, t + 0.03, sfxGain, 0.36, 1.5);
    haegeum(196, t + 0.05, 1.6, 0.08, sfxGain);
  }

  function sfxTrapWin() {
    if (!guard()) return;
    const t = ctx.currentTime;
    [SCALE[2], SCALE[4], SCALE[6]].forEach((f, i) => pluck(f, t + i * 0.09, sfxGain, 0.32, 0.9));
  }

  function sfxTrapLose() {
    if (!guard()) return;
    const t = ctx.currentTime;
    [SCALE[4], SCALE[2], SCALE[0]].forEach((f, i) => pluck(f, t + i * 0.11, sfxGain, 0.32, 1.0));
  }

  function sfxWin() {
    if (!guard()) return;
    const t = ctx.currentTime;
    [SCALE[0], SCALE[2], SCALE[4], SCALE[6], SCALE[5]].forEach((f, i) =>
      pluck(f, t + i * 0.12, sfxGain, 0.34, 1.2)
    );
    haegeum(SCALE[3], t + 0.2, 2.4, 0.09, sfxGain);
  }

  window.Sound = {
    init,
    resume,
    startMusic,
    stopMusic,
    toggle,
    isOn: () => on,
    pluck: sfxPluck,
    hit: sfxHit,
    trap: sfxTrap,
    trapWin: sfxTrapWin,
    trapLose: sfxTrapLose,
    win: sfxWin
  };
})();
