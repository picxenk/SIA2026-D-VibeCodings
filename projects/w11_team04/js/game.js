/**
 * game.js
 * ------------------------------------------------------------
 * 손으로 하는 2인 협동 종스크롤 슈팅 게임 (1942 / 갤러그 스타일)
 *
 *  - 손 두 개 = 전투기 두 대 (왼쪽 손 → P1, 오른쪽 손 → P2)
 *  - 검지를 기울이면 그 방향으로 미사일이 발사됩니다.
 *  - 자동 연사, 핀치(또는 Space / B)로 화면 전체 폭탄.
 *  - 웨이브마다 적 편대가 내려오고, 5웨이브마다 보스 등장.
 *  - 카메라/손이 없어도 플레이할 수 있습니다.
 *      1P : 마우스 / WASD / Space 폭탄
 *      2P : ←↑↓→ / B 폭탄
 *
 *  이펙트(폭발 파티클)는 magic.js 의 Magic.burst() 를 재사용합니다.
 */

const Game = (() => {
  const STATE = {
    READY: "ready",
    PLAYING: "playing",
    PAUSED: "paused",
    OVER: "over",
  };

  /** 전투기 색상 (P1 청록 / P2 앰버) */
  const PLAYER_STYLES = [
    { name: "P1", core: [225, 250, 255], glow: [90, 205, 255], edge: [150, 225, 255] },
    { name: "P2", core: [255, 245, 215], glow: [255, 170, 85], edge: [255, 215, 150] },
  ];

  /** 적 종류별 기본 능력치 (웨이브에 따라 일부 증가) */
  const ENEMY_TYPES = {
    scout: { hp: 1, radius: 15, score: 100, speed: 64, sway: 28, fire: 0 },
    gunner: { hp: 3, radius: 19, score: 260, speed: 56, sway: 48, fire: 1.6 },
    diver: { hp: 2, radius: 17, score: 160, speed: 112, sway: 66, fire: 0 },
    boss: { hp: 34, radius: 44, score: 3200, speed: 42, sway: 0, fire: 1.25 },
  };

  /** 적 색상 (몸통 / 테두리) */
  const ENEMY_COLORS = {
    scout: { body: [255, 104, 112], edge: [255, 196, 170] },
    gunner: { body: [199, 132, 255], edge: [240, 218, 255] },
    diver: { body: [255, 164, 70], edge: [255, 232, 168] },
    boss: { body: [255, 82, 148], edge: [255, 220, 240] },
  };

  /** 플레이어별 키보드 이동키 (p5 keyCode) */
  const MOVE_KEYS = [
    { up: 87, down: 83, left: 65, right: 68 }, // P1: WASD
    { up: 38, down: 40, left: 37, right: 39 }, // P2: ←↑↓→
  ];

  const AIM = (CONFIG.game.player && CONFIG.game.player.aim) || { maxTilt: 1.05, spread: 0.05 };

  let state = STATE.READY;

  /* ---------------------------------------------------------------- */
  /* 상태값                                                           */
  /* ---------------------------------------------------------------- */

  let players = [];
  let bullets = [];
  let enemyBullets = [];
  let enemies = [];
  let popups = [];
  let stars = [];

  let score = 0;
  let best = 0;
  let wave = 0;
  let combo = 0;
  let comboTimer = 0;

  let pending = []; // 이번 웨이브에 남은 스폰 이벤트
  let waveTime = 0;
  let waveCleared = false;
  let nextWaveTimer = 0;

  let banner = null;
  let shake = 0;
  let hoverHint = 0; // 아무도 조종하지 않는 시간

  /** 마우스/터치 포인터 (P1, 손이 없을 때 조종) */
  let pointer = { x: null, y: null };

  let hudTimer = 0;
  let initialized = false;

  /* ---------------------------------------------------------------- */
  /* 초기화 / 시작                                                    */
  /* ---------------------------------------------------------------- */

  function init() {
    if (initialized) return;
    initialized = true;

    best = readBest();
    buildStars();

    document.getElementById("game-start")?.addEventListener("click", () => start());
    document.getElementById("game-pause")?.addEventListener("click", () => togglePause());

    syncHud(true);
  }

  function start() {
    // 카메라 오류 안내가 캔버스를 덮고 있으면 게임이 보이도록 잠시 숨깁니다.
    const cameraErrorCard = document.getElementById("camera-error");
    const cameraUnavailable = cameraErrorCard ? !cameraErrorCard.hidden : false;

    if (typeof HUD !== "undefined") {
      HUD.hideCameraError();
      HUD.hideCanvasHint();
      if (cameraUnavailable) {
        HUD.setStatus("error", "카메라 없이 플레이 중 · 1P 마우스/키보드 · 2P 키보드");
      }
    }

    resetGame();
    state = STATE.PLAYING;
    wave = 0;
    nextWave();
    syncHud(true);
  }

  /** 대기 상태로 되돌리기 (엔티티/점수 초기화) */
  function reset() {
    resetGame();
    state = STATE.READY;
    wave = 0;
    banner = null;
    syncHud(true);
  }

  function resetGame() {
    const baseY = height - 90;

    players = [
      createPlayer(0, width * 0.38, baseY),
      createPlayer(1, width * 0.62, baseY),
    ];

    bullets = [];
    enemyBullets = [];
    enemies = [];
    popups = [];
    pending = [];
    score = 0;
    combo = 0;
    comboTimer = 0;
    waveTime = 0;
    waveCleared = false;
    nextWaveTimer = 0;
    shake = 0;
    hoverHint = 0;
    buildStars();
  }

  function createPlayer(index, x, y) {
    const cfg = CONFIG.game;
    return {
      index,
      style: PLAYER_STYLES[index],
      x,
      y,
      targetX: x,
      targetY: y,
      hp: cfg.player.hp,
      maxHp: cfg.player.hp,
      radius: cfg.player.radius,
      invuln: 1.2,
      fireTimer: 0,
      aim: 0, // 현재 조준 각도 (0 = 위쪽, + = 오른쪽)
      aimTarget: 0,
      bombs: cfg.bombs.start,
      bombCooldown: 0,
      pinching: false,
      prevPinching: false,
      alive: true,
    };
  }

  function togglePause() {
    if (state === STATE.PLAYING) {
      state = STATE.PAUSED;
      syncHud(true);
    } else if (state === STATE.PAUSED) {
      state = STATE.PLAYING;
      syncHud(true);
    }
  }

  /** 마우스/터치 좌표를 P1 목표로 지정 */
  function setPointer(x, y) {
    if (typeof x !== "number" || typeof y !== "number") return;
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    pointer.x = x;
    pointer.y = y;
  }

  /* ---------------------------------------------------------------- */
  /* 웨이브 구성                                                      */
  /* ---------------------------------------------------------------- */

  function nextWave() {
    const cfg = CONFIG.game;
    wave += 1;
    waveTime = 0;
    waveCleared = false;
    nextWaveTimer = 0;
    pending = buildWave(wave);

    if (wave % cfg.wave.bossEvery === 0) {
      banner = { text: "WARNING", sub: "BOSS APPROACHING", timer: 1.9, duration: 1.9 };
    } else {
      banner = { text: `WAVE ${wave}`, sub: `${5 + Math.floor(wave / 2)}척 편대 접근`, timer: 1.4, duration: 1.4 };
    }

    // 3웨이브마다 폭탄 보급
    if (wave % 3 === 0) grantBombs(1);
    syncHud(true);
  }

  /** 웨이브별 스폰 이벤트 목록 (t = 웨이브 시작 후 초) */
  function buildWave(w) {
    const cfg = CONFIG.game;
    const events = [];

    if (w % cfg.wave.bossEvery === 0) {
      events.push({ t: 0.8, kind: "boss", x: width / 2 });
      return events;
    }

    // 1) 지그재그 편대
    const scoutCount = Math.min(5 + Math.floor(w / 2), 8);
    for (let i = 0; i < scoutCount; i += 1) {
      events.push({
        t: 0.2 + i * 0.16,
        kind: "scout",
        x: width * 0.2 + (width * 0.6 * i) / Math.max(1, scoutCount - 1),
      });
    }

    let t = scoutCount * 0.16 + 1;

    // 2) 저격형 거너 (2웨이브부터)
    if (w >= 2) {
      const gunners = Math.min(1 + Math.floor(w / 3), 3);
      for (let i = 0; i < gunners; i += 1) {
        events.push({
          t: t + i * 0.35,
          kind: "gunner",
          x: width * (0.25 + 0.5 * (gunners === 1 ? 0.5 : i / (gunners - 1))),
        });
      }
      t += gunners * 0.35 + 0.9;
    }

    // 3) 돌진형 다이버
    const divers = 2 + Math.min(4, Math.floor(w / 2));
    for (let i = 0; i < divers; i += 1) {
      events.push({
        t: t + i * 0.28,
        kind: "diver",
        x: 70 + Math.random() * (width - 140),
      });
    }

    return events;
  }

  function spawnFromEvent(event) {
    const base = ENEMY_TYPES[event.kind];
    const difficulty = 1 + Math.min(wave - 1, 12) * 0.06;
    const x = event.x ?? width / 2;

    const enemy = {
      kind: event.kind,
      x,
      baseX: x,
      y: -40,
      radius: base.radius,
      hp: event.kind === "boss" ? Math.round(base.hp + wave * 6) : base.hp + (wave >= 7 ? 1 : 0),
      maxHp: 0,
      speed: base.speed * difficulty,
      sway: base.sway,
      phase: Math.random() * Math.PI * 2,
      t: 0,
      hurt: 0,
      dead: false,
      score: Math.round(base.score * (1 + wave * 0.05)),
      fireEvery: base.fire,
      fireTimer: base.fire ? 0.8 + Math.random() * 0.8 : 0,
      targetY: event.kind === "gunner" ? 90 + Math.random() * 70 : 110,
    };
    enemy.maxHp = enemy.hp;
    enemies.push(enemy);
  }

  /* ---------------------------------------------------------------- */
  /* 매 프레임 갱신                                                   */
  /* ---------------------------------------------------------------- */

  function update(dt, hands = [], analyses = []) {
    dt = Math.min(Math.max(dt || 0, 0), 0.05);

    if (state === STATE.READY) {
      updateStars(dt, 0.35);
      return;
    }

    if (state === STATE.PAUSED) return;

    updateStars(dt, 1);
    if (state === STATE.OVER) return updateHudTimerOnly(dt);

    updatePlayers(dt, hands);
    updateBombs(analyses);
    updateShooting(dt);
    updateBullets(dt);
    updateEnemies(dt);
    updateEnemyBullets(dt);
    updatePopups(dt);
    resolveCollisions();

    /* ---- 웨이브 진행 ---- */
    const cfg = CONFIG.game;
    waveTime += dt;
    while (pending.length && pending[0].t <= waveTime) {
      spawnFromEvent(pending.shift());
    }

    if (!waveCleared && pending.length === 0 && enemies.length === 0) {
      waveCleared = true;
      nextWaveTimer = cfg.wave.gap;
      syncHud(true);
    }

    if (waveCleared) {
      nextWaveTimer -= dt;
      if (nextWaveTimer <= 0) nextWave();
    }

    if (banner) {
      banner.timer -= dt;
      if (banner.timer <= 0) banner = null;
    }

    combo = comboTimer > 0 ? combo : 0;
    comboTimer = Math.max(0, comboTimer - dt);
    shake = Math.max(0, shake - dt * 26);

    updateHudTimerOnly(dt);
  }

  function updateHudTimerOnly(dt) {
    hudTimer -= dt;
    if (hudTimer <= 0) {
      hudTimer = 0.15;
      syncHud(false);
    }
  }

  function updateStars(dt, factor) {
    for (const star of stars) {
      star.y += star.speed * factor * dt;
      if (star.y > height + 4) {
        star.y = -4;
        star.x = Math.random() * width;
      }
    }
  }

  /* ---------------------------------------------------------------- */
  /* 조종 / 발사                                                      */
  /* ---------------------------------------------------------------- */

  function updatePlayers(dt, hands) {
    const cfg = CONFIG.game;
    let anyControlled = false;

    for (const player of players) {
      if (!player.alive) continue;

      let controlled = false;

      // 1) 손 (P1 = 첫 번째 손, P2 = 두 번째 손)
      const hand = hands[player.index];
      if (hand) {
        const wrist = hand.wrist;
        const palm = hand.middle_finger_mcp || hand.index_finger_mcp;
        if (wrist && palm) {
          player.targetX = (wrist.x + palm.x) / 2;
          player.targetY = (wrist.y + palm.y) / 2;
          player.aimTarget = handAim(hand);
          controlled = true;
          if (player.index === 0) {
            // P1 이 손으로 조종하면 마우스 위치는 더 이상 쓰지 않습니다.
            pointer.x = null;
            pointer.y = null;
          }
        }
      }

      // 2) 키보드
      const keys = MOVE_KEYS[player.index];
      const moveSpeed = 340 * dt;
      let keyboardMoved = false;
      if (keyIsDown(keys.left)) {
        player.targetX -= moveSpeed;
        keyboardMoved = true;
      }
      if (keyIsDown(keys.right)) {
        player.targetX += moveSpeed;
        keyboardMoved = true;
      }
      if (keyIsDown(keys.up)) {
        player.targetY -= moveSpeed;
        keyboardMoved = true;
      }
      if (keyIsDown(keys.down)) {
        player.targetY += moveSpeed;
        keyboardMoved = true;
      }
      if (keyboardMoved) {
        controlled = true;
        player.aimTarget = 0;
        if (player.index === 0) {
          // 키보드로 옮긴 위치를 마우스 위치로 기억해 되돌아가지 않게 합니다.
          pointer.x = player.targetX;
          pointer.y = player.targetY;
        }
      }

      // 3) 마우스 (P1 전용)
      if (!controlled && player.index === 0 && pointer.x !== null && pointer.y !== null) {
        player.targetX = pointer.x;
        player.targetY = pointer.y;
        player.aimTarget = 0;
        controlled = true;
      }

      // 손이 없으면 항상 위쪽으로 발사
      if (!controlled) player.aimTarget = 0;

      if (controlled) anyControlled = true;

      const minY = height * cfg.player.minYRatio;
      const maxY = height * cfg.player.maxYRatio;
      player.targetX = constrain(player.targetX, 34, width - 34);
      player.targetY = constrain(player.targetY, minY, maxY);

      const follow = Math.min(1, cfg.player.follow * dt);
      player.x += (player.targetX - player.x) * follow;
      player.y += (player.targetY - player.y) * follow;
      player.invuln = Math.max(0, player.invuln - dt);
      player.bombCooldown = Math.max(0, player.bombCooldown - dt);

      // 조준 각도 부드럽게 회전
      player.aim = approachAngle(player.aim, player.aimTarget, Math.min(1, 16 * dt));
      player.aim = constrain(player.aim, -AIM.maxTilt - 0.2, AIM.maxTilt + 0.2);
    }

    hoverHint = anyControlled ? 0 : hoverHint + dt;
  }

  /** 검지가 가리키는 방향 (0 = 위, + = 오른쪽) */
  function handAim(hand) {
    const mcp = hand.index_finger_mcp;
    const tip = hand.index_finger_tip;
    if (!mcp || !tip) return 0;

    const dx = tip.x - mcp.x;
    const dy = tip.y - mcp.y;
    if (Math.hypot(dx, dy) < 10) return 0; // 손가락이 너무 짧게 보이면 무시

    return Math.atan2(dx, -dy);
  }

  function approachAngle(current, target, k) {
    let diff = target - current;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    return current + diff * k;
  }

  function updateBombs(analyses) {
    for (const player of players) {
      if (!player.alive) continue;

      const pinching = Boolean(analyses[player.index]?.isPinching);
      player.pinching = pinching;
      if (pinching && !player.prevPinching) useBomb(player.index);
      player.prevPinching = pinching;
    }
  }

  function updateShooting(dt) {
    const cfg = CONFIG.game;
    for (const player of players) {
      if (!player.alive) continue;
      player.fireTimer -= dt;
      if (player.fireTimer <= 0) {
        firePlayerBullets(player);
        player.fireTimer = cfg.player.fireInterval;
      }
    }
  }

  function firePlayerBullets(player) {
    const cfg = CONFIG.game;
    const speed = cfg.player.bulletSpeed;
    const tilt = constrain(player.aim, -AIM.maxTilt, AIM.maxTilt);
    const theme = themeId();

    // 두 갈래 (좌/우 포신) — 기울기 + 약간의 벌어짐
    for (const side of [-1, 1]) {
      const angle = tilt + side * AIM.spread;
      bullets.push({
        owner: player.index,
        theme,
        angle,
        x: player.x + Math.sin(angle) * 12,
        y: player.y - Math.cos(angle) * 16,
        vx: Math.sin(angle) * speed,
        vy: -Math.cos(angle) * speed,
        radius: 4,
        damage: 1,
      });
    }

    if (bullets.length > 180) bullets.splice(0, bullets.length - 180);
  }

  function updateBullets(dt) {
    const margin = 40;
    bullets = bullets.filter((bullet) => {
      bullet.x += bullet.vx * dt;
      bullet.y += bullet.vy * dt;
      return bullet.y > -margin && bullet.x > -margin && bullet.x < width + margin;
    });
  }

  function updateEnemies(dt) {
    for (const enemy of enemies) {
      if (enemy.dead) continue;

      enemy.t += dt;
      enemy.hurt = Math.max(0, enemy.hurt - dt);

      if (enemy.kind === "boss") {
        enemy.y += (enemy.targetY - enemy.y) * Math.min(1, dt * 2.4);
        enemy.x = width / 2 + Math.sin(enemy.t * 0.7) * width * 0.28;
      } else if (enemy.kind === "gunner") {
        if (enemy.y < enemy.targetY) enemy.y += enemy.speed * dt;
        else enemy.y += Math.sin(enemy.t * 1.4) * 0.35;
        enemy.x = enemy.baseX + Math.sin(enemy.t * 1.3 + enemy.phase) * enemy.sway;
      } else {
        enemy.y += enemy.speed * dt;
        enemy.x = enemy.baseX + Math.sin(enemy.t * 2.2 + enemy.phase) * enemy.sway;
        if (enemy.kind === "diver") {
          enemy.x += Math.sin(enemy.t * 3.4 + enemy.phase) * 40 * dt;
        }
      }

      // 발사
      if (enemy.fireEvery > 0 && enemy.y > 0) {
        enemy.fireTimer -= dt;
        if (enemy.fireTimer <= 0) {
          enemy.fireTimer = enemy.fireEvery * (0.75 + Math.random() * 0.7);
          enemyShoot(enemy);
        }
      }

      if (enemy.y > height + 70) enemy.dead = true;
    }

    enemies = enemies.filter((enemy) => !enemy.dead);
  }

  /** 가장 가까운 살아있는 전투기 */
  function nearestPlayer(x, y) {
    let found = null;
    let bestDistance = Infinity;
    for (const player of players) {
      if (!player.alive) continue;
      const d = Math.hypot(player.x - x, player.y - y);
      if (d < bestDistance) {
        bestDistance = d;
        found = player;
      }
    }
    return found;
  }

  function enemyShoot(enemy) {
    const target = nearestPlayer(enemy.x, enemy.y);
    if (!target) return;

    const speed = CONFIG.game.enemyBulletSpeed + Math.min(wave, 8) * 5;
    const baseAngle = Math.atan2(target.y - enemy.y, target.x - enemy.x);

    if (enemy.kind === "boss") {
      for (let i = -1; i <= 1; i += 1) {
        spawnEnemyBullet(enemy.x, enemy.y + 20, baseAngle + i * 0.26, speed * 0.92);
      }
      return;
    }

    spawnEnemyBullet(enemy.x, enemy.y + enemy.radius * 0.6, baseAngle, speed);
  }

  function spawnEnemyBullet(x, y, angle, speed) {
    enemyBullets.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      radius: 5,
    });
    if (enemyBullets.length > 200) enemyBullets.shift();
  }

  function updateEnemyBullets(dt) {
    const margin = 40;
    enemyBullets = enemyBullets.filter((bullet) => {
      bullet.x += bullet.vx * dt;
      bullet.y += bullet.vy * dt;
      return (
        bullet.x > -margin &&
        bullet.x < width + margin &&
        bullet.y > -margin &&
        bullet.y < height + margin
      );
    });
  }

  function updatePopups(dt) {
    popups = popups.filter((popup) => {
      popup.y += popup.vy * dt;
      popup.life -= dt;
      return popup.life > 0;
    });
  }

  /** 화면 전체 폭탄 (index 번째 전투기) */
  function useBomb(index = 0) {
    const player = players[index];
    if (!player || !player.alive) return false;
    if (state !== STATE.PLAYING || player.bombCooldown > 0 || player.bombs <= 0) return false;

    const cfg = CONFIG.game;
    player.bombs -= 1;
    player.bombCooldown = cfg.bombs.cooldown;
    shake = 16;

    Magic.burst(player.x, player.y, 46, 460, themeId());
    for (const bullet of enemyBullets) {
      Magic.burst(bullet.x, bullet.y, 3, 90, themeId());
    }
    enemyBullets = [];

    for (const enemy of enemies) {
      if (enemy.dead) continue;
      enemy.hp -= cfg.bombs.damage;
      enemy.hurt = 0.15;
      if (enemy.hp <= 0) killEnemy(enemy);
    }

    popups.push({
      x: player.x,
      y: player.y - 40,
      text: `${player.style.name} BOMB!`,
      vy: -40,
      life: 0.9,
      size: 22,
    });
    syncHud(true);
    return true;
  }

  /** 모든 살아있는 전투기에게 폭탄 보급 */
  function grantBombs(amount) {
    const max = CONFIG.game.bombs.max;
    for (const player of players) {
      if (!player.alive) continue;
      player.bombs = Math.min(max, player.bombs + amount);
    }
  }

  /* ---------------------------------------------------------------- */
  /* 충돌                                                             */
  /* ---------------------------------------------------------------- */

  function resolveCollisions() {
    // 내 탄환 → 적
    for (const bullet of bullets) {
      if (bullet.dead) continue;
      for (const enemy of enemies) {
        if (enemy.dead) continue;
        if (distance(bullet, enemy) < bullet.radius + enemy.radius) {
          bullet.dead = true;
          enemy.hp -= bullet.damage;
          enemy.hurt = 0.12;
          Magic.burst(bullet.x, bullet.y, 3, 80, bullet.theme);
          if (enemy.hp <= 0) killEnemy(enemy);
          break;
        }
      }
    }
    bullets = bullets.filter((bullet) => !bullet.dead);

    // 적 탄환 → 전투기
    for (const bullet of enemyBullets) {
      for (const player of players) {
        if (!player.alive) continue;
        if (distance(bullet, player) < bullet.radius + player.radius) {
          bullet.dead = true;
          hitPlayer(player);
          break;
        }
      }
    }
    enemyBullets = enemyBullets.filter((bullet) => !bullet.dead);

    // 적 본체 → 전투기
    for (const enemy of enemies) {
      if (enemy.dead) continue;
      for (const player of players) {
        if (!player.alive) continue;
        if (distance(enemy, player) < enemy.radius + player.radius) {
          if (enemy.kind !== "boss") killEnemy(enemy, true);
          hitPlayer(player);
          break;
        }
      }
    }
    enemies = enemies.filter((enemy) => !enemy.dead);
  }

  function distance(a, b) {
    return Math.hypot(a.x - b.x, a.y - b.y);
  }

  function hitPlayer(player) {
    if (!player || !player.alive || player.invuln > 0 || state !== STATE.PLAYING) return;

    player.hp -= 1;
    player.invuln = 1.6;
    shake = 12;
    combo = 0;
    comboTimer = 0;
    Magic.burst(player.x, player.y, 26, 300, themeId());

    if (player.hp <= 0) {
      player.hp = 0;
      player.alive = false;
      player.pinching = false;
      player.prevPinching = false;
      Magic.burst(player.x, player.y, 46, 380, themeId());

      popups.push({
        x: player.x,
        y: player.y - 30,
        text: `${player.style.name} DOWN`,
        vy: -36,
        life: 1.2,
        size: 18,
      });

      if (!players.some((other) => other.alive)) gameOver();
    }
    syncHud(true);
  }

  function killEnemy(enemy, silent = false) {
    if (enemy.dead) return;
    enemy.dead = true;

    score += enemy.score;
    combo += 1;
    comboTimer = 2;

    popups.push({
      x: enemy.x,
      y: enemy.y,
      text: `+${enemy.score}`,
      vy: -42,
      life: 0.8,
      size: 13,
    });

    if (enemy.kind === "boss") {
      Magic.burst(enemy.x, enemy.y, 80, 520, themeId());
      grantBombs(2);
      shake = 18;
      banner = { text: "BOSS DOWN", sub: "+ BOMB", timer: 1.6, duration: 1.6 };
    } else if (!silent) {
      Magic.burst(enemy.x, enemy.y, 18, 240, themeId());
    }
  }

  function gameOver() {
    state = STATE.OVER;
    for (const player of players) {
      player.prevPinching = false;
    }
    Magic.burst(width / 2, height * 0.7, 70, 460, themeId());
    shake = 20;

    if (score > best) {
      best = score;
      writeBest(best);
    }
    syncHud(true);
  }

  /* ---------------------------------------------------------------- */
  /* 그리기                                                           */
  /* ---------------------------------------------------------------- */

  /** 웹캠 위에 깔리는 어두운 우주 배경 + 별 (게임 중에만) */
  function drawBackdrop() {
    if (state === STATE.READY) return;

    noStroke();
    fill(4, 6, 13, 140);
    rect(0, 0, width, height);

    push();
    for (const star of stars) {
      fill(190, 225, 255, star.alpha);
      circle(star.x, star.y, star.size);
    }
    pop();

    // 아래쪽 위험 지대
    push();
    noFill();
    stroke(255, 120, 160, 26);
    strokeWeight(1);
    line(0, height - 8, width, height - 8);
    pop();
  }

  function draw() {
    if (state === STATE.READY) {
      drawStartScreen();
      return;
    }
    if (!players.length) return;

    push();
    if (shake > 0.2) {
      translate(random(-shake, shake) * 0.5, random(-shake, shake) * 0.5);
    }

    drawEnemies();
    drawEnemyBullets();
    drawPlayerBullets();
    drawPlayers();
    drawPopups();
    drawHud();

    pop();

    drawBanner();
    if (state === STATE.PAUSED) drawPausedOverlay();
    if (state === STATE.OVER) drawGameOverOverlay();
  }

  function drawPlayers() {
    for (const player of players) {
      if (!player.alive) continue;
      drawPlayer(player);
    }
  }

  function drawPlayer(player) {
    // 피격 직후에만 깜빡임 (시작 무적 시간에는 그대로 보이게)
    if (player.invuln > 0 && player.hp < player.maxHp && Math.floor(player.invuln * 14) % 2 === 0) {
      return;
    }

    const { core, glow, edge } = player.style;

    push();
    translate(player.x, player.y);
    rotate(player.aim * 0.55);

    // 엔진 불꽃
    blendMode(ADD);
    noStroke();
    fill(glow[0], glow[1], glow[2], 60);
    ellipse(0, 18, 30, 46);
    fill(core[0], core[1], core[2], 110);
    ellipse(0, 15, 12, 26);
    blendMode(BLEND);

    // 동체
    stroke(glow[0], glow[1], glow[2], 220);
    strokeWeight(2);
    fill(10, 14, 24, 240);
    triangle(0, -22, 15, 14, -15, 14);

    // 날개
    noStroke();
    fill(edge[0], edge[1], edge[2], 150);
    triangle(-14, 6, -26, 18, -7, 15);
    triangle(14, 6, 26, 18, 7, 15);

    // 코어
    fill(core[0], core[1], core[2]);
    circle(0, -2, 8);
    fill(glow[0], glow[1], glow[2], 150);
    circle(0, -2, 15);

    pop();

    // 조준선 (검지를 기울였을 때 어느 쪽으로 나가는지 표시)
    const tilt = constrain(player.aim, -AIM.maxTilt, AIM.maxTilt);
    if (Math.abs(tilt) > 0.05) {
      push();
      noStroke();
      const dx = Math.sin(tilt);
      const dy = -Math.cos(tilt);
      for (let i = 1; i <= 3; i += 1) {
        const alpha = 150 - i * 40;
        fill(glow[0], glow[1], glow[2], alpha);
        circle(player.x + dx * (26 + i * 12), player.y + dy * (26 + i * 12), 4 - i * 0.6);
      }
      pop();
    }

    // 이름표 (P1 / P2)
    push();
    noStroke();
    fill(glow[0], glow[1], glow[2], 170);
    textAlign(CENTER, BOTTOM);
    textSize(9);
    text(player.style.name, player.x, player.y - 26);
    pop();
  }

  function drawPlayerBullets() {
    push();
    blendMode(ADD);
    noStroke();

    for (const bullet of bullets) {
      const style = PLAYER_STYLES[bullet.owner] || PLAYER_STYLES[0];
      const { core, glow } = style;

      push();
      translate(bullet.x, bullet.y);
      rotate(bullet.angle);

      fill(glow[0], glow[1], glow[2], 70);
      circle(0, 0, bullet.radius * 5);
      fill(glow[0], glow[1], glow[2], 160);
      ellipse(0, 0, bullet.radius * 1.6, bullet.radius * 3.4);
      fill(core[0], core[1], core[2]);
      ellipse(0, -4, bullet.radius * 0.9, bullet.radius * 4.2);

      pop();
    }

    blendMode(BLEND);
    pop();
  }

  function drawEnemies() {
    for (const enemy of enemies) {
      const palette = ENEMY_COLORS[enemy.kind] || ENEMY_COLORS.scout;
      const flash = enemy.hurt > 0 ? 1 : 0;

      push();
      translate(enemy.x, enemy.y);

      if (enemy.kind === "boss") {
        blendMode(ADD);
        noStroke();
        fill(palette.body[0], palette.body[1], palette.body[2], 40);
        circle(0, 0, enemy.radius * 3.2);
        blendMode(BLEND);
        rotate(Math.sin(enemy.t * 0.8) * 0.1);

        noStroke();
        fill(flash ? 255 : palette.body[0], flash ? 255 : palette.body[1], flash ? 255 : palette.body[2]);
        drawPolygon(6, enemy.radius, Math.PI / 6);
        fill(flash ? 255 : palette.edge[0], flash ? 255 : palette.edge[1], flash ? 255 : palette.edge[2], 220);
        drawPolygon(6, enemy.radius * 0.62, 0);
        fill(12, 10, 20, 235);
        drawPolygon(6, enemy.radius * 0.42, Math.PI / 6);
        fill(255, 220, 240);
        circle(0, 0, enemy.radius * 0.34);
      } else {
        blendMode(ADD);
        noStroke();
        fill(palette.body[0], palette.body[1], palette.body[2], 34);
        circle(0, 0, enemy.radius * 2.6);
        blendMode(BLEND);

        noStroke();
        fill(flash ? 255 : palette.body[0], flash ? 255 : palette.body[1], flash ? 255 : palette.body[2]);

        if (enemy.kind === "scout") {
          quad(0, -enemy.radius, enemy.radius, 0, 0, enemy.radius, -enemy.radius, 0);
        } else if (enemy.kind === "diver") {
          triangle(0, enemy.radius + 4, enemy.radius, -enemy.radius, -enemy.radius, -enemy.radius);
        } else {
          drawPolygon(5, enemy.radius, enemy.t * 0.9);
        }

        fill(flash ? 255 : palette.edge[0], flash ? 255 : palette.edge[1], flash ? 255 : palette.edge[2], 230);
        circle(0, 0, enemy.radius * 0.55);
      }

      pop();
    }
  }

  function drawPolygon(sides, radius, rotation) {
    beginShape();
    for (let i = 0; i < sides; i += 1) {
      const angle = rotation + (i / sides) * Math.PI * 2;
      vertex(Math.cos(angle) * radius, Math.sin(angle) * radius);
    }
    endShape(CLOSE);
  }

  function drawEnemyBullets() {
    push();
    blendMode(ADD);
    noStroke();
    for (const bullet of enemyBullets) {
      fill(255, 90, 130, 45);
      circle(bullet.x, bullet.y, bullet.radius * 5.4);
      fill(255, 130, 165, 130);
      circle(bullet.x, bullet.y, bullet.radius * 2.6);
      fill(255, 240, 245);
      circle(bullet.x, bullet.y, bullet.radius * 1.05);
    }
    blendMode(BLEND);
    pop();
  }

  function drawPopups() {
    push();
    textAlign(CENTER, CENTER);
    noStroke();
    for (const popup of popups) {
      const alpha = Math.min(1, popup.life / 0.35) * 230;
      fill(255, 255, 255, alpha);
      textSize(popup.size);
      text(popup.text, popup.x, popup.y);
    }
    pop();
  }

  function drawHud() {
    push();

    // 점수
    textAlign(LEFT, TOP);
    noStroke();
    fill(180, 200, 225, 150);
    textSize(10);
    text("SCORE", 18, 14);
    fill(255);
    textSize(22);
    text(score.toLocaleString("ko-KR"), 18, 27);

    // 웨이브
    textAlign(CENTER, TOP);
    fill(180, 200, 225, 150);
    textSize(10.5);
    text(`WAVE ${wave}`, width / 2, 16);
    if (combo >= 3 && comboTimer > 0) {
      fill(255, 212, 121, 230);
      textSize(12);
      text(`COMBO ×${combo}`, width / 2, 32);
    }

    // 최고 점수
    textAlign(RIGHT, TOP);
    fill(180, 200, 225, 140);
    textSize(10);
    text("BEST", width - 18, 14);
    fill(220, 230, 245, 210);
    textSize(14);
    text(best.toLocaleString("ko-KR"), width - 18, 27);

    // 전투기 상태 (P1 왼쪽 / P2 오른쪽)
    drawPlayerStatus(players[0], "left");
    drawPlayerStatus(players[1], "right");

    // 보스 체력 바
    const boss = enemies.find((enemy) => enemy.kind === "boss");
    if (boss) {
      const barWidth = width * 0.56;
      const barX = (width - barWidth) / 2;
      const barY = 52;
      noStroke();
      fill(10, 12, 20, 170);
      rect(barX, barY, barWidth, 8, 4);
      fill(255, 82, 148);
      rect(barX, barY, barWidth * Math.max(0, boss.hp / boss.maxHp), 8, 4);
    }

    // 아무도 조종하지 않을 때 안내
    if (hoverHint > 2 && state === STATE.PLAYING) {
      textAlign(CENTER, BOTTOM);
      fill(255, 255, 255, 170);
      textSize(12);
      text(
        "손을 화면에 보여주세요 · 1P 마우스/WASD · 2P ←↑↓→",
        width / 2,
        height - 78,
      );
    }

    pop();
  }

  /** 전투기 한 명의 실드/폭탄 표시 */
  function drawPlayerStatus(player, side) {
    if (!player) return;

    const { glow, core } = player.style;
    const isLeft = side === "left";
    const baseX = isLeft ? 18 : width - 18;
    const labelY = height - 60;
    const shieldY = height - 38;
    const bombY = height - 16;

    push();
    textAlign(isLeft ? LEFT : RIGHT, BOTTOM);
    noStroke();

    // 이름
    fill(player.alive ? glow[0] : 150, player.alive ? glow[1] : 150, player.alive ? glow[2] : 155, 220);
    textSize(10.5);
    text(player.style.name, baseX, labelY);

    // 실드
    for (let i = 0; i < player.maxHp; i += 1) {
      const cx = isLeft ? baseX + 5 + i * 18 : baseX - 5 - i * 18;
      if (i < player.hp) {
        fill(glow[0], glow[1], glow[2], 230);
        circle(cx, shieldY, 8);
        fill(core[0], core[1], core[2], 80);
        circle(cx, shieldY, 15);
      } else {
        noFill();
        stroke(255, 255, 255, 50);
        strokeWeight(1.5);
        circle(cx, shieldY, 10);
        noStroke();
      }
    }

    // 폭탄
    textAlign(isLeft ? LEFT : RIGHT, BOTTOM);
    fill(player.alive ? 255 : 140);
    textSize(14);
    let bombText = "";
    for (let i = 0; i < player.bombs; i += 1) bombText += "◆";
    text(bombText || "—", baseX, bombY);

    pop();
  }

  function drawBanner() {
    if (!banner) return;

    const t = banner.timer / banner.duration;
    const alpha = Math.min(1, (1 - t) * 4) * Math.min(1, t * 4);
    const isBoss = banner.text === "WARNING";

    push();
    textAlign(CENTER, CENTER);
    noStroke();
    fill(4, 6, 13, 150 * alpha);
    rect(0, height * 0.34 - 44, width, 88);

    if (isBoss) {
      fill(255, 110, 160, 235 * alpha);
    } else {
      fill(255, 255, 255, 235 * alpha);
    }
    textSize(isBoss ? 30 : 34);
    text(banner.text, width / 2, height * 0.34 - 8);

    if (banner.sub) {
      if (isBoss) {
        fill(255, 200, 220, 200 * alpha);
      } else {
        fill(200, 220, 240, 200 * alpha);
      }
      textSize(12);
      text(banner.sub, width / 2, height * 0.34 + 22);
    }
    pop();
  }

  function drawStartScreen() {
    const theme = PLAYER_STYLES[0];
    const cardWidth = Math.min(470, width - 48);
    const cardHeight = 268;
    const x = (width - cardWidth) / 2;
    const y = (height - cardHeight) / 2;

    push();

    // 배경을 살짝 어둡게
    noStroke();
    fill(4, 6, 12, 95);
    rect(0, 0, width, height);

    // 카드
    fill(8, 11, 19, 228);
    stroke(theme.glow[0], theme.glow[1], theme.glow[2], 120);
    strokeWeight(1.5);
    rect(x, y, cardWidth, cardHeight, 18);

    noStroke();
    textAlign(CENTER, TOP);
    fill(theme.core[0], theme.core[1], theme.core[2]);
    textSize(22);
    text("HAND POSE SHOOTER · 2P", width / 2, y + 20);

    fill(190, 205, 225, 200);
    textSize(12);
    text("두 손으로 두 대의 전투기를 조종하세요", width / 2, y + 50);

    textAlign(LEFT, TOP);
    textSize(11.5);

    const lines = [
      ["✋", "손 두 개 = 전투기 두 대 (P1 청록 · P2 주황)"],
      ["☝️", "검지를 기울이면 그 방향으로 미사일 발사"],
      ["🤏", "핀치 · Space(P1) · B(P2) = 화면 전체 폭탄"],
      ["🖱", "1P 마우스 이동 · 클릭 = 폭탄"],
      ["⌨", "1P WASD · 2P ←↑↓→ 로도 조종"],
    ];

    lines.forEach(([icon, textLine], index) => {
      fill(230, 238, 250, 235);
      text(`${icon}  ${textLine}`, x + 26, y + 78 + index * 23);
    });

    const alpha = 150 + Math.sin(frameCount * 0.08) * 80;
    textAlign(CENTER, BOTTOM);
    fill(theme.glow[0], theme.glow[1], theme.glow[2], alpha);
    textSize(13);
    text("클릭 또는 Enter 로 시작", width / 2, y + cardHeight - 16);

    pop();
  }

  function drawPausedOverlay() {
    push();
    noStroke();
    fill(4, 6, 13, 170);
    rect(0, 0, width, height);
    textAlign(CENTER, CENTER);
    fill(255);
    textSize(30);
    text("PAUSED", width / 2, height / 2 - 12);
    fill(190, 200, 220, 200);
    textSize(12.5);
    text("P 또는 계속하기 버튼으로 재개", width / 2, height / 2 + 26);
    pop();
  }

  function drawGameOverOverlay() {
    const down = players.map((player) => player.style.name).join(" · ");

    push();
    noStroke();
    fill(4, 6, 13, 185);
    rect(0, 0, width, height);

    textAlign(CENTER, CENTER);
    fill(255, 110, 150);
    textSize(38);
    text("GAME OVER", width / 2, height / 2 - 66);

    fill(255);
    textSize(20);
    text(`SCORE ${score.toLocaleString("ko-KR")}`, width / 2, height / 2 - 12);

    fill(190, 200, 220, 200);
    textSize(13);
    text(`BEST ${best.toLocaleString("ko-KR")} · WAVE ${wave}`, width / 2, height / 2 + 20);

    fill(255, 255, 255, 120);
    textSize(11);
    text(down, width / 2, height / 2 + 44);

    fill(255, 255, 255, 180);
    textSize(12);
    text("Enter 키 또는 '다시 시작' 버튼으로 재도전", width / 2, height / 2 + 72);
    pop();
  }

  /* ---------------------------------------------------------------- */
  /* 별 / HUD 동기화 / 저장                                           */
  /* ---------------------------------------------------------------- */

  function buildStars() {
    stars = [];
    const count = 70;
    for (let i = 0; i < count; i += 1) {
      const layer = Math.random();
      stars.push({
        x: Math.random() * (typeof width === "number" ? width : 640),
        y: Math.random() * (typeof height === "number" ? height : 480),
        speed: 14 + layer * 60,
        size: 0.8 + layer * 1.8,
        alpha: 60 + layer * 160,
      });
    }
  }

  function themeId() {
    return Magic.mode === "ice" ? "ice" : "fire";
  }

  function readBest() {
    try {
      return Number(localStorage.getItem(CONFIG.game.bestKey)) || 0;
    } catch (error) {
      return 0;
    }
  }

  function writeBest(value) {
    try {
      localStorage.setItem(CONFIG.game.bestKey, String(value));
    } catch (error) {
      /* 저장소를 쓸 수 없는 환경은 무시 */
    }
  }

  /** HTML 게임 패널 갱신 */
  function syncHud(force) {
    const panel = document.getElementById("game-panel");
    if (!panel) return;

    const statusText = {
      ready: "대기",
      playing: "진행 중",
      paused: "일시정지",
      over: "게임 오버",
    }[state];

    panel.dataset.state = state;

    const statusEl = document.getElementById("game-status");
    if (statusEl) statusEl.textContent = statusText;

    const scoreEl = document.getElementById("game-score");
    if (scoreEl) scoreEl.textContent = score.toLocaleString("ko-KR");

    const waveEl = document.getElementById("game-wave");
    if (waveEl) waveEl.textContent = String(Math.max(1, wave));

    const bestEl = document.getElementById("game-best");
    if (bestEl) bestEl.textContent = best.toLocaleString("ko-KR");

    const startBtn = document.getElementById("game-start");
    if (startBtn) {
      startBtn.textContent =
        state === STATE.OVER ? "다시 시작" : state === STATE.READY ? "게임 시작" : "재시작";
    }

    const pauseBtn = document.getElementById("game-pause");
    if (pauseBtn) {
      pauseBtn.textContent = state === STATE.PAUSED ? "계속하기" : "일시정지";
      pauseBtn.disabled = state !== STATE.PLAYING && state !== STATE.PAUSED;
    }

    if (force) {
      const hint = document.getElementById("game-hint");
      if (hint) {
        hint.textContent =
          state === STATE.PLAYING
            ? "1P: 손·마우스·WASD / 2P: 손·←↑↓→ · 검지를 기울여 조준 · 폭탄 Space / B"
            : state === STATE.PAUSED
              ? "일시정지 상태 · P 키로 계속"
              : state === STATE.OVER
                ? "게임 오버 · 다시 도전해 보세요"
                : "두 손으로 2인 협동 플레이 · 검지를 기울이면 그 방향으로 발사";
      }
    }
  }

  /* ---------------------------------------------------------------- */

  return {
    init,
    start,
    reset,
    togglePause,
    useBomb,
    setPointer,
    update,
    draw,
    drawBackdrop,
    STATE,
    isActive() {
      return state !== STATE.READY;
    },
    isPlaying() {
      return state === STATE.PLAYING;
    },
    get state() {
      return state;
    },
    get score() {
      return score;
    },
    get wave() {
      return wave;
    },
    get enemies() {
      return enemies.length;
    },
    get bombs() {
      return players[0] ? players[0].bombs : 0;
    },
    get bombs2() {
      return players[1] ? players[1].bombs : 0;
    },
    /** 디버깅/확장용: 두 전투기의 상태 사본 */
    get players() {
      return players.map((player) => ({ ...player }));
    },
    /** 하위 호환: P1 상태 사본 */
    get player() {
      return players[0] ? { ...players[0] } : null;
    },
  };
})();
