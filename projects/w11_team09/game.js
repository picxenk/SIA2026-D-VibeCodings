"use strict";

/*
  RING DODGE — 복싱 리액션 게임
  - 상대: 왼쪽 훅 / 오른쪽 훅 / 어퍼컷
  - 예고 2초, 맞는 방향으로 피하면 자동 카운터
  - 가끔 변칙(빠른 공격 · 페인트)이 섞여 나옵니다
*/

(() => {
  // ------------------------------------------------------------
  // 기본 설정
  // ------------------------------------------------------------
  const canvas = document.getElementById("game");
  const ctx = canvas.getContext("2d");
  const W = 960;
  const H = 640;
  const TAU = Math.PI * 2;
  const FONT = '"Pretendard", "Apple SD Gothic Neo", "Malgun Gothic", system-ui, sans-serif';

  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(W * dpr);
  canvas.height = Math.round(H * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const CFG = {
    maxHp: 100,
    normalTelegraph: 2.0,       // 기본 예고 시간 (초)
    variantTelegraph: [0.85, 1.25],
    variantBase: 0.25,          // 변칙 등장 확률
    variantMax: 0.5,
    feintChance: 0.35,          // 변칙 중 페인트 확률
    hitDamage: 11,
    variantHitDamage: 14,
    counterDamage: 10,
    counterBonusMax: 4,
    wrongLock: 0.36,            // 잘못 눌렀을 때 딜레이
    idle: [0.85, 1.45],
  };

  // side: 화면에서 주먹이 오는 쪽 (-1 왼쪽 / 1 오른쪽 / 0 정면)
  const ATTACKS = {
    leftHook: { name: "왼쪽 훅", dodge: "right", side: -1, color: "#ff6f8d" },
    rightHook: { name: "오른쪽 훅", dodge: "left", side: 1, color: "#ffc15e" },
    uppercut: { name: "어퍼컷", dodge: "back", side: 0, color: "#b28cff" },
  };
  const ATTACK_KEYS = Object.keys(ATTACKS);

  const DODGE_DIR = { left: "왼쪽", right: "오른쪽", back: "뒤로" };
  const DODGE_ARROW = { left: "←", right: "→", back: "↓" };

  // ------------------------------------------------------------
  // 유틸
  // ------------------------------------------------------------
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const rand = (a, b) => a + Math.random() * (b - a);
  const pick = (arr) => arr[(Math.random() * arr.length) | 0];
  const easeOut = (t) => 1 - Math.pow(1 - t, 3);
  const lerp = (a, b, t) => a + (b - a) * t;

  function rr(x, y, w, h, r) {
    const k = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
    ctx.beginPath();
    ctx.moveTo(x + k, y);
    ctx.lineTo(x + w - k, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + k);
    ctx.lineTo(x + w, y + h - k);
    ctx.quadraticCurveTo(x + w, y + h, x + w - k, y + h);
    ctx.lineTo(x + k, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - k);
    ctx.lineTo(x, y + k);
    ctx.quadraticCurveTo(x, y, x + k, y);
    ctx.closePath();
  }

  // ------------------------------------------------------------
  // 상태
  // ------------------------------------------------------------
  const game = {
    phase: "ready",        // ready | idle | telegraph | punch | counter | over
    t: 0,
    clock: 0,
    hp: CFG.maxHp,
    shownHp: CFG.maxHp,
    rivalHp: CFG.maxHp,
    shownRivalHp: CFG.maxHp,
    attack: null,
    variant: false,
    feintAt: -1,
    feinted: false,
    telegraph: CFG.normalTelegraph,
    idleWait: 1.1,
    dodge: null,
    poseX: 0,
    poseY: 0,
    faceX: 0,
    faceZ: 0,
    wrongLock: 0,
    streak: 0,
    best: 0,
    counterDone: false,
    shake: 0,
    flash: 0,
    flashColor: "255, 90, 120",
    toast: "",
    toastColor: "#ffffff",
    toastT: 0,
    toastMax: 1,
    sparks: [],
    result: null,
  };

  const overlay = document.getElementById("overlay");
  const ovEyebrow = document.getElementById("ovEyebrow");
  const ovTitle = document.getElementById("ovTitle");
  const ovDesc = document.getElementById("ovDesc");
  const ovRules = document.getElementById("ovRules");
  const ovButton = document.getElementById("ovButton");

  // ------------------------------------------------------------
  // 게임 진행
  // ------------------------------------------------------------
  function startGame() {
    game.phase = "idle";
    game.t = 0;
    game.hp = CFG.maxHp;
    game.rivalHp = CFG.maxHp;
    game.shownHp = CFG.maxHp;
    game.shownRivalHp = CFG.maxHp;
    game.attack = null;
    game.variant = false;
    game.feintAt = -1;
    game.feinted = false;
    game.telegraph = CFG.normalTelegraph;
    game.idleWait = 0.9;
    game.dodge = null;
    game.poseX = 0;
    game.poseY = 0;
    game.faceX = 0;
    game.faceZ = 0;
    game.wrongLock = 0;
    game.streak = 0;
    game.best = 0;
    game.counterDone = false;
    game.shake = 0;
    game.flash = 0;
    game.toast = "";
    game.toastT = 0;
    game.sparks.length = 0;
    game.result = null;

    overlay.classList.add("hidden");
    addToast("FIGHT!", "#8ff3ff", 0.7);
  }

  function beginAttack() {
    const attack = ATTACKS[pick(ATTACK_KEYS)];
    const variantChance = Math.min(CFG.variantMax, CFG.variantBase + game.streak * 0.035);

    game.attack = attack;
    game.variant = Math.random() < variantChance;
    game.feinted = false;
    game.feintAt = -1;

    if (game.variant) {
      game.telegraph = rand(CFG.variantTelegraph[0], CFG.variantTelegraph[1]);
      if (Math.random() < CFG.feintChance) game.feintAt = game.telegraph * rand(0.45, 0.6);
    } else {
      game.telegraph = CFG.normalTelegraph;
    }

    game.phase = "telegraph";
    game.t = 0;
    game.dodge = null;
    game.counterDone = false;
  }

  function doFeint() {
    game.feinted = true;
    const others = ATTACK_KEYS.filter((k) => ATTACKS[k] !== game.attack);
    const next = ATTACKS[pick(others)];
    game.attack = next;
    game.shake = Math.max(game.shake, 0.3);
    addToast("페인트!", "#ffcf6b", 0.55);
  }

  function dodgeInput(dir) {
    if (game.phase !== "telegraph" || !game.attack) return;
    if (game.wrongLock > 0) return;

    if (dir === game.attack.dodge) {
      dodgeSuccess(dir);
    } else {
      game.dodge = dir;
      game.wrongLock = CFG.wrongLock;
      game.shake = Math.max(game.shake, 0.22);
      addToast("빗나간 회피!", "#ffcf6b", 0.4);
    }
  }

  function dodgeSuccess(dir) {
    game.phase = "counter";
    game.t = 0;
    game.counterDone = false;
    game.dodge = dir;
    game.streak += 1;
    game.best = Math.max(game.best, game.streak);
    game.shake = Math.max(game.shake, 0.45);
    addToast("COUNTER!", "#7dffcf", 0.62);
  }

  function applyCounter() {
    const bonus = Math.min(CFG.counterBonusMax, game.streak - 1);
    const dmg = CFG.counterDamage + bonus;
    game.rivalHp = Math.max(0, game.rivalHp - dmg);
    game.shake = Math.max(game.shake, 0.8);
    game.flash = 0.45;
    game.flashColor = "125, 255, 207";
    addSparks(480, 318, 26, "125, 255, 207");
    addToast("+" + dmg, "#7dffcf", 0.5);
  }

  function resolveHit() {
    game.phase = "punch";
    game.t = 0;
    game.dodge = null;
    game.streak = 0;

    const dmg = game.variant ? CFG.variantHitDamage : CFG.hitDamage;
    game.hp = Math.max(0, game.hp - dmg);
    game.shake = 1;
    game.flash = 0.75;
    game.flashColor = "255, 90, 120";
    addSparks(480, 452, 26, "255, 120, 140");
    addToast("HIT  -" + dmg, "#ff6f8d", 0.7);
  }

  function nextIdle() {
    if (game.hp <= 0) return endGame("lose");
    if (game.rivalHp <= 0) return endGame("win");

    game.phase = "idle";
    game.t = 0;
    game.attack = null;
    game.variant = false;
    game.feintAt = -1;
    game.dodge = null;
    game.idleWait = rand(CFG.idle[0], CFG.idle[1]);
  }

  function endGame(result) {
    game.phase = "over";
    game.result = result;
    game.dodge = null;
    game.toast = "";
    game.toastT = 0;

    ovEyebrow.textContent = result === "win" ? "KNOCKOUT" : "YOU LOSE";
    ovTitle.textContent = result === "win" ? "WINNER" : "K.O.";
    ovDesc.innerHTML =
      result === "win"
        ? `상대를 눕혔습니다!<br />최고 연속 회피 <b>${game.best}</b>회 · 남은 체력 <b>${Math.round(game.hp)}</b>`
        : `펀치를 모두 맞았습니다.<br />최고 연속 회피 <b>${game.best}</b>회 · 남은 상대 체력 <b>${Math.round(game.rivalHp)}</b>`;
    ovRules.style.display = "none";
    ovButton.textContent = "다시 도전";
    overlay.classList.remove("hidden");
  }

  // ------------------------------------------------------------
  // 업데이트
  // ------------------------------------------------------------
  function update(dt) {
    game.clock += dt;
    game.shake = Math.max(0, game.shake - dt * 2.8);
    game.flash = Math.max(0, game.flash - dt * 2.2);
    game.wrongLock = Math.max(0, game.wrongLock - dt);

    game.shownHp += (game.hp - game.shownHp) * Math.min(1, dt * 9);
    game.shownRivalHp += (game.rivalHp - game.shownRivalHp) * Math.min(1, dt * 9);

    const targetX = game.dodge === "left" ? -78 : game.dodge === "right" ? 78 : 0;
    const targetY = game.dodge === "back" ? 22 : 0;
    game.poseX += (targetX - game.poseX) * Math.min(1, dt * 16);
    game.poseY += (targetY - game.poseY) * Math.min(1, dt * 14);

    // 얼굴 추적: 고개 위치를 그대로 따라갑니다.
    const fsig = window.faceControl?.signal?.();
    const followX = fsig && fsig.on ? fsig.x : 0;
    const followZ = fsig && fsig.on ? fsig.z : 0;
    game.faceX += (followX - game.faceX) * Math.min(1, dt * 10);
    game.faceZ += (followZ - game.faceZ) * Math.min(1, dt * 10);

    if (game.toastT > 0) game.toastT = Math.max(0, game.toastT - dt);

    for (let i = game.sparks.length - 1; i >= 0; i--) {
      const s = game.sparks[i];
      s.life -= dt;
      if (s.life <= 0) {
        game.sparks.splice(i, 1);
        continue;
      }
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.vy += 520 * dt;
      s.vx *= 0.98;
    }

    switch (game.phase) {
      case "idle":
        game.t += dt;
        if (game.t >= game.idleWait) beginAttack();
        break;

      case "telegraph":
        game.t += dt;
        if (game.feintAt > 0 && !game.feinted && game.t >= game.feintAt) doFeint();
        if (game.t >= game.telegraph) resolveHit();
        break;

      case "punch":
        game.t += dt;
        if (game.t >= 0.6) nextIdle();
        break;

      case "counter":
        game.t += dt;
        if (!game.counterDone && game.t >= 0.26) {
          game.counterDone = true;
          applyCounter();
        }
        if (game.t >= 0.95) nextIdle();
        break;
    }
  }

  // ------------------------------------------------------------
  // 효과
  // ------------------------------------------------------------
  function addToast(text, color, time) {
    game.toast = text;
    game.toastColor = color;
    game.toastT = time;
    game.toastMax = time;
  }

  function addSparks(x, y, count, color) {
    for (let i = 0; i < count; i++) {
      const life = rand(0.24, 0.5);
      game.sparks.push({
        x,
        y,
        vx: rand(-380, 380),
        vy: rand(-360, 220),
        life,
        max: life,
        r: rand(2, 4.5),
        color,
      });
    }
  }

  // ------------------------------------------------------------
  // 입력
  // ------------------------------------------------------------
  const KEY_DODGE = {
    ArrowLeft: "left",
    KeyA: "left",
    ArrowRight: "right",
    KeyD: "right",
    ArrowDown: "back",
    KeyS: "back",
  };

  window.addEventListener("keydown", (e) => {
    if (e.code === "Space" || e.code === "Enter") {
      if (game.phase === "ready" || game.phase === "over") {
        e.preventDefault();
        startGame();
      }
      return;
    }

    const dir = KEY_DODGE[e.code];
    if (!dir) return;
    e.preventDefault();
    if (e.repeat) return;
    dodgeInput(dir);
  });

  document.getElementById("pads").addEventListener("pointerdown", (e) => {
    const btn = e.target.closest("button[data-dodge]");
    if (!btn) return;
    e.preventDefault();
    btn.blur();
    dodgeInput(btn.dataset.dodge);
  });

  ovButton.addEventListener("click", () => {
    ovButton.blur();
    startGame();
  });

  // ------------------------------------------------------------
  // 루프
  // ------------------------------------------------------------
  let last = performance.now();

  function loop(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    update(dt);
    render();
    requestAnimationFrame(loop);
  }

  // 테스트용 (콘솔에서 상태 확인)
  window.boxing = { game, startGame, dodgeInput, beginAttack };

  requestAnimationFrame(loop);

  // ------------------------------------------------------------
  // 렌더링 (아래에서 이어짐)
  // ------------------------------------------------------------
  function render() {
    ctx.clearRect(0, 0, W, H);

    const sh = game.shake;
    const sx = sh > 0 ? rand(-1, 1) * 11 * sh : 0;
    const sy = sh > 0 ? rand(-1, 1) * 9 * sh : 0;

    ctx.save();
    ctx.translate(sx, sy);
    drawRing();
    drawRival();
    drawPlayer();
    drawPunchFront();
    drawSparks();
    ctx.restore();

    drawVignette();
    drawHud();
    drawBanner();
    drawToast();

    if (game.flash > 0.001) {
      ctx.fillStyle = "rgba(" + game.flashColor + ", " + game.flash * 0.34 + ")";
      ctx.fillRect(0, 0, W, H);
    }
  }

  // ------------------------------------------------------------
  // 링
  // ------------------------------------------------------------
  function drawRing() {
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, "#060a14");
    bg.addColorStop(0.6, "#0a1020");
    bg.addColorStop(1, "#03060d");
    ctx.fillStyle = bg;
    ctx.fillRect(-40, -40, W + 80, H + 80);

    const spot = ctx.createRadialGradient(480, 120, 30, 480, 220, 560);
    spot.addColorStop(0, "rgba(120, 210, 255, 0.18)");
    spot.addColorStop(0.45, "rgba(80, 120, 220, 0.07)");
    spot.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = spot;
    ctx.fillRect(0, 0, W, H);

    // 링 바닥
    ctx.beginPath();
    ctx.moveTo(110, 320);
    ctx.lineTo(850, 320);
    ctx.lineTo(980, 640);
    ctx.lineTo(-20, 640);
    ctx.closePath();
    const floor = ctx.createLinearGradient(0, 320, 0, 640);
    floor.addColorStop(0, "#121b2f");
    floor.addColorStop(1, "#070c18");
    ctx.fillStyle = floor;
    ctx.fill();

    // 바닥 원근선
    ctx.save();
    ctx.clip();
    ctx.strokeStyle = "rgba(120, 190, 255, 0.07)";
    ctx.lineWidth = 1;
    for (let i = -5; i <= 5; i++) {
      ctx.beginPath();
      ctx.moveTo(480 + i * 40, 320);
      ctx.lineTo(480 + i * 152, 640);
      ctx.stroke();
    }
    for (let i = 0; i < 5; i++) {
      const y = 320 + Math.pow(i / 4, 1.6) * 320;
      ctx.beginPath();
      ctx.moveTo(-20, y);
      ctx.lineTo(W + 20, y);
      ctx.stroke();
    }
    ctx.restore();

    // 로프
    const posts = [96, 864];
    for (let r = 0; r < 3; r++) {
      const y = 292 + r * 26;
      ctx.strokeStyle = "rgba(140, 200, 255, 0.18)";
      ctx.lineWidth = 4;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(posts[0], y);
      ctx.quadraticCurveTo(480, y + 14, posts[1], y);
      ctx.stroke();

      ctx.strokeStyle = "rgba(255, 120, 160, 0.1)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(posts[0], y - 1);
      ctx.quadraticCurveTo(480, y + 13, posts[1], y - 1);
      ctx.stroke();
    }

    for (const px of posts) {
      const pg = ctx.createLinearGradient(px, 272, px, 392);
      pg.addColorStop(0, "#3c5a86");
      pg.addColorStop(1, "#15233c");
      ctx.fillStyle = pg;
      rr(px - 7, 272, 14, 120, 7);
      ctx.fill();
      ctx.fillStyle = "rgba(140, 210, 255, 0.5)";
      ctx.beginPath();
      ctx.arc(px, 270, 6, 0, TAU);
      ctx.fill();
    }
  }

  function drawArm(x1, y1, x2, y2, color) {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = 21;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.quadraticCurveTo((x1 + x2) / 2 + (x2 - x1) * 0.06, (y1 + y2) / 2, x2, y2);
    ctx.stroke();
    ctx.restore();
  }

  function drawGlove(x, y, r, who, glow) {
    ctx.save();
    if (glow > 0) {
      ctx.shadowColor = who === "rival" ? "#ff5f7e" : "#5fe6ff";
      ctx.shadowBlur = 20 * glow;
    }

    const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.12, x, y, r);
    if (who === "rival") {
      g.addColorStop(0, "#ffb9c6");
      g.addColorStop(0.45, "#ff5f7e");
      g.addColorStop(1, "#a3163b");
    } else {
      g.addColorStop(0, "#d2f9ff");
      g.addColorStop(0.45, "#4fd8ff");
      g.addColorStop(1, "#1163c9");
    }
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.fill();

    ctx.shadowBlur = 0;
    ctx.fillStyle = who === "rival" ? "#b32346" : "#1d6fcf";
    ctx.beginPath();
    ctx.arc(x + r * 0.42, y + r * 0.38, r * 0.32, 0, TAU);
    ctx.fill();

    ctx.fillStyle = "rgba(255, 255, 255, 0.38)";
    ctx.beginPath();
    ctx.ellipse(x - r * 0.32, y - r * 0.38, r * 0.3, r * 0.17, -0.6, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  // ------------------------------------------------------------
  // 상대 선수
  // ------------------------------------------------------------
  function rivalGloveState() {
    const phase = game.phase;
    const attack = game.attack;
    const wind = phase === "telegraph" ? clamp(game.t / game.telegraph, 0, 1) : 0;
    const punch = phase === "punch" ? easeOut(clamp(game.t / 0.16, 0, 1)) : 0;

    let gl = { x: -74, y: 48, r: 26 };
    let gr = { x: 74, y: 48, r: 26 };
    let active = null;

    if (phase === "telegraph" && attack) {
      if (attack.side === -1) {
        gl = { x: -102, y: 8 - 6 * wind, r: 30 };
        active = gl;
      } else if (attack.side === 1) {
        gr = { x: 102, y: 8 - 6 * wind, r: 30 };
        active = gr;
      } else {
        gl = { x: -54, y: 72, r: 29 };
        gr = { x: 54, y: 72, r: 29 };
        active = gl;
      }
    }

    if (phase === "punch" && attack) {
      if (attack.side === -1) {
        gl = { x: -34 + 12 * punch, y: 44 + 166 * punch, r: 30 + 6 * punch };
        active = gl;
      } else if (attack.side === 1) {
        gr = { x: 34 - 12 * punch, y: 44 + 166 * punch, r: 30 + 6 * punch };
        active = gr;
      } else {
        gl = { x: -18, y: 40 + 166 * punch, r: 34 };
        gr = { x: 18, y: 30 + 166 * punch, r: 34 };
        active = gl;
      }
    }

    return { gl, gr, active, wind };
  }

  function drawRival() {
    const phase = game.phase;
    const attack = game.attack;
    const { gl, gr, active } = rivalGloveState();
    const hurt = phase === "counter" ? easeOut(clamp(game.t / 0.22, 0, 1)) : 0;
    const bob = Math.sin(game.clock * 2.1) * 2.5;

    // 그림자
    ctx.save();
    ctx.globalAlpha = 0.6;
    ctx.fillStyle = "#02050c";
    ctx.beginPath();
    ctx.ellipse(480, 388, 132, 22, 0, 0, TAU);
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.translate(480, 274 + bob - hurt * 26);
    if (attack && phase === "telegraph") ctx.rotate(attack.side * 0.03 * (game.t / game.telegraph));
    if (hurt) ctx.rotate(0.1 * hurt);

    // 몸통
    const body = ctx.createLinearGradient(0, -24, 0, 112);
    body.addColorStop(0, "#e2546f");
    body.addColorStop(1, "#7f1a34");
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.moveTo(-56, -14);
    ctx.bezierCurveTo(-72, 26, -60, 82, -42, 104);
    ctx.quadraticCurveTo(0, 116, 42, 104);
    ctx.bezierCurveTo(60, 82, 72, 26, 56, -14);
    ctx.quadraticCurveTo(0, -34, -56, -14);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = "rgba(255, 255, 255, 0.08)";
    ctx.beginPath();
    ctx.moveTo(-6, -22);
    ctx.bezierCurveTo(-24, 20, -20, 78, -10, 106);
    ctx.lineTo(10, 106);
    ctx.bezierCurveTo(20, 78, 24, 20, 6, -22);
    ctx.closePath();
    ctx.fill();

    // 벨트
    ctx.fillStyle = "#ffcf6b";
    rr(-44, 92, 88, 13, 6);
    ctx.fill();
    ctx.fillStyle = "rgba(80, 40, 0, 0.25)";
    rr(-20, 96, 40, 5, 2.5);
    ctx.fill();

    // 팔
    drawArm(-44, 4, gl.x, gl.y, "#e8ae84");
    drawArm(44, 4, gr.x, gr.y, "#e8ae84");

    // 목
    ctx.fillStyle = "#d69a72";
    rr(-13, -48, 26, 32, 10);
    ctx.fill();

    // 머리
    const hy = -76;
    ctx.fillStyle = "#f1bd95";
    ctx.beginPath();
    ctx.arc(0, hy, 33, 0, TAU);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(-31, hy + 8, 7, 0, TAU);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(31, hy + 8, 7, 0, TAU);
    ctx.fill();

    // 헤드기어
    ctx.fillStyle = "#c9314f";
    ctx.beginPath();
    ctx.arc(0, hy - 5, 35, 0, TAU);
    ctx.fill();
    ctx.fillStyle = "#f1bd95";
    ctx.beginPath();
    ctx.arc(0, hy + 5, 30, 0, TAU);
    ctx.fill();

    // 눈썹
    ctx.strokeStyle = "#43242a";
    ctx.lineWidth = 3;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(-24, hy - 8);
    ctx.lineTo(-9, hy - 3);
    ctx.moveTo(24, hy - 8);
    ctx.lineTo(9, hy - 3);
    ctx.stroke();

    // 눈
    if (hurt > 0.5) {
      ctx.strokeStyle = "#43242a";
      ctx.lineWidth = 3;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(-20, hy + 1);
      ctx.lineTo(-10, hy + 6);
      ctx.moveTo(20, hy + 1);
      ctx.lineTo(10, hy + 6);
      ctx.stroke();
    } else {
      ctx.fillStyle = "#2c1519";
      const squint = phase === "punch" ? 0.45 : 1;
      ctx.beginPath();
      ctx.ellipse(-15, hy + 3, 4.5, 4.5 * squint, 0, 0, TAU);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(15, hy + 3, 4.5, 4.5 * squint, 0, 0, TAU);
      ctx.fill();
    }

    // 입
    if (phase === "punch" || phase === "telegraph") {
      ctx.fillStyle = "#5d1f2c";
      ctx.beginPath();
      ctx.ellipse(0, hy + 21, 9, 5, 0, 0, TAU);
      ctx.fill();
    } else {
      ctx.strokeStyle = "#8a4a4a";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-7, hy + 22);
      ctx.quadraticCurveTo(0, hy + 17, 7, hy + 22);
      ctx.stroke();
    }

    // 글러브
    const glowOn = phase === "telegraph" ? 0.55 + 0.45 * Math.sin(game.clock * 14) : 0;
    drawGlove(gl.x, gl.y, gl.r, "rival", glyphGlow(gl, active, glowOn));
    drawGlove(gr.x, gr.y, gr.r, "rival", glyphGlow(gr, active, glowOn));

    // 예고 타이머 링
    if (phase === "telegraph" && active && attack) {
      const remain = clamp(1 - game.t / game.telegraph, 0, 1);
      ctx.save();
      ctx.beginPath();
      ctx.arc(active.x, active.y, active.r + 13, -Math.PI / 2, -Math.PI / 2 + TAU * remain);
      ctx.lineWidth = 4;
      ctx.lineCap = "round";
      ctx.strokeStyle = attack.color;
      ctx.shadowColor = attack.color;
      ctx.shadowBlur = 16;
      ctx.stroke();
      ctx.restore();
    }

    // 맞았을 때 충격 표시
    if (phase === "counter" && game.t < 0.34) {
      const k = game.t / 0.34;
      ctx.save();
      ctx.globalAlpha = (1 - k) * 0.9;
      ctx.strokeStyle = "#7dffcf";
      ctx.lineWidth = 4;
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * TAU + 0.3;
        const r0 = 22 + 30 * k;
        const r1 = r0 + 26 * (1 - k);
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * r0, hy + Math.sin(a) * r0);
        ctx.lineTo(Math.cos(a) * r1, hy + Math.sin(a) * r1);
        ctx.stroke();
      }
      ctx.restore();
    }

    ctx.restore();
  }

  function glyphGlow(g, active, glowOn) {
    return g === active ? glowOn : phaseGlowBase();
  }

  function phaseGlowBase() {
    return game.phase === "telegraph" ? 0.12 : 0;
  }

  // ------------------------------------------------------------
  // 플레이어 (뒷모습)
  // ------------------------------------------------------------
  function drawPlayer() {
    const phase = game.phase;
    const bob = Math.sin(game.clock * 2.5 + 1.2) * 2;

    // 그림자
    ctx.save();
    ctx.globalAlpha = 0.55;
    ctx.fillStyle = "#02050c";
    ctx.beginPath();
    ctx.ellipse(480 + game.poseX * 0.55 + game.faceX * 32, 626, 138, 20, 0, 0, TAU);
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.translate(480 + game.poseX + game.faceX * 58, 492 + game.poseY + bob);
    ctx.rotate((game.poseX / 78) * 0.1 + game.faceX * 0.07);
    ctx.scale(0.95 - game.faceZ * 0.03, 0.95 - game.faceZ * 0.03);
    if (game.dodge === "back") ctx.scale(1.04, 1.04);

    // 몸통
    const body = ctx.createLinearGradient(0, -24, 0, 124);
    body.addColorStop(0, "#223a60");
    body.addColorStop(1, "#0d1a30");
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.moveTo(-80, -14);
    ctx.bezierCurveTo(-94, 34, -74, 100, -52, 124);
    ctx.quadraticCurveTo(0, 138, 52, 124);
    ctx.bezierCurveTo(74, 100, 94, 34, 80, -14);
    ctx.quadraticCurveTo(0, -38, -80, -14);
    ctx.closePath();
    ctx.fill();

    // 어깨 라인
    ctx.strokeStyle = "rgba(110, 220, 255, 0.32)";
    ctx.lineWidth = 2;
    ctx.stroke();

    // 등 라인
    ctx.strokeStyle = "rgba(110, 220, 255, 0.14)";
    ctx.beginPath();
    ctx.moveTo(0, -12);
    ctx.lineTo(0, 112);
    ctx.stroke();

    // 후드
    ctx.fillStyle = "#16263f";
    ctx.beginPath();
    ctx.ellipse(0, -28, 54, 34, 0, 0, TAU);
    ctx.fill();

    // 목
    ctx.fillStyle = "#d99f78";
    rr(-17, -104, 34, 84, 14);
    ctx.fill();

    // 머리 (뒷모습)
    ctx.fillStyle = "#d99f78";
    ctx.beginPath();
    ctx.arc(0, -92, 43, 0, TAU);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(-41, -86, 9, 0, TAU);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(41, -86, 9, 0, TAU);
    ctx.fill();

    ctx.fillStyle = "#101b2f";
    ctx.beginPath();
    ctx.arc(0, -98, 43, 0, TAU);
    ctx.fill();

    // 머리 윤곽
    ctx.strokeStyle = "rgba(95, 230, 255, 0.4)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, -98, 43, 0, TAU);
    ctx.stroke();

    // 헤드기어 밴드
    ctx.strokeStyle = "#4fe1ff";
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.arc(0, -98, 38, Math.PI * 1.08, Math.PI * 1.92);
    ctx.stroke();

    // 어깨 장식
    ctx.fillStyle = "rgba(95, 230, 255, 0.16)";
    ctx.beginPath();
    ctx.ellipse(-58, 6, 20, 12, -0.35, 0, TAU);
    ctx.ellipse(58, 6, 20, 12, 0.35, 0, TAU);
    ctx.fill();

    // 팔
    drawArm(-66, 8, -78, 50, "#1a2d4d");
    drawArm(66, 8, 76, 48, "#1a2d4d");

    // 글러브
    drawGlove(-78, 50, 26, "player", 0);
    drawGlove(76, 48, 26, "player", 0);

    // 카운터 펀치
    if (phase === "counter") {
      const p = clamp(game.t / 0.3, 0, 1);
      const e = easeOut(p);
      const gx = lerp(76, 30 - game.poseX, e);
      const gy = lerp(48, -224, e);

      if (e < 0.98) {
        ctx.strokeStyle = "rgba(110, 235, 255, " + (0.45 * (1 - e)) + ")";
        ctx.lineWidth = 16;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(76, 48);
        ctx.lineTo(gx, gy);
        ctx.stroke();
      }
      drawGlove(gx, gy, 29, "player", 1);
    }

    ctx.restore();
  }

  // 플레이어 앞으로 뻗는 주먹은 플레이어 위에 그립니다
  function drawPunchFront() {
    if (game.phase !== "punch" || !game.attack) return;
    const { active } = rivalGloveState();
    if (!active) return;

    const bob = Math.sin(game.clock * 2.1) * 2.5 - 26 * 0;
    const x = active.x + 480;
    const y = active.y + 274 + bob;
    const attack = game.attack;

    ctx.save();
    ctx.strokeStyle = "rgba(255, 120, 150, 0.28)";
    ctx.lineWidth = 4;
    ctx.lineCap = "round";
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.moveTo(x + i * 16, y - 92);
      ctx.lineTo(x + i * 22, y - active.r - 10);
      ctx.stroke();
    }
    ctx.restore();

    drawGlove(x, y, active.r, "rival", 0.9);

    // 임팩트 링
    if (game.t < 0.22) {
      const k = game.t / 0.22;
      ctx.save();
      ctx.globalAlpha = (1 - k) * 0.8;
      ctx.strokeStyle = attack.color;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(x, y, active.r + 12 + 36 * k, 0, TAU);
      ctx.stroke();
      ctx.restore();
    }
  }

  // ------------------------------------------------------------
  // 이펙트
  // ------------------------------------------------------------
  function drawSparks() {
    for (const s of game.sparks) {
      const a = clamp(s.life / s.max, 0, 1);
      ctx.globalAlpha = a;
      ctx.fillStyle = "rgba(" + s.color + ", 1)";
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r * a + 0.6, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawVignette() {
    const v = ctx.createRadialGradient(480, 320, 240, 480, 320, 620);
    v.addColorStop(0, "rgba(0, 0, 0, 0)");
    v.addColorStop(1, "rgba(0, 0, 0, 0.55)");
    ctx.fillStyle = v;
    ctx.fillRect(0, 0, W, H);
  }

  // ------------------------------------------------------------
  // HUD
  // ------------------------------------------------------------
  function drawHud() {
    const scrim = ctx.createLinearGradient(0, 0, 0, 150);
    scrim.addColorStop(0, "rgba(5, 9, 18, 0.92)");
    scrim.addColorStop(1, "rgba(5, 9, 18, 0)");
    ctx.fillStyle = scrim;
    ctx.fillRect(0, 0, W, 150);

    drawHpBar(48, 48, 318, "PLAYER", game.shownHp, "#5fe6ff", false);
    drawHpBar(W - 48 - 318, 48, 318, "RIVAL", game.shownRivalHp, "#ff6f8d", true);

    ctx.save();
    ctx.textAlign = "center";
    ctx.fillStyle = "rgba(170, 210, 255, 0.5)";
    ctx.font = "700 10px " + FONT;
    ctx.fillText("연속 회피", W / 2, 42);

    ctx.fillStyle = game.streak > 0 ? "#8ff3ff" : "rgba(180, 220, 255, 0.35)";
    ctx.font = "900 26px " + FONT;
    ctx.fillText("×" + game.streak, W / 2, 68);

    if (game.streak > 0) {
      ctx.fillStyle = "rgba(125, 255, 207, 0.7)";
      ctx.font = "700 9px " + FONT;
      ctx.fillText("BEST ×" + game.best, W / 2, 84);
    }
    ctx.restore();
  }

  function drawHpBar(x, y, w, label, hp, color, alignRight) {
    const pct = clamp(hp / CFG.maxHp, 0, 1);

    ctx.save();
    ctx.textAlign = alignRight ? "right" : "left";
    ctx.font = "800 11px " + FONT;
    ctx.fillStyle = "rgba(180, 220, 255, 0.55)";
    ctx.fillText(label, alignRight ? x + w : x, y - 9);

    rr(x, y, w, 10, 5);
    ctx.fillStyle = "rgba(255, 255, 255, 0.08)";
    ctx.fill();

    const fw = Math.max(0, pct * (w - 4));
    if (fw > 1) {
      const fx = alignRight ? x + w - 2 - fw : x + 2;
      ctx.save();
      ctx.shadowColor = color;
      ctx.shadowBlur = 12;
      rr(fx, y + 2, fw, 6, 3);
      const g = ctx.createLinearGradient(fx, 0, fx + fw, 0);
      g.addColorStop(0, color);
      g.addColorStop(1, alignRight ? "#ff9cae" : "#b7f6ff");
      ctx.fillStyle = g;
      ctx.fill();
      ctx.restore();
    }

    ctx.strokeStyle = "rgba(3, 8, 18, 0.4)";
    ctx.lineWidth = 1;
    for (let i = 1; i < 10; i++) {
      const px = x + (w / 10) * i;
      ctx.beginPath();
      ctx.moveTo(px, y + 1);
      ctx.lineTo(px, y + 9);
      ctx.stroke();
    }
    ctx.restore();
  }

  // ------------------------------------------------------------
  // 공격 예고 배너
  // ------------------------------------------------------------
  function drawBanner() {
    if (game.phase !== "telegraph" || !game.attack) return;
    const attack = game.attack;
    const blink = 0.5 + 0.5 * Math.sin(game.clock * (game.variant ? 22 : 9));

    ctx.save();
    ctx.textAlign = "center";

    if (game.variant) {
      ctx.fillStyle = "rgba(255, 95, 126, " + (0.7 + 0.3 * blink) + ")";
      ctx.font = "800 12px " + FONT;
      ctx.fillText("⚠  변칙", 480, 96);
    } else {
      ctx.fillStyle = "rgba(150, 220, 255, 0.6)";
      ctx.font = "800 11px " + FONT;
      ctx.fillText("INCOMING", 480, 96);
    }

    ctx.font = "900 40px " + FONT;
    if (game.variant) {
      const j = (Math.random() - 0.5) * 5;
      ctx.globalAlpha = 0.35;
      ctx.fillStyle = "#ff5f7e";
      ctx.fillText(attack.name, 480 + j - 3, 130);
      ctx.fillStyle = "#5ff0ff";
      ctx.fillText(attack.name, 480 - j + 3, 130);
      ctx.globalAlpha = 1;
    }

    ctx.fillStyle = attack.color;
    ctx.shadowColor = attack.color;
    ctx.shadowBlur = 22;
    ctx.fillText(attack.name, 480, 130);
    ctx.shadowBlur = 0;

    ctx.font = "700 17px " + FONT;
    ctx.fillStyle = "rgba(235, 246, 255, 0.9)";
    ctx.fillText(DODGE_ARROW[attack.dodge] + "  " + DODGE_DIR[attack.dodge] + "으로 피해!", 480, 156);

    ctx.restore();
  }

  function drawToast() {
    if (!game.toast || game.toastT <= 0) return;
    const a = clamp(game.toastT / game.toastMax, 0, 1);

    ctx.save();
    ctx.globalAlpha = Math.min(1, a * 1.8);
    ctx.textAlign = "center";
    ctx.font = "900 46px " + FONT;
    ctx.fillStyle = game.toastColor;
    ctx.shadowColor = game.toastColor;
    ctx.shadowBlur = 24;
    ctx.fillText(game.toast, 480, 344 - (1 - a) * 18);
    ctx.restore();
  }
})();
