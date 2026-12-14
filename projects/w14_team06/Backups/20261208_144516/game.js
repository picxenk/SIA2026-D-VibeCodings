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
  const GAME_POINT = 3;
  const COUNTDOWN_MS = 2400;
  const INPUT_MS = 1800;
  const REVEAL_MS = 1500;
  const BURST_MS = 2400;

  const DIRS = {
    up: { x: 0, y: -1 },
    down: { x: 0, y: 1 },
    left: { x: -1, y: 0 },
    right: { x: 1, y: 0 },
  };
  const ARROW = { up: '↑', down: '↓', left: '←', right: '→' };
  const DIR_KEYS = ['up', 'down', 'left', 'right'];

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

  const $ = (id) => document.getElementById(id);
  const statusEl = $('status');
  const hintEl = $('hint');

  const throwerPlayer = () => (state.roles.p1 === 'thrower' ? 'p1' : 'p2');
  const potPlayer = () => (state.roles.p1 === 'pot' ? 'p1' : 'p2');

  // ---------- 게임 진행 ----------
  function startGame() {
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
    const throwDir = state.picks[t];
    const dodgeDir = state.picks[p];
    const hit = throwDir === dodgeDir;

    state.result = { kind: hit ? 'hit' : 'dodge', throwDir, dodgeDir, thrower: t, pot: p };

    if (hit) {
      state.hitsTaken = Math.min(state.hitsTaken + 1, GAME_POINT);
      state.pts[t] += 1;
    } else {
      state.pts[p] += 1;
    }

    state.phase = 'reveal';
    state.phaseStart = now;
    updateScoreboard();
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

    state.phase = 'gameover';
    state.phaseStart = now;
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
        state.phase = 'gameover';
        state.phaseStart = now;
      }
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

    if (state.phase === 'burst') return '박이 열렸다! 종강이다!';

    if (state.phase === 'reveal' && state.result) {
      const r = state.result;
      const tp = r.thrower === 'p1' ? 'P1' : 'P2';
      const pp = r.pot === 'p1' ? 'P1' : 'P2';
      const line = `${tp} ${ARROW[r.throwDir]} · ${pp} ${ARROW[r.dodgeDir]}`;
      return r.kind === 'hit' ? `${line} → 박이 맞았다!` : `${line} → 박이 피했다!`;
    }

    if (state.phase === 'gameover') {
      const winner = state.pts.p1 >= GAME_POINT ? '플레이어 1' : '플레이어 2';
      return `${winner} 승리!`;
    }
    return '';
  }

  function hintText() {
    if (state.phase === 'ready') return 'P1은 W A S D · P2는 방향키로 방향을 고릅니다';
    if (state.phase === 'gameover') return '스페이스: 같은 역할로 다시 · R: 역할 바꿔 다시';
    if (state.phase === 'input') return '두 사람 모두 방향을 하나씩 누르세요';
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

  let introVisible = true;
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

  // ---------- 입력 ----------
  window.addEventListener('keydown', (e) => {
    const code = e.code;

    if (introVisible) {
      if (code === 'Space' || code === 'Enter' || e.key === ' ' || e.key === 'Enter' || e.key === 'Spacebar') {
        e.preventDefault();
        advanceIntro();
      }
      return;
    }

    if (code === 'Space' || e.key === ' ' || e.key === 'Spacebar') {
      e.preventDefault();
      if (state.phase === 'ready' || state.phase === 'gameover') startGame();
      return;
    }

    if (code.startsWith('Arrow')) e.preventDefault();

    if ((code === 'KeyR' || (e.key || '').toLowerCase() === 'r') && state.phase === 'gameover') {
      state.roles = { p1: state.roles.p2, p2: state.roles.p1 };
      startGame();
      return;
    }

    const dir = eventDir(e);
    if (!dir) return;

    // 카운트다운 중에 미리 눌러도 입력을 놓치지 않도록 함께 받는다.
    if (state.phase !== 'countdown' && state.phase !== 'input') return;

    const player = eventPlayer(e);
    if (player && !state.picks[player]) state.picks[player] = dir;
  });

  // ---------- 렌더링 ----------
  function render(now) {
    drawBackground();
    drawDirectionHints();
    drawPotScene(now);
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

    // 문구: 종강이다!
    if (p > 0.5) {
      ctx.globalAlpha = clamp((p - 0.5) / 0.3, 0, 1);
      ctx.fillStyle = '#1b2a3a';
      ctx.font = '900 30px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const chars = ['종', '강', '이', '다', '!'];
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

  function drawPot(x, y, shake, expression) {
    ctx.save();
    ctx.translate(x + shake, y);

    // 그림자
    ctx.fillStyle = 'rgba(0,0,0,0.12)';
    ctx.beginPath();
    ctx.ellipse(0, 98, 76, 15, 0, 0, Math.PI * 2);
    ctx.fill();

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
