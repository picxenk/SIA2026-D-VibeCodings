(() => {
  'use strict';

  /* ================================================================== *
   *  등 위의 두 사람 — 토끼와 자라
   *  철권 포맷 2인 격투 · 바닐라 JS / Canvas 2D · 외부 의존성 없음
   * ================================================================== */

  const ROUND_TIME = 60;
  const ROUNDS_TO_WIN = 2;
  const MAX_ROUNDS = 3;

  const DEF = {
    rabbit: {
      name: '토끼',
      health: 900,
      speed: 335,
      jump: 720,
      gravity: 2400,
      moves: {
        punch: {
          startup: 60, active: 55, recovery: 130,
          damage: 34, reach: 96, knockback: 150, hitstun: 0.2,
          meter: 9, spark: '#ffe0b0',
        },
        kick: {
          startup: 110, active: 70, recovery: 220,
          damage: 58, reach: 122, knockback: 250, hitstun: 0.3,
          meter: 14, spark: '#ffd6a0',
        },
        special: {
          startup: 240, active: 160, recovery: 360,
          damage: 280, reach: 190, knockback: 480, hitstun: 0.62,
          meter: 0, spark: '#ffb070', carrot: true,
          unblockable: true, launch: true, finisher: true,
        },
      },
    },
    turtle: {
      name: '자라',
      health: 1080,
      speed: 235,
      jump: 560,
      gravity: 2400,
      moves: {
        punch: {
          startup: 85, active: 60, recovery: 160,
          damage: 46, reach: 100, knockback: 150, hitstun: 0.22,
          meter: 9, spark: '#c8ffd8',
        },
        kick: {
          startup: 145, active: 80, recovery: 270,
          damage: 72, reach: 126, knockback: 240, hitstun: 0.34,
          meter: 14, spark: '#bff0cf',
        },
        special: {
          startup: 200, active: 340, recovery: 320,
          damage: 300, reach: 84, knockback: 540, hitstun: 0.62,
          meter: 0, spark: '#9fe8bf', roll: 560,
          unblockable: true, launch: true, finisher: true,
        },
      },
    },
  };

  const els = {
    canvas: document.getElementById('scene'),
    hpRabbit: document.getElementById('hpRabbit'),
    hpTurtle: document.getElementById('hpTurtle'),
    meterRabbit: document.getElementById('meterRabbit'),
    meterTurtle: document.getElementById('meterTurtle'),
    pipsRabbit: document.getElementById('pipsRabbit'),
    pipsTurtle: document.getElementById('pipsTurtle'),
    roundTimer: document.getElementById('roundTimer'),
    roundLabel: document.getElementById('roundLabel'),
    liverLand: document.getElementById('liverLand'),
    liverSea: document.getElementById('liverSea'),
    liverMarker: document.getElementById('liverMarker'),
    liverLandPct: document.getElementById('liverLandPct'),
    liverSeaPct: document.getElementById('liverSeaPct'),
    announce: document.getElementById('announce'),
    storyLine: document.getElementById('storyLine'),
    startScreen: document.getElementById('startScreen'),
    endScreen: document.getElementById('endScreen'),
    startBtn: document.getElementById('startBtn'),
    replayBtn: document.getElementById('replayBtn'),
    endTag: document.getElementById('endTag'),
    endTitle: document.getElementById('endTitle'),
    endText: document.getElementById('endText'),
    scoreLine: document.getElementById('scoreLine'),
    aftermath: document.getElementById('aftermath'),
  };

  const ctx = els.canvas.getContext('2d');
  let W = 0;
  let H = 0;
  let dpr = 1;
  let groundY = 0;
  let horizon = 0;

  const state = {
    mode: 'start', // start | match | ending
    roundIndex: 1,
    phase: 'intro', // intro | fight | roundend | over
    phaseTimer: 0,
    roundTime: ROUND_TIME,
    liver: 0.5,
    wins: { rabbit: 0, turtle: 0 },
    fighters: { rabbit: null, turtle: null },
    hitstop: 0,
    shake: 0,
    particles: [],
    projectiles: [],
    combo: { key: null, count: 0, timer: 0 },
    clinch: null,
    grappleCooldown: 0,
    moveCall: null,
    cineTimer: 0,
    cineKey: null,
    flash: 0,
    popups: [],
    rings: [],
    finishTimer: 0,
    finishX: 0,
    finishY: 0,
  };

  const held = {
    rabbit: { left: false, right: false, block: false },
    turtle: { left: false, right: false, block: false },
  };

  const INPUT_MAP = {
    KeyA: { key: 'rabbit', dir: 'left' },
    KeyD: { key: 'rabbit', dir: 'right' },
    KeyS: { key: 'rabbit', dir: 'block' },
    ArrowLeft: { key: 'turtle', dir: 'left' },
    ArrowRight: { key: 'turtle', dir: 'right' },
    ArrowDown: { key: 'turtle', dir: 'block' },
  };
  const ATTACK_MAP = {
    KeyF: { key: 'rabbit', move: 'punch' },
    KeyG: { key: 'rabbit', move: 'kick' },
    KeyR: { key: 'rabbit', move: 'special' },
    KeyJ: { key: 'turtle', move: 'punch' },
    KeyK: { key: 'turtle', move: 'kick' },
    KeyL: { key: 'turtle', move: 'special' },
  };
  const JUMP_MAP = { KeyW: 'rabbit', ArrowUp: 'turtle' };
  const GRAB_MAP = { KeyT: 'rabbit', KeyO: 'turtle' };

  /* ---------------------------- audio (WebAudio, 무자원) ---------------------------- */

  let audioCtx = null;
  let noiseBuffer = null;

  function initAudio() {
    if (audioCtx) {
      if (audioCtx.state === 'suspended') audioCtx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    audioCtx = new AC();
    const len = Math.floor(audioCtx.sampleRate * 0.3);
    noiseBuffer = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  }

  function tone(freq, dur, type, vol, slideTo) {
    if (!audioCtx) return;
    const t = audioCtx.currentTime;
    const o = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(vol || 0.1, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g);
    g.connect(audioCtx.destination);
    o.start(t);
    o.stop(t + dur);
  }

  function noiseBurst(dur, vol, cutoff) {
    if (!audioCtx || !noiseBuffer) return;
    const t = audioCtx.currentTime;
    const src = audioCtx.createBufferSource();
    src.buffer = noiseBuffer;
    const f = audioCtx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = cutoff || 1200;
    const g = audioCtx.createGain();
    g.gain.setValueAtTime(vol || 0.1, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f);
    f.connect(g);
    g.connect(audioCtx.destination);
    src.start(t);
    src.stop(t + dur);
  }

  function sfx(kind) {
    if (!audioCtx) return;
    if (kind === 'punch') {
      noiseBurst(0.08, 0.12, 1800);
      tone(160, 0.08, 'triangle', 0.08, 80);
    } else if (kind === 'kick') {
      noiseBurst(0.13, 0.16, 900);
      tone(110, 0.13, 'sine', 0.1, 55);
    } else if (kind === 'block') {
      noiseBurst(0.05, 0.07, 3000);
      tone(900, 0.06, 'square', 0.05, 520);
    } else if (kind === 'special') {
      tone(220, 0.36, 'sawtooth', 0.1, 880);
      noiseBurst(0.36, 0.12, 520);
    } else if (kind === 'ko') {
      tone(70, 0.7, 'sine', 0.18, 38);
      noiseBurst(0.5, 0.16, 400);
    } else if (kind === 'ui') {
      tone(660, 0.05, 'square', 0.04, 880);
    }
  }

  /* ---------------------------- utils ---------------------------- */

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function rand(a, b) { return a + Math.random() * (b - a); }

  function hexToRgb(h) {
    h = h.replace('#', '');
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
  }
  function lerpColorStops(stops, t) {
    if (t <= stops[0].t) return stops[0].c;
    const last = stops[stops.length - 1];
    if (t >= last.t) return last.c;
    for (let i = 0; i < stops.length - 1; i++) {
      const a = stops[i];
      const b = stops[i + 1];
      if (t >= a.t && t <= b.t) {
        const k = (t - a.t) / (b.t - a.t);
        const ca = hexToRgb(a.c);
        const cb = hexToRgb(b.c);
        return (
          'rgb(' + Math.round(lerp(ca[0], cb[0], k)) + ',' +
          Math.round(lerp(ca[1], cb[1], k)) + ',' +
          Math.round(lerp(ca[2], cb[2], k)) + ')'
        );
      }
    }
    return last.c;
  }

  const SKY_TOP = [
    { t: 0, c: '#7fc0e6' }, { t: 0.5, c: '#3f5c86' }, { t: 1, c: '#0e1830' },
  ];
  const SKY_BOT = [
    { t: 0, c: '#e6f5fb' }, { t: 0.5, c: '#7fa8bd' }, { t: 1, c: '#1f2c4c' },
  ];
  const SEA_TOP = [
    { t: 0, c: '#4a9ec9' }, { t: 0.5, c: '#2c5b84' }, { t: 1, c: '#0d1a33' },
  ];
  const SEA_BOT = [
    { t: 0, c: '#1f5f86' }, { t: 0.5, c: '#173a5c' }, { t: 1, c: '#060d1d' },
  ];

  /* --------------------------- drawing helpers --------------------------- */

  function fillEllipse(x, y, rx, ry, rot) {
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, rot || 0, 0, Math.PI * 2);
    ctx.fill();
  }
  function strokeEllipse(x, y, rx, ry, rot) {
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, rot || 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  function fillCircle(x, y, r) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  function seg(x1, y1, x2, y2) {
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  }

  /* ---------------------------- fighters ---------------------------- */

  function makeFighter(key) {
    const d = DEF[key];
    return {
      key,
      def: d,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      grounded: true,
      facing: key === 'rabbit' ? 1 : -1,
      health: d.health,
      meter: 0,
      blocking: false,
      hitstun: 0,
      blockstun: 0,
      hitFlash: 0,
      attack: null,
      done: false,
      moving: false,
      walkPhase: 0,
    };
  }

  function placeFighters() {
    const r = state.fighters.rabbit;
    const t = state.fighters.turtle;
    if (!r || !t) return;
    r.x = W * 0.36;
    r.y = groundY;
    r.facing = 1;
    t.x = W * 0.64;
    t.y = groundY;
    t.facing = -1;
  }

  function clampX(f) {
    const minX = W * 0.12;
    const maxX = W * 0.88;
    if (f.x < minX) { f.x = minX; if (f.vx < 0) f.vx = Math.abs(f.vx) * 0.3; }
    if (f.x > maxX) { f.x = maxX; if (f.vx > 0) f.vx = -Math.abs(f.vx) * 0.3; }
  }

  /* ---------------------------- input ---------------------------- */

  window.addEventListener('keydown', (e) => {
    const startKey = e.code === 'Enter' || e.code === 'Space';

    if (state.mode === 'start') {
      if (startKey) { e.preventDefault(); startMatch(); }
      return;
    }
    if (state.mode === 'ending') {
      if (startKey) { e.preventDefault(); startMatch(); }
      return;
    }

    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].includes(e.code)) {
      e.preventDefault();
    }
    if (state.phase !== 'fight') return;
    if (state.cineTimer > 0) return;

    if (state.clinch) {
      if (e.code === 'KeyF') { if (!e.repeat) mashClinch('rabbit'); }
      else if (e.code === 'KeyJ') { if (!e.repeat) mashClinch('turtle'); }
      return;
    }

    const grab = GRAB_MAP[e.code];
    if (grab) { if (!e.repeat) tryGrab(grab); return; }

    const mv = INPUT_MAP[e.code];
    if (mv) { held[mv.key][mv.dir] = true; return; }

    const atk = ATTACK_MAP[e.code];
    if (atk) { if (!e.repeat) tryAttack(atk.key, atk.move); return; }

    const jk = JUMP_MAP[e.code];
    if (jk) { if (!e.repeat) tryJump(jk); }
  });

  window.addEventListener('keyup', (e) => {
    const mv = INPUT_MAP[e.code];
    if (mv) held[mv.key][mv.dir] = false;
  });

  window.addEventListener('blur', () => {
    for (const k of ['rabbit', 'turtle']) {
      held[k].left = held[k].right = held[k].block = false;
    }
  });

  els.startBtn.addEventListener('click', startMatch);
  els.replayBtn.addEventListener('click', startMatch);

  function tryAttack(key, moveName) {
    if (state.phase !== 'fight') return;
    const f = state.fighters[key];
    if (!f || f.done) return;
    if (f.hitstun > 0 || f.blockstun > 0 || f.attack) return;
    if (held[key].block) return;
    if (!f.grounded && moveName === 'special') return;

    const move = f.def.moves[moveName];
    if (!move) return;

    if (moveName === 'special') {
      if (f.meter < 100) return;
      f.meter = 0;
      state.moveCall = {
        key,
        text: key === 'rabbit' ? '당근을 휘두른다!' : '등을 굴린다!',
        color: key === 'rabbit' ? '#ffd8a8' : '#aeecc9',
        timer: 0.95,
      };
      state.cineTimer = 0.5;
      state.cineKey = key;
      state.flash = 1;
      state.shake = Math.max(state.shake, 0.18);
      announce('필살기!', 'special', 900);
    }
    f.attack = { move, moveName, t: 0, hitDone: false, spawned: false };
  }

  function tryJump(key) {
    if (state.phase !== 'fight') return;
    const f = state.fighters[key];
    if (!f || f.done) return;
    if (!f.grounded || f.hitstun > 0 || f.blockstun > 0 || f.attack) return;
    if (held[key].block) return;
    f.vy = -f.def.jump;
    f.grounded = false;
  }

  /* ---------------------------- 맞잡기 (씨름) ---------------------------- */

  function tryGrab(key) {
    if (state.phase !== 'fight' || state.clinch || state.grappleCooldown > 0) return;
    const f = state.fighters[key];
    const o = state.fighters[key === 'rabbit' ? 'turtle' : 'rabbit'];
    if (!f || !o || f.done || o.done) return;
    if (!f.grounded || !o.grounded) return;
    if (f.hitstun > 0 || o.hitstun > 0 || f.attack || o.attack) return;
    if (Math.abs(o.x - f.x) > 118) return;

    const mid = (f.x + o.x) / 2;
    const left = f.x < o.x ? f : o;
    const right = f.x < o.x ? o : f;
    left.x = mid - 36;
    right.x = mid + 36;
    left.facing = 1;
    right.facing = -1;
    clampX(left);
    clampX(right);

    f.attack = null;
    o.attack = null;
    state.clinch = { timer: 2.4, push: 0, flash: 0, starter: key };
    announce('맞잡기!', 'clinch', 800);
  }

  function mashClinch(key) {
    if (!state.clinch) return;
    const c = state.clinch;
    c.push = clamp(c.push + (key === 'rabbit' ? -0.12 : 0.12), -1.2, 1.2);
    c.flash = 0.14;
  }

  function updateClinch(dt) {
    const c = state.clinch;
    if (!c) return;
    c.timer -= dt;
    c.flash = Math.max(0, c.flash - dt);
    c.push += -c.push * 0.9 * dt;
    if (Math.abs(c.push) >= 1 || c.timer <= 0) resolveClinch();
  }

  function resolveClinch() {
    const c = state.clinch;
    if (!c) return;
    state.clinch = null;
    state.grappleCooldown = 0.9;

    const r = state.fighters.rabbit;
    const t = state.fighters.turtle;

    const winnerKey =
      c.push <= -1 || (c.timer <= 0 && c.push < -0.08)
        ? 'rabbit'
        : c.push >= 1 || (c.timer <= 0 && c.push > 0.08)
        ? 'turtle'
        : null;

    if (winnerKey) {
      const loserKey = winnerKey === 'rabbit' ? 'turtle' : 'rabbit';
      const w = state.fighters[winnerKey];
      const l = state.fighters[loserKey];

      l.health = Math.max(0, l.health - 95);
      state.liver = clamp(
        state.liver + (winnerKey === 'rabbit' ? -0.1 : 0.1),
        0.05,
        0.95
      );
      l.hitstun = 0.7;
      l.vx = w.facing * 430;
      l.vy = -270;
      l.grounded = false;
      l.y -= 2;
      if (l.health <= 0) l.done = true;

      w.meter = Math.min(100, w.meter + 16);
      state.hitstop = 0.09;
      state.shake = 0.55;
      spawnParticles((w.x + l.x) / 2, l.y - 90, '#ffe3a8', 22);
      announce('던졌다!', 'ko', 1200);
      w.x += w.facing * 18;
    } else {
      announce('풀렸다', 'round', 700);
      r.x -= 34;
      t.x += 34;
    }

    clampX(r);
    clampX(t);
  }

  /* ---------------------------- match flow ---------------------------- */

  function startMatch() {
    if (document.activeElement && document.activeElement.blur) {
      document.activeElement.blur();
    }
    initAudio();
    sfx('ui');
    state.mode = 'match';
    state.wins.rabbit = 0;
    state.wins.turtle = 0;
    state.roundIndex = 1;
    state.liver = 0.5;
    state.particles.length = 0;
    state.projectiles.length = 0;
    state.combo = { key: null, count: 0, timer: 0 };
    state.clinch = null;
    state.grappleCooldown = 0;
    state.moveCall = null;
    state.cineTimer = 0;
    state.cineKey = null;
    state.flash = 0;
    state.popups.length = 0;
    state.rings.length = 0;
    state.finishTimer = 0;
    state.hitstop = 0;
    state.shake = 0;

    els.startScreen.classList.add('hidden');
    els.endScreen.classList.add('hidden');
    els.announce.classList.remove('show');
    if (els.storyLine) els.storyLine.classList.remove('show');

    startRound();
  }

  function startRound() {
    state.fighters.rabbit = makeFighter('rabbit');
    state.fighters.turtle = makeFighter('turtle');
    placeFighters();

    for (const k of ['rabbit', 'turtle']) {
      held[k].left = held[k].right = held[k].block = false;
    }

    state.phase = 'intro';
    state.phaseTimer = 2.3;
    state.roundTime = ROUND_TIME;
    state.liver = 0.5;
    state.hitstop = 0;
    state.combo = { key: null, count: 0, timer: 0 };
    state.projectiles.length = 0;
    state.clinch = null;
    state.grappleCooldown = 0;
    state.moveCall = null;
    state.cineTimer = 0;
    state.cineKey = null;
    state.flash = 0;
    state.popups.length = 0;
    state.rings.length = 0;
    state.finishTimer = 0;

    const story = [
      '환경오염으로 바다의 생태계가 무너지고 있다. 자라는 육지의 ‘간’이라면 용왕을 살릴 수 있다고 믿는다. 토끼는 마지막 새싹을 지키기 위해 맞선다.',
      '간은 하나뿐이다. 빼앗으면 바다가 살고, 지키면 육지가 산다. 양쪽 모두 물러설 수 없다.',
      '오염은 간 하나로 고쳐지지 않는다. 그러나 지금은 이 싸움에서 이기는 것만이 살길이다.',
    ];
    if (els.storyLine) {
      els.storyLine.textContent = story[state.roundIndex - 1] || '';
      els.storyLine.classList.add('show');
    }

    announce('ROUND ' + state.roundIndex, 'round', 2300);
    updateHUD();
    updatePips();
  }

  function announce(text, type, ms) {
    els.announce.textContent = text;
    els.announce.className = 'announce show ' + (type || '');
    clearTimeout(announce.timer);
    announce.timer = setTimeout(() => {
      els.announce.classList.remove('show');
    }, ms || 1000);
  }

  function endRound(winnerKey, reason) {
    if (state.phase !== 'fight') return;
    state.phase = 'roundend';
    state.phaseTimer = 2.5;

    if (winnerKey) state.wins[winnerKey]++;

    for (const k of ['rabbit', 'turtle']) {
      const f = state.fighters[k];
      if (f && f.health <= 0) {
        f.done = true;
        f.hitstun = 99;
      }
    }

    state.clinch = null;
    state.cineTimer = 0;
    state.cineKey = null;
    state.finishTimer = 1.1;
    state.finishX = W * 0.5;
    state.finishY = groundY - 80;
    if (winnerKey) {
      const loserKey = winnerKey === 'rabbit' ? 'turtle' : 'rabbit';
      const loser = state.fighters[loserKey];
      if (loser) {
        state.finishX = loser.x;
        state.finishY = loser.y - 60;
      }
    }
    sfx('ko');
    announce(reason, 'ko', 1800);
    state.shake = 0.9;
    updatePips();
    updateHUD();
  }

  function afterRound() {
    const w = state.wins;
    const decided =
      w.rabbit >= ROUNDS_TO_WIN ||
      w.turtle >= ROUNDS_TO_WIN ||
      state.roundIndex >= MAX_ROUNDS;

    if (decided) {
      endMatch();
    } else {
      state.roundIndex++;
      startRound();
    }
  }

  function endMatch() {
    state.mode = 'ending';
    state.phase = 'over';
    els.announce.classList.remove('show');

    const w = state.wins;
    const winner =
      w.rabbit > w.turtle ? 'rabbit' : w.turtle > w.rabbit ? 'turtle' : null;

    showEndScreen(winner);
  }

  function showEndScreen(winner) {
    let data;
    if (winner === 'rabbit') {
      data = {
        tone: 'rabbit',
        tag: '육지의 승리',
        title: '새싹은 살아남았다',
        body:
          '토끼는 간을 지켜 육지의 마지막 새싹을 살렸다. 그러나 바다는 회복하지 못했고, 오염은 그대로 남았다. 이긴 자의 세계만이 잠시 숨을 쉰다.',
      };
    } else if (winner === 'turtle') {
      data = {
        tone: 'turtle',
        tag: '바다의 승리',
        title: '바다는 잠시 숨을 돌렸다',
        body:
          '자라는 간을 가져가 용왕을 회복시켰다. 바다는 잠시 숨을 돌렸지만, 육지의 마지막 새싹은 말랐다. 오염이라는 원인은 여전히 남아 있다.',
      };
    } else {
      data = {
        tone: 'none',
        tag: '무승부',
        title: '아무도 갖지 못한 간',
        body:
          '간은 사라졌다. 바다는 회복하지 못했고, 육지의 새싹도 시들었다. 원인을 외면한 싸움은 아무도 구하지 못했다.',
      };
    }

    els.endTag.textContent = data.tag;
    els.endTag.className = 'end-tag tone-' + data.tone;
    els.endTitle.textContent = data.title;
    els.endText.textContent = data.body;
    els.scoreLine.textContent =
      '토끼 ' + state.wins.rabbit + ' : ' + state.wins.turtle + ' 자라';

    const fates = {
      rabbit: {
        land: { tone: 'good', name: '육지 · 토끼', status: '마지막 새싹 · 지킴', desc: '간을 지켜 육지가 살아남았다.' },
        sea: { tone: 'bad', name: '바다 · 자라', status: '회복 실패 · 오염', desc: '간을 얻지 못해 병든 채로 남았다.' },
      },
      turtle: {
        land: { tone: 'bad', name: '육지 · 토끼', status: '새싹 시듦', desc: '간을 잃어 육지가 메말랐다.' },
        sea: { tone: 'good', name: '바다 · 자라', status: '잠시 회복', desc: '간을 얻어 용왕이 숨을 돌렸다.' },
      },
      none: {
        land: { tone: 'bad', name: '육지 · 토끼', status: '새싹 시듦', desc: '간이 사라져 육지가 시들었다.' },
        sea: { tone: 'bad', name: '바다 · 자라', status: '회복 실패', desc: '간이 사라져 바다도 살아나지 못했다.' },
      },
    };
    const fate = fates[winner || 'none'];
    if (els.aftermath && fate) {
      els.aftermath.innerHTML =
        '<div class="fate ' + fate.land.tone + '">' +
          '<div class="fate-name">' + fate.land.name + '</div>' +
          '<div class="fate-status">' + fate.land.status + '</div>' +
          '<div class="fate-desc">' + fate.land.desc + '</div>' +
        '</div>' +
        '<div class="fate ' + fate.sea.tone + '">' +
          '<div class="fate-name">' + fate.sea.name + '</div>' +
          '<div class="fate-status">' + fate.sea.status + '</div>' +
          '<div class="fate-desc">' + fate.sea.desc + '</div>' +
        '</div>';
    }

    els.endScreen.classList.remove('hidden');
  }

  /* ---------------------------- combat ---------------------------- */

  function applyHit(ownerKey, o, m, hx, hy, isSpecial) {
    const f = state.fighters[ownerKey];

    const oArmor =
      o.attack &&
      o.attack.moveName === 'special' &&
      o.attack.t <= o.attack.move.startup + o.attack.move.active;

    const advantage =
      (ownerKey === 'rabbit' ? 0.5 - state.liver : state.liver - 0.5) * 2;
    const liverMult = 1 + 0.25 * clamp(advantage, -1, 1);

    const blocked = o.blocking && !m.unblockable;
    let dmg = m.damage * liverMult * (blocked ? 0.16 : 1);
    if (oArmor) dmg *= 0.5;
    if (isSpecial && o.health <= o.def.health * 0.3) {
      dmg = Math.max(dmg, o.health);
    }

    o.health = Math.max(0, o.health - dmg);
    o.hitFlash = 0.2;

    const liverShift = clamp(
      (blocked ? 0.5 : 1) * (0.012 + dmg / 12000),
      0.01,
      0.055
    );
    state.liver = clamp(
      state.liver + (ownerKey === 'rabbit' ? -liverShift : liverShift),
      0.05,
      0.95
    );

    state.popups.push({
      x: hx,
      y: hy - 6,
      text: String(Math.round(dmg)),
      life: 0.75,
      maxLife: 0.75,
      color: isSpecial ? '#ffcf7a' : blocked ? '#bcd7ff' : '#ffffff',
    });
    state.rings.push({
      x: hx,
      y: hy,
      r: 12,
      life: 0.26,
      maxLife: 0.26,
      color: isSpecial ? '#ffcf7a' : '#ffffff',
    });

    if (blocked) sfx('block');
    else if (isSpecial) sfx('special');
    else if (m.damage >= 60) sfx('kick');
    else sfx('punch');
    o.meter = Math.min(100, o.meter + (m.meter || 0) * 0.5);
    if (f) f.meter = Math.min(100, f.meter + (m.meter || 0));

    if (blocked && !isSpecial) {
      o.blockstun = 0.18;
      o.vx = (f ? f.facing : 1) * 90;
      if (f) f.vx = -f.facing * 40;
      state.shake = Math.max(state.shake, 0.12);
      spawnParticles(hx, hy, '#bcd7ff', 9);
      return;
    }

    if (!oArmor) {
      o.hitstun = m.hitstun;
      o.vx = (f ? f.facing : 1) * m.knockback;
      o.attack = null;
    }
    if (m.launch) {
      o.vy = isSpecial ? -540 : -430;
      o.grounded = false;
      o.y -= 2;
    }

    state.hitstop = isSpecial ? 0.16 : 0.07;
    state.shake = Math.max(state.shake, isSpecial ? 0.9 : 0.16 + m.damage / 1100);
    if (isSpecial) state.flash = 0.6;
    spawnParticles(hx, hy, m.spark, isSpecial ? 34 : (m.damage > 90 ? 22 : 14));

    if (f) {
      if (state.combo.key === ownerKey && state.combo.timer > 0) state.combo.count++;
      else {
        state.combo.key = ownerKey;
        state.combo.count = 1;
      }
      state.combo.timer = 1.4;
    }
  }

  function resolveHit(f, o, m) {
    if (!o.grounded) return false;
    const dx = o.x - f.x;
    if (dx * f.facing < -8) return false;
    if (Math.abs(dx) > m.reach) return false;

    const isSpecial = !!m.finisher;
    applyHit(f.key, o, m, (f.x + o.x) / 2, o.y - 92, isSpecial);
    return true;
  }

  function updateFighter(f, o, dt) {
    if (f.done) return;

    f.hitstun = Math.max(0, f.hitstun - dt);
    f.blockstun = Math.max(0, f.blockstun - dt);
    f.hitFlash = Math.max(0, f.hitFlash - dt);

    const canAct = f.hitstun <= 0 && f.blockstun <= 0;

    f.blocking = canAct && held[f.key].block && f.grounded && !f.attack;

    if (f.attack) {
      f.attack.t += dt * 1000;
      const m = f.attack.move;
      const activeStart = m.startup;
      const activeEnd = m.startup + m.active;

      if (m.projectile) {
        if (!f.attack.spawned && f.attack.t >= activeStart) {
          f.attack.spawned = true;
          spawnLiver(f, m);
        }
      } else if (!f.attack.hitDone && f.attack.t >= activeStart && f.attack.t <= activeEnd) {
        if (resolveHit(f, o, m)) f.attack.hitDone = true;
      }

      if (m.roll && f.attack.t >= activeStart && f.attack.t <= activeEnd) {
        f.x += f.facing * m.roll * dt;
        clampX(f);
      }

      if (f.attack.t >= m.startup + m.active + m.recovery) {
        f.attack = null;
      }
    }

    let dir = 0;
    f.moving = false;
    if (canAct && !f.attack && !f.blocking) {
      if (held[f.key].left) dir -= 1;
      if (held[f.key].right) dir += 1;
    }
    if (dir !== 0) {
      f.moving = true;
      f.walkPhase += dt * 12;
      f.x += dir * f.def.speed * dt;
    }

    if (Math.abs(f.vx) > 1) {
      f.x += f.vx * dt;
      f.vx *= 1 / (1 + 8 * dt);
    }

    if (!f.grounded) {
      f.vy += f.def.gravity * dt;
      f.y += f.vy * dt;
      if (f.y >= groundY) {
        f.y = groundY;
        f.vy = 0;
        f.grounded = true;
      }
    }

    clampX(f);

    if (!f.attack) {
      f.facing = o.x >= f.x ? 1 : -1;
    }
  }

  function separate(a, b) {
    if (!a.grounded || !b.grounded || a.done || b.done) return;
    const min = 64;
    const d = b.x - a.x;
    if (Math.abs(d) < min) {
      const push = (min - Math.abs(d)) * 0.5 * (d >= 0 ? 1 : -1);
      a.x -= push;
      b.x += push;
      clampX(a);
      clampX(b);
    }
  }

  function timeUp() {
    const r = state.fighters.rabbit;
    const t = state.fighters.turtle;
    let winner = null;
    if (r.health > t.health) winner = 'rabbit';
    else if (t.health > r.health) winner = 'turtle';
    endRound(winner, 'TIME UP');
  }

  function updateFight(dt) {
    if (state.cineTimer > 0) {
      state.cineTimer -= dt;
      return;
    }

    state.roundTime = Math.max(0, state.roundTime - dt);
    state.grappleCooldown = Math.max(0, state.grappleCooldown - dt);

    if (state.hitstop > 0) {
      state.hitstop -= dt;
      return;
    }

    if (state.clinch) {
      updateClinch(dt);
      updateProjectiles(dt);
      checkRoundEnd();
      return;
    }

    const r = state.fighters.rabbit;
    const t = state.fighters.turtle;

    updateFighter(r, t, dt);
    if (state.phase !== 'fight') return;
    updateFighter(t, r, dt);
    if (state.phase !== 'fight') return;

    updateProjectiles(dt);
    if (state.phase !== 'fight') return;

    separate(r, t);
    checkRoundEnd();
  }

  function checkRoundEnd() {
    if (state.phase !== 'fight') return;
    const r = state.fighters.rabbit;
    const t = state.fighters.turtle;
    const rDead = r.health <= 0;
    const tDead = t.health <= 0;
    if (rDead || tDead) {
      if (rDead && tDead) endRound(null, 'DOUBLE K.O.');
      else endRound(rDead ? 'turtle' : 'rabbit', 'K.O.');
      return;
    }
    if (state.roundTime <= 0) timeUp();
  }

  function spawnLiver(f, m) {
    state.projectiles.push({
      x: f.x + f.facing * 44,
      y: f.y - 82,
      vx: f.facing * 620,
      vy: -80,
      life: 1.8,
      hitDone: false,
      owner: f.key,
      move: m,
      spin: 0,
    });
    spawnParticles(f.x + f.facing * 44, f.y - 82, '#ffd9a8', 10);
    state.shake = Math.max(state.shake, 0.2);
  }

  function updateProjectiles(dt) {
    for (let i = state.projectiles.length - 1; i >= 0; i--) {
      const p = state.projectiles[i];
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 220 * dt;
      p.spin += dt * 10;

      const oppKey = p.owner === 'rabbit' ? 'turtle' : 'rabbit';
      const opp = state.fighters[oppKey];
      if (!p.hitDone && opp && !opp.done) {
        const withinX = Math.abs(opp.x - p.x) < 52;
        const withinY = p.y > opp.y - 148 && p.y < opp.y - 4;
        if (withinX && withinY) {
          applyHit(p.owner, opp, p.move, p.x, p.y, true);
          p.hitDone = true;
          state.projectiles.splice(i, 1);
          continue;
        }
      }

      if (p.life <= 0 || p.x < -80 || p.x > W + 80) {
        state.projectiles.splice(i, 1);
      }
    }
  }

  /* ---------------------------- particles ---------------------------- */

  function spawnParticles(x, y, color, n) {
    for (let i = 0; i < n; i++) {
      const a = rand(0, Math.PI * 2);
      const sp = rand(60, 420);
      state.particles.push({
        x, y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 120,
        life: rand(0.25, 0.55),
        maxLife: 0.55,
        r: rand(2, 5),
        color,
      });
    }
  }

  function updateParticles(dt) {
    for (let i = state.particles.length - 1; i >= 0; i--) {
      const p = state.particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 1100 * dt;
      p.life -= dt;
      if (p.life <= 0) state.particles.splice(i, 1);
    }
  }

  function updateEffects(dt) {
    for (let i = state.popups.length - 1; i >= 0; i--) {
      const p = state.popups[i];
      p.life -= dt;
      p.y -= 46 * dt;
      if (p.life <= 0) state.popups.splice(i, 1);
    }
    for (let i = state.rings.length - 1; i >= 0; i--) {
      const r = state.rings[i];
      r.life -= dt;
      r.r += 220 * dt;
      if (r.life <= 0) state.rings.splice(i, 1);
    }
  }

  function drawEffects() {
    for (const r of state.rings) {
      const a = clamp(r.life / r.maxLife, 0, 1);
      ctx.save();
      ctx.globalAlpha = a * 0.9;
      ctx.strokeStyle = r.color;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    for (const p of state.popups) {
      const a = clamp(p.life / p.maxLife, 0, 1);
      ctx.save();
      ctx.globalAlpha = Math.min(1, a * 1.6);
      ctx.fillStyle = p.color;
      ctx.font = '800 20px -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.shadowColor = 'rgba(0, 0, 0, 0.8)';
      ctx.shadowBlur = 8;
      ctx.fillText(p.text, p.x, p.y);
      ctx.restore();
    }
  }

  function drawLetterbox() {
    if (state.finishTimer <= 0) return;
    const k = clamp(1 - state.finishTimer / 1.1, 0, 1);
    const h = Math.sin(k * Math.PI) * 46;
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, W, h);
    ctx.fillRect(0, H - h, W, h);
  }

  /* ---------------------------- HUD ---------------------------- */

  function updateHUD() {
    const r = state.fighters.rabbit;
    const t = state.fighters.turtle;
    if (r) {
      els.hpRabbit.style.width = (r.health / r.def.health) * 100 + '%';
      els.meterRabbit.style.width = r.meter + '%';
      els.meterRabbit.classList.toggle('full', r.meter >= 100);
    }
    if (t) {
      els.hpTurtle.style.width = (t.health / t.def.health) * 100 + '%';
      els.meterTurtle.style.width = t.meter + '%';
      els.meterTurtle.classList.toggle('full', t.meter >= 100);
    }
    if (els.liverLand) {
      const landPct = (1 - state.liver) * 100;
      const seaPct = state.liver * 100;
      els.liverLand.style.width = landPct + '%';
      els.liverSea.style.width = seaPct + '%';
      els.liverMarker.style.left = landPct + '%';
      els.liverLandPct.textContent = '육지 ' + Math.round(landPct) + '%';
      els.liverSeaPct.textContent = '바다 ' + Math.round(seaPct) + '%';
      els.liverLandPct.classList.toggle('lead', state.liver < 0.5);
      els.liverSeaPct.classList.toggle('lead', state.liver > 0.5);
    }

    els.roundTimer.textContent = Math.ceil(state.roundTime);
    els.roundTimer.classList.toggle(
      'danger',
      state.phase === 'fight' && state.roundTime <= 10
    );
    els.roundLabel.textContent = 'ROUND ' + state.roundIndex;
  }

  function updatePips() {
    const build = (n) => {
      let s = '';
      for (let i = 0; i < ROUNDS_TO_WIN; i++) {
        s += '<i class="' + (i < n ? 'on' : '') + '"></i>';
      }
      return s;
    };
    els.pipsRabbit.innerHTML = build(state.wins.rabbit);
    els.pipsTurtle.innerHTML = build(state.wins.turtle);
  }

  /* ---------------------------- render ---------------------------- */

  function resize() {
    const rect = els.canvas.getBoundingClientRect();
    W = rect.width;
    H = rect.height;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    els.canvas.width = Math.max(1, Math.round(W * dpr));
    els.canvas.height = Math.max(1, Math.round(H * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    horizon = H * 0.42;
    groundY = H * 0.8;

    if (state.fighters.rabbit && state.mode === 'start') placeFighters();
  }

  function drawArena(t) {
    let prog = (state.roundIndex - 1) / (MAX_ROUNDS - 1);
    if (state.phase === 'fight') {
      prog += (1 - state.roundTime / ROUND_TIME) * 0.08;
    }
    prog = clamp(prog, 0, 1);

    const sky = ctx.createLinearGradient(0, 0, 0, horizon);
    sky.addColorStop(0, lerpColorStops(SKY_TOP, prog));
    sky.addColorStop(1, lerpColorStops(SKY_BOT, prog));
    ctx.fillStyle = sky;
    ctx.fillRect(-40, -40, W + 80, horizon + 40);

    const moonA = clamp((prog - 0.25) / 0.5, 0, 1);
    if (moonA > 0) {
      ctx.save();
      ctx.globalAlpha = moonA * 0.85;
      const mx = W * 0.76;
      const my = H * 0.14;
      const mr = Math.min(W, H) * 0.045;
      const mg = ctx.createRadialGradient(mx, my, mr * 0.4, mx, my, mr * 3);
      mg.addColorStop(0, 'rgba(220, 235, 255, 0.85)');
      mg.addColorStop(1, 'rgba(220, 235, 255, 0)');
      ctx.fillStyle = mg;
      ctx.beginPath();
      ctx.arc(mx, my, mr * 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#eaf1ff';
      ctx.beginPath();
      ctx.arc(mx, my, mr, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    const sea = ctx.createLinearGradient(0, horizon, 0, groundY);
    sea.addColorStop(0, lerpColorStops(SEA_TOP, prog));
    sea.addColorStop(1, lerpColorStops(SEA_BOT, prog));
    ctx.fillStyle = sea;
    ctx.fillRect(-40, horizon, W + 80, groundY - horizon + 40);

    for (let i = 0; i < 5; i++) {
      const y0 = horizon + (i + 1) * ((groundY - horizon) / 6);
      const amp = 3 + i * 2;
      const sp = t * (0.5 + i * 0.13);
      ctx.beginPath();
      for (let x = -20; x <= W + 20; x += 18) {
        const y = y0 + Math.sin(x * 0.018 + sp) * amp;
        if (x === -20) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = 'rgba(190, 225, 255, ' + Math.max(0, 0.1 - i * 0.012) + ')';
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }

    // distant land (left)
    ctx.fillStyle = 'rgba(24, 36, 30, 0.5)';
    ctx.beginPath();
    ctx.moveTo(-20, horizon + 6);
    ctx.quadraticCurveTo(W * 0.08, horizon - 22, W * 0.17, horizon + 6);
    ctx.lineTo(-20, horizon + 6);
    ctx.closePath();
    ctx.fill();

    // distant palace (right)
    ctx.fillStyle = 'rgba(40, 24, 30, 0.52)';
    const px = W * 0.86;
    const pw = Math.min(W * 0.1, 92);
    ctx.fillRect(px - pw * 0.5, horizon - 30, pw, 34);
    ctx.beginPath();
    ctx.moveTo(px - pw * 0.72, horizon - 30);
    ctx.quadraticCurveTo(px, horizon - 64, px + pw * 0.72, horizon - 30);
    ctx.quadraticCurveTo(px, horizon - 40, px - pw * 0.72, horizon - 30);
    ctx.closePath();
    ctx.fill();

    // ground / shore
    const g = ctx.createLinearGradient(0, groundY, 0, H);
    g.addColorStop(0, '#6f6248');
    g.addColorStop(1, '#2b261c');
    ctx.fillStyle = g;
    ctx.fillRect(0, groundY, W, H - groundY);

    ctx.strokeStyle = 'rgba(255, 235, 200, 0.28)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, groundY);
    ctx.lineTo(W, groundY);
    ctx.stroke();

    ctx.fillStyle = 'rgba(0, 0, 0, 0.12)';
    const gyRange = Math.max(1, H - groundY - 30);
    for (let i = 0; i < 26; i++) {
      const sx = (i * 197 + 60) % W;
      const sy = groundY + 18 + ((i * 89) % gyRange);
      ctx.beginPath();
      ctx.ellipse(sx, sy, 10 + (i % 5) * 4, 4 + (i % 3) * 2, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // 씨름 모래판
    ctx.save();
    const ringCY = groundY + (H - groundY) * 0.46;
    const ringRX = W * 0.36;
    const ringRY = Math.max(18, (H - groundY) * 0.3);
    ctx.beginPath();
    ctx.ellipse(W * 0.5, ringCY, ringRX, ringRY, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(216, 190, 136, 0.22)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(122, 94, 54, 0.5)';
    ctx.lineWidth = 6;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255, 236, 196, 0.22)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = 'rgba(60, 44, 22, 0.32)';
    ctx.font = '600 15px -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('씨름', W * 0.5, ringCY + ringRY * 0.28);
    ctx.restore();

    // 간이 걸린 나무 (이야기)
    drawStoryTree(t, groundY);

    // rain in the third act
    const rainA = clamp((prog - 0.62) / 0.38, 0, 1);
    if (rainA > 0) {
      ctx.save();
      ctx.strokeStyle = 'rgba(190, 215, 240, ' + 0.22 * rainA + ')';
      ctx.lineWidth = 1.2;
      for (let i = 0; i < 46; i++) {
        const rx = (i * 137 + t * 420) % W;
        const ry = (i * 83 + t * 900) % groundY;
        ctx.beginPath();
        ctx.moveTo(rx, ry);
        ctx.lineTo(rx - 6, ry + 18);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  function drawStoryTree(t, gy) {
    const x = W * 0.075;
    const sway = Math.sin(t * 1.1) * 2;

    ctx.save();
    ctx.strokeStyle = 'rgba(46, 34, 22, 0.85)';
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    seg(x, gy - 4, x - 3 + sway, gy - 78);

    ctx.fillStyle = 'rgba(38, 56, 36, 0.78)';
    const blobs = [[-16, -84, 17], [14, -92, 16], [0, -104, 19], [26, -82, 12], [-28, -94, 11]];
    for (const [dx, dy, r] of blobs) {
      ctx.beginPath();
      ctx.arc(x + dx + sway, gy + dy, r, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = 'rgba(255, 255, 255, 0.4)';
    ctx.font = '12px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('간', x + 18 + sway, gy - 58);

    drawHangingLiver(x + 18 + sway, gy - 70, t);
    ctx.restore();
  }

  function drawHangingLiver(x, y, t) {
    const landShare = clamp(1 - state.liver, 0, 1);
    const glow = 0.45 + 0.55 * landShare;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.sin(t * 2.2) * 0.14);
    ctx.scale(0.8 + 0.35 * landShare, 0.8 + 0.35 * landShare);
    ctx.globalAlpha = 0.35 + 0.65 * landShare;
    ctx.fillStyle = '#d97a52';
    ctx.shadowColor = 'rgba(255, 150, 90, ' + glow + ')';
    ctx.shadowBlur = 6 + 14 * landShare;
    ctx.beginPath();
    ctx.ellipse(0, 0, 6, 9, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(90, 40, 24, 0.7)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, -9);
    ctx.lineTo(1, -16);
    ctx.stroke();
    ctx.restore();
  }

  function drawEar(x, y, rot) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.fillStyle = '#f4e9d4';
    fillEllipse(0, -12, 5, 17);
    ctx.fillStyle = '#e7b9b9';
    fillEllipse(0, -12, 2.2, 10);
    ctx.restore();
  }

  function drawRabbitF(f, t) {
    const moving = f.moving && f.grounded;
    const bob = f.grounded && !moving && !f.attack ? Math.sin(t * 3) * 2 : 0;
    const swing = moving ? Math.sin(f.walkPhase) * 7 : 0;
    const air = !f.grounded;

    let strike = false;
    let moveName = '';
    if (f.attack) {
      const m = f.attack.move;
      moveName = f.attack.moveName;
      strike = f.attack.t >= m.startup && f.attack.t <= m.startup + m.active;
    }

    let carrotAngle = null;
    if (f.attack && f.attack.moveName === 'special') {
      const sm = f.attack.move;
      const tt = f.attack.t;
      const aStart = sm.startup;
      const aEnd = sm.startup + sm.active;
      if (tt < aStart) {
        carrotAngle = lerp(0, -1.95, clamp(tt / aStart, 0, 1));
      } else if (tt < aEnd) {
        carrotAngle = lerp(-1.95, 0.95, clamp((tt - aStart) / sm.active, 0, 1));
      } else {
        carrotAngle = lerp(0.95, 0, clamp((tt - aEnd) / sm.recovery, 0, 1));
      }
    }

    // back leg
    ctx.strokeStyle = '#e3d7c0';
    ctx.lineWidth = 11;
    ctx.lineCap = 'round';
    seg(-9, -32, -9 - swing * 0.6, air ? -16 : 0);

    // back arm
    ctx.strokeStyle = '#e8dcc6';
    ctx.lineWidth = 8;
    seg(-6, -72 + bob, -18, -48 + bob + swing * 0.4);

    // body
    ctx.fillStyle = '#f4e9d4';
    fillEllipse(0, -62 + bob, 23, 33);
    ctx.strokeStyle = 'rgba(120, 100, 80, 0.35)';
    ctx.lineWidth = 1.5;
    strokeEllipse(0, -62 + bob, 23, 33);

    // tail
    ctx.fillStyle = '#fff6e8';
    fillCircle(-20, -62 + bob, 7);

    // head
    ctx.fillStyle = '#f4e9d4';
    fillCircle(0, -106 + bob, 20);
    ctx.strokeStyle = 'rgba(120, 100, 80, 0.3)';
    strokeEllipse(0, -106 + bob, 20, 20);

    // ears
    drawEar(-8, -127 + bob, -0.18);
    drawEar(8, -129 + bob, 0.14);

    // sprout (theme)
    ctx.strokeStyle = '#7fbf6a';
    ctx.lineWidth = 2.5;
    seg(2, -124 + bob, 6, -134 + bob);
    ctx.fillStyle = '#8fd07a';
    fillEllipse(9, -134 + bob, 5, 3, -0.5);
    fillEllipse(4, -137 + bob, 4, 2.5, 0.5);

    // face
    ctx.fillStyle = '#3a2f27';
    fillCircle(9, -108 + bob, 2);
    ctx.fillStyle = '#cc8f8f';
    fillCircle(17, -103 + bob, 2);

    // front leg / kick
    ctx.strokeStyle = '#ece0ca';
    ctx.lineWidth = 11;
    if (moveName === 'kick' && strike) {
      seg(8, -34, 64, -30);
      ctx.fillStyle = '#ece0ca';
      fillCircle(67, -30, 6);
    } else {
      seg(8, -34, 8 + swing * 0.6, air ? -16 : 0);
    }

    // front arm / punch / block
    ctx.strokeStyle = '#f0e4cf';
    ctx.lineWidth = 8;
    if (moveName === 'punch' && strike) {
      seg(10, -74 + bob, 62, -70 + bob);
      ctx.fillStyle = '#f4e9d4';
      fillCircle(65, -70 + bob, 6);
    } else if (f.blocking) {
      seg(8, -74 + bob, 24, -94 + bob);
      ctx.fillStyle = '#f4e9d4';
      fillCircle(25, -96 + bob, 5);
    } else if (carrotAngle === null) {
      seg(10, -72 + bob, 22, -48 + bob);
      ctx.fillStyle = '#f4e9d4';
      fillCircle(23, -48 + bob, 5);
    }

    // 거대한 당근 휘두르기
    if (carrotAngle !== null) {
      ctx.save();
      ctx.translate(10, -72 + bob);
      ctx.rotate(carrotAngle);

      if (strike) {
        ctx.strokeStyle = 'rgba(255, 170, 90, 0.4)';
        ctx.lineWidth = 9;
        ctx.beginPath();
        ctx.arc(0, 0, 150, -1.15, 0.85);
        ctx.stroke();
      }

      const cg = ctx.createLinearGradient(0, 0, 180, 0);
      cg.addColorStop(0, '#ef7a24');
      cg.addColorStop(1, '#ffc06a');
      ctx.fillStyle = cg;
      ctx.beginPath();
      ctx.moveTo(0, -16);
      ctx.quadraticCurveTo(100, -27, 182, 0);
      ctx.quadraticCurveTo(100, 27, 0, 16);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(150, 62, 12, 0.55)';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.strokeStyle = 'rgba(160, 70, 16, 0.35)';
      ctx.lineWidth = 1.4;
      for (let i = 1; i <= 5; i++) {
        const rx = i * 30;
        const rh = lerp(14, 4, i / 6);
        seg(rx, -rh, rx + 6, rh);
      }

      ctx.fillStyle = '#5fae4a';
      fillEllipse(-8, -16, 12, 6, -0.5);
      fillEllipse(-15, -1, 14, 6, 0.05);
      fillEllipse(-8, 13, 12, 6, 0.55);
      ctx.strokeStyle = 'rgba(40, 90, 40, 0.55)';
      ctx.lineWidth = 1.5;
      seg(-4, -10, -24, -24);
      seg(-6, 0, -28, 0);
      seg(-4, 10, -24, 24);

      ctx.fillStyle = '#f4e9d4';
      fillCircle(4, -8, 5.5);
      fillCircle(4, 8, 5.5);

      ctx.restore();
    }

    if (moveName === 'punch' && strike) {
      ctx.strokeStyle = 'rgba(255, 230, 180, 0.45)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(20, -70 + bob, 40, -0.8, 0.5);
      ctx.stroke();
    }
  }

  function drawTurtleF(f, t) {
    const moving = f.moving && f.grounded;
    const bob = f.grounded && !moving && !f.attack ? Math.sin(t * 3 + 1) * 2 : 0;
    const swing = moving ? Math.sin(f.walkPhase) * 5 : 0;
    const air = !f.grounded;

    let strike = false;
    let moveName = '';
    if (f.attack) {
      const m = f.attack.move;
      moveName = f.attack.moveName;
      strike = f.attack.t >= m.startup && f.attack.t <= m.startup + m.active;
    }

    const rolling =
      f.attack &&
      f.attack.moveName === 'special' &&
      f.attack.t >= f.attack.move.startup &&
      f.attack.t <= f.attack.move.startup + f.attack.move.active;

    if (rolling) {
      ctx.save();
      ctx.translate(0, -44);
      ctx.rotate(f.attack.t * 0.03);
      const rg = ctx.createRadialGradient(-12, -12, 4, 0, 0, 44);
      rg.addColorStop(0, '#8fd6a2');
      rg.addColorStop(1, '#2f6b4a');
      ctx.fillStyle = rg;
      fillCircle(0, 0, 42);
      ctx.strokeStyle = 'rgba(18, 46, 32, 0.8)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, 42, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(18, 46, 32, 0.5)';
      ctx.lineWidth = 2.5;
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.arc(0, 0, 12 + i * 11, i * 1.2, i * 1.2 + 3.4);
        ctx.stroke();
      }
      ctx.restore();
      return;
    }

    // back leg
    ctx.strokeStyle = '#3f7a52';
    ctx.lineWidth = 14;
    ctx.lineCap = 'round';
    seg(-12, -30, -12 - swing * 0.5, air ? -14 : 0);

    // back arm
    ctx.lineWidth = 10;
    seg(-20, -66 + bob, -30, -44 + bob);

    // shell
    const g = ctx.createLinearGradient(0, -110 + bob, 0, -16 + bob);
    g.addColorStop(0, '#63a878');
    g.addColorStop(1, '#2f6b4a');
    ctx.fillStyle = g;
    fillEllipse(0, -62 + bob, 32, 44);
    ctx.strokeStyle = 'rgba(18, 46, 32, 0.7)';
    ctx.lineWidth = 2.5;
    strokeEllipse(0, -62 + bob, 32, 44);

    ctx.strokeStyle = 'rgba(18, 46, 32, 0.45)';
    ctx.lineWidth = 2;
    strokeEllipse(0, -62 + bob, 20, 28);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      seg(
        Math.cos(a) * 20, -62 + bob + Math.sin(a) * 28,
        Math.cos(a) * 31, -62 + bob + Math.sin(a) * 43
      );
    }

    // tail
    ctx.strokeStyle = '#4f8a63';
    ctx.lineWidth = 8;
    seg(-30, -50 + bob, -42, -44 + bob);

    // head
    ctx.fillStyle = '#6fb07f';
    fillEllipse(22, -106 + bob, 18, 16, -0.12);
    ctx.strokeStyle = 'rgba(18, 46, 32, 0.55)';
    ctx.lineWidth = 2;
    strokeEllipse(22, -106 + bob, 18, 16, -0.12);
    ctx.fillStyle = '#12251a';
    fillCircle(30, -108 + bob, 2.6);

    // front leg / kick
    ctx.strokeStyle = '#4f8a63';
    ctx.lineWidth = 14;
    if (moveName === 'kick' && strike) {
      seg(12, -32, 62, -28);
      ctx.fillStyle = '#4f8a63';
      fillCircle(66, -28, 7);
    } else {
      seg(12, -32, 12 + swing * 0.6, air ? -14 : 0);
    }

    // front arm / punch / block
    ctx.strokeStyle = '#5f9d70';
    ctx.lineWidth = 10;
    if ((moveName === 'punch' || moveName === 'special') && strike) {
      seg(16, -70 + bob, 64, -66 + bob);
      ctx.fillStyle = '#5f9d70';
      fillCircle(67, -66 + bob, 7);
      if (moveName === 'special') {
        ctx.fillStyle = 'rgba(150, 240, 190, 0.3)';
        fillCircle(74, -66 + bob, 20);
        ctx.strokeStyle = 'rgba(150, 240, 190, 0.5)';
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.arc(16, -66 + bob, 58, -0.9, 0.6);
        ctx.stroke();
      }
    } else if (f.blocking) {
      seg(10, -70 + bob, 26, -92 + bob);
      ctx.fillStyle = '#5f9d70';
      fillCircle(27, -94 + bob, 6);
    } else {
      seg(12, -68 + bob, 24, -44 + bob);
      ctx.fillStyle = '#5f9d70';
      fillCircle(25, -44 + bob, 6);
    }

    if (moveName === 'punch' && strike) {
      ctx.strokeStyle = 'rgba(200, 255, 220, 0.45)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(20, -66 + bob, 40, -0.8, 0.5);
      ctx.stroke();
    }
  }

  function drawFighter(f, t) {
    const S = clamp(Math.min(W, H) / 900, 0.6, 1.25);

    // shadow
    ctx.save();
    ctx.globalAlpha = 0.28;
    ctx.fillStyle = '#000';
    ctx.beginPath();
    ctx.ellipse(f.x, groundY + 5, 48 * S, 10 * S, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.translate(f.x, f.y);
    ctx.scale(f.facing * S, S);
    if (f.hitFlash > 0) ctx.filter = 'brightness(1.9) saturate(0.5)';

    if (f.done) {
      ctx.rotate(-1.28);
      ctx.globalAlpha = 0.92;
    } else if (f.hitstun > 0 && !f.attack) {
      ctx.rotate(-0.1);
    }

    if (f.key === 'rabbit') drawRabbitF(f, t);
    else drawTurtleF(f, t);

    ctx.restore();
  }

  function drawParticles() {
    for (const p of state.particles) {
      const a = clamp(p.life / p.maxLife, 0, 1);
      ctx.globalAlpha = a;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r * (0.5 + a * 0.7), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawCombo() {
    if (state.combo.count < 2 || state.combo.timer <= 0) return;
    const f = state.fighters[state.combo.key];
    if (!f) return;
    ctx.save();
    ctx.fillStyle = '#ffe6a8';
    ctx.font = '800 22px -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.shadowColor = 'rgba(0, 0, 0, 0.8)';
    ctx.shadowBlur = 10;
    ctx.fillText(state.combo.count + ' HIT', f.x, f.y - 190);
    ctx.restore();
  }

  function drawProjectiles(t) {
    for (const p of state.projectiles) {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.spin);

      const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, 30);
      glow.addColorStop(0, 'rgba(255, 190, 120, 0.95)');
      glow.addColorStop(1, 'rgba(255, 190, 120, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, 0, 30, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#e08a5a';
      ctx.beginPath();
      ctx.ellipse(0, 0, 10, 14, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(120, 50, 26, 0.75)';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.strokeStyle = '#8a5a3a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, -14);
      ctx.lineTo(2, -22);
      ctx.stroke();

      ctx.restore();
    }
  }

  function drawClinchOverlay() {
    const c = state.clinch;
    if (!c) return;
    const r = state.fighters.rabbit;
    const t = state.fighters.turtle;
    if (!r || !t) return;

    const mid = (r.x + t.x) / 2;

    // grip lines
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 224, 168, 0.45)';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    seg(r.x + r.facing * 18, r.y - 76, t.x, t.y - 72);
    seg(t.x + t.facing * 18, t.y - 76, r.x, r.y - 72);
    ctx.restore();

    // dust at the feet
    ctx.save();
    ctx.fillStyle = 'rgba(222, 198, 150, 0.28)';
    for (let i = 0; i < 5; i++) {
      const px = mid + Math.sin(i * 2 + c.timer * 6) * 22;
      const py = groundY - 3 + (i % 2) * 6;
      ctx.beginPath();
      ctx.ellipse(px, py, 11, 4, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // tug bar
    const y = groundY - 176;
    const bw = Math.min(240, W * 0.3);
    const bh = 12;
    const left = mid - bw / 2;
    const half = bw / 2;

    ctx.save();
    ctx.fillStyle = 'rgba(5, 12, 22, 0.62)';
    ctx.fillRect(left, y, bw, bh);

    if (c.push < 0) {
      const w = half * Math.min(1, -c.push);
      ctx.fillStyle = '#ffd8a8';
      ctx.fillRect(mid - w, y, w, bh);
    } else {
      const w = half * Math.min(1, c.push);
      ctx.fillStyle = '#aeecc9';
      ctx.fillRect(mid, y, w, bh);
    }

    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(mid, y - 4);
    ctx.lineTo(mid, y + bh + 4);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 1;
    ctx.strokeRect(left, y, bw, bh);

    ctx.fillStyle = 'rgba(255,255,255,0.88)';
    ctx.font = '700 12px -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('F 연타', mid - bw * 0.27, y - 8);
    ctx.fillText('J 연타', mid + bw * 0.27, y - 8);
    ctx.fillText('맞잡기', mid, y + bh + 18);
    ctx.restore();
  }

  function drawMoveCall() {
    const mc = state.moveCall;
    if (!mc) return;
    const f = state.fighters[mc.key];
    if (!f) return;
    const a = clamp(mc.timer / 0.95, 0, 1);
    ctx.save();
    ctx.globalAlpha = a;
    ctx.fillStyle = mc.color;
    ctx.font = '800 20px -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.shadowColor = 'rgba(0, 0, 0, 0.85)';
    ctx.shadowBlur = 10;
    ctx.fillText(mc.text, f.x, f.y - 178);
    ctx.restore();
  }

  function render(t) {
    if (!W || !H) return;

    ctx.save();
    if (state.shake > 0) {
      const s = state.shake * 24;
      ctx.translate((Math.random() * 2 - 1) * s, (Math.random() * 2 - 1) * s);
    }

    if (state.cineTimer > 0) {
      const cf = state.fighters[state.cineKey];
      if (cf) {
        const k = clamp(1 - state.cineTimer / 0.5, 0, 1);
        const zoom = 1 + 0.16 * Math.sin(k * Math.PI);
        ctx.translate(cf.x, cf.y - 70);
        ctx.scale(zoom, zoom);
        ctx.translate(-cf.x, -(cf.y - 70));
      }
    }

    if (state.finishTimer > 0) {
      const k = clamp(1 - state.finishTimer / 1.1, 0, 1);
      const zoom = 1 + 0.2 * Math.sin(k * Math.PI);
      ctx.translate(state.finishX, state.finishY);
      ctx.scale(zoom, zoom);
      ctx.translate(-state.finishX, -state.finishY);
    }

    drawArena(t);

    const r = state.fighters.rabbit;
    const tt = state.fighters.turtle;
    const order = [r, tt].filter(Boolean).sort((a, b) => a.x - b.x);
    for (const f of order) drawFighter(f, t);

    drawCombo();
    drawProjectiles(t);
    drawParticles();
    drawEffects();
    drawClinchOverlay();
    drawMoveCall();

    const vg = ctx.createRadialGradient(
      W / 2, H * 0.55, Math.min(W, H) * 0.24,
      W / 2, H * 0.55, Math.max(W, H) * 0.8
    );
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(0,0,0,0.42)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, W, H);

    drawLetterbox();

    if (state.flash > 0.01) {
      ctx.fillStyle = 'rgba(255, 255, 255, ' + 0.5 * state.flash + ')';
      ctx.fillRect(0, 0, W, H);
    }

    ctx.restore();
  }

  /* ---------------------------- loop ---------------------------- */

  function tick(dt) {
    state.shake = Math.max(0, state.shake - dt);
    state.flash = Math.max(0, state.flash - dt * 1.9);
    if (state.finishTimer > 0) state.finishTimer -= dt;
    updateParticles(dt);
    updateEffects(dt);

    if (state.combo.timer > 0) {
      state.combo.timer -= dt;
      if (state.combo.timer <= 0) state.combo.count = 0;
    }

    if (state.moveCall) {
      state.moveCall.timer -= dt;
      if (state.moveCall.timer <= 0) state.moveCall = null;
    }

    if (state.mode !== 'match') return;

    if (state.phase === 'intro') {
      state.phaseTimer -= dt;
      if (state.phaseTimer <= 0) {
        state.phase = 'fight';
        if (els.storyLine) els.storyLine.classList.remove('show');
        announce('FIGHT!', 'fight', 780);
      }
      return;
    }

    if (state.phase === 'fight') {
      updateFight(dt);
      return;
    }

    if (state.phase === 'roundend') {
      state.phaseTimer -= dt;
      if (state.phaseTimer <= 0) afterRound();
    }
  }

  let lastT = 0;

  function frame(now) {
    let dt = lastT ? (now - lastT) / 1000 : 0;
    lastT = now;
    dt = Math.min(dt, 0.05);

    tick(dt);
    if (state.mode === 'match') updateHUD();

    render(now / 1000);
    requestAnimationFrame(frame);
  }

  /* ---------------------------- init ---------------------------- */

  state.fighters.rabbit = makeFighter('rabbit');
  state.fighters.turtle = makeFighter('turtle');

  resize();
  placeFighters();
  window.addEventListener('resize', resize);

  updateHUD();
  updatePips();
  requestAnimationFrame(frame);
})();
