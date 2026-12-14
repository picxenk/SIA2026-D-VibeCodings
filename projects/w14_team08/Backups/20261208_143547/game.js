(() => {
  'use strict';

  /* ============================================================
     기본 설정
     ============================================================ */
  const W = 960;
  const H = 640;
  const WALL_H = 118;

  const FLOOR = { left: 30, right: W - 30, top: 170, bottom: H - 22 };
  const DESK = { x: 352, y: 200, w: 256, h: 62 };
  const WIN = { xMin: 402, xMax: 558, y: 268 };

  const PLAYER_SPEED = 172;
  const START_P1 = { x: 350, y: 576 };
  const START_P2 = { x: 610, y: 576 };

  const SAFE_MIN = 1.15;
  const SAFE_MAX = 2.05;
  const WARN_DUR = 0.36;
  const WATCH_MIN = 0.75;
  const WATCH_MAX = 1.35;

  const FONT =
    'system-ui, -apple-system, "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';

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
    caughtFlash: 0,
    shake: 0,
    wins: { p1: 0, p2: 0 },
    winner: null,
    effects: [],
    players: [],
    proctor: { phase: 'safe', timer: 1.6, face: 0 },
  };

  const keys = new Set();

  const rand = (a, b) => a + Math.random() * (b - a);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  /* ============================================================
     오디오 (외부 파일 없이 WebAudio만 사용)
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
      /* 오디오 실패는 게임 진행에 영향 없음 */
    }
  }

  function playWarningCue() {
    tone(680, 0.06, 'square', 0.045);
    tone(900, 0.06, 'square', 0.045, 0.085);
  }

  function playWatchCue() {
    tone(170, 0.16, 'sawtooth', 0.055);
  }

  function playCatchCue() {
    tone(150, 0.12, 'square', 0.09);
    tone(92, 0.22, 'sawtooth', 0.08, 0.1);
  }

  function playWinCue() {
    [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.16, 'sine', 0.06, i * 0.09));
  }

  function updateMuteButton() {
    ui.mute.textContent = state.soundOn ? '🔊' : '🔇';
    ui.mute.setAttribute(
      'aria-label',
      state.soundOn ? '소리 끄기' : '소리 켜기'
    );
  }

  /* ============================================================
     플레이어 / 입력
     ============================================================ */
  function makePlayer(id, start) {
    return {
      id,
      label: id.toUpperCase(),
      color: id === 'p1' ? '#4da3ff' : '#ff6b6b',
      x: start.x,
      y: start.y,
      startX: start.x,
      startY: start.y,
      catches: 0,
      caughtThisWatch: false,
      moving: false,
    };
  }

  function axes(id) {
    let x = 0;
    let y = 0;
    if (id === 'p1') {
      if (keys.has('KeyA')) x -= 1;
      if (keys.has('KeyD')) x += 1;
      if (keys.has('KeyW')) y -= 1;
      if (keys.has('KeyS')) y += 1;
    } else {
      if (keys.has('ArrowLeft')) x -= 1;
      if (keys.has('ArrowRight')) x += 1;
      if (keys.has('ArrowUp')) y -= 1;
      if (keys.has('ArrowDown')) y += 1;
    }
    if (x !== 0 && y !== 0) {
      const inv = Math.SQRT1_2;
      x *= inv;
      y *= inv;
    }
    return { x, y };
  }

  window.addEventListener('keydown', (e) => {
    if (
      e.code === 'ArrowUp' ||
      e.code === 'ArrowDown' ||
      e.code === 'ArrowLeft' ||
      e.code === 'ArrowRight' ||
      e.code === 'Space'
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
        return;
      }
    }

    if (
      state.mode === 'menu' &&
      !e.repeat &&
      (e.code === 'Enter' || e.code === 'Space')
    ) {
      startRound();
      return;
    }

    if (!e.repeat) keys.add(e.code);
  });

  window.addEventListener('keyup', (e) => {
    keys.delete(e.code);
  });

  window.addEventListener('blur', () => {
    keys.clear();
  });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) keys.clear();
  });

  /* ============================================================
     라운드 진행
     ============================================================ */
  function startRound() {
    ensureAudio();
    state.mode = 'playing';
    state.roundId += 1;
    state.elapsed = 0;
    state.winner = null;
    state.caughtFlash = 0;
    state.shake = 0;
    state.effects.length = 0;
    state.players = [makePlayer('p1', START_P1), makePlayer('p2', START_P2)];
    state.proctor = { phase: 'safe', timer: 1.6, face: 0 };
    keys.clear();

    ui.menu.classList.add('hidden');
    ui.result.classList.add('hidden');
  }

  function endRound(player) {
    if (state.mode !== 'playing') return;
    state.mode = 'over';
    state.winner = player;
    state.wins[player.id] += 1;
    state.shake = 6;

    addEffect(player.x, player.y - 26, '만점!', '#ffd166', 1.5);
    playWinCue();

    const round = state.roundId;
    window.setTimeout(() => {
      if (state.mode === 'over' && state.roundId === round) {
        showResult(player);
      }
    }, 700);
  }

  function showResult(player) {
    const other = state.players.find((p) => p.id !== player.id);
    ui.resultTitle.textContent = `${player.label} 만점!`;
    ui.resultBody.textContent =
      `${player.label}이(가) 먼저 정답을 제출했습니다. ` +
      `적발 ${player.label} ${player.catches}회 · ${other.label} ${other.catches}회`;
    ui.resultFoot.textContent =
      `현재 전적 · P1 ${state.wins.p1} : ${state.wins.p2} P2`;
    ui.result.classList.remove('hidden');
  }

  /* ============================================================
     업데이트
     ============================================================ */
  function updateProctor(dt) {
    const pr = state.proctor;
    pr.timer -= dt;

    if (pr.timer <= 0) {
      if (pr.phase === 'safe') {
        pr.phase = 'warning';
        pr.timer = WARN_DUR;
        playWarningCue();
      } else if (pr.phase === 'warning') {
        pr.phase = 'watch';
        pr.timer = rand(WATCH_MIN, WATCH_MAX);
        for (const p of state.players) p.caughtThisWatch = false;
        playWatchCue();
      } else {
        pr.phase = 'safe';

        // 가까워질수록 안전 시간이 짧아지고 감시 시간이 길어진다 (양쪽 공통 조건)
        const closest = Math.min(...state.players.map((p) => p.y));
        const closeness = clamp((START_P1.y - closest) / (START_P1.y - WIN.y), 0, 1);
        pr.timer = rand(
          SAFE_MIN - 0.45 * closeness,
          SAFE_MAX - 0.65 * closeness
        );

        for (const p of state.players) p.caughtThisWatch = false;
        tone(520, 0.05, 'sine', 0.03);
      }
    }

    const target = pr.phase === 'safe' ? 0 : 1;
    pr.face += (target - pr.face) * Math.min(1, dt * 16);
  }

  function updatePlayers(dt) {
    const pr = state.proctor;

    for (const p of state.players) {
      let moving = false;

      if (!p.caughtThisWatch) {
        const a = axes(p.id);
        if (a.x !== 0 || a.y !== 0) {
          const nx = clamp(p.x + a.x * PLAYER_SPEED * dt, FLOOR.left, FLOOR.right);
          const ny = clamp(p.y + a.y * PLAYER_SPEED * dt, FLOOR.top, FLOOR.bottom);
          moving = Math.abs(nx - p.x) + Math.abs(ny - p.y) > 0.001;
          p.x = nx;
          p.y = ny;
        }
      }

      p.moving = moving;

      // 감시 중 움직이면 적발
      if (pr.phase === 'watch' && moving) {
        catchPlayer(p);
        continue;
      }

      // 제출 지점 도달 → 승리
      if (
        p.y <= WIN.y &&
        p.x >= WIN.xMin &&
        p.x <= WIN.xMax &&
        state.mode === 'playing'
      ) {
        endRound(p);
        return;
      }
    }
  }

  function catchPlayer(p) {
    const ox = p.x;
    const oy = p.y;

    p.catches += 1;
    p.caughtThisWatch = true;
    p.moving = false;
    p.x = p.startX;
    p.y = p.startY;

    state.shake = 11;
    state.caughtFlash = 0.42;

    addEffect(ox, oy - 14, '적발!', '#ff5a5a', 1.1);
    playCatchCue();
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

  /* ============================================================
     렌더링
     ============================================================ */
  const floorPapers = [
    { x: 120, y: 268, a: -0.3 },
    { x: 206, y: 470, a: 0.22 },
    { x: 762, y: 322, a: 0.4 },
    { x: 828, y: 520, a: -0.2 },
    { x: 148, y: 600, a: 0.1 },
    { x: 700, y: 592, a: -0.42 },
  ];

  function drawRoom() {
    // 벽
    ctx.fillStyle = '#efe4cf';
    ctx.fillRect(0, 0, W, WALL_H);

    // 벽 하단 몰딩
    ctx.fillStyle = '#cdbb9c';
    ctx.fillRect(0, WALL_H - 9, W, 9);

    // 칠판
    ctx.fillStyle = '#24352c';
    roundRect(290, 14, 380, 86, 8);
    ctx.fill();
    ctx.strokeStyle = '#8a6a3f';
    ctx.lineWidth = 6;
    roundRect(290, 14, 380, 86, 8);
    ctx.stroke();

    drawBoardText();

    // 바닥
    const g = ctx.createLinearGradient(0, WALL_H, 0, H);
    g.addColorStop(0, '#e3d0af');
    g.addColorStop(1, '#c9ae84');
    ctx.fillStyle = g;
    ctx.fillRect(0, WALL_H, W, H - WALL_H);

    // 마루 결
    ctx.strokeStyle = 'rgba(120, 90, 55, 0.12)';
    ctx.lineWidth = 2;
    for (let y = WALL_H + 42; y < H; y += 46) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
      ctx.stroke();
    }

    // 벽 그림자
    const shade = ctx.createLinearGradient(0, WALL_H, 0, WALL_H + 36);
    shade.addColorStop(0, 'rgba(70, 45, 20, 0.18)');
    shade.addColorStop(1, 'rgba(70, 45, 20, 0)');
    ctx.fillStyle = shade;
    ctx.fillRect(0, WALL_H, W, 36);

    // 바닥 시험지
    for (const paper of floorPapers) {
      ctx.save();
      ctx.translate(paper.x, paper.y);
      ctx.rotate(paper.a);
      ctx.fillStyle = 'rgba(255, 253, 246, 0.5)';
      roundRect(-15, -10, 30, 20, 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(80, 60, 35, 0.18)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(-9, -3);
      ctx.lineTo(9, -3);
      ctx.moveTo(-9, 2);
      ctx.lineTo(6, 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawBoardText() {
    const pr = state.proctor;
    let main = '무궁화 꽃이 피었습니다';
    let sub = '지금은 움직여도 좋아요';
    let color = 'rgba(232, 244, 235, 0.92)';
    let subColor = 'rgba(232, 244, 235, 0.55)';

    if (state.mode !== 'menu') {
      if (pr.phase === 'warning') {
        main = '돌아본다!';
        sub = '곧 감시 시작';
        color = '#ffd166';
        subColor = 'rgba(255, 209, 102, 0.65)';
      } else if (pr.phase === 'watch') {
        main = '감시 중 · 멈춰!';
        sub = '움직이면 적발';
        color = '#ff7b7b';
        subColor = 'rgba(255, 123, 123, 0.7)';
      }
    }

    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    font(700, 22);
    ctx.fillStyle = color;
    ctx.fillText(main, W / 2, 52);
    font(600, 13);
    ctx.fillStyle = subColor;
    ctx.fillText(sub, W / 2, 80);
  }

  function drawDesk() {
    const pulse = 0.5 + 0.5 * Math.sin(state.elapsed * 3);
    const cx = (WIN.xMin + WIN.xMax) / 2;
    const cy = DESK.y + DESK.h / 2;

    // 제출 지점 빛
    const glow = ctx.createRadialGradient(cx, cy, 8, cx, cy, 150);
    glow.addColorStop(0, `rgba(255, 209, 102, ${0.26 + 0.14 * pulse})`);
    glow.addColorStop(1, 'rgba(255, 209, 102, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(cx - 170, cy - 120, 340, 240);

    // 책상
    ctx.fillStyle = '#8a5a34';
    roundRect(DESK.x, DESK.y, DESK.w, DESK.h, 12);
    ctx.fill();

    ctx.fillStyle = '#a9713f';
    roundRect(DESK.x + 6, DESK.y + 5, DESK.w - 12, 25, 8);
    ctx.fill();

    // 정답지 더미
    ctx.save();
    ctx.translate(cx, DESK.y + 19);
    for (let i = 0; i < 3; i += 1) {
      ctx.save();
      ctx.rotate(-0.16 + i * 0.16);
      ctx.fillStyle = '#f7f4ea';
      roundRect(-23, -13, 46, 26, 3);
      ctx.fill();
      ctx.strokeStyle = 'rgba(90, 60, 20, 0.18)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();

    // 라벨
    ctx.fillStyle = 'rgba(20, 14, 6, 0.6)';
    roundRect(cx - 52, DESK.y + DESK.h - 20, 104, 22, 11);
    ctx.fill();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    font(700, 12);
    ctx.fillStyle = '#ffe6a8';
    ctx.fillText('정답 제출', cx, DESK.y + DESK.h - 9);
    ctx.textBaseline = 'alphabetic';
  }

  function drawProctor() {
    const pr = state.proctor;
    const x = W / 2;
    const headY = 120;
    const f = clamp(pr.face, 0, 1);

    // 바닥 그림자
    ctx.fillStyle = 'rgba(60, 40, 20, 0.18)';
    ctx.beginPath();
    ctx.ellipse(x, 206, 52, 10, 0, 0, Math.PI * 2);
    ctx.fill();

    // 몸통
    ctx.fillStyle = '#3a4d6e';
    roundRect(x - 42, 146, 84, 60, 16);
    ctx.fill();

    // 목
    ctx.fillStyle = '#e7b98f';
    ctx.fillRect(x - 9, 136, 18, 14);

    // 머리 (피부)
    ctx.fillStyle = '#f3c9a3';
    circle(x, headY, 26);
    ctx.fill();

    // 뒤통수 머리카락 (face=0 이면 가득, face=1 이면 사라짐)
    if (f < 0.99) {
      ctx.globalAlpha = 1 - f;
      ctx.fillStyle = '#2d221a';
      circle(x, headY, 27);
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
      circle(x - 7, headY - 8, 6);
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    // 앞머리
    ctx.fillStyle = '#2d221a';
    ctx.beginPath();
    ctx.arc(x, headY, 27, Math.PI * 1.04, Math.PI * 1.96);
    ctx.fill();

    // 얼굴 (돌아볼수록 나타남)
    const fa = clamp((f - 0.12) / 0.88, 0, 1);
    if (fa > 0.01) {
      ctx.globalAlpha = fa;

      // 눈
      ctx.fillStyle = '#26303f';
      circle(x - 10, headY - 1, 3);
      ctx.fill();
      circle(x + 10, headY - 1, 3);
      ctx.fill();

      // 눈썹
      ctx.strokeStyle = '#4a3523';
      ctx.lineWidth = 2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x - 16, headY - 9);
      ctx.lineTo(x - 5, headY - 8);
      ctx.moveTo(x + 5, headY - 8);
      ctx.lineTo(x + 16, headY - 9);
      ctx.stroke();

      // 안경
      ctx.strokeStyle = '#1b2430';
      ctx.lineWidth = 2.4;
      circle(x - 10, headY - 1, 8);
      ctx.stroke();
      circle(x + 10, headY - 1, 8);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x - 2, headY - 1);
      ctx.lineTo(x + 2, headY - 1);
      ctx.stroke();

      // 입
      ctx.strokeStyle = '#9c6350';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x - 6, headY + 14);
      ctx.lineTo(x + 6, headY + 14);
      ctx.stroke();

      ctx.globalAlpha = 1;
    }

    // 감시 중이면 눈이 붉게 빛남
    if (pr.phase === 'watch') {
      ctx.globalAlpha = 0.55 + 0.35 * Math.sin(state.elapsed * 12);
      ctx.fillStyle = '#ff4d4d';
      circle(x - 10, headY - 1, 4.5);
      ctx.fill();
      circle(x + 10, headY - 1, 4.5);
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    // 경고 느낌표
    if (pr.phase === 'warning') {
      const bounce = 1 + Math.sin(state.elapsed * 30) * 0.12;
      ctx.fillStyle = '#ffd166';
      circle(x + 46, 90, 15 * bounce);
      ctx.fill();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      font(900, 20);
      ctx.fillStyle = '#3a2600';
      ctx.fillText('!', x + 46, 91);
      ctx.textBaseline = 'alphabetic';
    }
  }

  function drawPlayers() {
    for (const p of state.players) {
      const bob = p.moving
        ? Math.sin(state.elapsed * 15 + (p.id === 'p2' ? 1.2 : 0)) * 2
        : 0;
      const x = p.x;
      const y = p.y + bob;

      // 그림자
      ctx.fillStyle = 'rgba(60, 40, 20, 0.2)';
      ctx.beginPath();
      ctx.ellipse(p.x, p.y + 18, 15, 6, 0, 0, Math.PI * 2);
      ctx.fill();

      // 몸통
      ctx.fillStyle = p.color;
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

      // 머리카락
      ctx.fillStyle = '#32251b';
      ctx.beginPath();
      ctx.arc(x, y - 18, 12, Math.PI, 0);
      ctx.fill();

      // AI 안경
      ctx.strokeStyle = '#16202c';
      ctx.lineWidth = 2.2;
      circle(x - 5, y - 15, 4.2);
      ctx.stroke();
      circle(x + 5, y - 15, 4.2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x - 0.8, y - 15);
      ctx.lineTo(x + 0.8, y - 15);
      ctx.stroke();

      // 이름표
      ctx.textAlign = 'center';
      ctx.textBaseline = 'alphabetic';
      font(800, 12);
      ctx.fillStyle = p.color;
      ctx.fillText(p.label, x, y - 38);

      if (p.caughtThisWatch) {
        ctx.globalAlpha = 0.65 + 0.35 * Math.sin(state.elapsed * 10);
        ctx.strokeStyle = '#ff5a5a';
        ctx.lineWidth = 3;
        circle(x, y - 13, 26);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
    }
  }

  function drawHud() {
    for (const p of state.players) {
      const isP1 = p.id === 'p1';
      const w = 158;
      const h = 58;
      const x = isP1 ? 18 : W - 18 - w;
      const y = 14;

      ctx.fillStyle = 'rgba(14, 21, 33, 0.55)';
      roundRect(x, y, w, h, 14);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
      ctx.lineWidth = 1;
      roundRect(x, y, w, h, 14);
      ctx.stroke();

      ctx.fillStyle = p.color;
      circle(x + 20, y + 21, 7);
      ctx.fill();

      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      font(800, 14);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(p.label, x + 34, y + 26);

      font(600, 12);
      ctx.fillStyle = '#c9d6e6';
      ctx.fillText(`적발 ${p.catches}`, x + 92, y + 25);

      font(600, 11);
      ctx.fillStyle = '#8fa3bd';
      ctx.fillText(`승리 ${state.wins[p.id]}`, x + 20, y + 46);
    }
  }

  function drawEffects() {
    if (state.effects.length === 0) return;

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const e of state.effects) {
      const alpha = clamp(e.life / e.maxLife, 0, 1);
      ctx.globalAlpha = alpha;
      font(900, 24);
      ctx.lineWidth = 5;
      ctx.strokeStyle = 'rgba(10, 14, 20, 0.65)';
      ctx.strokeText(e.text, e.x, e.y);
      ctx.fillStyle = e.color;
      ctx.fillText(e.text, e.x, e.y);
    }
    ctx.globalAlpha = 1;
    ctx.textBaseline = 'alphabetic';
  }

  function drawPhaseFx() {
    const pr = state.proctor;

    if (state.mode === 'playing' && pr.phase === 'watch') {
      const a = 0.35 + 0.15 * Math.sin(state.elapsed * 10);
      ctx.strokeStyle = `rgba(255, 74, 74, ${a})`;
      ctx.lineWidth = 10;
      ctx.strokeRect(5, 5, W - 10, H - 10);
    } else if (state.mode === 'playing' && pr.phase === 'warning') {
      const a = 0.25 + 0.15 * Math.sin(state.elapsed * 18);
      ctx.strokeStyle = `rgba(255, 209, 102, ${a})`;
      ctx.lineWidth = 7;
      ctx.strokeRect(4, 4, W - 8, H - 8);
    }

    if (state.caughtFlash > 0) {
      ctx.fillStyle = `rgba(255, 50, 50, ${state.caughtFlash * 0.5})`;
      ctx.fillRect(0, 0, W, H);
    }
  }

  function render() {
    ctx.save();
    if (state.shake > 0) {
      ctx.translate(
        (Math.random() - 0.5) * state.shake,
        (Math.random() - 0.5) * state.shake
      );
    }

    drawRoom();
    drawProctor();
    drawDesk();
    drawPlayers();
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
    if (state.shake > 0) {
      state.shake = Math.max(0, state.shake - dt * 45);
    }

    if (state.mode === 'playing') {
      updateProctor(dt);
      updatePlayers(dt);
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

  state.players = [makePlayer('p1', START_P1), makePlayer('p2', START_P2)];
  window.__examGame = state; // 디버깅용 상태 노출
  updateMuteButton();
  window.requestAnimationFrame(loop);
})();
