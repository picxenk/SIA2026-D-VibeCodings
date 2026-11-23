/**
 * magic.js
 * ------------------------------------------------------------
 * 손 제스처로 불꽃 / 얼음 마법을 발사하는 이펙트 모듈입니다.
 *
 *  - ☝️ 검지(또는 🔫 권총) 제스처  → 손끝에서 연사
 *  - 🤏 핀치로 모았다가 놓기        → 충전된 강력한 발사체
 *  - 🔥 / ❄️ 버튼, 1 / 2 / 0 키     → 모드 전환
 *
 * 좌표는 이미 캔버스 좌표로 변환된 latestHands 를 그대로 사용합니다.
 * 그리기는 p5 전역 함수(blendMode, circle...)를 사용합니다.
 */

const Magic = (() => {
  /** 모드별 색/문구 설정 */
  const MODES = {
    fire: {
      id: "fire",
      label: "불꽃",
      emoji: "🔥",
      hint: "검지로 가리키면 연사 · 핀치로 모았다 놓으면 강력한 화염",
      core: [255, 247, 224],
      glow: [255, 168, 64],
      edge: [255, 66, 30],
      particleLife: 0.55,
    },
    ice: {
      id: "ice",
      label: "얼음",
      emoji: "❄️",
      hint: "검지로 가리키면 연사 · 핀치로 모았다 놓으면 거대한 얼음 창",
      core: [236, 255, 255],
      glow: [104, 214, 255],
      edge: [72, 112, 255],
      particleLife: 0.7,
    },
  };

  const MODE_ORDER = ["fire", "ice", "off"];

  /* ---------------------------------------------------------------- */
  /* 상태                                                             */
  /* ---------------------------------------------------------------- */

  let mode = "fire";
  let initialized = false;

  let projectiles = [];
  let particles = [];
  /** 손(handedness)별 충전 상태 */
  let charges = {};
  /** 손별 연사 쿨다운 (초) */
  let cooldowns = {};

  let shotsFired = 0;
  let flash = 0;
  let lastHint = "";

  let panelEl = null;
  let countEl = null;
  let hintEl = null;

  /* ---------------------------------------------------------------- */
  /* 초기화 / 모드                                                    */
  /* ---------------------------------------------------------------- */

  function init() {
    panelEl = document.querySelector(".magic");
    countEl = document.getElementById("magic-count");
    hintEl = document.getElementById("magic-hint");

    if (!initialized) {
      document.querySelectorAll("[data-magic]").forEach((button) => {
        button.addEventListener("click", () => setMode(button.dataset.magic));
      });
      initialized = true;
    }

    setMode(mode);
    updateCount();
  }

  function setMode(next) {
    if (next !== "off" && !MODES[next]) return;
    if (next === mode && panelEl?.dataset.mode === mode) return;

    mode = next;

    if (panelEl) panelEl.dataset.mode = mode;
    document.querySelectorAll("[data-magic]").forEach((button) => {
      button.classList.toggle("is-active", button.dataset.magic === mode);
    });

    if (mode === "off") {
      // 남아 있는 충전은 버립니다(발사되지 않음).
      Object.values(charges).forEach((charge) => {
        charge.holding = false;
        charge.value = 0;
      });
      setHint("마법을 껐어요 · 1 또는 2 키로 다시 켜기");
    } else {
      setHint(MODES[mode].hint);
    }
  }

  function setHint(text) {
    if (!hintEl || text === lastHint) return;
    lastHint = text;
    hintEl.textContent = text;
  }

  function updateCount() {
    if (countEl) countEl.textContent = `발사 ${shotsFired}`;
  }

  /* ---------------------------------------------------------------- */
  /* 매 프레임 갱신                                                   */
  /* ---------------------------------------------------------------- */

  /**
   * @param {number} dt - 초 단위 경과 시간
   * @param {Array} hands - 캔버스 좌표로 변환된 손 목록
   * @param {Array} analyses - HandAnalyzer.analyze() 결과 목록
   */
  function update(dt, hands = [], analyses = []) {
    dt = Math.min(Math.max(dt || 0, 0), 0.05);

    flash = Math.max(0, flash - dt * 2.6);
    for (const key of Object.keys(cooldowns)) {
      cooldowns[key] = Math.max(0, cooldowns[key] - dt);
    }

    updateProjectiles(dt);
    updateParticles(dt);

    if (mode === "off") {
      setHint("마법을 껐어요 · 1 또는 2 키로 다시 켜기");
      return;
    }

    const theme = MODES[mode];
    const seen = new Set();
    let chargingHint = "";

    hands.forEach((hand, index) => {
      const analysis = analyses[index];
      if (!analysis) return;

      const key = hand.handedness || `hand-${index}`;
      seen.add(key);

      const origin = getOrigin(hand);
      if (!origin) return;
      const direction = getDirection(hand, origin);

      const charge = charges[key] || (charges[key] = { value: 0, holding: false, x: 0, y: 0 });

      // 1) 핀치 → 충전
      if (analysis.isPinching) {
        charge.holding = true;
        charge.value = Math.min(1, charge.value + dt / CONFIG.magic.chargeTime);
        charge.x = origin.x;
        charge.y = origin.y;

        // 손끝으로 빨려 들어오는 잔불/서리
        if (Math.random() < 0.55) {
          spawnChargeSpark(charge, theme);
        }
        chargingHint = `${theme.emoji} ${theme.label} 충전 ${Math.round(charge.value * 100)}%`;
        return;
      }

      // 2) 핀치를 놓으면 충전 발사
      if (charge.holding) {
        const value = charge.value;
        charge.holding = false;
        charge.value = 0;
        if (value >= CONFIG.magic.minCharge) {
          fire(origin, direction, true, theme);
        }
      }

      // 3) 검지/권총 → 연사
      const pointing = analysis.gesture?.id === "point" || analysis.gesture?.id === "gun";
      if (pointing && (cooldowns[key] || 0) <= 0) {
        fire(origin, direction, false, theme);
        cooldowns[key] = CONFIG.magic.cooldown;
      }
    });

    // 화면에서 사라진 손의 충전은 조용히 버립니다.
    for (const key of Object.keys(charges)) {
      if (!seen.has(key) && charges[key].holding) {
        charges[key].holding = false;
        charges[key].value = 0;
      }
    }

    setHint(chargingHint || theme.hint);
  }

  /** 손끝(발사 위치) — 검지 끝 → 없으면 손목 */
  function getOrigin(hand) {
    return hand.index_finger_tip || hand.wrist || null;
  }

  /** 발사 방향 — 검지 밑동 → 검지 끝 (없으면 위쪽) */
  function getDirection(hand, origin) {
    const base = hand.index_finger_mcp;
    if (base && origin) {
      const dx = origin.x - base.x;
      const dy = origin.y - base.y;
      const length = Math.hypot(dx, dy);
      if (length > 4) return { x: dx / length, y: dy / length };
    }
    return { x: 0, y: -1 };
  }

  /* ---------------------------------------------------------------- */
  /* 발사체 / 파티클 생성                                             */
  /* ---------------------------------------------------------------- */

  function fire(origin, direction, charged, theme) {
    const angle = Math.atan2(direction.y, direction.x);
    const spread = charged ? 0 : 0.07;
    const a = angle + (Math.random() * 2 - 1) * spread;
    const speed = charged ? CONFIG.magic.chargedSpeed : CONFIG.magic.speed;

    projectiles.push({
      x: origin.x,
      y: origin.y,
      vx: Math.cos(a) * speed,
      vy: Math.sin(a) * speed,
      radius: charged ? 17 : 6.5,
      life: charged ? 1.7 : 0.85,
      maxLife: charged ? 1.7 : 0.85,
      charged,
      theme: theme.id,
      trail: [],
    });

    if (projectiles.length > CONFIG.magic.maxProjectiles) projectiles.shift();

    flash = Math.min(1, flash + (charged ? 0.6 : 0.08));
    shotsFired += 1;
    updateCount();

    if (charged) burst(origin.x, origin.y, theme, 34, 260);
  }

  function updateProjectiles(dt) {
    const margin = 160;
    const leftovers = [];

    for (const p of projectiles) {
      p.trail.push({ x: p.x, y: p.y });
      if (p.trail.length > CONFIG.magic.trailLength) p.trail.shift();

      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;

      const theme = MODES[p.theme] || MODES.fire;
      const length = Math.hypot(p.vx, p.vy) || 1;
      const nx = -p.vy / length;
      const ny = p.vx / length;
      const emit = p.charged ? 3 : 2;

      for (let i = 0; i < emit; i += 1) {
        const lateral = (Math.random() * 2 - 1) * (p.charged ? 110 : 72);
        const back = Math.random() * (p.charged ? 90 : 55);
        spawnParticle(
          p.x + (Math.random() * 2 - 1) * p.radius * 0.7,
          p.y + (Math.random() * 2 - 1) * p.radius * 0.7,
          -p.vx * 0.08 + nx * lateral - (p.vx / length) * back,
          -p.vy * 0.08 + ny * lateral - (p.vy / length) * back,
          theme,
          p.charged ? 3.4 : 2.4,
          p.charged ? 0.75 : 0.5
        );
      }

      const offscreen =
        p.x < -margin || p.x > width + margin || p.y < -margin || p.y > height + margin;

      if (p.life > 0 && !offscreen) leftovers.push(p);
    }

    projectiles = leftovers;
  }

  function updateParticles(dt) {
    const leftovers = [];

    for (const particle of particles) {
      particle.x += particle.vx * dt;
      particle.y += particle.vy * dt;
      particle.vx *= 1 - 2.4 * dt;
      particle.vy = particle.vy * (1 - 2.4 * dt) - 20 * dt; // 살짝 떠오르는 느낌
      particle.life -= dt;

      if (particle.life > 0) leftovers.push(particle);
    }

    particles = leftovers;
  }

  function spawnParticle(x, y, vx, vy, theme, size, life) {
    if (particles.length >= CONFIG.magic.maxParticles) particles.shift();

    particles.push({
      x,
      y,
      vx,
      vy,
      size,
      life,
      maxLife: life,
      theme: theme.id,
    });
  }

  function burst(x, y, theme, count, speed) {
    for (let i = 0; i < count; i += 1) {
      const angle = Math.random() * Math.PI * 2;
      const power = speed * (0.25 + Math.random() * 0.75);
      spawnParticle(
        x,
        y,
        Math.cos(angle) * power,
        Math.sin(angle) * power,
        theme,
        theme.id === "ice" ? 3.4 : 3,
        0.5 + Math.random() * 0.5
      );
    }
  }

  /** 핀치 충전 중 손끝으로 모여드는 작은 입자 */
  function spawnChargeSpark(charge, theme) {
    const angle = Math.random() * Math.PI * 2;
    const distance = 40 + Math.random() * 30;
    const x = charge.x + Math.cos(angle) * distance;
    const y = charge.y + Math.sin(angle) * distance;
    const pull = 120 + charge.value * 180;

    spawnParticle(
      x,
      y,
      -Math.cos(angle) * pull,
      -Math.sin(angle) * pull,
      theme,
      1.8 + charge.value * 1.8,
      0.35 + Math.random() * 0.3
    );
  }

  /* ---------------------------------------------------------------- */
  /* 그리기                                                           */
  /* ---------------------------------------------------------------- */

  function draw() {
    const hasCharge = Object.values(charges).some((charge) => charge.value > 0.01);
    if (!projectiles.length && !particles.length && !hasCharge && flash <= 0.01) return;

    if (flash > 0.01) {
      const theme = MODES[mode] || MODES.fire;
      push();
      blendMode(ADD);
      noStroke();
      fill(theme.glow[0], theme.glow[1], theme.glow[2], flash * 34);
      rect(0, 0, width, height);
      pop();
    }

    push();
    blendMode(ADD);
    noStroke();

    // 발사체 궤적
    for (const p of projectiles) {
      const theme = MODES[p.theme] || MODES.fire;
      for (let i = 0; i < p.trail.length; i += 1) {
        const t = i / p.trail.length;
        const point = p.trail[i];
        fill(theme.glow[0], theme.glow[1], theme.glow[2], 22 + t * 70);
        circle(point.x, point.y, p.radius * (0.5 + t * 1.2));
      }
    }

    // 발사체 본체 (바깥 글로우 → 중간 → 흰 코어)
    for (const p of projectiles) {
      const theme = MODES[p.theme] || MODES.fire;
      const fade = Math.min(1, p.life / 0.35);

      fill(theme.edge[0], theme.edge[1], theme.edge[2], 40 * fade);
      circle(p.x, p.y, p.radius * 4.4);
      fill(theme.glow[0], theme.glow[1], theme.glow[2], 70 * fade);
      circle(p.x, p.y, p.radius * 2.6);
      fill(theme.glow[0], theme.glow[1], theme.glow[2], 150 * fade);
      circle(p.x, p.y, p.radius * 1.5);
      fill(theme.core[0], theme.core[1], theme.core[2], 235 * fade);
      circle(p.x, p.y, p.radius * 0.85);
    }

    // 파티클
    for (const particle of particles) {
      const theme = MODES[particle.theme] || MODES.fire;
      const t = Math.max(0, particle.life / particle.maxLife);
      fill(theme.glow[0], theme.glow[1], theme.glow[2], 26 + t * 130);
      circle(particle.x, particle.y, particle.size * (0.6 + t * 1.6));
      if (t > 0.6) {
        fill(theme.core[0], theme.core[1], theme.core[2], 120 * t);
        circle(particle.x, particle.y, particle.size * 0.7);
      }
    }

    // 핀치 충전 오브
    for (const charge of Object.values(charges)) {
      if (charge.value <= 0.01) continue;
      const theme = MODES[mode] || MODES.fire;
      const value = charge.value;
      const radius = 26 + value * 30;

      fill(theme.edge[0], theme.edge[1], theme.edge[2], 26 * value);
      circle(charge.x, charge.y, radius * 2.3);
      fill(theme.glow[0], theme.glow[1], theme.glow[2], 70 * value);
      circle(charge.x, charge.y, radius * 1.35);
      fill(theme.core[0], theme.core[1], theme.core[2], 170 * value);
      circle(charge.x, charge.y, radius * 0.7);

      // 회전하는 충전 링
      noFill();
      stroke(theme.core[0], theme.core[1], theme.core[2], 210);
      strokeWeight(2);
      const start = (frameCount * 4) % 360;
      arc(charge.x, charge.y, radius * 2, radius * 2, start, start + 100 + value * 220);

      stroke(theme.glow[0], theme.glow[1], theme.glow[2], 140);
      const start2 = (frameCount * -3) % 360;
      arc(charge.x, charge.y, radius * 2 + 10, radius * 2 + 10, start2, start2 + 80);
      noStroke();
    }

    blendMode(BLEND);
    pop();
  }

  /* ---------------------------------------------------------------- */
  /* 정리                                                             */
  /* ---------------------------------------------------------------- */

  function reset() {
    projectiles = [];
    particles = [];
    charges = {};
    cooldowns = {};
    shotsFired = 0;
    flash = 0;
    updateCount();
  }

  return {
    init,
    update,
    draw,
    setMode,
    reset,
    MODES,
    MODE_ORDER,
    /** 다른 모듈(게임 등)에서 폭발/충격 이펙트를 낼 때 사용하는 공개 API */
    burst(x, y, count = 16, speed = 220, themeId) {
      const theme = MODES[themeId] || MODES[mode] || MODES.fire;
      burst(x, y, theme, count, speed);
    },
    /** 현재 모드의 색상 묶음 (없으면 불꽃) */
    theme() {
      return MODES[mode] || MODES.fire;
    },
    get mode() {
      return mode;
    },
    get shots() {
      return shotsFired;
    },
  };
})();
