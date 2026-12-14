(() => {
  'use strict';

  /* ============================================================
     기본 설정
     ============================================================ */
  const W = 960;
  const H = 640;

  const FLOOR = { left: 16, right: 944, top: 96, bottom: 512 };
  const HUD_TOP = 512;

  const P1_START = { x: 100, y: 180 };
  const P2_POS = { x: 480, y: 438 };

  const PLAYER_RADIUS = 14;
  const PLAYER_SPEED = 190;

  const HANDOVER_RADIUS = 90;
  const SEARCH_RADIUS = 56;
  const PICKUP_RADIUS = 48;

  const INITIAL_TIME = 90;
  const CATCH_PENALTY = 8;
  const WRONG_PENALTY = 5;
  const PROBLEM_COUNT = 3;
  const WARN_DUR = 0.5;

  const FONT =
    'system-ui, -apple-system, "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';

  /* ============================================================
     교실 오브젝트
     ============================================================ */
  const STUDENT_DESKS = [
    { x: 170, y: 220, w: 130, h: 54, variant: 0 },
    { x: 660, y: 220, w: 130, h: 54, variant: 1 },
    { x: 170, y: 400, w: 130, h: 54, variant: 2 },
    { x: 660, y: 400, w: 130, h: 54, variant: 3 },
  ];
  const P2_DESK = { x: 400, y: 360, w: 160, h: 58 };
  const TEACHER_DESK = { x: 370, y: 148, w: 220, h: 44 };
  const CABINET = { x: 34, y: 250, w: 46, h: 120 };
  const SHELF = { x: 880, y: 250, w: 46, h: 120 };
  const BAG = { x: 92, y: 470, w: 56, h: 42 };
  const BOX = { x: 818, y: 470, w: 56, h: 42 };

  const OBSTACLES = [
    ...STUDENT_DESKS,
    P2_DESK,
    TEACHER_DESK,
    CABINET,
    SHELF,
    BAG,
    BOX,
  ];

  const SPOT_DEFS = [
    {
      id: 'cabinet',
      label: '사물함',
      kind: 'cabinet',
      x: 57,
      y: 310,
      ix: 112,
      iy: 310,
      bx: 57,
      by: 214,
    },
    {
      id: 'shelf',
      label: '책장',
      kind: 'shelf',
      x: 903,
      y: 310,
      ix: 848,
      iy: 310,
      bx: 903,
      by: 214,
    },
    {
      id: 'teacherDesk',
      label: '교탁',
      kind: 'teacherDesk',
      x: 480,
      y: 170,
      ix: 480,
      iy: 224,
      bx: 622,
      by: 170,
    },
    {
      id: 'bag',
      label: '가방',
      kind: 'bag',
      x: 120,
      y: 491,
      ix: 120,
      iy: 448,
      bx: 120,
      by: 430,
    },
    {
      id: 'box',
      label: '상자',
      kind: 'box',
      x: 846,
      y: 491,
      ix: 846,
      iy: 448,
      bx: 846,
      by: 430,
    },
    {
      id: 'drawer',
      label: '책상 서랍',
      kind: 'drawer',
      x: 235,
      y: 247,
      ix: 235,
      iy: 296,
      bx: 235,
      by: 184,
    },
  ];

  /* ============================================================
     DOM / 캔버스
     ============================================================ */
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  const DPR = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = W * DPR;
  canvas.height = H * DPR;
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);

  const ui = {
    menu: document.getElementById('menu'),
    result: document.getElementById('result'),
    start: document.getElementById('startBtn'),
    again: document.getElementById('againBtn'),
    resultEyebrow: document.getElementById('resultEyebrow'),
    resultTitle: document.getElementById('resultTitle'),
    resultBody: document.getElementById('resultBody'),
    resultFoot: document.getElementById('resultFoot'),
    mute: document.getElementById('muteBtn'),
  };

  /* ============================================================
     상태
     ============================================================ */
  const state = {
    mode: 'menu', // menu | playing | over
    elapsed: 0,
    roundId: 0,
    soundOn: true,

    timeLeft: INITIAL_TIME,
    catches: 0,
    glassesUsed: false,
    result: null, // { type: 'win' | 'caught' | 'timeout' }

    proctor: { phase: 'safe', timer: 2.8, face: 0 },
    p1: null,
    glasses: { state: 'hidden', x: 0, y: 0, spotId: null },
    spots: [],

    problems: [],
    problemIndex: 0,
    input: '',

    effects: [],
    shake: 0,
    caughtFlash: 0,
    wrongFlash: 0,
  };

  const keys = new Set();

  const rand = (a, b) => a + Math.random() * (b - a);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

  /* ============================================================
     오디오 (WebAudio)
     ============================================================ */
  let audioCtx = null;

  function ensureAudio() {
    if (!audioCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      try {
        audioCtx = new AC();
      } catch (err) {
        audioCtx = null;
        return;
      }
    }
    if (audioCtx.state === 'suspended') audioCtx.resume();
  }

  function tone(freq, dur, type = 'sine', vol = 0.05, delay = 0) {
    if (!state.soundOn) return;
    ensureAudio();
    if (!audioCtx) return;
    try {
      const t = audioCtx.currentTime + delay;
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(vol, t + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(gain).connect(audioCtx.destination);
      osc.start(t);
      osc.stop(t + dur + 0.03);
    } catch (err) {
      /* audio is optional */
    }
  }

  const playWarningCue = () => {
    tone(680, 0.06, 'square', 0.045);
    tone(900, 0.06, 'square', 0.045, 0.085);
  };
  const playWatchCue = () => tone(170, 0.16, 'sawtooth', 0.055);
  const playCatchCue = () => {
    tone(150, 0.12, 'square', 0.09);
    tone(92, 0.22, 'sawtooth', 0.08, 0.1);
  };
  const playPickupCue = () => {
    tone(660, 0.09, 'sine', 0.06);
    tone(990, 0.14, 'sine', 0.06, 0.09);
  };
  const playHandoverCue = () => {
    [523, 659, 784, 1046].forEach((f, i) =>
      tone(f, 0.13, 'sine', 0.055, i * 0.07)
    );
  };
  const playCorrectCue = () => {
    tone(880, 0.08, 'sine', 0.06);
    tone(1320, 0.12, 'sine', 0.05, 0.07);
  };
  const playWrongCue = () => {
    tone(180, 0.16, 'sawtooth', 0.07);
    tone(130, 0.2, 'sawtooth', 0.06, 0.12);
  };
  const playWinCue = () => {
    [523, 659, 784, 1046].forEach((f, i) =>
      tone(f, 0.18, 'sine', 0.06, i * 0.1)
    );
  };
  const playLoseCue = () => {
    [392, 330, 262, 196].forEach((f, i) =>
      tone(f, 0.2, 'triangle', 0.06, i * 0.12)
    );
  };

  function updateMuteButton() {
    ui.mute.textContent = state.soundOn ? '🔊' : '🔇';
    ui.mute.setAttribute('aria-label', state.soundOn ? '소리 끄기' : '소리 켜기');
  }

  /* ============================================================
     문제 생성
     ============================================================ */
  function makeProblem() {
    const a = 37 + Math.floor(Math.random() * 61); // 37 ~ 97
    const b = 23 + Math.floor(Math.random() * 67); // 23 ~ 89
    const base = a * b;

    if (Math.random() < 0.55) {
      const c = 137 + Math.floor(Math.random() * 700);
      return {
        text: `${a} × ${b} + ${c}`,
        answer: base + c,
      };
    }

    const maxSub = Math.min(650, base - 50);
    const c = 43 + Math.floor(Math.random() * Math.max(1, maxSub - 43));
    return {
      text: `${a} × ${b} − ${c}`,
      answer: base - c,
    };
  }

  /* ============================================================
     라운드 준비 / 시작 / 종료
     ============================================================ */
  function makeP1() {
    return {
      x: P1_START.x,
      y: P1_START.y,
      startX: P1_START.x,
      startY: P1_START.y,
      moving: false,
      caughtThisWatch: false,
    };
  }

  function prepareRound() {
    state.timeLeft = INITIAL_TIME;
    state.catches = 0;
    state.glassesUsed = false;
    state.result = null;
    state.problemIndex = 0;
    state.input = '';
    state.effects.length = 0;
    state.shake = 0;
    state.caughtFlash = 0;
    state.wrongFlash = 0;
    state.proctor = { phase: 'safe', timer: 2.8, face: 0 };
    state.p1 = makeP1();

    state.problems = [];
    for (let i = 0; i < PROBLEM_COUNT; i += 1) {
      state.problems.push(makeProblem());
    }

    state.spots = SPOT_DEFS.map((def) => ({
      ...def,
      searched: false,
      hasGlasses: false,
    }));
    const target = state.spots[Math.floor(Math.random() * state.spots.length)];
    target.hasGlasses = true;

    state.glasses = {
      state: 'hidden',
      x: target.x,
      y: target.y,
      spotId: target.id,
    };
  }

  function startRound() {
    ensureAudio();
    state.roundId += 1;
    prepareRound();
    state.mode = 'playing';
    keys.clear();
    ui.menu.classList.add('hidden');
    ui.result.classList.add('hidden');
    ui.result.classList.remove('win', 'lose');
  }

  function formatTime(sec) {
    const t = Math.max(0, Math.ceil(sec));
    const mm = String(Math.floor(t / 60)).padStart(2, '0');
    const ss = String(t % 60).padStart(2, '0');
    return `${mm}:${ss}`;
  }

  function finish(type) {
    if (state.mode !== 'playing') return;
    state.mode = 'over';
    state.result = { type };

    if (type === 'win') {
      state.shake = 6;
      addEffect(P2_POS.x, P2_POS.y - 54, '만점!', '#ffd166', 1.6);
      playWinCue();
    } else if (type === 'caught') {
      state.shake = 15;
      state.caughtFlash = 0.55;
      addEffect(P2_POS.x, P2_POS.y - 54, '적발!', '#ff5a5a', 1.7);
      playCatchCue();
      playLoseCue();
    } else {
      state.shake = 8;
      playLoseCue();
    }

    const round = state.roundId;
    window.setTimeout(() => {
      if (state.mode === 'over' && state.roundId === round) {
        showResult();
      }
    }, type === 'caught' ? 950 : 700);
  }

  function showResult() {
    if (!state.result) return;
    const { type } = state.result;
    const solved = state.problemIndex;
    const time = formatTime(state.timeLeft);

    ui.result.classList.remove('hidden', 'win', 'lose');
    ui.result.classList.add(type === 'win' ? 'win' : 'lose');

    if (type === 'win') {
      ui.resultEyebrow.textContent = '시험 통과';
      ui.resultTitle.textContent = '만점 달성!';
      const glassesText = state.glassesUsed
        ? 'AI 안경의 힘으로 3문제를 모두 해결했습니다.'
        : 'AI 안경 없이 3문제를 모두 해결했습니다!';
      ui.resultBody.textContent =
        `${glassesText} 남은 시간 ${time} · 적발 ${state.catches}회`;
    } else if (type === 'caught') {
      ui.resultEyebrow.textContent = '게임 오버';
      ui.resultTitle.textContent = '부정행위 적발!';
      ui.resultBody.textContent =
        `선생님이 AI 안경을 건네는 순간을 봤습니다. ` +
        `${solved}문제 해결 · 적발 ${state.catches}회`;
    } else {
      ui.resultEyebrow.textContent = '게임 오버';
      ui.resultTitle.textContent = '시험 종료';
      ui.resultBody.textContent =
        `시간 초과! ${solved}문제를 해결했습니다. 적발 ${state.catches}회`;
    }

    ui.resultFoot.textContent = 'R 또는 아래 버튼으로 다시 시작';
    ui.result.classList.remove('hidden');
  }

  /* ============================================================
     상호작용
     ============================================================ */
  function nearP2() {
    return dist(state.p1, P2_POS) < HANDOVER_RADIUS;
  }

  function getInteraction() {
    if (state.mode !== 'playing') return null;
    const g = state.glasses;

    if (g.state === 'worn') return null;

    if (g.state === 'carried') {
      return nearP2() ? { type: 'handover' } : null;
    }

    if (g.state === 'dropped') {
      return dist(state.p1, g) < PICKUP_RADIUS ? { type: 'pickup' } : null;
    }

    let best = null;
    for (const spot of state.spots) {
      if (spot.searched) continue;
      const d = Math.hypot(state.p1.x - spot.ix, state.p1.y - spot.iy);
      if (d < SEARCH_RADIUS && (!best || d < best.d)) {
        best = { type: 'search', spot, d };
      }
    }
    return best;
  }

  function searchSpot(spot) {
    spot.searched = true;
    if (spot.hasGlasses) {
      state.glasses.state = 'carried';
      addEffect(spot.x, spot.y - 36, 'AI 안경 발견!', '#ffd166', 1.5);
      playPickupCue();
    } else {
      addEffect(spot.x, spot.y - 32, '없음', '#9fb0c7', 1);
      tone(210, 0.1, 'triangle', 0.035);
    }
  }

  function pickUpGlasses() {
    state.glasses.state = 'carried';
    addEffect(state.p1.x, state.p1.y - 40, 'AI 안경 획득!', '#ffd166', 1.3);
    playPickupCue();
  }

  function catchP1() {
    const p = state.p1;
    if (p.caughtThisWatch) return;

    p.caughtThisWatch = true;
    p.moving = false;
    state.catches += 1;
    state.shake = 12;
    state.caughtFlash = 0.42;

    const ox = p.x;
    const oy = p.y;

    if (state.glasses.state === 'carried') {
      state.glasses.state = 'dropped';
      state.glasses.x = ox;
      state.glasses.y = oy;
      addEffect(ox, oy - 50, '안경 떨어짐!', '#ff9f43', 1.3);
    }

    state.timeLeft = Math.max(0, state.timeLeft - CATCH_PENALTY);
    addEffect(ox, oy - 24, `적발! -${CATCH_PENALTY}초`, '#ff5a5a', 1.3);

    p.x = p.startX;
    p.y = p.startY;

    playCatchCue();

    if (state.timeLeft <= 0) {
      finish('timeout');
    }
  }

  function interact() {
    const it = getInteraction();
    if (!it) return;

    const watch = state.proctor.phase === 'watch';

    if (it.type === 'handover') {
      if (watch) {
        finish('caught');
        return;
      }
      if (state.proctor.phase === 'warning') {
        addEffect(P2_POS.x, P2_POS.y - 60, '아직! 잠깐 기다려', '#ffd166', 1.1);
        tone(300, 0.09, 'triangle', 0.04);
        return;
      }
      state.glasses.state = 'worn';
      state.glassesUsed = true;
      addEffect(P2_POS.x, P2_POS.y - 60, 'AI 안경 착용!', '#ffd166', 1.6);
      playHandoverCue();
      return;
    }

    if (watch) {
      catchP1();
      return;
    }

    if (it.type === 'search') {
      searchSpot(it.spot);
    } else if (it.type === 'pickup') {
      pickUpGlasses();
    }
  }

  /* ============================================================
     문제 제출
     ============================================================ */
  function submitAnswer() {
    if (state.mode !== 'playing') return;
    if (state.input.length === 0) return;

    const problem = state.problems[state.problemIndex];
    if (!problem) return;

    const value = Number.parseInt(state.input, 10);

    if (value === problem.answer) {
      state.problemIndex += 1;
      state.input = '';
      addEffect(P2_POS.x, P2_POS.y - 56, '정답!', '#6ee7a8', 1.2);
      playCorrectCue();

      if (state.problemIndex >= state.problems.length) {
        finish('win');
      }
    } else {
      state.input = '';
      state.wrongFlash = 0.45;
      state.timeLeft = Math.max(0, state.timeLeft - WRONG_PENALTY);
      addEffect(
        P2_POS.x,
        P2_POS.y - 56,
        `오답! -${WRONG_PENALTY}초`,
        '#ff5a5a',
        1.2
      );
      playWrongCue();

      if (state.timeLeft <= 0) {
        finish('timeout');
      }
    }
  }

  /* ============================================================
     입력
     ============================================================ */
  function getDigit(e) {
    if (/^Digit\d$/.test(e.code)) return e.code.slice(5);
    if (/^Numpad\d$/.test(e.code)) return e.code.slice(6);
    if (
      typeof e.key === 'string' &&
      e.key.length === 1 &&
      e.key >= '0' &&
      e.key <= '9'
    ) {
      return e.key;
    }
    return null;
  }

  window.addEventListener('keydown', (e) => {
    if (
      e.code === 'ArrowUp' ||
      e.code === 'ArrowDown' ||
      e.code === 'ArrowLeft' ||
      e.code === 'ArrowRight' ||
      e.code === 'Space' ||
      e.code === 'Backspace' ||
      e.code === 'Enter' ||
      e.code === 'NumpadEnter'
    ) {
      e.preventDefault();
    }

    if (e.code === 'KeyM' && !e.repeat) {
      state.soundOn = !state.soundOn;
      updateMuteButton();
      if (state.soundOn) tone(660, 0.08, 'sine', 0.05);
      return;
    }

    if (e.code === 'KeyR' && !e.repeat) {
      if (state.mode === 'over' || state.mode === 'playing') {
        startRound();
      }
      return;
    }

    if (state.mode === 'menu') {
      if (!e.repeat && (e.code === 'Enter' || e.code === 'Space')) {
        startRound();
      }
      return;
    }

    if (state.mode === 'over') {
      const resultVisible = !ui.result.classList.contains('hidden');
      if (
        resultVisible &&
        !e.repeat &&
        (e.code === 'Enter' || e.code === 'Space')
      ) {
        startRound();
      }
      return;
    }

    /* ---------- playing ---------- */
    if (
      e.code === 'KeyW' ||
      e.code === 'KeyA' ||
      e.code === 'KeyS' ||
      e.code === 'KeyD'
    ) {
      keys.add(e.code);
      return;
    }

    if (e.code === 'KeyE') {
      if (!e.repeat) interact();
      return;
    }

    const digit = getDigit(e);
    if (digit !== null) {
      if (state.input.length < 6) {
        state.input += digit;
        tone(760, 0.03, 'sine', 0.018);
      }
      return;
    }

    if (e.code === 'Backspace') {
      state.input = state.input.slice(0, -1);
      return;
    }

    if (e.code === 'Enter' || e.code === 'NumpadEnter') {
      submitAnswer();
    }
  });

  window.addEventListener('keyup', (e) => {
    keys.delete(e.code);
  });

  window.addEventListener('blur', () => keys.clear());
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) keys.clear();
  });

  /* ============================================================
     충돌
     ============================================================ */
  function circleHitsRect(cx, cy, r, rect) {
    const nx = clamp(cx, rect.x, rect.x + rect.w);
    const ny = clamp(cy, rect.y, rect.y + rect.h);
    const dx = cx - nx;
    const dy = cy - ny;
    return dx * dx + dy * dy < r * r;
  }

  function collides(x, y) {
    for (const o of OBSTACLES) {
      if (circleHitsRect(x, y, PLAYER_RADIUS, o)) return true;
    }
    return false;
  }

  /* ============================================================
     업데이트
     ============================================================ */
  function updateProctor(dt) {
    const pr = state.proctor;
    pr.timer -= dt;

    if (pr.timer <= 0) {
      const progress = state.problemIndex / state.problems.length;

      if (pr.phase === 'safe') {
        pr.phase = 'warning';
        pr.timer = WARN_DUR;
        playWarningCue();
      } else if (pr.phase === 'warning') {
        pr.phase = 'watch';
        pr.timer = rand(1.1 + 0.3 * progress, 1.8 + 0.6 * progress);
        state.p1.caughtThisWatch = false;
        playWatchCue();
      } else {
        pr.phase = 'safe';
        const safeMin = Math.max(1.4, 2.2 - 0.6 * progress);
        const safeMax = Math.max(safeMin + 0.5, 3.4 - 0.9 * progress);
        pr.timer = rand(safeMin, safeMax);
        state.p1.caughtThisWatch = false;
        tone(520, 0.05, 'sine', 0.03);
      }
    }

    const target = pr.phase === 'safe' ? 0 : 1;
    pr.face += (target - pr.face) * Math.min(1, dt * 14);
  }

  function updateP1(dt) {
    const p = state.p1;
    let moving = false;

    if (!p.caughtThisWatch) {
      let ax = 0;
      let ay = 0;
      if (keys.has('KeyA')) ax -= 1;
      if (keys.has('KeyD')) ax += 1;
      if (keys.has('KeyW')) ay -= 1;
      if (keys.has('KeyS')) ay += 1;

      if (ax !== 0 || ay !== 0) {
        const len = Math.hypot(ax, ay);
        ax /= len;
        ay /= len;

        const minX = FLOOR.left + PLAYER_RADIUS;
        const maxX = FLOOR.right - PLAYER_RADIUS;
        const minY = FLOOR.top + PLAYER_RADIUS;
        const maxY = FLOOR.bottom - PLAYER_RADIUS;

        const nx = clamp(p.x + ax * PLAYER_SPEED * dt, minX, maxX);
        if (!collides(nx, p.y)) {
          if (Math.abs(nx - p.x) > 0.001) moving = true;
          p.x = nx;
        }

        const ny = clamp(p.y + ay * PLAYER_SPEED * dt, minY, maxY);
        if (!collides(p.x, ny)) {
          if (Math.abs(ny - p.y) > 0.001) moving = true;
          p.y = ny;
        }
      }
    }

    p.moving = moving;

    if (state.proctor.phase === 'watch' && moving) {
      catchP1();
    }
  }

  function updatePlaying(dt) {
    state.timeLeft -= dt;
    if (state.timeLeft <= 0) {
      state.timeLeft = 0;
      finish('timeout');
      return;
    }

    updateProctor(dt);
    updateP1(dt);
  }

  function updateEffects(dt) {
    for (let i = state.effects.length - 1; i >= 0; i -= 1) {
      const e = state.effects[i];
      e.life -= dt;
      e.y -= 34 * dt;
      if (e.life <= 0) state.effects.splice(i, 1);
    }
  }

  function addEffect(x, y, text, color, life = 1) {
    state.effects.push({ x, y, text, color, life, maxLife: life });
  }

  /* ============================================================
     그리기 도우미
     ============================================================ */
  function circle(x, y, r) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
  }

  function roundRect(x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  function font(weight, size) {
    ctx.font = `${weight} ${size}px ${FONT}`;
  }

  function drawPill(cx, cy, text, opts) {
    font(800, 12);
    const padX = 12;
    const h = 24;
    const w = ctx.measureText(text).width + padX * 2;
    const x = clamp(cx - w / 2, 6, W - w - 6);
    const y = cy - h / 2;

    ctx.fillStyle = opts.bg || 'rgba(12, 18, 28, 0.82)';
    roundRect(x, y, w, h, 12);
    ctx.fill();

    ctx.strokeStyle = opts.border || 'rgba(255, 255, 255, 0.18)';
    ctx.lineWidth = 1.5;
    roundRect(x, y, w, h, 12);
    ctx.stroke();

    ctx.fillStyle = opts.color || '#ffffff';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x + padX, y + h / 2 + 1);
    ctx.textBaseline = 'alphabetic';
  }

  /* ============================================================
     배경
     ============================================================ */
  function drawBoardText() {
    const pr = state.proctor;
    let main = '무궁화 꽃이 피었습니다';
    let sub = '지금은 움직여도 좋아요';
    let color = 'rgba(232, 244, 235, 0.92)';
    let subColor = 'rgba(232, 244, 235, 0.55)';

    if (state.mode === 'menu') {
      sub = 'AI 안경을 찾아라';
    } else if (pr.phase === 'warning') {
      main = '돌아본다!';
      sub = '곧 감시 시작';
      color = '#ffd166';
      subColor = 'rgba(255, 209, 102, 0.65)';
    } else if (pr.phase === 'watch') {
      main = '감시 중 · 멈춰!';
      sub = '움직이면 적발';
      color = '#ff7b7b';
      subColor = 'rgba(255, 123, 123, 0.72)';
    }

    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    font(700, 21);
    ctx.fillStyle = color;
    ctx.fillText(main, W / 2, 45);
    font(600, 12);
    ctx.fillStyle = subColor;
    ctx.fillText(sub, W / 2, 68);
  }

  function drawBackground() {
    // 벽
    ctx.fillStyle = '#efe4cf';
    ctx.fillRect(0, 0, W, FLOOR.top);

    // 몰딩
    ctx.fillStyle = '#cdbb9c';
    ctx.fillRect(0, FLOOR.top - 6, W, 6);

    // 칠판
    ctx.fillStyle = '#24352c';
    roundRect(300, 10, 360, 74, 8);
    ctx.fill();
    ctx.strokeStyle = '#8a6a3f';
    ctx.lineWidth = 5;
    roundRect(300, 10, 360, 74, 8);
    ctx.stroke();

    drawBoardText();

    // 바닥 타일
    for (let y = FLOOR.top; y < HUD_TOP; y += 52) {
      for (let x = 0; x < W; x += 52) {
        const alt = ((x / 52 + y / 52) & 1) === 0;
        ctx.fillStyle = alt ? '#e8d8bb' : '#e1cfae';
        ctx.fillRect(x, y, 52, 52);
      }
    }

    ctx.strokeStyle = 'rgba(120, 90, 55, 0.07)';
    ctx.lineWidth = 1;
    for (let y = FLOOR.top; y <= HUD_TOP; y += 52) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
      ctx.stroke();
    }
    for (let x = 0; x <= W; x += 52) {
      ctx.beginPath();
      ctx.moveTo(x, FLOOR.top);
      ctx.lineTo(x, HUD_TOP);
      ctx.stroke();
    }

    // 벽 그림자
    const shade = ctx.createLinearGradient(0, FLOOR.top, 0, FLOOR.top + 30);
    shade.addColorStop(0, 'rgba(70, 45, 20, 0.16)');
    shade.addColorStop(1, 'rgba(70, 45, 20, 0)');
    ctx.fillStyle = shade;
    ctx.fillRect(0, FLOOR.top, W, 30);

    // 바닥 낙서
    ctx.fillStyle = 'rgba(120, 90, 55, 0.18)';
    for (let i = 0; i < 7; i += 1) {
      const x = (i * 173 + 91) % W;
      const y = FLOOR.top + 40 + ((i * 97) % 340);
      ctx.fillRect(x, y, 9, 2);
    }
  }

  /* ============================================================
     오브젝트
     ============================================================ */
  function drawDesk(d, opts = {}) {
    const ctxOpts = opts;

    // 그림자
    ctx.fillStyle = 'rgba(60, 40, 20, 0.14)';
    ctx.beginPath();
    ctx.ellipse(d.x + d.w / 2, d.y + d.h + 5, d.w * 0.52, 9, 0, 0, Math.PI * 2);
    ctx.fill();

    // 의자
    if (ctxOpts.chair) {
      ctx.fillStyle = '#6d4c33';
      roundRect(d.x + d.w / 2 - 19, d.y + d.h + 7, 38, 17, 6);
      ctx.fill();
      ctx.fillStyle = '#8a6244';
      roundRect(d.x + d.w / 2 - 19, d.y + d.h + 7, 38, 8, 4);
      ctx.fill();
    }

    // 상판
    ctx.fillStyle = '#8a5a34';
    roundRect(d.x, d.y, d.w, d.h, 9);
    ctx.fill();
    ctx.fillStyle = '#c98d55';
    roundRect(d.x + 4, d.y + 4, d.w - 8, d.h - 10, 6);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
    roundRect(d.x + 8, d.y + 7, d.w - 16, 5, 3);
    ctx.fill();

    // 책상 위 소품
    if (ctxOpts.item === 'paper') {
      ctx.save();
      ctx.translate(d.x + d.w * 0.42, d.y + d.h * 0.5);
      ctx.rotate(-0.16);
      ctx.fillStyle = '#f7f4ea';
      roundRect(-20, -11, 40, 22, 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(90, 60, 20, 0.2)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(-12, -3);
      ctx.lineTo(12, -3);
      ctx.moveTo(-12, 3);
      ctx.lineTo(5, 3);
      ctx.stroke();
      ctx.restore();
    } else if (ctxOpts.item === 'books') {
      ctx.fillStyle = '#4d7aa8';
      roundRect(d.x + 14, d.y + 14, 28, 18, 3);
      ctx.fill();
      ctx.fillStyle = '#d98b5f';
      roundRect(d.x + 20, d.y + 10, 26, 16, 3);
      ctx.fill();
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.18)';
      ctx.lineWidth = 1;
      roundRect(d.x + 20, d.y + 10, 26, 16, 3);
      ctx.stroke();
    } else if (ctxOpts.item === 'exam') {
      ctx.save();
      ctx.translate(d.x + d.w / 2, d.y + d.h * 0.48);
      ctx.rotate(0.03);
      ctx.fillStyle = '#fffdf5';
      roundRect(-38, -15, 76, 30, 3);
      ctx.fill();
      ctx.strokeStyle = 'rgba(90, 60, 20, 0.22)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(-28, -6);
      ctx.lineTo(28, -6);
      ctx.moveTo(-28, 0);
      ctx.lineTo(28, 0);
      ctx.moveTo(-28, 6);
      ctx.lineTo(10, 6);
      ctx.stroke();
      ctx.restore();
    } else if (ctxOpts.item === 'teacher') {
      // 시험지 더미
      ctx.fillStyle = '#f7f4ea';
      roundRect(d.x + 18, d.y + 12, 54, 20, 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(90, 60, 20, 0.18)';
      ctx.strokeRect(d.x + 18, d.y + 12, 54, 20);
      // 머그컵
      ctx.fillStyle = '#e8eef7';
      circle(d.x + d.w - 42, d.y + 22, 8);
      ctx.fill();
      ctx.strokeStyle = '#9fb0c7';
      ctx.lineWidth = 2;
      circle(d.x + d.w - 42, d.y + 22, 8);
      ctx.stroke();
    }

    // 서랍 손잡이 (서랍 스팟)
    if (ctxOpts.drawer) {
      ctx.fillStyle = 'rgba(60, 35, 15, 0.25)';
      roundRect(d.x + d.w / 2 - 24, d.y + d.h - 8, 48, 6, 3);
      ctx.fill();
      ctx.fillStyle = '#e0b766';
      roundRect(d.x + d.w / 2 - 10, d.y + d.h - 8, 20, 5, 3);
      ctx.fill();
    }
  }

  function drawObstacles() {
    for (const d of STUDENT_DESKS) {
      drawDesk(d, {
        chair: true,
        item: d.variant === 0 ? 'paper' : d.variant === 1 ? 'books' : 'paper',
        drawer: d.variant === 0,
      });
    }

    drawDesk(P2_DESK, { chair: false, item: 'exam' });
    drawDesk(TEACHER_DESK, { chair: false, item: 'teacher' });

    // 사물함
    ctx.fillStyle = '#66798c';
    roundRect(CABINET.x, CABINET.y, CABINET.w, CABINET.h, 7);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.22)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(CABINET.x + CABINET.w / 2, CABINET.y + 4);
    ctx.lineTo(CABINET.x + CABINET.w / 2, CABINET.y + CABINET.h - 4);
    ctx.stroke();
    for (let i = 0; i < 3; i += 1) {
      const yy = CABINET.y + 22 + i * 34;
      ctx.fillStyle = '#d7e0ea';
      roundRect(CABINET.x + 10, yy, 9, 3, 2);
      ctx.fill();
      roundRect(CABINET.x + CABINET.w - 19, yy, 9, 3, 2);
      ctx.fill();
    }

    // 책장
    ctx.fillStyle = '#7b5a3b';
    roundRect(SHELF.x, SHELF.y, SHELF.w, SHELF.h, 7);
    ctx.fill();
    ctx.fillStyle = '#5c4029';
    for (let i = 0; i < 3; i += 1) {
      ctx.fillRect(SHELF.x + 4, SHELF.y + 38 + i * 30, SHELF.w - 8, 4);
    }
    const bookColors = ['#d96c5f', '#e0b766', '#6fa8dc', '#8fcf9f', '#c58ad9'];
    for (let i = 0; i < 9; i += 1) {
      const col = i % 3;
      const row = Math.floor(i / 3);
      if (row > 2) break;
      ctx.fillStyle = bookColors[i % bookColors.length];
      const bw = 6 + (i % 3);
      const bx = SHELF.x + 7 + col * 11;
      const by = SHELF.y + 14 + row * 30;
      ctx.fillRect(bx, by, bw, 22);
    }

    // 가방
    ctx.fillStyle = '#4a6da8';
    roundRect(BAG.x, BAG.y, BAG.w, BAG.h, 12);
    ctx.fill();
    ctx.strokeStyle = '#345080';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(BAG.x + BAG.w / 2, BAG.y + 12, 12, Math.PI, 0);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.18)';
    roundRect(BAG.x + 10, BAG.y + 14, BAG.w - 20, 7, 3);
    ctx.fill();

    // 상자
    ctx.fillStyle = '#c58a4a';
    roundRect(BOX.x, BOX.y, BOX.w, BOX.h, 5);
    ctx.fill();
    ctx.fillStyle = 'rgba(80, 50, 20, 0.28)';
    ctx.fillRect(BOX.x + BOX.w / 2 - 4, BOX.y, 8, BOX.h);
    ctx.strokeStyle = 'rgba(80, 50, 20, 0.3)';
    ctx.lineWidth = 1;
    roundRect(BOX.x, BOX.y, BOX.w, BOX.h, 5);
    ctx.stroke();
  }

  function drawSpots() {
    if (state.glasses.state !== 'hidden') return;

    state.spots.forEach((spot, i) => {
      const float = Math.sin(state.elapsed * 2.4 + i * 1.7) * 2;
      if (spot.searched) {
        drawPill(spot.bx, spot.by + float, `×  ${spot.label}`, {
          bg: 'rgba(30, 38, 50, 0.72)',
          border: 'rgba(255, 255, 255, 0.12)',
          color: '#8394aa',
        });
      } else {
        drawPill(spot.bx, spot.by + float, `?  ${spot.label}`, {
          bg: 'rgba(40, 32, 12, 0.88)',
          border: 'rgba(255, 209, 102, 0.55)',
          color: '#ffd166',
        });
      }
    });
  }

  /* ============================================================
     캐릭터
     ============================================================ */
  function drawTeacher() {
    const pr = state.proctor;
    const x = 480;
    const headY = 110;
    const f = clamp(pr.face, 0, 1);

    // 몸통
    ctx.fillStyle = '#3a4d6e';
    roundRect(x - 28, 128, 56, 30, 14);
    ctx.fill();

    // 목
    ctx.fillStyle = '#e7b98f';
    ctx.fillRect(x - 7, 116, 14, 12);

    // 머리
    ctx.fillStyle = '#f3c9a3';
    circle(x, headY, 20);
    ctx.fill();

    // 뒤통수 (안전 상태)
    if (f < 0.99) {
      ctx.globalAlpha = 1 - f;
      ctx.fillStyle = '#2d221a';
      circle(x, headY, 21);
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
      circle(x - 6, headY - 7, 5);
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    // 앞머리
    ctx.fillStyle = '#2d221a';
    ctx.beginPath();
    ctx.arc(x, headY, 21, Math.PI * 1.05, Math.PI * 1.95);
    ctx.fill();

    // 얼굴
    const fa = clamp((f - 0.12) / 0.88, 0, 1);
    if (fa > 0.01) {
      ctx.globalAlpha = fa;

      ctx.strokeStyle = '#4a3523';
      ctx.lineWidth = 1.8;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x - 13, headY + 1);
      ctx.lineTo(x - 4, headY + 2);
      ctx.moveTo(x + 4, headY + 2);
      ctx.lineTo(x + 13, headY + 1);
      ctx.stroke();

      ctx.fillStyle = '#26303f';
      circle(x - 8, headY + 7, 2.5);
      ctx.fill();
      circle(x + 8, headY + 7, 2.5);
      ctx.fill();

      ctx.strokeStyle = '#1b2430';
      ctx.lineWidth = 2.2;
      circle(x - 8, headY + 7, 6.5);
      ctx.stroke();
      circle(x + 8, headY + 7, 6.5);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x - 1.5, headY + 7);
      ctx.lineTo(x + 1.5, headY + 7);
      ctx.stroke();

      ctx.strokeStyle = '#9c6350';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(x - 3, headY + 17);
      ctx.lineTo(x + 3, headY + 17);
      ctx.stroke();

      ctx.globalAlpha = 1;
    }

    if (pr.phase === 'watch') {
      ctx.globalAlpha = 0.55 + 0.35 * Math.sin(state.elapsed * 12);
      ctx.fillStyle = '#ff4d4d';
      circle(x - 8, headY + 7, 4);
      ctx.fill();
      circle(x + 8, headY + 7, 4);
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    if (pr.phase === 'warning') {
      const bounce = 1 + Math.sin(state.elapsed * 28) * 0.12;
      ctx.fillStyle = '#ffd166';
      circle(x + 37, 84, 13 * bounce);
      ctx.fill();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      font(900, 18);
      ctx.fillStyle = '#3a2600';
      ctx.fillText('!', x + 37, 85);
      ctx.textBaseline = 'alphabetic';
    }
  }

  function drawAIGlasses(x, y, scale = 1, glow = true) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);

    if (glow) {
      ctx.shadowColor = 'rgba(255, 209, 102, 0.9)';
      ctx.shadowBlur = 12;
    }

    ctx.fillStyle = 'rgba(100, 210, 255, 0.32)';
    circle(-7, 0, 6);
    ctx.fill();
    circle(7, 0, 6);
    ctx.fill();

    ctx.strokeStyle = '#ffd166';
    ctx.lineWidth = 2.8;
    circle(-7, 0, 6);
    ctx.stroke();
    circle(7, 0, 6);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(-1, 0);
    ctx.lineTo(1, 0);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(-13, -2);
    ctx.lineTo(-17, -4);
    ctx.moveTo(13, -2);
    ctx.lineTo(17, -4);
    ctx.stroke();

    ctx.restore();
  }

  function drawP2() {
    const wearing = state.glasses.state === 'worn';

    // 의자
    ctx.fillStyle = '#6d4c33';
    roundRect(P2_POS.x - 18, P2_POS.y + 14, 36, 18, 6);
    ctx.fill();
    ctx.fillStyle = '#8a6244';
    roundRect(P2_POS.x - 18, P2_POS.y + 14, 36, 8, 4);
    ctx.fill();

    // 착용 시 오라
    if (wearing) {
      const pulse = 0.5 + 0.5 * Math.sin(state.elapsed * 4);
      const aura = ctx.createRadialGradient(
        P2_POS.x,
        P2_POS.y - 12,
        4,
        P2_POS.x,
        P2_POS.y - 12,
        42 + pulse * 5
      );
      aura.addColorStop(0, 'rgba(255, 209, 102, 0.36)');
      aura.addColorStop(1, 'rgba(255, 209, 102, 0)');
      ctx.fillStyle = aura;
      ctx.fillRect(P2_POS.x - 52, P2_POS.y - 62, 104, 104);
    }

    // 몸통
    ctx.fillStyle = '#ff6b6b';
    roundRect(P2_POS.x - 14, P2_POS.y - 8, 28, 26, 9);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.22)';
    ctx.lineWidth = 2;
    roundRect(P2_POS.x - 14, P2_POS.y - 8, 28, 26, 9);
    ctx.stroke();

    // 머리
    ctx.fillStyle = '#f6cda6';
    circle(P2_POS.x, P2_POS.y - 22, 12);
    ctx.fill();

    ctx.fillStyle = '#32251b';
    ctx.beginPath();
    ctx.arc(P2_POS.x, P2_POS.y - 24, 12, Math.PI, 0);
    ctx.fill();

    // 눈
    ctx.fillStyle = '#26303f';
    circle(P2_POS.x - 4.5, P2_POS.y - 21, 1.8);
    ctx.fill();
    circle(P2_POS.x + 4.5, P2_POS.y - 21, 1.8);
    ctx.fill();

    // 라벨
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    font(800, 12);
    ctx.fillStyle = '#ff8b8b';
    ctx.fillText('P2 수험생', P2_POS.x, P2_POS.y - 44);

    if (wearing) {
      drawAIGlasses(P2_POS.x, P2_POS.y - 21, 0.72);
    } else {
      ctx.strokeStyle = '#1b2430';
      ctx.lineWidth = 1.8;
      circle(P2_POS.x - 4.5, P2_POS.y - 21, 3.2);
      ctx.stroke();
      circle(P2_POS.x + 4.5, P2_POS.y - 21, 3.2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(P2_POS.x - 1.2, P2_POS.y - 21);
      ctx.lineTo(P2_POS.x + 1.2, P2_POS.y - 21);
      ctx.stroke();
    }
  }

  function drawP1() {
    const p = state.p1;
    const bob = p.moving
      ? Math.sin(state.elapsed * 15) * 2
      : Math.sin(state.elapsed * 3) * 0.5;
    const x = p.x;
    const y = p.y + bob;

    // 그림자
    ctx.fillStyle = 'rgba(60, 40, 20, 0.2)';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + 17, 15, 6, 0, 0, Math.PI * 2);
    ctx.fill();

    // 몸통
    ctx.fillStyle = '#4da3ff';
    roundRect(x - 13, y - 6, 26, 26, 9);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.22)';
    ctx.lineWidth = 2;
    roundRect(x - 13, y - 6, 26, 26, 9);
    ctx.stroke();

    // 머리
    ctx.fillStyle = '#f6cda6';
    circle(x, y - 16, 12);
    ctx.fill();

    ctx.fillStyle = '#32251b';
    ctx.beginPath();
    ctx.arc(x, y - 18, 12, Math.PI, 0);
    ctx.fill();

    // 눈
    ctx.fillStyle = '#26303f';
    circle(x - 4.5, y - 15, 1.8);
    ctx.fill();
    circle(x + 4.5, y - 15, 1.8);
    ctx.fill();

    // 라벨
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    font(800, 12);
    ctx.fillStyle = '#7db9ff';
    ctx.fillText('P1', x, y - 38);

    if (state.glasses.state === 'carried') {
      const float = Math.sin(state.elapsed * 4) * 2;
      drawAIGlasses(x, y - 48 + float, 0.8);
    }

    if (p.caughtThisWatch) {
      ctx.globalAlpha = 0.6 + 0.35 * Math.sin(state.elapsed * 10);
      ctx.strokeStyle = '#ff5a5a';
      ctx.lineWidth = 3;
      circle(x, y - 13, 26);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
  }

  function drawDroppedGlasses() {
    if (state.glasses.state !== 'dropped') return;
    const g = state.glasses;
    const pulse = 0.5 + 0.5 * Math.sin(state.elapsed * 5);

    const aura = ctx.createRadialGradient(g.x, g.y, 2, g.x, g.y, 34);
    aura.addColorStop(0, `rgba(255, 209, 102, ${0.26 + pulse * 0.16})`);
    aura.addColorStop(1, 'rgba(255, 209, 102, 0)');
    ctx.fillStyle = aura;
    ctx.fillRect(g.x - 38, g.y - 38, 76, 76);

    ctx.strokeStyle = `rgba(255, 209, 102, ${0.3 + pulse * 0.4})`;
    ctx.lineWidth = 2;
    circle(g.x, g.y, 16 + pulse * 4);
    ctx.stroke();

    drawAIGlasses(g.x, g.y, 0.72);
  }

  function drawPrompt() {
    if (state.mode !== 'playing') return;
    const it = getInteraction();
    if (!it) return;

    const pr = state.proctor;
    let text = '';
    let border = 'rgba(255, 209, 102, 0.65)';
    let color = '#ffd166';
    let bg = 'rgba(40, 32, 12, 0.9)';

    if (it.type === 'handover') {
      if (pr.phase === 'watch') {
        text = 'E  안경 건네기? (적발 위험!)';
        border = 'rgba(255, 90, 90, 0.8)';
        color = '#ff7b7b';
        bg = 'rgba(48, 16, 16, 0.92)';
      } else if (pr.phase === 'warning') {
        text = '잠깐! 선생님이 돌아봅니다';
        border = 'rgba(255, 209, 102, 0.5)';
        color = '#ffd166';
        bg = 'rgba(44, 34, 14, 0.9)';
      } else {
        text = 'E  AI 안경 건네기';
      }
    } else if (it.type === 'search') {
      text = `E  ${it.spot.label} 뒤지기`;
      border = 'rgba(255, 209, 102, 0.55)';
      color = '#ffe09a';
      bg = 'rgba(30, 26, 14, 0.88)';
    } else if (it.type === 'pickup') {
      text = 'E  AI 안경 줍기';
    }

    if (pr.phase === 'watch' && it.type !== 'handover') {
      text += ' (적발 위험!)';
      border = 'rgba(255, 90, 90, 0.8)';
      color = '#ff7b7b';
      bg = 'rgba(48, 16, 16, 0.92)';
    }

    drawPill(state.p1.x, state.p1.y - 48, text, { bg, border, color });
  }

  function drawEffects() {
    if (state.effects.length === 0) return;

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const e of state.effects) {
      const alpha = clamp(e.life / e.maxLife, 0, 1);
      ctx.globalAlpha = alpha;
      font(900, 22);
      ctx.lineWidth = 5;
      ctx.strokeStyle = 'rgba(10, 14, 20, 0.65)';
      ctx.strokeText(e.text, e.x, e.y);
      ctx.fillStyle = e.color;
      ctx.fillText(e.text, e.x, e.y);
    }
    ctx.globalAlpha = 1;
    ctx.textBaseline = 'alphabetic';
  }

  /* ============================================================
     HUD
     ============================================================ */
  function drawHud() {
    const done = state.problemIndex >= state.problems.length;
    const problem =
      state.problems[Math.min(state.problemIndex, state.problems.length - 1)];

    // 배경
    ctx.fillStyle = '#0e1622';
    ctx.fillRect(0, HUD_TOP, W, H - HUD_TOP);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.fillRect(0, HUD_TOP, W, 1);

    // 남은 시간
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    font(600, 11);
    ctx.fillStyle = '#8fa3bd';
    ctx.fillText('남은 시간', 26, 538);

    font(800, 34);
    ctx.fillStyle = state.timeLeft <= 20 ? '#ff6b6b' : '#eef3fb';
    ctx.fillText(formatTime(state.timeLeft), 26, 574);

    font(600, 12);
    ctx.fillStyle = '#c9d6e6';
    ctx.fillText(`적발 ${state.catches}회`, 26, 602);

    font(600, 11);
    ctx.fillStyle = '#7d8ea6';
    ctx.fillText(
      done ? '시험 완료' : `문제 ${state.problemIndex + 1} / ${state.problems.length}`,
      26,
      622
    );

    // P2 시험지
    ctx.textAlign = 'center';
    font(600, 11);
    ctx.fillStyle = '#8fa3bd';
    ctx.fillText(
      done
        ? 'P2 시험지 · 완료'
        : `P2 시험지 · 문제 ${state.problemIndex + 1} / ${state.problems.length}`,
      480,
      538
    );

    font(800, 25);
    ctx.fillStyle = done ? '#6ee7a8' : '#ffffff';
    ctx.fillText(done ? '3문제 완료!' : `${problem.text} = ?`, 480, 570);

    // 입력창
    if (!done) {
      const boxX = 330;
      const boxY = 582;
      const boxW = 300;
      const boxH = 34;

      ctx.fillStyle = 'rgba(255, 255, 255, 0.055)';
      roundRect(boxX, boxY, boxW, boxH, 10);
      ctx.fill();

      const worn = state.glasses.state === 'worn';
      if (state.wrongFlash > 0) {
        ctx.strokeStyle = `rgba(255, 90, 90, ${0.4 + state.wrongFlash})`;
      } else if (worn) {
        ctx.strokeStyle = 'rgba(255, 209, 102, 0.7)';
      } else {
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
      }
      ctx.lineWidth = 1.5;
      roundRect(boxX, boxY, boxW, boxH, 10);
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      font(800, 20);
      const shown = state.input || '정답 입력';
      ctx.fillStyle = state.input ? '#ffd166' : 'rgba(159, 176, 199, 0.55)';
      ctx.fillText(shown, 480, boxY + boxH / 2 + 1);

      if (Math.floor(state.elapsed * 2) % 2 === 0) {
        const tw = ctx.measureText(shown).width;
        ctx.fillStyle = state.input ? '#ffd166' : 'rgba(159, 176, 199, 0.4)';
        ctx.fillRect(480 + tw / 2 + 5, boxY + 9, 2, 16);
      }
      ctx.textBaseline = 'alphabetic';
    }

    font(600, 10);
    ctx.fillStyle = '#6d7f95';
    ctx.fillText('P1  WASD · E      P2  숫자 · Enter', 480, 632);

    // AI 안경 상태
    ctx.textAlign = 'right';
    font(600, 11);
    ctx.fillStyle = '#8fa3bd';
    ctx.fillText('AI 안경', 934, 538);

    const g = state.glasses;
    let statusText = '아직 찾지 못함';
    let statusColor = '#9fb0c7';
    if (g.state === 'carried') {
      statusText = 'P1이 운반 중';
      statusColor = '#ffd166';
    } else if (g.state === 'dropped') {
      statusText = '바닥에 떨어짐';
      statusColor = '#ff9f43';
    } else if (g.state === 'worn') {
      statusText = 'P2 착용 중';
      statusColor = '#6ee7a8';
    }

    font(700, 12);
    ctx.fillStyle = statusColor;
    ctx.fillText(statusText, 934, 560);

    if (g.state === 'worn') {
      if (!done) {
        font(800, 20);
        ctx.fillStyle = '#ffd166';
        ctx.fillText(`정답  ${problem.answer}`, 934, 594);

        font(600, 10);
        ctx.fillStyle = 'rgba(255, 209, 102, 0.65)';
        ctx.fillText('AI 안경이 정답을 보여줍니다', 934, 616);
      } else {
        font(800, 18);
        ctx.fillStyle = '#6ee7a8';
        ctx.fillText('시험 통과!', 934, 594);
      }
    } else if (g.state === 'carried') {
      font(600, 10);
      ctx.fillStyle = 'rgba(255, 209, 102, 0.7)';
      ctx.fillText('P2에게 가져다주세요', 934, 588);
    } else if (g.state === 'dropped') {
      font(600, 10);
      ctx.fillStyle = 'rgba(255, 159, 67, 0.75)';
      ctx.fillText('가서 다시 주우세요', 934, 588);
    } else {
      font(600, 10);
      ctx.fillStyle = 'rgba(159, 176, 199, 0.65)';
      ctx.fillText('교실을 뒤져보세요', 934, 588);
    }
  }

  function drawPhaseFx() {
    const pr = state.proctor;

    if (state.mode === 'playing' && pr.phase === 'watch') {
      ctx.fillStyle = 'rgba(255, 40, 40, 0.055)';
      ctx.fillRect(0, FLOOR.top, W, HUD_TOP - FLOOR.top);

      const a = 0.35 + 0.15 * Math.sin(state.elapsed * 10);
      ctx.strokeStyle = `rgba(255, 74, 74, ${a})`;
      ctx.lineWidth = 10;
      ctx.strokeRect(5, 5, W - 10, H - 10);
    } else if (state.mode === 'playing' && pr.phase === 'warning') {
      const a = 0.24 + 0.14 * Math.sin(state.elapsed * 18);
      ctx.strokeStyle = `rgba(255, 209, 102, ${a})`;
      ctx.lineWidth = 7;
      ctx.strokeRect(4, 4, W - 8, H - 8);
    }

    if (state.caughtFlash > 0) {
      ctx.fillStyle = `rgba(255, 50, 50, ${state.caughtFlash * 0.5})`;
      ctx.fillRect(0, 0, W, H);
    }
  }

  /* ============================================================
     렌더
     ============================================================ */
  function render() {
    ctx.save();
    if (state.shake > 0) {
      ctx.translate(
        (Math.random() - 0.5) * state.shake,
        (Math.random() - 0.5) * state.shake
      );
    }

    drawBackground();
    drawTeacher();
    drawObstacles();
    drawSpots();
    drawP2();
    drawP1();
    drawDroppedGlasses();
    drawPrompt();
    drawEffects();

    ctx.restore();

    drawHud();
    drawPhaseFx();
  }

  /* ============================================================
     메인 루프
     ============================================================ */
  let lastTs = performance.now();

  function loop(now) {
    const dt = Math.min(0.05, (now - lastTs) / 1000);
    lastTs = now;

    state.elapsed += dt;
    if (state.caughtFlash > 0) {
      state.caughtFlash = Math.max(0, state.caughtFlash - dt);
    }
    if (state.wrongFlash > 0) {
      state.wrongFlash = Math.max(0, state.wrongFlash - dt);
    }
    if (state.shake > 0) {
      state.shake = Math.max(0, state.shake - dt * 45);
    }

    if (state.mode === 'playing') {
      updatePlaying(dt);
    }

    updateEffects(dt);
    render();

    window.requestAnimationFrame(loop);
  }

  /* ============================================================
     초기화
     ============================================================ */
  ui.start.addEventListener('click', startRound);
  ui.again.addEventListener('click', startRound);
  ui.mute.addEventListener('click', () => {
    state.soundOn = !state.soundOn;
    updateMuteButton();
    if (state.soundOn) tone(660, 0.08, 'sine', 0.05);
  });

  prepareRound();
  updateMuteButton();

  // 디버깅용 상태 노출
  window.__examGame = state;

  window.requestAnimationFrame(loop);
})();
