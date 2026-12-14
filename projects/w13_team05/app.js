/* 무인 등대 관제반 — 야간 근무 서바이벌 프로토타입
 * Makey Makey 입력(← → ↑ ↓, SPACE, CLICK)으로 3교대를 버티는 설치형 인터페이스.
 * 외부 의존성 없음. index.html을 그대로 열면 동작한다.
 */
(() => {
  'use strict';

  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  // ---------- DOM ----------
  const canvas = document.getElementById('stage');
  const ctx = canvas.getContext('2d');
  const startEl = document.getElementById('start');
  const logEl = document.getElementById('log');
  const bannerEl = document.getElementById('banner');
  const resultsEl = document.getElementById('results');

  const bars = {
    power: document.getElementById('g-power-bar'),
    lamp: document.getElementById('g-lamp-bar'),
    fog: document.getElementById('g-fog-bar'),
    trust: document.getElementById('g-trust-bar'),
  };
  const vals = {
    power: document.getElementById('g-power'),
    lamp: document.getElementById('g-lamp'),
    fog: document.getElementById('g-fog'),
    trust: document.getElementById('g-trust'),
  };
  const hud = {
    wave: document.getElementById('g-wave'),
    time: document.getElementById('g-time'),
    timeBar: document.getElementById('g-time-bar'),
    score: document.getElementById('g-score'),
    combo: document.getElementById('g-combo'),
  };
  const res = {
    grade: document.getElementById('r-grade'),
    msg: document.getElementById('r-msg'),
    score: document.getElementById('r-score'),
    confirmed: document.getElementById('r-confirmed'),
    lost: document.getElementById('r-lost'),
    combo: document.getElementById('r-combo'),
  };
  const keyEls = {};
  document.querySelectorAll('[data-key]').forEach((el) => {
    keyEls[el.dataset.key] = el;
  });

  // ---------- waves ----------
  const WAVES = [
    { duration: 40, fog: 0.18, fogRise: 0.004, speed: 1.0, spawnMin: 3.2, spawnMax: 5.2, maxShips: 6, name: '1교대 · 안개가 내린다' },
    { duration: 40, fog: 0.30, fogRise: 0.006, speed: 1.2, spawnMin: 2.6, spawnMax: 4.2, maxShips: 7, name: '2교대 · 파도가 높아진다' },
    { duration: 45, fog: 0.42, fogRise: 0.008, speed: 1.4, spawnMin: 2.0, spawnMax: 3.4, maxShips: 8, name: '3교대 · 폭풍이 온다' },
  ];

  const BEAM_HALF = 0.12;    // 빔 반각 (rad)
  const AUTO_SPEED = 0.28;   // 무입력 시 자동 회전
  const MANUAL_SPEED = 1.7;  // 조작 시 회전 속도
  const TRUST_LOSS = 0.2;    // 실종 1척당 신뢰도 감소

  // ---------- state ----------
  const S = {
    started: false,
    phase: 'idle',          // idle | playing | break | over
    anim: 0,
    time: 0,
    beam: -0.55,
    beamSpeed: AUTO_SPEED,
    lamp: 0.72,
    power: 1,
    fog: 0.22,
    trust: 1,
    blackout: false,
    wave: 1,
    waveTime: 0,
    waveDur: 1,
    waveLost: 0,
    breakT: 0,
    score: 0,
    combo: 0,
    maxCombo: 0,
    confirmed: 0,
    lost: 0,
    success: false,
    ships: [],
    pops: [],
    spawnT: 2,
    hornT: 0,
    ackT: 0,
    hornCd: 0,
    lossFlash: 0,
    cfg: WAVES[0],
  };

  const keys = { left: false, right: false, up: false, down: false };

  // ---------- geometry ----------
  let W = 0, H = 0, DPR = 1;
  let horizon = 0, lampX = 0, lampY = 0, baseY = 0;
  let towerBaseW = 0, towerTopW = 0, lanternH = 0;

  const stars = Array.from({ length: 110 }, () => ({
    x: Math.random(),
    y: Math.random() * 0.5,
    r: Math.random() * 1.3 + 0.3,
    p: Math.random() * TAU,
    s: 0.4 + Math.random() * 1.2,
  }));

  const fogBlobs = Array.from({ length: 9 }, () => ({
    x: Math.random(),
    y: 0.42 + Math.random() * 0.55,
    r: 0.12 + Math.random() * 0.22,
    s: 0.004 + Math.random() * 0.01,
    p: Math.random() * TAU,
  }));

  function resize() {
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    W = window.innerWidth;
    H = window.innerHeight;
    canvas.width = Math.round(W * DPR);
    canvas.height = Math.round(H * DPR);
    canvas.style.width = W + 'px';
    canvas.style.height = H + 'px';
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);

    horizon = H * 0.55;
    lampX = W * 0.17;
    lampY = H * 0.20;
    baseY = horizon + H * 0.012;
    towerBaseW = Math.max(30, W * 0.032);
    towerTopW = towerBaseW * 0.6;
    lanternH = Math.max(16, H * 0.03);
  }

  // ---------- audio ----------
  const Audio = (() => {
    let ac = null, master = null, motorOsc = null, motorGain = null;

    function init() {
      if (ac) return;
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      ac = new AC();
      master = ac.createGain();
      master.gain.value = 0.85;
      master.connect(ac.destination);

      // 바다 소음 (브라운 노이즈)
      const len = ac.sampleRate * 3;
      const buf = ac.createBuffer(1, len, ac.sampleRate);
      const data = buf.getChannelData(0);
      let last = 0;
      for (let i = 0; i < len; i++) {
        const white = Math.random() * 2 - 1;
        last = (last + 0.02 * white) / 1.02;
        data[i] = last * 3.2;
      }
      const src = ac.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      const lp = ac.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 480;
      const seaGain = ac.createGain();
      seaGain.gain.value = 0.05;
      src.connect(lp);
      lp.connect(seaGain);
      seaGain.connect(master);
      src.start();

      // 회전 모터 드론
      motorOsc = ac.createOscillator();
      motorOsc.type = 'sine';
      motorOsc.frequency.value = 46;
      motorGain = ac.createGain();
      motorGain.gain.value = 0;
      motorOsc.connect(motorGain);
      motorGain.connect(master);
      motorOsc.start();
    }

    function resume() {
      if (ac && ac.state === 'suspended') ac.resume();
    }

    function foghorn() {
      if (!ac) return;
      const t = ac.currentTime;
      const g = ac.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.2, t + 0.18);
      g.gain.setValueAtTime(0.2, t + 1.05);
      g.gain.linearRampToValueAtTime(0, t + 2.0);

      const filt = ac.createBiquadFilter();
      filt.type = 'lowpass';
      filt.frequency.value = 320;
      filt.Q.value = 1.6;

      const o1 = ac.createOscillator();
      o1.type = 'sawtooth';
      o1.frequency.setValueAtTime(68, t);
      o1.frequency.linearRampToValueAtTime(56, t + 1.9);

      const o2 = ac.createOscillator();
      o2.type = 'sine';
      o2.frequency.value = 34;
      const o2g = ac.createGain();
      o2g.gain.value = 0.7;

      o1.connect(filt);
      o2.connect(o2g);
      o2g.connect(filt);
      filt.connect(g);
      g.connect(master);
      o1.start(t);
      o2.start(t);
      o1.stop(t + 2.1);
      o2.stop(t + 2.1);
    }

    function blip(freq) {
      if (!ac) return;
      const t = ac.currentTime;
      const o = ac.createOscillator();
      o.type = 'sine';
      o.frequency.value = freq || 820;
      const g = ac.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.1, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
      o.connect(g);
      g.connect(master);
      o.start(t);
      o.stop(t + 0.2);
    }

    function chime() {
      if (!ac) return;
      [660, 990].forEach((f, i) => {
        const t = ac.currentTime + i * 0.06;
        const o = ac.createOscillator();
        o.type = 'sine';
        o.frequency.value = f;
        const g = ac.createGain();
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(0.07, t + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
        o.connect(g);
        g.connect(master);
        o.start(t);
        o.stop(t + 0.55);
      });
    }

    function win() {
      if (!ac) return;
      [523, 659, 784, 1047].forEach((f, i) => {
        const t = ac.currentTime + i * 0.12;
        const o = ac.createOscillator();
        o.type = 'triangle';
        o.frequency.value = f;
        const g = ac.createGain();
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(0.09, t + 0.03);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.8);
        o.connect(g);
        g.connect(master);
        o.start(t);
        o.stop(t + 0.85);
      });
    }

    function thud() {
      if (!ac) return;
      const t = ac.currentTime;
      const o = ac.createOscillator();
      o.type = 'sine';
      o.frequency.setValueAtTime(70, t);
      o.frequency.exponentialRampToValueAtTime(28, t + 0.7);
      const g = ac.createGain();
      g.gain.setValueAtTime(0.25, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.9);
      o.connect(g);
      g.connect(master);
      o.start(t);
      o.stop(t + 1.0);
    }

    function setMotor(speed, off) {
      if (!ac || !motorGain) return;
      const t = ac.currentTime;
      const g = off ? 0 : 0.01 + Math.min(0.02, speed * 0.02);
      motorGain.gain.setTargetAtTime(g, t, 0.25);
      motorOsc.frequency.setTargetAtTime(44 + speed * 9, t, 0.25);
    }

    return { init, resume, foghorn, blip, chime, win, thud, setMotor };
  })();

  // ---------- ships ----------
  const SHIP_NAMES = ['MV 한빛', 'NO.07', 'SEA LARK', 'MV 청해', 'NO.12', 'POLARIS', 'MV 새벽', 'K-31', 'NORTH STAR'];

  function spawnShip(spread) {
    const dir = Math.random() < 0.5 ? 1 : -1;
    const y = horizon + (Math.random() * 0.085 - 0.016) * H;
    const scale = 0.85 + Math.random() * 0.6;
    const x = spread ? W * 0.25 + Math.random() * W * 0.7 : (dir > 0 ? -70 : W + 70);
    const used = new Set(S.ships.map((s) => s.name));
    const pool = SHIP_NAMES.filter((n) => !used.has(n));
    const name = pool.length ? pool[(Math.random() * pool.length) | 0] : SHIP_NAMES[(Math.random() * SHIP_NAMES.length) | 0];
    const speed = (10 + Math.random() * 12) * scale * (S.cfg ? S.cfg.speed : 1);

    S.ships.push({
      x,
      y,
      vx: dir * speed,
      scale,
      name,
      confirmed: false,
      lit: 0,
      reply: 0,
      danger: 0,
      dead: false,
      callTimer: 2 + Math.random() * 3,
      callActive: false,
      callT: 0,
      callDur: 1.7,
      callHit: false,
      boost: false,
    });
  }

  function effBeamLen() {
    if (S.blackout) return 0;
    const maxLen = Math.hypot(W, H) * 1.1;
    const out = S.lamp * (1 - S.fog * 0.55);
    return maxLen * clamp(out, 0, 1);
  }

  // ---------- log / popups / banner ----------
  function fmt(sec) {
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
  }

  function logEntry(kind, text, danger) {
    const row = document.createElement('div');
    row.className = 'entry' + (danger ? ' danger' : '');
    const t = document.createElement('span');
    t.className = 't';
    t.textContent = fmt(S.time);
    const k = document.createElement('span');
    k.className = 'k';
    k.textContent = kind;
    const x = document.createElement('span');
    x.className = 'x';
    x.textContent = text;
    row.append(t, k, x);
    logEl.prepend(row);
    while (logEl.children.length > 7) logEl.lastElementChild.remove();
  }

  function pop(x, y, text, color) {
    S.pops.push({ x, y, text, color, life: 1.1, max: 1.1 });
  }

  let bannerTimer = 0;
  function banner(title, sub) {
    bannerEl.innerHTML = '';
    const t = document.createElement('div');
    t.className = 'b-title';
    t.textContent = title;
    const s = document.createElement('div');
    s.className = 'b-sub';
    s.textContent = sub || '';
    bannerEl.append(t, s);
    bannerEl.classList.add('show');
    clearTimeout(bannerTimer);
    bannerTimer = setTimeout(() => bannerEl.classList.remove('show'), 2600);
  }

  // ---------- run / waves ----------
  function resetRun() {
    S.time = 0;
    S.score = 0;
    S.combo = 0;
    S.maxCombo = 0;
    S.confirmed = 0;
    S.lost = 0;
    S.trust = 1;
    S.beam = -0.55;
    S.beamSpeed = AUTO_SPEED;
    S.lamp = 0.72;
    S.power = 1;
    S.blackout = false;
    S.ships.length = 0;
    S.pops.length = 0;
    S.hornT = 0;
    S.ackT = 0;
    S.hornCd = 0;
    S.lossFlash = 0;
    S.success = false;
    S.phase = 'idle';
  }

  function startWave(n) {
    const cfg = WAVES[n - 1];
    S.wave = n;
    S.cfg = cfg;
    S.waveTime = cfg.duration;
    S.waveDur = cfg.duration;
    S.waveLost = 0;
    S.fog = cfg.fog;
    S.spawnT = 1.4;
    S.ships.length = 0;
    S.phase = 'playing';
    banner(`WAVE ${n}`, cfg.name);
    logEntry('교대', `${n}교대 시작`);
  }

  function endWave() {
    if (S.waveLost === 0) {
      S.score += 300;
      logEntry('보너스', '완전 관제 · +300');
      pop(W * 0.5, H * 0.42, '+300', '127,211,200');
    }
    if (S.wave >= WAVES.length) {
      finishRun(true);
      return;
    }
    S.phase = 'break';
    S.breakT = 3.0;
    S.ships.length = 0;
    banner('교대 완료', `${S.wave}교대 종료 · 다음 교대 준비`);
    logEntry('교대', `${S.wave}교대 종료`);
    Audio.chime();
  }

  function gradeFor() {
    if (S.lost === 0) return 'S';
    if (S.lost <= 1) return 'A';
    if (S.lost <= 3) return 'B';
    if (S.lost <= 4) return 'C';
    return 'D';
  }

  function gradeMessage(grade) {
    switch (grade) {
      case 'S': return '완벽한 밤. 단 한 척도 잃지 않았다.';
      case 'A': return '훌륭한 관제. 거의 모든 배가 무사히 통과했다.';
      case 'B': return '무난한 근무. 몇 척이 안개 속으로 사라졌다.';
      case 'C': return '간신히 버텼다. 바다가 야속했다.';
      case 'F': return '관제 실패. 등대가 어둠에 잠겼다.';
      default: return '근무를 마쳤다.';
    }
  }

  function finishRun(success) {
    if (S.phase === 'over') return;
    S.phase = 'over';
    S.success = success;
    if (!success) S.trust = 0;

    const grade = success ? gradeFor() : 'F';
    res.grade.textContent = grade;
    res.grade.classList.toggle('fail', !success);
    res.msg.textContent = gradeMessage(grade);
    res.score.textContent = S.score.toLocaleString('en-US');
    res.confirmed.textContent = String(S.confirmed);
    res.lost.textContent = String(S.lost);
    res.combo.textContent = '×' + Math.max(1, S.maxCombo);
    resultsEl.classList.add('show');

    if (success) Audio.win();
    else Audio.thud();
    logEntry(success ? '종료' : '경보', success ? '근무 종료' : '관제 실패', !success);
  }

  function restart() {
    resultsEl.classList.remove('show');
    bannerEl.classList.remove('show');
    clearTimeout(bannerTimer);
    logEl.innerHTML = '';
    resetRun();
    startWave(1);
    logEntry('시동', '관제반 재연결');
    updateHUD(1);
  }

  // ---------- simulation ----------
  function updateBeamLamp(dt) {
    const dir = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
    const target = dir === 0 ? AUTO_SPEED : dir * MANUAL_SPEED;
    S.beamSpeed += (target - S.beamSpeed) * Math.min(1, dt * 6);
    S.beam += S.beamSpeed * dt;
    if (S.beam > Math.PI) S.beam -= TAU;
    if (S.beam < -Math.PI) S.beam += TAU;

    const dLamp = ((keys.up ? 1 : 0) - (keys.down ? 1 : 0)) * 0.7;
    S.lamp = clamp(S.lamp + dLamp * dt, 0.05, 1);
  }

  function nudge(action) {
    if (S.phase !== 'playing' && S.phase !== 'break') return;
    if (action === 'up') S.lamp = clamp(S.lamp + 0.1, 0.05, 1);
    else if (action === 'down') S.lamp = clamp(S.lamp - 0.1, 0.05, 1);
    else if (action === 'left') {
      S.beam -= 0.07;
      if (S.beam < -Math.PI) S.beam += TAU;
    } else if (action === 'right') {
      S.beam += 0.07;
      if (S.beam > Math.PI) S.beam -= TAU;
    }
  }

  function updatePower(dt) {
    if (S.blackout) {
      S.power = clamp(S.power + 0.16 * dt, 0, 1);
      if (S.power > 0.42) {
        S.blackout = false;
        logEntry('복구', '비상 전원 · 재점등');
      }
    } else {
      const drain = 0.012 + S.lamp * 0.045;
      const charge = (1 - S.lamp) * 0.09;
      S.power = clamp(S.power + (charge - drain) * dt, 0, 1);
      if (S.power <= 0.001) {
        S.blackout = true;
        S.lamp = 0.2;
        S.power = 0;
        S.lossFlash = 0.6;
        logEntry('경보', '전력 고갈 · 암전', true);
        Audio.thud();
      }
    }
  }

  function updateFog(dt) {
    S.fog = clamp(S.fog + (S.cfg ? S.cfg.fogRise : 0.005) * dt, 0, 0.95);
  }

  function confirmShip(s) {
    s.confirmed = true;
    s.callActive = false;
    S.confirmed += 1;
    S.combo += 1;
    S.maxCombo = Math.max(S.maxCombo, S.combo);
    const mult = Math.min(S.combo, 5);
    const gain = 100 * mult;
    S.score += gain;
    pop(s.x, s.y - 26, '+' + gain, '255,210,122');
    if (S.combo > 1) pop(s.x, s.y - 46, '×' + S.combo, '127,211,200');
    logEntry('확인', `${s.name} · +${gain}`);
    Audio.blip(560 + mult * 90);
  }

  function loseShip(s) {
    S.lost += 1;
    S.waveLost += 1;
    S.combo = 0;
    S.trust = clamp(S.trust - TRUST_LOSS, 0, 1);
    S.lossFlash = 0.6;
    pop(s.x, s.y - 26, '실종', '255,90,80');
    logEntry('실종', `${s.name} · 안개 속으로`, true);
    Audio.thud();
    if (S.trust <= 0.0001 && S.phase === 'playing') finishRun(false);
  }

  function updateShips(dt) {
    const len = effBeamLen();
    const litOK = !S.blackout && S.lamp > 0.16;

    for (const s of S.ships) {
      s.x += s.vx * dt;
      if (s.reply > 0) s.reply -= dt;

      const dx = s.x - lampX;
      const dy = s.y - lampY;
      const dist = Math.hypot(dx, dy);
      const ang = Math.atan2(dy, dx);
      const diff = Math.atan2(Math.sin(ang - S.beam), Math.cos(ang - S.beam));
      const lit = litOK && len > 0 && dist < len && Math.abs(diff) < BEAM_HALF;

      if (lit) s.lit = Math.min(1, s.lit + dt * 2.8);
      else s.lit = Math.max(0, s.lit - dt * 1.2);

      const thresh = s.boost ? 0.35 : 0.8;
      if (lit && !s.confirmed && s.lit > thresh) confirmShip(s);

      // 실종 위험도 (화면 밖으로 나가기까지의 거리)
      const edgeX = s.vx > 0 ? W + 110 : -110;
      s.danger = clamp(1 - Math.abs(edgeX - s.x) / (W * 0.45), 0, 1);

      // 리듬 신호: 주기적으로 링이 좁혀오고, 끝 타이밍에 포그혼으로 응답
      if (!s.confirmed) {
        if (s.callActive) {
          s.callT += dt;
          if (s.callT >= s.callDur) {
            s.callActive = false;
            s.callHit = false;
            s.callTimer = 3 + Math.random() * 3;
          }
        } else {
          s.callTimer -= dt;
          if (s.callTimer <= 0 && s.danger < 0.92) {
            s.callActive = true;
            s.callT = 0;
            s.callHit = false;
            s.callDur = 1.7 + Math.random() * 0.4;
          }
        }
      }

      const out = s.x < -110 || s.x > W + 110;
      if (out) {
        if (!s.confirmed) loseShip(s);
        s.dead = true;
      }
    }

    S.ships = S.ships.filter((s) => !s.dead);
  }

  function spawnLoop(dt) {
    S.spawnT -= dt;
    const cfg = S.cfg;
    if (S.spawnT <= 0 && S.ships.length < cfg.maxShips) {
      spawnShip(false);
      S.spawnT = cfg.spawnMin + Math.random() * (cfg.spawnMax - cfg.spawnMin);
    }
  }

  function update(dt) {
    S.time += dt;

    if (S.phase === 'playing' || S.phase === 'break') updateBeamLamp(dt);

    if (S.phase === 'playing') {
      updatePower(dt);
      updateFog(dt);
      updateShips(dt);
      spawnLoop(dt);
      S.waveTime -= dt;
      if (S.waveTime <= 0) {
        S.waveTime = 0;
        endWave();
      }
    } else if (S.phase === 'break') {
      S.breakT -= dt;
      S.fog = clamp(S.fog - 0.02 * dt, 0, 0.95);
      if (S.breakT <= 0) startWave(S.wave + 1);
    }

    for (const p of S.pops) {
      p.life -= dt;
      p.y -= dt * 28;
    }
    S.pops = S.pops.filter((p) => p.life > 0);

    if (S.hornT > 0) S.hornT -= dt;
    if (S.ackT > 0) S.ackT -= dt;
    if (S.hornCd > 0) S.hornCd -= dt;
    if (S.lossFlash > 0) S.lossFlash -= dt;

    Audio.setMotor(Math.abs(S.beamSpeed), S.phase === 'over' || S.blackout);
  }

  function bestCallTarget() {
    let best = null;
    let bestScore = -1;
    for (const s of S.ships) {
      if (s.confirmed || !s.callActive || s.callHit) continue;
      const p = s.callT / s.callDur;
      if (p < 0.72 || p > 1) continue;
      const score = 1 - Math.abs(p - 0.9);
      if (score > bestScore) {
        best = s;
        bestScore = score;
      }
    }
    return best;
  }

  function rhythmHit(s) {
    s.callHit = true;
    s.callActive = false;
    s.callTimer = 2.5 + Math.random() * 2.5;
    s.boost = true;
    s.reply = 1.2;
    S.combo += 1;
    S.maxCombo = Math.max(S.maxCombo, S.combo);
    const mult = Math.min(S.combo, 5);
    const gain = 150 * mult;
    S.score += gain;
    S.ackT = 0.5;
    S.fog = clamp(S.fog - 0.03, 0, 0.95);
    pop(s.x, s.y - 52, '교신 +' + gain, '127,211,200');
    logEntry('교신', `${s.name} · 리듬 성공 +${gain}`);
    Audio.blip(980 + mult * 60);
  }

  function doHorn() {
    if (S.phase !== 'playing') return;

    // 1) 신호 링 타이밍에 맞으면 교신 보너스
    const target = bestCallTarget();
    if (target) {
      rhythmHit(target);
      return;
    }

    // 2) 아니면 일반 포그혼 (안개 걷기)
    if (S.hornCd > 0) return;
    S.hornCd = 0.9;
    let n = 0;
    for (const s of S.ships) {
      if (s.x > -40 && s.x < W + 40) {
        s.reply = 1.5;
        n += 1;
      }
    }
    S.fog = clamp(S.fog - 0.04, 0, 0.95);
    S.hornT = 1.8;
    logEntry('포그혼', n > 0 ? `${n}척 응답` : '응답 없음');
    Audio.foghorn();
  }

  function acknowledge() {
    if (S.phase !== 'playing') return;
    S.ackT = 0.7;
    for (const s of S.ships) s.reply = Math.max(s.reply, 0.8);
    logEntry('신호', '수동 응답 · 신호 송출');
    Audio.chime();
  }

  // ---------- drawing ----------
  function beamCone(a, half, len, alpha, col) {
    ctx.beginPath();
    ctx.moveTo(lampX, lampY);
    ctx.lineTo(lampX + Math.cos(a - half) * len, lampY + Math.sin(a - half) * len);
    ctx.lineTo(lampX + Math.cos(a + half) * len, lampY + Math.sin(a + half) * len);
    ctx.closePath();
    const g = ctx.createRadialGradient(lampX, lampY, 0, lampX, lampY, len);
    g.addColorStop(0, `rgba(${col},${alpha})`);
    g.addColorStop(0.15, `rgba(${col},${alpha * 0.7})`);
    g.addColorStop(1, `rgba(${col},0)`);
    ctx.fillStyle = g;
    ctx.fill();
  }

  function drawShip(s) {
    const lit = s.lit > 0.06 && !S.blackout;
    const dir = s.vx >= 0 ? 1 : -1;

    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.scale(dir * s.scale, s.scale);

    // 선체
    ctx.fillStyle = s.confirmed ? '#37280f' : (lit ? '#1d2b2c' : '#0c181d');
    ctx.beginPath();
    ctx.moveTo(-17, 0);
    ctx.lineTo(17, 0);
    ctx.lineTo(11, 7);
    ctx.lineTo(-12, 7);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = s.boost ? 'rgba(127,211,200,0.55)' : (lit ? 'rgba(255,222,170,0.4)' : 'rgba(120,155,160,0.22)');
    ctx.lineWidth = 0.9;
    ctx.stroke();

    // 선실
    ctx.fillStyle = s.confirmed ? '#22170a' : '#08151a';
    ctx.fillRect(-4, -7, 9, 7);

    // 돛대
    ctx.strokeStyle = '#0a1317';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-2, 0);
    ctx.lineTo(-2, -18);
    ctx.stroke();
    ctx.restore();

    // 마스트 등
    const lx = s.x - dir * 2 * s.scale;
    const ly = s.y - 18 * s.scale;
    const col = s.confirmed ? '255,210,122' : (s.boost ? '150,232,214' : (lit ? '255,242,200' : '255,120,100'));
    const blink = s.confirmed
      ? 1
      : (s.callActive
        ? 0.45 + 0.55 * Math.abs(Math.sin((s.callT / s.callDur) * Math.PI * 3))
        : 0.72 + 0.28 * Math.sin(S.anim * (4 + 9 * s.danger)));
    const replyPulse = s.reply > 0 ? (0.45 + 0.55 * Math.abs(Math.sin(S.anim * 9))) : 1;
    const pulse = blink * replyPulse;
    const rad = (lit ? 11 : 7.5) * s.scale;

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createRadialGradient(lx, ly, 0, lx, ly, rad * 3.6);
    g.addColorStop(0, `rgba(${col},${(lit || s.confirmed ? 0.95 : 0.78) * pulse})`);
    g.addColorStop(0.35, `rgba(${col},${0.28 * pulse})`);
    g.addColorStop(1, `rgba(${col},0)`);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(lx, ly, rad * 3.6, 0, TAU);
    ctx.fill();
    ctx.restore();

    // 리듬 신호 링 (좁혀올 때 포그혼으로 응답)
    if (!s.confirmed && s.callActive) {
      const p = clamp(s.callT / s.callDur, 0, 1);
      const inWindow = p >= 0.72;
      const targetR = 13 * s.scale;
      const r = (46 - 33 * p) * s.scale;
      ctx.save();
      ctx.strokeStyle = `rgba(127,211,200,${inWindow ? 0.85 : 0.3})`;
      ctx.lineWidth = inWindow ? 1.8 : 1;
      ctx.beginPath();
      ctx.arc(s.x, s.y - 8 * s.scale, targetR, 0, TAU);
      ctx.stroke();
      ctx.strokeStyle = `rgba(255,226,168,${0.45 + 0.45 * p})`;
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.arc(s.x, s.y - 8 * s.scale, r, 0, TAU);
      ctx.stroke();
      ctx.restore();
    }

    // 실종 임박 경고 링
    if (!s.confirmed && s.danger > 0.35) {
      const p = 0.5 + 0.5 * Math.sin(S.anim * (6 + 8 * s.danger));
      ctx.save();
      ctx.strokeStyle = `rgba(255,96,80,${0.15 + 0.4 * s.danger * p})`;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(s.x, s.y - 4 * s.scale, (16 + 6 * s.danger) * s.scale, 0, TAU);
      ctx.stroke();
      ctx.restore();
    }

    // 확인 표식
    if (s.confirmed) {
      ctx.save();
      ctx.strokeStyle = 'rgba(255,210,122,0.38)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(s.x, s.y - 6 * s.scale, 20 * s.scale, 0, TAU);
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawTower() {
    const bx = lampX;
    const shaftTopY = lampY + lanternH * 0.9;
    const shaftTopHalf = towerTopW * 0.5;
    const shaftBaseHalf = towerBaseW * 0.5;
    const shaftH = baseY - 6 - shaftTopY;

    // 바위
    ctx.fillStyle = '#03080b';
    ctx.beginPath();
    ctx.moveTo(bx - towerBaseW * 1.7, baseY + 8);
    ctx.lineTo(bx - towerBaseW * 1.0, baseY - 16);
    ctx.lineTo(bx - towerBaseW * 0.2, baseY - 24);
    ctx.lineTo(bx + towerBaseW * 0.9, baseY - 14);
    ctx.lineTo(bx + towerBaseW * 1.8, baseY + 8);
    ctx.closePath();
    ctx.fill();

    // 탑신
    ctx.beginPath();
    ctx.moveTo(bx - shaftBaseHalf, baseY - 6);
    ctx.lineTo(bx + shaftBaseHalf, baseY - 6);
    ctx.lineTo(bx + shaftTopHalf, shaftTopY);
    ctx.lineTo(bx - shaftTopHalf, shaftTopY);
    ctx.closePath();
    ctx.fillStyle = '#050c10';
    ctx.fill();

    // 띠
    ctx.save();
    ctx.clip();
    ctx.fillStyle = 'rgba(180,200,200,0.05)';
    ctx.fillRect(bx - towerBaseW, shaftTopY + shaftH * 0.42, towerBaseW * 2, shaftH * 0.12);
    ctx.fillRect(bx - towerBaseW, shaftTopY + shaftH * 0.18, towerBaseW * 2, shaftH * 0.08);
    ctx.restore();

    // 창
    if (!S.blackout) {
      ctx.fillStyle = `rgba(255,210,140,${(0.35 + 0.65 * S.lamp) * 0.8})`;
      ctx.fillRect(bx - 2, shaftTopY + shaftH * 0.35, 4, 7);
      ctx.fillRect(bx - 2, shaftTopY + shaftH * 0.59, 4, 7);
    }

    // 등명실
    const lw = towerTopW * 1.05;
    const lh = lanternH * 1.7;
    ctx.fillStyle = '#050c10';
    ctx.fillRect(bx - lw / 2 - 2, lampY - lh / 2, lw + 4, lh);

    const glassA = S.blackout ? 0 : 0.15 + S.lamp * 0.5;
    ctx.fillStyle = `rgba(255,210,150,${glassA})`;
    ctx.fillRect(bx - lw / 2 + 2, lampY - lh / 2 + 2, lw - 4, lh - 4);

    // 난간
    ctx.strokeStyle = '#0a171c';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(bx - lw * 0.75, lampY + lh / 2 + 4);
    ctx.lineTo(bx + lw * 0.75, lampY + lh / 2 + 4);
    ctx.stroke();

    // 지붕
    ctx.fillStyle = '#050c10';
    ctx.beginPath();
    ctx.moveTo(bx - lw * 0.6, lampY - lh / 2 - 2);
    ctx.lineTo(bx, lampY - lh / 2 - lanternH);
    ctx.lineTo(bx + lw * 0.6, lampY - lh / 2 - 2);
    ctx.closePath();
    ctx.fill();
  }

  function drawLamp() {
    const out = S.blackout ? 0 : S.lamp;
    const flick = 0.92 + 0.08 * Math.sin(S.anim * 18) * Math.sin(S.anim * 4.1);
    const intensity = out * flick;

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const r = 40 + intensity * 120;
    const g = ctx.createRadialGradient(lampX, lampY, 0, lampX, lampY, r);
    g.addColorStop(0, `rgba(255,240,200,${0.85 * intensity + 0.04})`);
    g.addColorStop(0.25, `rgba(255,205,130,${0.45 * intensity})`);
    g.addColorStop(1, 'rgba(255,170,90,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(lampX, lampY, r, 0, TAU);
    ctx.fill();

    ctx.fillStyle = `rgba(255,248,225,${0.35 + 0.6 * intensity})`;
    ctx.beginPath();
    ctx.arc(lampX, lampY, 3 + 4 * intensity, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  function drawFog() {
    const f = clamp(S.fog, 0, 1);
    if (f < 0.02) return;

    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    for (const b of fogBlobs) {
      const cx = (((b.x + S.anim * b.s) % 1.2) - 0.1) * W;
      const cy = b.y * H;
      const r = b.r * Math.max(W, H);
      const a = f * 0.16 * (0.6 + 0.4 * Math.sin(S.anim * 0.3 + b.p));
      if (a <= 0.001) continue;
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
      g.addColorStop(0, `rgba(150,180,190,${a})`);
      g.addColorStop(1, 'rgba(150,180,190,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, TAU);
      ctx.fill();
    }
    ctx.restore();

    // 지평선 안개 띠
    const band = ctx.createLinearGradient(0, horizon - 60, 0, horizon + 90);
    band.addColorStop(0, 'rgba(150,180,190,0)');
    band.addColorStop(0.45, `rgba(150,180,190,${f * 0.1})`);
    band.addColorStop(1, 'rgba(150,180,190,0)');
    ctx.fillStyle = band;
    ctx.fillRect(0, horizon - 60, W, 150);
  }

  function draw() {
    // 하늘
    const sky = ctx.createLinearGradient(0, 0, 0, horizon);
    sky.addColorStop(0, '#04070d');
    sky.addColorStop(0.55, '#081420');
    sky.addColorStop(1, '#0d2430');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, horizon);

    // 별
    for (const st of stars) {
      const a = (0.35 + 0.35 * Math.sin(S.anim * st.s + st.p)) * (1 - st.y);
      if (a <= 0) continue;
      ctx.fillStyle = `rgba(190,220,225,${a})`;
      ctx.beginPath();
      ctx.arc(st.x * W, st.y * H, st.r, 0, TAU);
      ctx.fill();
    }

    // 바다
    const sea = ctx.createLinearGradient(0, horizon, 0, H);
    sea.addColorStop(0, '#0b222b');
    sea.addColorStop(0.35, '#071a22');
    sea.addColorStop(1, '#030a0f');
    ctx.fillStyle = sea;
    ctx.fillRect(0, horizon, W, H - horizon);

    // 수면 결
    ctx.save();
    ctx.globalAlpha = 0.045;
    ctx.strokeStyle = '#8fd0c9';
    ctx.lineWidth = 1;
    for (let i = 1; i < 26; i++) {
      const y = horizon + i * i * 0.55 + 6;
      if (y > H) break;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
      ctx.stroke();
    }
    ctx.restore();

    // 지평선 빛
    const hg = ctx.createLinearGradient(0, horizon - 40, 0, horizon + 30);
    hg.addColorStop(0, 'rgba(120,180,185,0)');
    hg.addColorStop(0.5, 'rgba(120,190,190,0.12)');
    hg.addColorStop(1, 'rgba(120,180,185,0)');
    ctx.fillStyle = hg;
    ctx.fillRect(0, horizon - 40, W, 70);

    for (const s of S.ships) drawShip(s);

    // 빔
    const len = effBeamLen();
    const out = S.blackout ? 0 : S.lamp;
    if (len > 4 && out > 0.02) {
      const flick = 0.95 + 0.04 * Math.sin(S.anim * 12.7) + 0.02 * Math.sin(S.anim * 31.3);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      beamCone(S.beam, BEAM_HALF * 1.9, len, 0.11 * out * flick, '255,205,130');
      beamCone(S.beam, BEAM_HALF * 0.9, len, 0.18 * out * flick, '255,226,168');
      ctx.restore();
    }

    drawTower();
    drawLamp();
    drawFog();

    // 조작 피드백
    if (S.hornT > 0) {
      ctx.fillStyle = `rgba(255,205,140,${(S.hornT / 1.8) * 0.09})`;
      ctx.fillRect(0, 0, W, H);
    }
    if (S.ackT > 0) {
      ctx.fillStyle = `rgba(127,211,200,${(S.ackT / 0.7) * 0.08})`;
      ctx.fillRect(0, 0, W, H);
    }

    // 점수 팝업
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '600 13px ui-monospace, Menlo, monospace';
    for (const p of S.pops) {
      const a = clamp(p.life / p.max, 0, 1);
      ctx.fillStyle = `rgba(${p.color},${a})`;
      ctx.fillText(p.text, p.x, p.y);
    }
    ctx.restore();

    // 실종/암전 붉은 플래시
    if (S.lossFlash > 0) {
      ctx.fillStyle = `rgba(255,60,50,${(S.lossFlash / 0.6) * 0.22})`;
      ctx.fillRect(0, 0, W, H);
    }

    if (S.blackout) {
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.fillRect(0, 0, W, H);
    }
  }

  // ---------- HUD ----------
  let hudT = 0;
  function updateHUD(dt) {
    hudT += dt;
    if (hudT < 0.06) return;
    hudT = 0;

    bars.power.style.width = (S.power * 100).toFixed(1) + '%';
    bars.lamp.style.width = (S.lamp * 100).toFixed(1) + '%';
    bars.fog.style.width = (S.fog * 100).toFixed(1) + '%';
    bars.trust.style.width = (S.trust * 100).toFixed(1) + '%';
    bars.trust.style.background = S.trust < 0.4
      ? 'linear-gradient(90deg, rgba(255,107,90,0.35), #ff6b5a)'
      : 'linear-gradient(90deg, rgba(127,211,200,0.35), #7fd3c8)';

    vals.power.textContent = Math.round(S.power * 100);
    vals.lamp.textContent = Math.round(S.lamp * 100);
    vals.fog.textContent = Math.round(S.fog * 100);
    vals.trust.textContent = Math.round(S.trust * 100);

    hud.wave.textContent = S.wave + '/3';
    hud.time.textContent = fmt(Math.ceil(S.waveTime));
    hud.timeBar.style.width = (clamp(S.waveTime / S.waveDur, 0, 1) * 100).toFixed(1) + '%';
    hud.score.textContent = S.score.toLocaleString('en-US');
    hud.combo.textContent = '×' + Math.max(1, S.combo);
    hud.combo.classList.toggle('hot', S.combo >= 2);
  }

  // ---------- loop ----------
  let last = 0;
  function frame(ts) {
    if (!last) last = ts;
    let dt = (ts - last) / 1000;
    last = ts;
    if (!(dt > 0)) dt = 0;
    if (dt > 0.05) dt = 0.05;

    S.anim += dt;
    if (S.started) update(dt);
    draw();
    updateHUD(dt);
    requestAnimationFrame(frame);
  }

  // ---------- input ----------
  function start() {
    if (S.started) return;
    S.started = true;
    Audio.init();
    Audio.resume();
    startEl.classList.add('hidden');
    setTimeout(() => { startEl.style.display = 'none'; }, 900);
    resetRun();
    startWave(1);
    logEntry('시동', '관제반 연결 · 1교대');
    updateHUD(1);
  }

  const holdMap = {
    ArrowLeft: 'left', KeyA: 'left',
    ArrowRight: 'right', KeyD: 'right',
    ArrowUp: 'up', KeyW: 'up',
    ArrowDown: 'down', KeyS: 'down',
  };

  function setKeyVisual(k, on) {
    const el = keyEls[k];
    if (el) el.classList.toggle('active', on);
  }

  window.addEventListener('keydown', (e) => {
    if (S.phase === 'over') {
      if (e.code === 'Space' || e.code === 'Enter' || e.code === 'KeyF') {
        e.preventDefault();
        restart();
      }
      return;
    }
    if (!S.started) start();

    const hold = holdMap[e.code];
    if (hold) {
      if (!e.repeat) nudge(hold);
      keys[hold] = true;
      setKeyVisual(hold, true);
      e.preventDefault();
      return;
    }
    if (e.code === 'Space') {
      e.preventDefault();
      if (!e.repeat) doHorn();
      setKeyVisual('horn', true);
      return;
    }
    if (e.code === 'KeyF' || e.code === 'Enter') {
      e.preventDefault();
      if (!e.repeat) acknowledge();
      setKeyVisual('ack', true);
    }
  });

  window.addEventListener('keyup', (e) => {
    const hold = holdMap[e.code];
    if (hold) {
      keys[hold] = false;
      setKeyVisual(hold, false);
      return;
    }
    if (e.code === 'Space') setKeyVisual('horn', false);
    if (e.code === 'KeyF' || e.code === 'Enter') setKeyVisual('ack', false);
  });

  document.querySelectorAll('[data-key]').forEach((el) => {
    const k = el.dataset.key;
    const action = el.dataset.action;

    el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      try { el.setPointerCapture(e.pointerId); } catch (_) { /* noop */ }
      if (!S.started) start();
      if (S.phase === 'over') return;
      if (action === 'hold') {
        nudge(k);
        keys[k] = true;
        setKeyVisual(k, true);
      } else if (action === 'horn') {
        setKeyVisual('horn', true);
        doHorn();
      } else if (action === 'ack') {
        setKeyVisual('ack', true);
        acknowledge();
      }
    });

    const release = () => {
      if (action === 'hold') keys[k] = false;
      setKeyVisual(k, false);
    };
    el.addEventListener('pointerup', release);
    el.addEventListener('pointercancel', release);
    el.addEventListener('lostpointercapture', release);
  });

  startEl.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    start();
  });

  canvas.addEventListener('pointerdown', () => {
    if (!S.started) start();
    else if (S.phase === 'playing') acknowledge();
  });

  document.getElementById('restart').addEventListener('click', (e) => {
    e.stopPropagation();
    restart();
  });

  // ---------- boot ----------
  window.addEventListener('resize', resize);
  resize();
  requestAnimationFrame(frame);

  // 개발용 훅 (?debug 로 열면 콘솔/자동화에서 상태를 만질 수 있음)
  if (location.search.indexOf('debug') !== -1) {
    window.__lighthouse = { S, WAVES, start, restart, finishRun, startWave, spawnShip, rhythmHit, bestCallTarget };
  }
})();
