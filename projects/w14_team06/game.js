(() => {
  'use strict';

  // ---------- 기본 설정 ----------
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');

  const W = 720;
  const H = 430;
  const DPR = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = W * DPR;
  canvas.height = H * DPR;
  ctx.scale(DPR, DPR);

  const POT = { x: W / 2, y: 250 };
  const POT2 = { x: 150, y: 245 };
  const STU = { x: 585, y: 340 };
  const LANE_Y = { up: -60, down: 40 };
  const GAME_POINT = 3;
  const COUNTDOWN_MS = 2400;
  const INPUT_MS = 1800;
  const REVEAL_MS = 1500;
  const BURST_MS = 2400;
  const STORY_MS = 3800;
  const MINI_DURATION = 20;

  const DIRS = {
    up: { x: 0, y: -1 },
    down: { x: 0, y: 1 },
    left: { x: -1, y: 0 },
    right: { x: 1, y: 0 },
  };
  const ARROW = { up: '↑', down: '↓', left: '←', right: '→' };
  const DIR_KEYS = ['up', 'down'];

  // e.code를 우선 사용하면 한글 IME/키보드 배열과 무관하게 동작하고,
  // e.code가 비어 있는 환경에서는 e.key로 보완한다.
  const CODE_TO_DIR = {
    KeyW: 'up', KeyA: 'left', KeyS: 'down', KeyD: 'right',
    ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right',
  };
  const CODE_TO_PLAYER = {
    KeyW: 'p1', KeyA: 'p1', KeyS: 'p1', KeyD: 'p1',
    ArrowUp: 'p2', ArrowDown: 'p2', ArrowLeft: 'p2', ArrowRight: 'p2',
  };
  const KEY_TO_DIR = {
    w: 'up', a: 'left', s: 'down', d: 'right',
    arrowup: 'up', arrowdown: 'down', arrowleft: 'left', arrowright: 'right',
  };

  function eventDir(e) {
    if (CODE_TO_DIR[e.code]) return CODE_TO_DIR[e.code];
    return KEY_TO_DIR[(e.key || '').toLowerCase()] || null;
  }
  function eventPlayer(e) {
    if (CODE_TO_PLAYER[e.code]) return CODE_TO_PLAYER[e.code];
    const k = (e.key || '').toLowerCase();
    if (k === 'w' || k === 'a' || k === 's' || k === 'd') return 'p1';
    if (k.startsWith('arrow')) return 'p2';
    return null;
  }

  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const easeOut = (t) => 1 - Math.pow(1 - t, 3);
  const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

  // ---------- 상태 ----------
  const state = {
    phase: 'ready', // ready | countdown | input | reveal | gameover
    phaseStart: performance.now(),
    roles: { p1: 'thrower', p2: 'pot' },
    pts: { p1: 0, p2: 0 },
    hitsTaken: 0,
    picks: { p1: null, p2: null },
    bothAt: 0,
    result: null,
    round: 0,
    burstParticles: [],
    lastStatus: null,
    lastHint: null,
  };

  // ---------- 미니게임(교장선생님 vs 팩맨) ----------
  const HELD = new Set();

  const MINI = {
    principal: { x: 100, y: 215, r: 16, speed: 178 },
    pac: { x: 620, y: 215, r: 20, speed: 196, dx: -1, dy: 0 },
    timeLeft: MINI_DURATION,
    last: 0,
    result: null,
    lives: 3,
    charIndex: 0,
    grace: 0,
    obstacles: [
      { x: 200, y: 82, w: 28, h: 118 },
      { x: 492, y: 230, w: 28, h: 118 },
      { x: 306, y: 302, w: 132, h: 28 },
      { x: 306, y: 92, w: 132, h: 28 },
    ],
  };

  const MINI_CHARS = [
    { name: '교장선생님', skin: '#f7d2ac', hair: '#cdd3da', suit: '#2f4a66', accent: '#c0392b', glasses: true, tie: true, longHair: false },
    { name: '담임선생님', skin: '#f2c39b', hair: '#3a2f2a', suit: '#2e7d6b', accent: '#f4f7fb', glasses: true, tie: true, longHair: false },
    { name: '학부모님', skin: '#f4c9a3', hair: '#5a3a2a', suit: '#b5577e', accent: '#fff0f5', glasses: false, tie: false, longHair: true },
  ];

  const ARROW_CODES = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);
  const WASD_CODES = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD']);

  const $ = (id) => document.getElementById(id);
  const statusEl = $('status');
  const hintEl = $('hint');

  const throwerPlayer = () => (state.roles.p1 === 'thrower' ? 'p1' : 'p2');
  const potPlayer = () => (state.roles.p1 === 'pot' ? 'p1' : 'p2');

  // ---------- 게임 진행 ----------
  function startGame() {
    hideEnding();
    hideTrueEnd();
    state.pts = { p1: 0, p2: 0 };
    state.hitsTaken = 0;
    state.round = 0;
    startRound();
  }

  function startRound() {
    state.round += 1;
    state.phase = 'countdown';
    state.phaseStart = performance.now();
    state.picks = { p1: null, p2: null };
    state.bothAt = 0;
    state.result = null;
    updateScoreboard();
  }

  function beginReveal(now) {
    const t = throwerPlayer();
    const p = potPlayer();
    const norm = (d) => (d === 'down' ? 'down' : 'up');
    const throwDir = norm(state.picks[t]);
    const dodgeDir = norm(state.picks[p]);
    const hit = throwDir === dodgeDir;

    state.result = { kind: hit ? 'hit' : 'dodge', throwDir, dodgeDir, thrower: t, pot: p };

    if (hit) {
      state.hitsTaken = Math.min(state.hitsTaken + 1, GAME_POINT);
      state.pts[t] += 1;
      playHitSound();
    } else {
      state.pts[p] += 1;
    }

    state.phase = 'reveal';
    state.phaseStart = now;
    updateScoreboard();
  }

  function enterGameover(now) {
    state.phase = 'gameover';
    state.phaseStart = now;
    showEnding();
  }

  function finishReveal(now) {
    const over = state.pts.p1 >= GAME_POINT || state.pts.p2 >= GAME_POINT;
    if (!over) {
      startRound();
      return;
    }

    // 던지는 사람이 3번 맞춰 이기면 박이 터진다.
    const throwerWon = state.pts[throwerPlayer()] >= GAME_POINT;
    const lastWasHit = state.result && state.result.kind === 'hit';
    if (throwerWon && lastWasHit) {
      startBurst(now);
      return;
    }

    enterGameover(now);
  }

  function startBurst(now) {
    state.phase = 'burst';
    state.phaseStart = now;

    const colors = ['#e23b2e', '#f2c521', '#f4f4f4', '#2f6fb5', '#6ba6e0', '#3fbf6e', '#1c4a82'];
    const parts = [];
    for (let i = 0; i < 60; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 50 + Math.random() * 210;
      const shape = Math.random();
      parts.push({
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 60,
        rot: Math.random() * Math.PI * 2,
        vr: (Math.random() - 0.5) * 10,
        size: shape < 0.55 ? 4 + Math.random() * 7 : 8 + Math.random() * 12,
        color: colors[Math.floor(Math.random() * colors.length)],
        kind: shape < 0.4 ? 'rect' : shape < 0.8 ? 'strip' : 'circle',
      });
    }
    state.burstParticles = parts;
  }

  // ---------- 엔딩 후 컷신 → 미니게임 ----------
  function startStory(now) {
    hideEnding();
    state.phase = 'story';
    state.phaseStart = now;
  }

  function startMiniGame(now) {
    state.phase = 'minigame';
    state.phaseStart = now;
    state.result = null;

    MINI.timeLeft = MINI_DURATION;
    MINI.last = now;
    MINI.result = null;
    MINI.lives = 3;
    MINI.charIndex = 0;
    MINI.grace = 0;
    resetMiniPositions(now);
    HELD.clear();

    $('role-p1').textContent = MINI_CHARS[0].name;
    $('role-p2').textContent = '박 (팩맨)';
  }

  function resetMiniPositions(now) {
    MINI.principal.x = 100;
    MINI.principal.y = H / 2;
    MINI.pac.x = W - 100;
    MINI.pac.y = H / 2;
    MINI.pac.dx = 0;
    MINI.pac.dy = 0;
    MINI.last = now;
    MINI.grace = now + 900;
  }

  function enterMiniResult(now) {
    state.phase = 'miniresult';
    state.phaseStart = now;
    HELD.clear();
    MINI.pac.dx = 0;
    MINI.pac.dy = 0;

    const who = MINI_CHARS[MINI.charIndex].name;
    $('trueendText').textContent = MINI.result === 'caught'
      ? '박이 교장선생님부터 학부모님까지 모두 잡아먹고 승리했다!'
      : `${who}이 끝까지 살아남아 박의 반란을 막아냈다!`;
    trueEndEl.classList.remove('hide');
  }

  function updateMini(now) {
    const dt = Math.min(0.05, Math.max(0, (now - (MINI.last || now)) / 1000));
    MINI.last = now;
    MINI.timeLeft = Math.max(0, MINI.timeLeft - dt);

    let mx = 0;
    let my = 0;
    if (HELD.has('KeyW')) my -= 1;
    if (HELD.has('KeyS')) my += 1;
    if (HELD.has('KeyA')) mx -= 1;
    if (HELD.has('KeyD')) mx += 1;
    if (mx || my) {
      const len = Math.hypot(mx, my);
      mx /= len;
      my /= len;
    }
    moveWithCollision(MINI.principal, mx * MINI.principal.speed * dt, my * MINI.principal.speed * dt);

    let px = 0;
    let py = 0;
    if (HELD.has('ArrowUp')) py -= 1;
    if (HELD.has('ArrowDown')) py += 1;
    if (HELD.has('ArrowLeft')) px -= 1;
    if (HELD.has('ArrowRight')) px += 1;
    if (px || py) {
      const plen = Math.hypot(px, py);
      px /= plen;
      py /= plen;
    }
    MINI.pac.dx = px;
    MINI.pac.dy = py;

    moveWithCollision(MINI.pac, px * MINI.pac.speed * dt, py * MINI.pac.speed * dt);

    const d = Math.hypot(MINI.pac.x - MINI.principal.x, MINI.pac.y - MINI.principal.y);
    if (now < MINI.grace) {
      // 잡아먹힌 직후 잠깐 무적
    } else if (d < MINI.pac.r + MINI.principal.r * 0.7) {
      playEatSound();
      if (MINI.lives > 1) {
        // 목숨을 하나 잃고 다음 캐릭터로 교체, 양 끝에서 다시 시작
        MINI.lives -= 1;
        MINI.charIndex = Math.min(MINI_CHARS.length - 1, MINI.charIndex + 1);
        $('role-p1').textContent = MINI_CHARS[MINI.charIndex].name;
        resetMiniPositions(now);
        MINI.timeLeft += 10;
      } else {
        MINI.lives = 0;
        MINI.result = 'caught';
        enterMiniResult(now);
      }
    } else if (MINI.timeLeft <= 0) {
      MINI.result = 'survived';
      enterMiniResult(now);
    }
  }

  function moveWithCollision(ent, dx, dy) {
    ent.x += dx;
    if (blocked(ent)) ent.x -= dx;
    ent.y += dy;
    if (blocked(ent)) ent.y -= dy;
    ent.x = clamp(ent.x, ent.r + 16, W - 16 - ent.r);
    ent.y = clamp(ent.y, ent.r + 40, H - 16 - ent.r);
  }

  function blocked(ent) {
    for (const rect of MINI.obstacles) {
      const nx = clamp(ent.x, rect.x, rect.x + rect.w);
      const ny = clamp(ent.y, rect.y, rect.y + rect.h);
      if ((ent.x - nx) ** 2 + (ent.y - ny) ** 2 < ent.r * ent.r) return true;
    }
    return false;
  }

  function update(now) {
    const elapsed = now - state.phaseStart;

    if (state.phase === 'countdown') {
      if (elapsed >= COUNTDOWN_MS) {
        state.phase = 'input';
        state.phaseStart = now;
      }
    } else if (state.phase === 'input') {
      if (state.picks.p1 && state.picks.p2) {
        if (!state.bothAt) state.bothAt = now;
        if (now - state.bothAt > 280) beginReveal(now);
      } else if (elapsed >= INPUT_MS) {
        if (!state.picks.p1) state.picks.p1 = randomDir();
        if (!state.picks.p2) state.picks.p2 = randomDir();
        beginReveal(now);
      }
    } else if (state.phase === 'reveal') {
      if (elapsed >= REVEAL_MS) finishReveal(now);
    } else if (state.phase === 'burst') {
      if (elapsed >= BURST_MS) {
        enterGameover(now);
      }
    } else if (state.phase === 'story') {
      if (elapsed >= STORY_MS) startMiniGame(now);
    } else if (state.phase === 'minigame') {
      updateMini(now);
    }

    updateHud(now);
  }

  function randomDir() {
    return DIR_KEYS[Math.floor(Math.random() * DIR_KEYS.length)];
  }

  // ---------- HUD ----------
  function updateScoreboard() {
    for (const p of ['p1', 'p2']) {
      const role = state.roles[p];
      $('role-' + p).textContent = role === 'thrower' ? '던지는 사람' : '박';
      $('card-' + p).classList.toggle('thrower', role === 'thrower');
      $('card-' + p).classList.toggle('pot', role === 'pot');

      const dots = $('dots-' + p).children;
      for (let i = 0; i < GAME_POINT; i++) {
        dots[i].classList.toggle('on', i < state.pts[p]);
      }
    }
  }

  function updateHud(now) {
    const msg = statusText(now);
    if (msg !== state.lastStatus) {
      state.lastStatus = msg;
      statusEl.textContent = msg;
    }

    const hint = hintText();
    if (hint !== state.lastHint) {
      state.lastHint = hint;
      hintEl.textContent = hint;
    }

    for (const p of ['p1', 'p2']) {
      const el = $('choice-' + p);
      const done = !!state.picks[p];
      el.textContent = done ? '선택 완료' : state.phase === 'input' ? '선택 중…' : '대기';
      el.classList.toggle('done', done);
    }
  }

  function statusText(now) {
    const elapsed = now - state.phaseStart;

    if (state.phase === 'ready') return '스페이스 바를 눌러 시작';

    if (state.phase === 'countdown') {
      const n = Math.max(1, Math.ceil((COUNTDOWN_MS - elapsed) / 800));
      return String(n);
    }

    if (state.phase === 'input') return '지금! 방향을 선택하세요';

    if (state.phase === 'burst') return '박이 열렸다! 무승부!';

    if (state.phase === 'story') return '';

    if (state.phase === 'minigame') {
      const name = MINI_CHARS[MINI.charIndex].name;
      return `${name}을 잡아라!  목숨 ${MINI.lives} · ${MINI.timeLeft.toFixed(1)}초`;
    }

    if (state.phase === 'miniresult') {
      if (MINI.result === 'caught') {
        return `박이 ${MINI_CHARS[MINI.charIndex].name}까지 잡아먹었다!`;
      }
      return `${MINI_CHARS[MINI.charIndex].name}이 끝까지 도망쳤다!`;
    }

    if (state.phase === 'reveal' && state.result) {
      const r = state.result;
      const tp = r.thrower === 'p1' ? 'P1' : 'P2';
      const pp = r.pot === 'p1' ? 'P1' : 'P2';
      const line = `${tp} ${ARROW[r.throwDir]} · ${pp} ${ARROW[r.dodgeDir]}`;
      return r.kind === 'hit' ? `${line} → 박이 맞았다!` : `${line} → 박이 피했다!`;
    }

    if (state.phase === 'gameover') {
      return '운동회는 무승부로 끝났다!';
    }
    return '';
  }

  function hintText() {
    if (state.phase === 'ready') return 'P1은 W A S D · P2는 방향키로 방향을 고릅니다';
    if (state.phase === 'gameover') return '스페이스: 계속';
    if (state.phase === 'input') return '두 사람 모두 방향을 하나씩 누르세요';
    if (state.phase === 'story') return '클릭 또는 스페이스로 건너뛰기';
    if (state.phase === 'minigame') return 'P1(교장선생님): WASD 이동 · P2(박/팩맨): 방향키 이동';
    if (state.phase === 'miniresult') return '스페이스: 다시 하기';
    return '';
  }

  // ---------- 인트로 ----------
  const introEl = $('intro');
  const introTextEl = $('introText');
  const introDotsEl = $('introDots');
  const introNextEl = $('introNext');
  const introSkipEl = $('introSkip');

  const INTRO_STEPS = [
    '해마다 초등학교 운동회가 열리면,\n사람들은 커다란 박을 향해 힘껏 공을 던졌습니다.',
    '운동회의 하이라이트, 박 터뜨리기.\n하지만 박은 매번 맞기만 할 뿐이었습니다.',
    '억울해진 박은 이번에 결심했습니다.\n"이번엔 내가 피해볼 거야!"',
    '3, 2, 1!\n사람은 공을 던지고, 박은 온 힘을 다해 몸을 피합니다.\n과연 박은 끝까지 살아남을 수 있을까요?',
    '두 방향이 같으면 박이 맞고, 다르면 피합니다.\n먼저 3점을 내는 쪽이 승리!',
  ];

  let introVisible = false;
  let introStep = 0;

  for (let i = 0; i < INTRO_STEPS.length; i++) {
    introDotsEl.appendChild(document.createElement('span'));
  }

  function renderIntro() {
    introTextEl.textContent = INTRO_STEPS[introStep];
    const dots = introDotsEl.children;
    for (let i = 0; i < dots.length; i++) {
      dots[i].classList.toggle('on', i <= introStep);
    }
    introNextEl.textContent = introStep === INTRO_STEPS.length - 1 ? '운동회 시작!' : '다음 ▶';
  }

  function finishIntro() {
    introVisible = false;
    introEl.classList.add('hide');
    startGame();
  }

  function advanceIntro() {
    if (!introVisible) return;
    if (introStep < INTRO_STEPS.length - 1) {
      introStep += 1;
      renderIntro();
    } else {
      finishIntro();
    }
  }

  introNextEl.addEventListener('click', advanceIntro);
  introSkipEl.addEventListener('click', finishIntro);
  introEl.addEventListener('click', (e) => {
    if (e.target === introEl) advanceIntro();
  });
  renderIntro();

  // ---------- 메뉴 ----------
  const menuEl = $('menu');
  const menuMainEl = $('menuMain');
  const menuRulesEl = $('menuRulesView');
  let menuVisible = true;
  let menuRulesOpen = false;

  function hideMenu() {
    menuVisible = false;
    menuEl.classList.add('hide');
  }

  function showMenuRules() {
    menuRulesOpen = true;
    menuMainEl.classList.add('hide');
    menuRulesEl.classList.remove('hide');
  }

  function showMenuMain() {
    menuRulesOpen = false;
    menuRulesEl.classList.add('hide');
    menuMainEl.classList.remove('hide');
  }

  function startFromMenu() {
    hideMenu();
    introVisible = true;
    introStep = 0;
    introEl.classList.remove('hide');
    renderIntro();
  }

  $('menuStart').addEventListener('click', startFromMenu);
  $('menuRules').addEventListener('click', showMenuRules);
  $('menuBack').addEventListener('click', showMenuMain);

  // ---------- 엔딩 ----------
  const endingEl = $('ending');
  const trueEndEl = $('trueend');

  function showEnding() {
    endingEl.classList.remove('hide');
  }

  function hideEnding() {
    endingEl.classList.add('hide');
  }

  function hideTrueEnd() {
    trueEndEl.classList.add('hide');
  }

  $('endingContinue').addEventListener('click', () => {
    startStory(performance.now());
  });

  $('trueendRestart').addEventListener('click', () => {
    hideTrueEnd();
    startGame();
  });

  // ---------- 입력 ----------
  window.addEventListener('keydown', (e) => {
    const code = e.code;
    initAudio();

    if (menuVisible) {
      if (code === 'Space' || code === 'Enter' || e.key === ' ' || e.key === 'Enter' || e.key === 'Spacebar') {
        e.preventDefault();
        if (menuRulesOpen) showMenuMain();
        else startFromMenu();
      }
      return;
    }

    if (introVisible) {
      if (code === 'Space' || code === 'Enter' || e.key === ' ' || e.key === 'Enter' || e.key === 'Spacebar') {
        e.preventDefault();
        advanceIntro();
      }
      return;
    }

    if (state.phase === 'story') {
      if (code === 'Space' || e.key === ' ' || e.key === 'Spacebar') {
        e.preventDefault();
        startMiniGame(performance.now());
      }
      return;
    }

    if (state.phase === 'minigame') {
      if (ARROW_CODES.has(code)) {
        e.preventDefault();
        HELD.add(code);
      }
      if (WASD_CODES.has(code)) HELD.add(code);
      return;
    }

    if (state.phase === 'miniresult') {
      if (code === 'Space' || e.key === ' ' || e.key === 'Spacebar' || code === 'KeyR' || (e.key || '').toLowerCase() === 'r') {
        e.preventDefault();
        hideTrueEnd();
        startGame();
      }
      return;
    }

    if (code === 'Space' || e.key === ' ' || e.key === 'Spacebar') {
      e.preventDefault();
      if (state.phase === 'ready') startGame();
      else if (state.phase === 'gameover') startStory(performance.now());
      return;
    }

    if (code.startsWith('Arrow')) e.preventDefault();

    const dir = eventDir(e);
    if (!dir) return;
    // 메인 게임은 위/아래만 사용
    if (dir === 'left' || dir === 'right') return;

    // 카운트다운 중에 미리 눌러도 입력을 놓치지 않도록 함께 받는다.
    if (state.phase !== 'countdown' && state.phase !== 'input') return;

    const player = eventPlayer(e);
    if (player && !state.picks[player]) state.picks[player] = dir;
  });

  window.addEventListener('keyup', (e) => {
    HELD.delete(e.code);
  });

  // ---------- 렌더링 ----------
  function render(now) {
    if (state.phase === 'story') {
      drawStory(now);
      return;
    }
    if (state.phase === 'minigame' || state.phase === 'miniresult') {
      drawMini(now);
      return;
    }
    if (state.phase === 'burst') {
      drawBackground();
      drawStand(0, 0);
      drawBurst(now);
      return;
    }
    drawMainScene(now);
  }

  // ---------- 메인 게임(2D 사이드뷰) ----------
  function drawMainScene(now) {
    drawSkyGround();
    drawClouds();
    drawScoreNumbers();

    let potOffY = 0;
    let shake = 0;
    let expression = 'idle';
    let rp = 0;

    if (state.phase === 'reveal' && state.result) {
      rp = clamp((now - state.phaseStart) / REVEAL_MS, 0, 1);
      const dir = state.result.kind === 'dodge' ? state.result.dodgeDir : state.result.throwDir;
      const p = easeOut(clamp(rp / 0.45, 0, 1));
      potOffY = (LANE_Y[dir] || 0) * p;
      if (state.result.kind === 'dodge') {
        expression = 'happy';
      } else {
        shake = Math.sin(rp * 80) * 6 * clamp((rp - 0.35) / 0.2, 0, 1);
        expression = rp > 0.42 ? 'ouch' : 'idle';
      }
    }

    // 바닥 고정 그림자
    ctx.fillStyle = 'rgba(0,0,0,0.12)';
    ctx.beginPath();
    ctx.ellipse(POT2.x, 344, 70, 13, 0, 0, Math.PI * 2);
    ctx.fill();

    drawHangingRig(potOffY);
    drawPot(POT2.x, POT2.y + potOffY, shake, expression, true);

    const throwDir = state.phase === 'reveal' && state.result ? state.result.throwDir : null;
    drawStudent(STU.x, STU.y, throwDir);

    drawMainHints();

    if (state.phase === 'reveal' && state.result) {
      drawSideBall(rp);
    }
  }

  // 바닥에 꽂힌 봉에 매달린 박
  function drawHangingRig(offsetY) {
    // 바닥 흙더미
    ctx.fillStyle = '#8a6a45';
    ctx.beginPath();
    ctx.ellipse(84, 344, 22, 8, 0, 0, Math.PI * 2);
    ctx.fill();

    // 기둥
    const poleGrad = ctx.createLinearGradient(76, 70, 92, 344);
    poleGrad.addColorStop(0, '#6aa0e0');
    poleGrad.addColorStop(1, '#24508c');
    ctx.strokeStyle = poleGrad;
    ctx.lineWidth = 16;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(84, 344);
    ctx.lineTo(84, 74);
    ctx.stroke();

    // 상단 가로대
    ctx.strokeStyle = '#2f6fb5';
    ctx.lineWidth = 13;
    ctx.beginPath();
    ctx.moveTo(84, 74);
    ctx.lineTo(150, 88);
    ctx.stroke();

    // 봉 끝 구슬
    ctx.fillStyle = '#f4f7fb';
    ctx.beginPath();
    ctx.arc(84, 72, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(20, 50, 90, 0.18)';
    ctx.lineWidth = 2;
    ctx.stroke();

    // 깃발 장식
    const bannerColors = ['#e23b2e', '#f2c521', '#f4f4f4', '#2f6fb5'];
    for (let i = 0; i < 4; i++) {
      const t = i / 3;
      const x = lerp(98, 146, t);
      const y = lerp(78, 87, t) + 3;
      ctx.fillStyle = bannerColors[i % bannerColors.length];
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + 12, y);
      ctx.lineTo(x + 6, y + 14);
      ctx.closePath();
      ctx.fill();
    }

    // 박을 매단 줄
    const bx = POT2.x;
    const by = POT2.y - 80 + offsetY;
    ctx.strokeStyle = '#e7e0cd';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(150, 88);
    ctx.quadraticCurveTo((150 + bx) / 2 + 4, (88 + by) / 2, bx, by);
    ctx.stroke();
  }

  function drawSkyGround() {
    const sky = ctx.createLinearGradient(0, 0, 0, 340);
    sky.addColorStop(0, '#7fc3f0');
    sky.addColorStop(1, '#d6efff');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, 340);

    // 언덕
    ctx.fillStyle = '#7fbf6a';
    ctx.beginPath();
    ctx.moveTo(0, 340);
    ctx.quadraticCurveTo(180, 300, 360, 340);
    ctx.quadraticCurveTo(540, 300, 720, 340);
    ctx.closePath();
    ctx.fill();

    // 운동장
    ctx.fillStyle = '#a9d98a';
    ctx.fillRect(0, 340, W, H - 340);
    ctx.fillStyle = '#8ecb6f';
    ctx.fillRect(0, 340, W, 10);
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    for (let i = 0; i < 6; i++) {
      ctx.fillRect(0, 372 + i * 11, W, 2);
    }
  }

  function drawClouds() {
    ctx.save();
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    const clouds = [
      [120, 70, 1], [320, 52, 0.8], [520, 92, 1.1], [640, 44, 0.7], [230, 108, 0.6],
    ];
    for (const [x, y, s] of clouds) {
      ctx.beginPath();
      ctx.ellipse(x, y, 34 * s, 16 * s, 0, 0, Math.PI * 2);
      ctx.ellipse(x + 26 * s, y + 4 * s, 24 * s, 12 * s, 0, 0, Math.PI * 2);
      ctx.ellipse(x - 26 * s, y + 5 * s, 22 * s, 11 * s, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawScoreNumbers() {
    ctx.save();
    ctx.textBaseline = 'alphabetic';
    ctx.textAlign = 'left';
    ctx.font = '900 46px system-ui, sans-serif';
    ctx.fillStyle = '#c0392b';
    ctx.fillText(String(state.pts.p2), 28, 66);
    ctx.textAlign = 'right';
    ctx.fillText(String(state.pts.p1), W - 28, 66);

    ctx.font = '700 13px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(30,48,66,0.6)';
    ctx.textAlign = 'left';
    ctx.fillText('박', 30, 84);
    ctx.textAlign = 'right';
    ctx.fillText('초등학생', W - 30, 84);
    ctx.restore();
  }

  function drawMainHints() {
    ctx.save();
    ctx.font = '700 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const hints = [
      { x: POT2.x, y: 54, t: '↑  ↓' },
      { x: STU.x - 10, y: STU.y - 140, t: 'W  S' },
    ];
    for (const h of hints) {
      ctx.fillStyle = 'rgba(255,255,255,0.72)';
      ctx.strokeStyle = 'rgba(120,150,170,0.32)';
      ctx.lineWidth = 1.5;
      roundRect(h.x - 34, h.y - 15, 68, 30, 15);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#5c7488';
      ctx.fillText(h.t, h.x, h.y + 1);
    }
    ctx.restore();
  }

  function drawSideBall(rp) {
    const r = state.result;
    const laneY = POT2.y + (LANE_Y[r.throwDir] || 0);
    const p = easeOut(clamp(rp / 0.55, 0, 1));
    const endX = r.kind === 'hit' ? POT2.x + 22 : -50;
    const bx = lerp(STU.x - 34, endX, p);
    const by = laneY;

    let alpha = 1;
    if (r.kind === 'dodge' && rp > 0.55) {
      alpha = clamp(1 - (rp - 0.55) / 0.3, 0, 1);
    }
    if (alpha > 0.01) drawBall(bx, by, alpha);

    if (r.kind === 'hit') {
      const ip = clamp((rp - 0.42) / 0.4, 0, 1);
      if (ip > 0 && ip < 1) {
        ctx.save();
        ctx.globalAlpha = 1 - ip;
        ctx.strokeStyle = '#ff8a3d';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(POT2.x, laneY, 18 + ip * 46, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }
  }

  function drawStudent(x, y, throwDir) {
    ctx.save();
    ctx.translate(x, y);

    // 그림자
    ctx.fillStyle = 'rgba(0,0,0,0.15)';
    ctx.beginPath();
    ctx.ellipse(0, 0, 28, 8, 0, 0, Math.PI * 2);
    ctx.fill();

    // 다리
    ctx.strokeStyle = '#3a4a5a';
    ctx.lineWidth = 8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-8, -28);
    ctx.lineTo(-10, -3);
    ctx.moveTo(8, -28);
    ctx.lineTo(10, -3);
    ctx.stroke();

    // 몸통
    ctx.fillStyle = '#f4f7fb';
    roundRect(-17, -66, 34, 40, 12);
    ctx.fill();
    ctx.fillStyle = '#2f6fb5';
    roundRect(-15, -32, 30, 14, 6);
    ctx.fill();

    // 머리
    ctx.fillStyle = '#f7d2ac';
    ctx.beginPath();
    ctx.arc(0, -82, 15, 0, Math.PI * 2);
    ctx.fill();

    // 머리카락
    ctx.fillStyle = '#3a2f2a';
    ctx.beginPath();
    ctx.arc(0, -86, 15.5, Math.PI * 1.02, Math.PI * 1.98);
    ctx.fill();

    // 눈 + 입
    ctx.fillStyle = '#2b3642';
    ctx.beginPath();
    ctx.arc(-7, -80, 2.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(6, -80, 2.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#a06a45';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, -74, 5, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();

    // 던지는 팔 + 공
    let hx = -24;
    let hy = -54;
    if (throwDir === 'up') {
      hx = -30;
      hy = -94;
    } else if (throwDir === 'down') {
      hx = -30;
      hy = -38;
    }
    ctx.strokeStyle = '#f7d2ac';
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-14, -58);
    ctx.lineTo(hx, hy);
    ctx.stroke();

    if (!throwDir) {
      ctx.fillStyle = '#f4f7fb';
      ctx.strokeStyle = '#c0392b';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(hx, hy, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    ctx.restore();
  }

  // ---------- 컷신/미니게임 렌더 ----------
  function drawStory(now) {
    drawBackground();
    const t = (now - state.phaseStart) / 1000;
    const morph = easeOut(clamp((t - 1.5) / 0.9, 0, 1));

    drawStand(0, 0);
    if (morph < 1) {
      ctx.save();
      ctx.globalAlpha = 1 - morph;
      drawPot(POT.x, POT.y, Math.sin(t * 26) * (1 - morph) * 3, 'ouch');
      ctx.restore();
    }
    if (morph > 0) {
      ctx.save();
      ctx.globalAlpha = morph;
      drawPac(POT.x, POT.y, 18 + morph * 16, 0, now);
      ctx.restore();
    }

    drawSpeech(t);
  }

  function drawSpeech(t) {
    const pop = easeOut(clamp(t / 0.35, 0, 1));
    const x = W / 2;
    const y = 46;
    const w = 430;
    const h = 104;

    ctx.save();
    ctx.translate(x, y + h / 2);
    ctx.scale(0.8 + pop * 0.2, 0.8 + pop * 0.2);
    ctx.translate(-x, -(y + h / 2));

    // 말풍선
    ctx.fillStyle = '#fffdf7';
    ctx.strokeStyle = '#e23b2e';
    ctx.lineWidth = 4;
    roundRect(x - w / 2, y, w, h, 22);
    ctx.fill();
    ctx.stroke();

    // 꼬리
    ctx.beginPath();
    ctx.moveTo(x - 26, y + h - 2);
    ctx.lineTo(x + 6, y + h - 2);
    ctx.lineTo(x - 14, y + h + 26);
    ctx.closePath();
    ctx.fillStyle = '#fffdf7';
    ctx.fill();
    ctx.strokeStyle = '#e23b2e';
    ctx.stroke();

    ctx.fillStyle = '#c0392b';
    ctx.font = '900 27px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('무슨 무승부야!!', x, y + 38);
    ctx.fillText('게임은 지금부터야!!', x, y + 74);

    ctx.restore();
  }

  function drawMini(now) {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#0b1226');
    g.addColorStop(1, '#111a30');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    // 벽
    ctx.save();
    ctx.shadowColor = 'rgba(70, 170, 255, 0.55)';
    ctx.shadowBlur = 12;
    ctx.fillStyle = '#173a66';
    for (const rect of MINI.obstacles) {
      roundRect(rect.x, rect.y, rect.w, rect.h, 10);
      ctx.fill();
    }
    ctx.restore();

    // 남은 시간 바
    const frac = clamp(MINI.timeLeft / MINI_DURATION, 0, 1);
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    roundRect(20, 16, W - 40, 10, 5);
    ctx.fill();
    ctx.fillStyle = frac > 0.3 ? '#3fbf6e' : '#e23b2e';
    roundRect(20, 16, (W - 40) * frac, 10, 5);
    ctx.fill();

    // 목숨 하트
    ctx.save();
    ctx.font = '20px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = i < MINI.lives ? '#ff6b8a' : 'rgba(255,255,255,0.18)';
      ctx.fillText('♥', 20 + i * 24, 46);
    }
    ctx.restore();

    drawPac(MINI.pac.x, MINI.pac.y, MINI.pac.r, Math.atan2(MINI.pac.dy, MINI.pac.dx), now);

    const blink = now < MINI.grace && Math.floor(now / 100) % 2 === 0;
    ctx.save();
    if (blink) ctx.globalAlpha = 0.4;
    drawPerson(MINI.principal.x, MINI.principal.y, MINI.principal.r, MINI.charIndex);
    ctx.restore();
  }

  const PAC_TASSELS = ['#e23b2e', '#f2c521', '#f4f4f4', '#6ba6e0'];

  function drawPac(x, y, r, angle, now) {
    const mouth = 0.16 + 0.14 * Math.abs(Math.sin(now * 0.01));
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);

    // 박 장식 술 (입 반대쪽/뒤)
    ctx.lineCap = 'round';
    for (let i = 0; i < 14; i++) {
      const a = Math.PI + (i / 13 - 0.5) * 1.9;
      const len = r * (1.0 + (i % 3) * 0.14);
      ctx.strokeStyle = PAC_TASSELS[i % PAC_TASSELS.length];
      ctx.lineWidth = Math.max(2, r * 0.13);
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * r * 0.62, Math.sin(a) * r * 0.62);
      ctx.lineTo(Math.cos(a) * len, Math.sin(a) * len);
      ctx.stroke();
    }

    // 파란 박 몸통 + 팩맨 입
    const grad = ctx.createRadialGradient(-r * 0.3, -r * 0.32, r * 0.08, 0, 0, r * 1.25);
    grad.addColorStop(0, '#6ba6e0');
    grad.addColorStop(0.6, '#2f6fb5');
    grad.addColorStop(1, '#1c4a82');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, r, mouth * Math.PI, (2 - mouth) * Math.PI);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = Math.max(1, r * 0.06);
    ctx.stroke();

    // 눈
    ctx.fillStyle = '#10263d';
    ctx.beginPath();
    ctx.arc(r * 0.06, -r * 0.52, r * 0.14, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  function drawPerson(x, y, r, index) {
    const c = MINI_CHARS[index] || MINI_CHARS[0];
    const headY = -r * 0.35;
    const headR = r * 0.78;

    ctx.save();
    ctx.translate(x, y);

    // 그림자
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.ellipse(0, r * 1.15, r * 0.95, r * 0.35, 0, 0, Math.PI * 2);
    ctx.fill();

    // 몸통
    ctx.fillStyle = c.suit;
    ctx.beginPath();
    ctx.moveTo(-r * 0.95, r * 1.15);
    ctx.quadraticCurveTo(-r * 0.85, r * 0.2, 0, r * 0.2);
    ctx.quadraticCurveTo(r * 0.85, r * 0.2, r * 0.95, r * 1.15);
    ctx.closePath();
    ctx.fill();

    // 셔츠
    ctx.fillStyle = c.accent;
    ctx.beginPath();
    ctx.moveTo(-r * 0.3, r * 0.28);
    ctx.lineTo(0, r * 0.72);
    ctx.lineTo(r * 0.3, r * 0.28);
    ctx.closePath();
    ctx.fill();

    // 넥타이
    if (c.tie) {
      ctx.fillStyle = '#c0392b';
      ctx.beginPath();
      ctx.moveTo(0, r * 0.42);
      ctx.lineTo(r * 0.14, r * 0.62);
      ctx.lineTo(0, r * 0.96);
      ctx.lineTo(-r * 0.14, r * 0.62);
      ctx.closePath();
      ctx.fill();
    }

    // 긴 머리(뒤)
    if (c.longHair) {
      ctx.fillStyle = c.hair;
      ctx.beginPath();
      ctx.arc(0, headY - r * 0.05, r * 0.98, 0, Math.PI * 2);
      ctx.fill();
    }

    // 머리
    ctx.fillStyle = c.skin;
    ctx.beginPath();
    ctx.arc(0, headY, headR, 0, Math.PI * 2);
    ctx.fill();

    // 앞머리
    ctx.fillStyle = c.hair;
    ctx.beginPath();
    ctx.arc(0, headY - r * 0.08, r * 0.82, Math.PI * 1.03, Math.PI * 1.97);
    ctx.fill();
    if (c.longHair) {
      for (const sx of [-r * 0.78, r * 0.78]) {
        ctx.beginPath();
        ctx.ellipse(sx, headY + r * 0.15, r * 0.16, r * 0.6, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 안경
    if (c.glasses) {
      ctx.strokeStyle = '#2b3a4a';
      ctx.lineWidth = Math.max(1.5, r * 0.12);
      for (const gx of [-r * 0.32, r * 0.32]) {
        ctx.beginPath();
        ctx.arc(gx, headY + r * 0.02, r * 0.24, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.moveTo(-r * 0.08, headY + r * 0.02);
      ctx.lineTo(r * 0.08, headY + r * 0.02);
      ctx.stroke();
    }

    // 눈 + 미소
    ctx.fillStyle = '#2b3642';
    for (const gx of [-r * 0.32, r * 0.32]) {
      ctx.beginPath();
      ctx.arc(gx, headY + r * 0.02, r * 0.08, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = '#a06a45';
    ctx.lineWidth = Math.max(1.5, r * 0.1);
    ctx.beginPath();
    ctx.arc(0, headY + r * 0.28, r * 0.3, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();

    ctx.restore();
  }

  function drawBackground() {
    const sky = ctx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, '#dff1ff');
    sky.addColorStop(1, '#f7fbff');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, H);

    ctx.fillStyle = '#bfe39a';
    ctx.beginPath();
    ctx.moveTo(0, H);
    ctx.lineTo(0, H - 70);
    ctx.quadraticCurveTo(W / 2, H - 110, W, H - 70);
    ctx.lineTo(W, H);
    ctx.closePath();
    ctx.fill();
  }

  function drawDirectionHints() {
    const hints = [
      { x: POT.x, y: POT.y - 168, t: 'W  ↑' },
      { x: POT.x, y: POT.y + 150, t: 'S  ↓' },
      { x: POT.x - 216, y: POT.y, t: 'A  ←' },
      { x: POT.x + 216, y: POT.y, t: 'D  →' },
    ];

    ctx.save();
    ctx.font = '700 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const h of hints) {
      const w = 66;
      ctx.fillStyle = 'rgba(255,255,255,0.72)';
      ctx.strokeStyle = 'rgba(120,150,170,0.35)';
      ctx.lineWidth = 1.5;
      roundRect(h.x - w / 2, h.y - 15, w, 30, 15);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#5c7488';
      ctx.fillText(h.t, h.x, h.y + 1);
    }
    ctx.restore();
  }

  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function drawBurst(now) {
    const t = (now - state.phaseStart) / 1000;

    // 위쪽 뚜껑이 열린다
    const lidP = easeOut(clamp(t / 0.45, 0, 1));
    const lidX = -20 * lidP;
    const lidY = -50 * lidP;
    const lidRot = -0.36 * lidP;

    // 아래쪽 그릇(반쪽 공)
    drawHalfBall(0, 0, 0, false, null);

    // 안쪽 어둠
    ctx.save();
    ctx.globalAlpha = lidP;
    ctx.fillStyle = '#123152';
    ctx.beginPath();
    ctx.ellipse(POT.x, POT.y + 2, 54, 11, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // 흰 천이 아래로 펼쳐진다
    drawBanner(t);

    // 열린 뚜껑
    drawHalfBall(lidX, lidY, lidRot, true, 'happy', -30);

    // 리본/색종이가 부드럽게 흩날린다
    const gravity = 520;
    const total = BURST_MS / 1000;
    for (const p of state.burstParticles) {
      const x = POT.x + p.vx * t;
      const y = POT.y + p.vy * t + 0.5 * gravity * t * t;
      const life = clamp((total - t) / 0.7, 0, 1);
      if (life <= 0) continue;

      ctx.save();
      ctx.globalAlpha = life;
      ctx.translate(x, y);
      ctx.rotate(p.rot + p.vr * t);
      ctx.fillStyle = p.color;
      if (p.kind === 'circle') {
        ctx.beginPath();
        ctx.arc(0, 0, p.size * 0.45, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === 'strip') {
        ctx.fillRect(-p.size * 0.14, -p.size * 0.6, p.size * 0.28, p.size * 1.2);
      } else {
        ctx.fillRect(-p.size * 0.5, -p.size * 0.32, p.size, p.size * 0.64);
      }
      ctx.restore();
    }
  }

  function drawBanner(t) {
    const p = easeOut(clamp((t - 0.15) / 0.6, 0, 1));
    if (p <= 0) return;

    const w = 76;
    const fullH = 196;
    const H = fullH * p;
    const cx = POT.x;
    const top = POT.y - 2;
    const wave = Math.sin(t * 7) * 3;

    ctx.save();

    // 천 본체
    ctx.beginPath();
    ctx.moveTo(cx - w / 2, top);
    ctx.quadraticCurveTo(cx - w / 2 - 6, top + H * 0.5, cx - w / 2 + wave, top + H);
    ctx.lineTo(cx + w / 2 + wave, top + H);
    ctx.quadraticCurveTo(cx + w / 2 + 6, top + H * 0.5, cx + w / 2, top);
    ctx.closePath();
    const cg = ctx.createLinearGradient(cx - w / 2, top, cx + w / 2, top);
    cg.addColorStop(0, '#e8e2d2');
    cg.addColorStop(0.45, '#fdfaf1');
    cg.addColorStop(1, '#e2dac8');
    ctx.fillStyle = cg;
    ctx.fill();
    ctx.strokeStyle = 'rgba(150,140,120,0.35)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // 윗부분 리본 끈
    ctx.strokeStyle = '#3fbf6e';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx - w / 2 + 8, top);
    ctx.quadraticCurveTo(cx - 20, top + 16, cx - 6, top + 6);
    ctx.stroke();
    ctx.strokeStyle = '#e23b2e';
    ctx.beginPath();
    ctx.moveTo(cx + w / 2 - 8, top);
    ctx.quadraticCurveTo(cx + 20, top + 16, cx + 6, top + 6);
    ctx.stroke();

    // 문구: 무승부!
    if (p > 0.5) {
      ctx.globalAlpha = clamp((p - 0.5) / 0.3, 0, 1);
      ctx.fillStyle = '#1b2a3a';
      ctx.font = '900 30px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const chars = ['무', '승', '부', '!'];
      const startY = top + 28;
      const gap = 32;
      for (let i = 0; i < chars.length; i++) {
        const cy = startY + i * gap;
        if (cy > top + H - 10) break;
        ctx.fillText(chars[i], cx + wave * 0.4, cy);
      }
    }

    ctx.restore();
  }

  function drawPotScene(now) {
    if (state.phase === 'burst') {
      drawStand(0, 0);
      drawBurst(now);
      return;
    }

    let offsetX = 0;
    let offsetY = 0;
    let shake = 0;
    let expression = 'idle';

    if (state.phase === 'reveal' && state.result) {
      const rp = clamp((now - state.phaseStart) / REVEAL_MS, 0, 1);

      if (state.result.kind === 'dodge') {
        const dv = DIRS[state.result.dodgeDir];
        const p = easeOut(clamp(rp / 0.45, 0, 1));
        offsetX = dv.x * 80 * p;
        offsetY = dv.y * 66 * p;
        expression = 'happy';
      } else {
        const dv = DIRS[state.result.throwDir];
        const p = easeOut(clamp(rp / 0.45, 0, 1));
        offsetX = dv.x * 75 * p;
        offsetY = dv.y * 60 * p;
        shake = Math.sin(rp * 80) * 6 * clamp((rp - 0.35) / 0.2, 0, 1);
        expression = rp > 0.42 ? 'ouch' : 'idle';
      }
    }

    drawStand(offsetX, offsetY);
    drawPot(POT.x + offsetX, POT.y + offsetY, shake, expression);

    if (state.phase === 'reveal' && state.result) {
      drawReveal(now);
    }
  }

  // 긴 봉(설치대)과 공을 매단 줄
  function drawStand(offsetX, offsetY) {
    // 기둥
    const poleGrad = ctx.createLinearGradient(60, 60, 110, 432);
    poleGrad.addColorStop(0, '#6aa0e0');
    poleGrad.addColorStop(1, '#24508c');
    ctx.strokeStyle = poleGrad;
    ctx.lineWidth = 16;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(60, 432);
    ctx.lineTo(92, 60);
    ctx.stroke();

    // 위쪽 가로대
    ctx.strokeStyle = '#2f6fb5';
    ctx.lineWidth = 13;
    ctx.beginPath();
    ctx.moveTo(92, 60);
    ctx.lineTo(296, 74);
    ctx.stroke();

    // 봉 끝의 흰 구슬
    ctx.fillStyle = '#f4f7fb';
    ctx.beginPath();
    ctx.arc(92, 58, 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(20, 50, 90, 0.18)';
    ctx.lineWidth = 2;
    ctx.stroke();

    // 공까지 이어지는 줄
    const bx = POT.x + offsetX;
    const by = POT.y - 84 + offsetY;
    ctx.strokeStyle = '#e7e0cd';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(296, 74);
    ctx.quadraticCurveTo((296 + bx) / 2 + 6, (74 + by) / 2, bx, by);
    ctx.stroke();

    // 가로대에 달린 깃발 장식
    const bannerColors = ['#e23b2e', '#f2c521', '#2f6fb5', '#f4f4f4'];
    for (let i = 0; i < 5; i++) {
      const t = i / 4;
      const x = lerp(160, 286, t);
      const y = lerp(65, 73, t) + 4;
      ctx.fillStyle = bannerColors[i % bannerColors.length];
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + 14, y);
      ctx.lineTo(x + 7, y + 16);
      ctx.closePath();
      ctx.fill();
    }
  }

  function drawPot(x, y, shake, expression, noShadow) {
    ctx.save();
    ctx.translate(x + shake, y);

    // 그림자
    if (!noShadow) {
      ctx.fillStyle = 'rgba(0,0,0,0.12)';
      ctx.beginPath();
      ctx.ellipse(0, 98, 76, 15, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    drawBallLocal(78, expression);

    ctx.restore();
  }

  function drawBallLocal(R, expression, faceY) {
    faceY = faceY || 0;
    // 파란 공 몸통
    const grad = ctx.createRadialGradient(-30, -36, 10, 0, 0, R * 1.4);
    grad.addColorStop(0, '#6ba6e0');
    grad.addColorStop(0.55, '#2f6fb5');
    grad.addColorStop(1, '#1c4a82');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, R, 0, Math.PI * 2);
    ctx.fill();

    // 광택
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.beginPath();
    ctx.ellipse(-28, -32, 18, 30, -0.5, 0, Math.PI * 2);
    ctx.fill();

    // 상단 밴드
    ctx.strokeStyle = '#e9edf2';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.arc(0, 0, R - 7, Math.PI * 1.18, Math.PI * 1.82);
    ctx.stroke();

    // 알록달록한 술 장식
    drawTassels(R);

    // 색종이 점
    drawConfetti();

    // 표정
    if (expression) {
      ctx.save();
      ctx.translate(0, faceY);
      drawFace(expression);
      ctx.restore();
    }
  }

  // 공의 위/아래 반쪽을 잘라 그린다.
  function drawHalfBall(offsetX, offsetY, rot, top, expression, faceY) {
    const R = 78;
    ctx.save();
    ctx.translate(POT.x + offsetX, POT.y + offsetY);
    if (rot) ctx.rotate(rot);
    ctx.beginPath();
    ctx.arc(0, 0, R, 0, Math.PI * 2);
    ctx.clip();
    ctx.beginPath();
    ctx.rect(-R - 2, top ? -R - 2 : 0, 2 * R + 4, R + 2);
    ctx.clip();
    drawBallLocal(R, expression, faceY);
    ctx.restore();
  }

  const TASSELS = [
    { a: -Math.PI / 2, spread: 1.2, n: 22, colors: ['#e23b2e', '#f4f4f4', '#f2c521'] },
    { a: -Math.PI * 0.76, spread: 0.95, n: 18, colors: ['#f4f4f4', '#2f6fb5', '#e23b2e'] },
    { a: -Math.PI * 0.24, spread: 0.95, n: 18, colors: ['#f2c521', '#f4f4f4', '#e23b2e'] },
    { a: Math.PI, spread: 0.9, n: 15, colors: ['#e23b2e', '#f2c521'] },
    { a: 0, spread: 0.9, n: 15, colors: ['#f2c521', '#e23b2e'] },
  ];

  const frac = (v) => v - Math.floor(v);

  function drawTassels(R) {
    ctx.save();
    ctx.lineCap = 'round';
    for (const cl of TASSELS) {
      for (let i = 0; i < cl.n; i++) {
        const t = cl.n === 1 ? 0 : i / (cl.n - 1) - 0.5;
        const ang = cl.a + t * cl.spread;
        const j1 = frac(Math.sin((i + 1) * 12.9898 + cl.a) * 43758.5453);
        const j2 = frac(Math.sin((i + 1) * 78.233 + cl.a) * 12543.123);
        const r0 = R * 0.56;
        const r1 = R * (0.98 + j1 * 0.28);
        const bend = t * 0.26 + (j2 - 0.5) * 0.16;
        const x0 = Math.cos(ang) * r0;
        const y0 = Math.sin(ang) * r0;
        const xm = Math.cos(ang + bend * 0.5) * ((r0 + r1) / 2);
        const ym = Math.sin(ang + bend * 0.5) * ((r0 + r1) / 2);
        const x1 = Math.cos(ang + bend) * r1;
        const y1 = Math.sin(ang + bend) * r1;
        const color = cl.colors[i % cl.colors.length];
        const width = 6 + j2 * 3.5;
        ctx.strokeStyle = color;
        ctx.lineWidth = width;
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.quadraticCurveTo(xm, ym, x1, y1);
        ctx.stroke();
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(x1, y1, width * 0.45, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  function drawConfetti() {
    const dots = [
      [-52, -50, '#f2c521'], [56, -44, '#e23b2e'], [60, 32, '#f4f4f4'],
      [-60, 34, '#f4f4f4'], [-14, -70, '#f4f4f4'], [36, -66, '#2f6fb5'],
    ];
    for (const [dx, dy, color] of dots) {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(dx, dy, 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawFace(expression) {
    ctx.save();
    ctx.strokeStyle = '#10263d';
    ctx.fillStyle = '#10263d';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';

    // 볼터치
    ctx.fillStyle = 'rgba(255,120,120,0.35)';
    for (const cx of [-42, 42]) {
      ctx.beginPath();
      ctx.arc(cx, 20, 8, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#10263d';
    ctx.strokeStyle = '#10263d';

    if (expression === 'ouch') {
      // X 눈
      for (const ex of [-20, 20]) {
        ctx.beginPath();
        ctx.moveTo(ex - 6, 0);
        ctx.lineTo(ex + 6, 12);
        ctx.moveTo(ex + 6, 0);
        ctx.lineTo(ex - 6, 12);
        ctx.stroke();
      }
      // 벌린 입
      ctx.beginPath();
      ctx.ellipse(0, 32, 10, 13, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (expression === 'happy') {
      // 웃는 눈
      for (const ex of [-20, 20]) {
        ctx.beginPath();
        ctx.arc(ex, 8, 7, Math.PI * 1.15, Math.PI * 1.85);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(0, 24, 13, 0.15 * Math.PI, 0.85 * Math.PI);
      ctx.stroke();
    } else {
      // 기본 눈
      for (const ex of [-20, 20]) {
        ctx.beginPath();
        ctx.arc(ex, 6, 5.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.beginPath();
      ctx.arc(0, 26, 10, 0.2 * Math.PI, 0.8 * Math.PI);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawReveal(now) {
    const r = state.result;
    const rp = clamp((now - state.phaseStart) / REVEAL_MS, 0, 1);
    const dv = DIRS[r.throwDir];

    // 공은 선택한 "던지는 방향"으로 날아간다. (W = 위쪽)
    const startX = POT.x - dv.x * 30;
    const startY = POT.y - dv.y * 30;
    const endX = POT.x + dv.x * 110;
    const endY = POT.y + dv.y * 110;

    const p = easeOut(clamp(rp / 0.5, 0, 1));
    const bx = lerp(startX, endX, p);
    const by = lerp(startY, endY, p);

    let alpha = 1;
    if (rp > 0.5) alpha = clamp(1 - (rp - 0.5) / 0.25, 0, 1);

    if (alpha > 0.01) drawBall(bx, by, alpha);

    // 명중 이펙트
    if (r.kind === 'hit') {
      const ip = clamp((rp - 0.4) / 0.35, 0, 1);
      if (ip > 0 && ip < 1) {
        ctx.save();
        ctx.globalAlpha = 1 - ip;
        ctx.strokeStyle = '#ff8a3d';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(POT.x + dv.x * 75, POT.y + dv.y * 60, 20 + ip * 55, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }
  }

  function drawBall(x, y, alpha) {
    ctx.save();
    ctx.globalAlpha = alpha;

    const g = ctx.createRadialGradient(x - 5, y - 5, 2, x, y, 15);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(1, '#dfe7ec');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, 14, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#c0392b';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(x, y, 14, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x, y, 14, -1.1, 1.1);
    ctx.stroke();

    ctx.restore();
  }

  // ---------- 시작 ----------
  function buildDots() {
    for (const p of ['p1', 'p2']) {
      const wrap = $('dots-' + p);
      for (let i = 0; i < GAME_POINT; i++) {
        const d = document.createElement('div');
        d.className = 'dot';
        wrap.appendChild(d);
      }
    }
  }

  // ---------- 사운드 (Web Audio) ----------
  let audioCtx = null;

  function initAudio() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!audioCtx && AC) audioCtx = new AC();
    if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
    return audioCtx;
  }

  function playHitSound() {
    const ac = initAudio();
    if (!ac) return;
    const t = ac.currentTime;

    // 낮게 떨어지는 타격음
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(190, t);
    osc.frequency.exponentialRampToValueAtTime(60, t + 0.18);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.5, t + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
    osc.connect(gain).connect(ac.destination);
    osc.start(t);
    osc.stop(t + 0.24);

    // 짧은 노이즈(퍽)
    const dur = 0.12;
    const buffer = ac.createBuffer(1, Math.floor(ac.sampleRate * dur), ac.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / data.length, 2);
    }
    const src = ac.createBufferSource();
    src.buffer = buffer;
    const ng = ac.createGain();
    ng.gain.value = 0.22;
    const bp = ac.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1200;
    bp.Q.value = 1;
    src.connect(bp).connect(ng).connect(ac.destination);
    src.start(t);
  }

  function playEatSound() {
    const ac = initAudio();
    if (!ac) return;
    const t = ac.currentTime;

    // 와카와카 느낌의 두 번 치는 소리
    for (let i = 0; i < 2; i++) {
      const start = t + i * 0.12;
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = 'square';
      const f0 = i === 0 ? 520 : 380;
      osc.frequency.setValueAtTime(f0, start);
      osc.frequency.exponentialRampToValueAtTime(f0 * 0.5, start + 0.1);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.16, start + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.1);
      osc.connect(gain).connect(ac.destination);
      osc.start(start);
      osc.stop(start + 0.11);
    }
  }

  buildDots();
  updateScoreboard();
  updateHud(performance.now());

  function loop(now) {
    update(now);
    render(now);
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);

  // rAF가 백그라운드/비활성 창에서 멈춰도 게임 진행은 계속되도록 보완.
  setInterval(() => update(performance.now()), 100);
})();
