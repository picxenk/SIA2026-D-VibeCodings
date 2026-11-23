// ============================================================
// 용의 결투 · ml5.js HandPose
// ------------------------------------------------------------
// 양손의 엄지·검지 사이에 용 머리가 나타납니다.
// 손가락을 벌리면 불을 뿜고, 상대 용을 먼저 쓰러뜨리면 승리!
// ============================================================

let handPose;
let video;
let hands = [];

// --- 게임 상태 ---
let dragons = [];
let phase = "waiting"; // waiting | playing | over
let started = false;
let roundStart = 0;
let winner = null;
let validHandCount = 0;
let lastHitSound = 0;

// --- 연출 ---
let bg;
let embers = [];
let flames = [];
let sparks = [];
let shake = 0;
let shakeX = 0;
let shakeY = 0;

// --- 밸런스 ---
const SPREAD_START = 0.75; // 이 비율부터 불이 나옴
const SPREAD_FULL = 1.25; // 최대 화력
const MAX_FLAMES = 400;
const ROUND_GRACE_MS = 1800;
const FIRE_RANGE = 380;
const FIRE_CONE = 0.42; // 조준 판정 각도(라디안)
const DAMAGE_PER_SEC = 26;
const DRAGON_BASE_SIZE = 120;

// 용별 불꽃 색 (청룡 = 청록, 홍룡 = 주황)
const FIRE_PALETTES = [
  { hot: [215, 255, 250], mid: [80, 225, 210], cold: [20, 110, 220] },
  { hot: [255, 245, 180], mid: [255, 150, 50], cold: [210, 45, 25] },
];

/* ============================================================
   1. 사운드 (Web Audio로 합성 — 외부 파일 없음)
   ============================================================ */

const audio = {
  ctx: null,
  master: null,
  noise: null,
  voices: [],

  init() {
    if (this.ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;

    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.55;
    this.master.connect(this.ctx.destination);

    // 2초짜리 노이즈 버퍼
    const len = this.ctx.sampleRate * 2;
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    this.noise = buffer;

    // 불 소리 2채널 (용마다 하나)
    for (let i = 0; i < 2; i++) {
      const src = this.ctx.createBufferSource();
      src.buffer = buffer;
      src.loop = true;

      const band = this.ctx.createBiquadFilter();
      band.type = "bandpass";
      band.frequency.value = 800;
      band.Q.value = 0.6;

      const low = this.ctx.createBiquadFilter();
      low.type = "lowpass";
      low.frequency.value = 2200;

      const gain = this.ctx.createGain();
      gain.gain.value = 0;

      const panner = this.ctx.createStereoPanner
        ? this.ctx.createStereoPanner()
        : null;

      src.connect(band);
      band.connect(low);
      low.connect(gain);
      if (panner) {
        gain.connect(panner);
        panner.connect(this.master);
      } else {
        gain.connect(this.master);
      }
      src.start();

      this.voices.push({ src, band, low, gain, panner });
    }
  },

  resume() {
    this.init();
    if (this.ctx && this.ctx.state === "suspended") this.ctx.resume();
  },

  setFire(index, amount, panX) {
    if (!this.ctx) return;
    const voice = this.voices[index];
    if (!voice) return;

    const now = this.ctx.currentTime;
    voice.gain.gain.setTargetAtTime(amount * 0.22, now, 0.05);
    voice.band.frequency.setTargetAtTime(500 + amount * 1300, now, 0.08);
    voice.low.frequency.setTargetAtTime(1800 + amount * 2200, now, 0.08);
    if (voice.panner) {
      voice.panner.pan.setTargetAtTime(panX, now, 0.08);
    }
  },

  hit() {
    if (!this.ctx || this.ctx.state !== "running") return;
    const now = this.ctx.currentTime;

    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;

    const band = this.ctx.createBiquadFilter();
    band.type = "bandpass";
    band.frequency.value = 1500;
    band.Q.value = 1.2;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.28, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);

    src.connect(band);
    band.connect(gain);
    gain.connect(this.master);
    src.start(now, Math.random() * 1.5, 0.1);
  },

  boom() {
    if (!this.ctx || this.ctx.state !== "running") return;
    const now = this.ctx.currentTime;

    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;

    const low = this.ctx.createBiquadFilter();
    low.type = "lowpass";
    low.frequency.value = 380;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.5, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.55);

    src.connect(low);
    low.connect(gain);
    gain.connect(this.master);
    src.start(now, Math.random(), 0.6);
  },

  roar() {
    if (!this.ctx || this.ctx.state !== "running") return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(150, now);
    osc.frequency.exponentialRampToValueAtTime(55, now + 1.1);

    const filter = this.ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(950, now);
    filter.frequency.exponentialRampToValueAtTime(280, now + 1.1);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.3, now + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 1.2);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    osc.start(now);
    osc.stop(now + 1.25);
  },
};

function unlockAudio() {
  audio.resume();
}

/* ============================================================
   2. p5 라이프사이클
   ============================================================ */

function preload() {
  handPose = ml5.handPose({ maxHands: 2 });
}

function setup() {
  createCanvas(640, 480);

  video = createCapture(VIDEO);
  video.size(width, height);
  video.hide();

  handPose.detectStart(video, gotHands);

  dragons = [
    makeDragon(
      0,
      { body: [30, 140, 112], mane: [55, 185, 190], horn: [240, 200, 90] },
      width * 0.28
    ),
    makeDragon(
      1,
      { body: [158, 52, 48], mane: [225, 95, 55], horn: [240, 200, 90] },
      width * 0.72
    ),
  ];

  buildBackground();
  initEmbers();

  window.addEventListener("pointerdown", unlockAudio);
  window.addEventListener("keydown", unlockAudio);
}

function draw() {
  const dt = min(deltaTime, 40) / 1000;

  image(bg, 0, 0);

  const valid = hands.filter(isValidHand);
  validHandCount = valid.length;

  updatePhase(valid);
  assignHands(valid);
  updateDragons(dt);
  dragons.forEach(emitFlames);
  updateFlames();
  updateSparks();
  updateEmbers();
  updateShake();

  if (phase === "playing") applyFireDamage(dt);

  push();
  translate(shakeX, shakeY);
  drawEmbers();
  drawFlames();
  drawDragon(dragons[0]);
  drawDragon(dragons[1]);
  drawSparks();
  drawHandDots(valid);
  pop();

  drawHUD();
  drawOverlay();
  updateAudio();
}

function gotHands(results) {
  hands = results;
}

/* ============================================================
   3. 손 인식 → 용 연결
   ============================================================ */

function isValidHand(hand) {
  return (
    hand &&
    hand.wrist &&
    hand.thumb_tip &&
    hand.index_finger_tip &&
    hand.middle_finger_mcp
  );
}

/** 손에서 용이 있을 위치·방향·크기·벌림 정도를 계산 */
function handTarget(hand) {
  const wrist = hand.wrist;
  const thumb = hand.thumb_tip;
  const index = hand.index_finger_tip;

  const handSize = max(
    dist(wrist.x, wrist.y, hand.middle_finger_mcp.x, hand.middle_finger_mcp.y),
    1
  );

  const spread = dist(thumb.x, thumb.y, index.x, index.y) / handSize;
  const pos = createVector((thumb.x + index.x) / 2, (thumb.y + index.y) / 2);
  const dir = p5.Vector.sub(pos, createVector(wrist.x, wrist.y));
  if (dir.magSq() < 1) dir.set(0, -1);
  dir.normalize();
  pos.add(p5.Vector.mult(dir, handSize * 0.12));

  return { pos, angle: dir.heading(), handSize, spread };
}

/** 손과 용을 거리 기준으로 짝지어 손이 엇갈려도 용이 바뀌지 않게 함 */
function assignHands(valid) {
  dragons.forEach((d) => (d.hand = null));

  if (valid.length === 0) {
    dragons.forEach((d) => (d.active = false));
    return;
  }

  if (valid.length === 1) {
    const pos = handTarget(valid[0]).pos;
    const d =
      pos.dist(dragons[0].pos) <= pos.dist(dragons[1].pos)
        ? dragons[0]
        : dragons[1];
    d.hand = valid[0];
    d.active = true;
    dragons.forEach((other) => {
      if (other !== d) other.active = false;
    });
    return;
  }

  const [a, b] = valid;
  const pa = handTarget(a).pos;
  const pb = handTarget(b).pos;

  const straight =
    pa.dist(dragons[0].pos) + pb.dist(dragons[1].pos);
  const swapped =
    pb.dist(dragons[0].pos) + pa.dist(dragons[1].pos);

  dragons[0].hand = swapped < straight ? b : a;
  dragons[1].hand = swapped < straight ? a : b;
  dragons.forEach((d) => (d.active = true));
}

/* ============================================================
   4. 용
   ============================================================ */

function makeDragon(id, colors, homeX) {
  return {
    id,
    name: id === 0 ? "청룡" : "홍룡",
    colors,
    homeX,
    pos: createVector(homeX, height * 0.52),
    angle: -Math.PI / 2,
    scale: 0,
    fire: 0,
    hp: 100,
    hitFlash: 0,
    dead: false,
    celebrate: false,
    hand: null,
    active: false,
  };
}

function updateDragons(dt) {
  for (const d of dragons) {
    d.hitFlash = max(0, d.hitFlash - dt * 3.5);

    if (phase === "over") {
      d.fire = lerp(d.fire, 0, 0.2);
      continue;
    }

    if (d.dead) {
      d.fire = 0;
      continue;
    }

    if (d.hand) {
      const t = handTarget(d.hand);

      d.pos.lerp(t.pos, 0.35);
      d.angle = lerpAngle(d.angle, t.angle, 0.25);
      d.scale = lerp(
        d.scale,
        constrain(t.handSize / DRAGON_BASE_SIZE, 0.55, 1.4),
        0.2
      );

      const target = constrain(
        map(t.spread, SPREAD_START, SPREAD_FULL, 0, 1),
        0,
        1
      );
      d.fire = lerp(d.fire, target, 0.2);
    } else {
      d.scale = lerp(d.scale, 0, 0.1);
      d.fire = lerp(d.fire, 0, 0.15);
    }
  }
}

function drawDragon(d) {
  if (d.scale < 0.03) return;

  const c = d.colors;
  const flash = d.hitFlash * 0.7;
  const body = mixColor(c.body, [255, 255, 255], flash);
  const mane = mixColor(c.mane, [255, 255, 255], flash);

  push();
  const oldAlpha = drawingContext.globalAlpha;
  drawingContext.globalAlpha = d.dead ? 0.45 : 1;

  translate(d.pos.x, d.pos.y);

  if (d.dead) {
    rotate(d.angle + 0.9);
    scale(d.scale * 0.7);
  } else if (d.celebrate) {
    translate(0, sin(millis() * 0.008) * 6);
    rotate(d.angle + sin(millis() * 0.004) * 0.08);
    scale(d.scale);
  } else {
    rotate(d.angle);
    scale(d.scale);
  }

  // 갈기
  noStroke();
  fill(mane[0], mane[1], mane[2]);
  triangle(-26, -8, -54, -26, -30, -22);
  triangle(-34, 2, -60, 4, -32, 12);
  triangle(-28, 14, -52, 34, -14, 26);

  // 머리
  stroke(5, 32, 28);
  strokeWeight(3);
  fill(body[0], body[1], body[2]);
  beginShape();
  vertex(-34, -16);
  vertex(-16, -30);
  vertex(10, -30);
  vertex(28, -22);
  vertex(38, -14);
  vertex(48, -4);
  vertex(46, 6);
  vertex(34, 12);
  vertex(18, 20);
  vertex(-6, 24);
  vertex(-30, 20);
  vertex(-38, 4);
  endShape(CLOSE);

  // 뿔
  fill(c.horn[0], c.horn[1], c.horn[2]);
  stroke(120, 80, 20);
  strokeWeight(2);
  triangle(-16, -28, -42, -48, -24, -18);
  triangle(-2, -30, -20, -54, 8, -22);

  // 눈두덩
  stroke(5, 32, 28);
  strokeWeight(3);
  line(6, -22, 28, -19);

  // 눈
  noStroke();
  fill(255, 226, 96);
  circle(18, -12, 17);
  fill(20, 30, 28);
  ellipse(21, -12, 4, 11);

  // 콧구멍
  fill(8, 40, 34);
  circle(42, -6, 4);

  // 입 안쪽
  const open = (d.fire * 12) + (d.dead ? 0 : 1);
  fill(120, 22, 28);
  triangle(30, 4, 47, -2, 34, 6 + open);

  // 아래턱
  push();
  translate(16, 8);
  rotate(d.fire * 0.35 + (d.dead ? 0.6 : 0));
  fill(body[0] * 0.85, body[1] * 0.85, body[2] * 0.85);
  stroke(5, 32, 28);
  strokeWeight(2.5);
  beginShape();
  vertex(0, 0);
  vertex(28, -4);
  vertex(30, 5);
  vertex(4, 9);
  endShape(CLOSE);
  noStroke();
  fill(255);
  triangle(8, 1, 12, 0, 10, 5);
  triangle(18, -1, 22, -2, 20, 4);
  pop();

  // 위쪽 이빨
  noStroke();
  fill(255);
  triangle(34, 1, 38, 0, 36, 6);
  triangle(41, -1, 44, -2, 43, 3);

  // 콧수염
  noFill();
  stroke(mane[0], mane[1], mane[2]);
  strokeWeight(2);
  beginShape();
  vertex(42, 2);
  bezierVertex(54, 6, 58, 14, 52, 22);
  endShape();

  drawingContext.globalAlpha = oldAlpha;
  pop();
}

function mouthPosition(d) {
  const len = 46 * d.scale;
  return createVector(
    d.pos.x + cos(d.angle) * len,
    d.pos.y + sin(d.angle) * len
  );
}

/* ============================================================
   5. 불꽃 · 스파크
   ============================================================ */

function emitFlames(d) {
  if (d.fire < 0.12 || d.dead) return;

  const mouth = mouthPosition(d);
  const count = ceil(d.fire * 4);

  for (let i = 0; i < count && flames.length < MAX_FLAMES; i++) {
    const a = d.angle + random(-0.32, 0.32);
    const speed = random(3, 7.5) * (0.7 + d.fire * 0.6);

    flames.push({
      owner: d.id,
      x: mouth.x + random(-2, 2),
      y: mouth.y + random(-2, 2),
      vx: cos(a) * speed,
      vy: sin(a) * speed,
      life: 1,
      decay: random(0.02, 0.045),
      size: random(8, 18),
      wobble: random(TWO_PI),
    });
  }
}

function updateFlames() {
  for (let i = flames.length - 1; i >= 0; i--) {
    const f = flames[i];

    f.wobble += 0.25;
    f.x += f.vx + sin(f.wobble) * 0.5;
    f.y += f.vy + cos(f.wobble) * 0.5;
    f.vx *= 0.965;
    f.vy *= 0.965;
    f.vy -= 0.02;
    f.size *= 0.97;
    f.life -= f.decay;

    if (
      f.life <= 0 ||
      f.x < -60 ||
      f.x > width + 60 ||
      f.y < -60 ||
      f.y > height + 60
    ) {
      flames.splice(i, 1);
    }
  }
}

function drawFlames() {
  push();
  noStroke();

  // 입 주변 발광
  for (const d of dragons) {
    if (d.fire < 0.08 || d.dead || d.scale < 0.03) continue;
    const mouth = mouthPosition(d);
    const p = FIRE_PALETTES[d.id];

    fill(p.mid[0], p.mid[1], p.mid[2], 45 * d.fire);
    circle(mouth.x, mouth.y, 40 * d.scale * (0.5 + d.fire));
    fill(p.hot[0], p.hot[1], p.hot[2], 65 * d.fire);
    circle(mouth.x, mouth.y, 18 * d.scale * (0.5 + d.fire));
  }

  // 불꽃 알갱이
  for (const f of flames) {
    const p = FIRE_PALETTES[f.owner];
    const life = max(f.life, 0);

    fill(
      p.cold[0] + (p.hot[0] - p.cold[0]) * life,
      p.cold[1] + (p.hot[1] - p.cold[1]) * life,
      p.cold[2] + (p.hot[2] - p.cold[2]) * life,
      205 * life
    );
    circle(f.x, f.y, f.size * (0.4 + life * 0.6));
  }

  pop();
}

function spawnHitSparks(pos, attacker) {
  const p = FIRE_PALETTES[attacker.id];

  for (let i = 0; i < 5; i++) {
    const a = random(TWO_PI);
    const speed = random(1.5, 5);

    sparks.push({
      x: pos.x,
      y: pos.y,
      vx: cos(a) * speed,
      vy: sin(a) * speed - 1,
      life: 1,
      decay: random(0.03, 0.06),
      size: random(2, 5),
      color: p.hot,
    });
  }
}

function spawnExplosion(pos, owner) {
  const p = FIRE_PALETTES[owner];

  for (let i = 0; i < 55; i++) {
    const a = random(TWO_PI);
    const speed = random(1, 8);

    sparks.push({
      x: pos.x,
      y: pos.y,
      vx: cos(a) * speed,
      vy: sin(a) * speed - 1.5,
      life: 1,
      decay: random(0.012, 0.03),
      size: random(3, 9),
      color: p.mid,
    });
  }
}

function updateSparks() {
  for (let i = sparks.length - 1; i >= 0; i--) {
    const s = sparks[i];

    s.x += s.vx;
    s.y += s.vy;
    s.vx *= 0.97;
    s.vy = s.vy * 0.97 + 0.08;
    s.size *= 0.98;
    s.life -= s.decay;

    if (s.life <= 0) sparks.splice(i, 1);
  }
}

function drawSparks() {
  push();
  noStroke();

  for (const s of sparks) {
    const life = max(s.life, 0);
    fill(s.color[0], s.color[1], s.color[2], 220 * life);
    circle(s.x, s.y, s.size * life + 1);
  }

  pop();
}

/* ============================================================
   6. 배경 (화산 · 혈월 · 불씨)
   ============================================================ */

function buildBackground() {
  bg = createGraphics(width, height);
  const ctx = bg.drawingContext;

  // 하늘 그라데이션
  const sky = ctx.createLinearGradient(0, 0, 0, height);
  sky.addColorStop(0, "#080511");
  sky.addColorStop(0.42, "#200b20");
  sky.addColorStop(0.7, "#3d1020");
  sky.addColorStop(1, "#170608");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, width, height);

  // 별
  bg.noStroke();
  for (let i = 0; i < 85; i++) {
    bg.fill(255, 225, 210, random(35, 150));
    bg.circle(random(width), random(height * 0.5), random(1, 2.5));
  }

  // 혈월
  for (let r = 8; r >= 1; r--) {
    bg.fill(255, 120, 60, 5);
    bg.circle(502, 98, 90 + r * 20);
  }
  bg.fill(255, 198, 142);
  bg.circle(502, 98, 86);
  bg.fill(232, 158, 108, 100);
  bg.circle(484, 82, 17);
  bg.circle(518, 114, 12);
  bg.circle(512, 74, 6);

  // 구름 띠
  bg.fill(74, 26, 48, 80);
  bg.ellipse(190, 138, 330, 20);
  bg.ellipse(470, 172, 380, 16);

  // 원경 산맥
  bg.noStroke();
  bg.fill(34, 15, 34);
  bg.beginShape();
  bg.vertex(-20, 360);
  bg.vertex(70, 300);
  bg.vertex(150, 330);
  bg.vertex(230, 270);
  bg.vertex(300, 318);
  bg.vertex(380, 268);
  bg.vertex(470, 320);
  bg.vertex(560, 285);
  bg.vertex(660, 330);
  bg.vertex(660, 500);
  bg.vertex(-20, 500);
  bg.endShape(CLOSE);

  // 화산
  bg.fill(22, 9, 18);
  bg.beginShape();
  bg.vertex(-20, 420);
  bg.vertex(100, 380);
  bg.vertex(220, 340);
  bg.vertex(285, 296);
  bg.vertex(310, 304);
  bg.vertex(338, 294);
  bg.vertex(420, 342);
  bg.vertex(520, 372);
  bg.vertex(660, 410);
  bg.vertex(660, 500);
  bg.vertex(-20, 500);
  bg.endShape(CLOSE);

  // 분화구 발광
  for (let r = 6; r >= 1; r--) {
    bg.fill(255, 95, 30, 13);
    bg.circle(312, 300, 40 + r * 20);
  }

  // 용암 줄기
  bg.noFill();
  bg.stroke(255, 92, 26, 175);
  bg.strokeWeight(4);
  bg.beginShape();
  bg.vertex(312, 304);
  bg.vertex(300, 334);
  bg.vertex(322, 364);
  bg.vertex(308, 404);
  bg.vertex(330, 448);
  bg.endShape();

  bg.stroke(255, 170, 70, 120);
  bg.strokeWeight(1.5);
  bg.beginShape();
  bg.vertex(300, 334);
  bg.vertex(342, 352);
  bg.vertex(356, 386);
  bg.endShape();
  bg.beginShape();
  bg.vertex(308, 404);
  bg.vertex(280, 424);
  bg.vertex(272, 452);
  bg.endShape();

  // 지면
  bg.noStroke();
  bg.fill(10, 4, 9);
  bg.beginShape();
  bg.vertex(-20, 452);
  bg.vertex(50, 440);
  bg.vertex(120, 456);
  bg.vertex(190, 440);
  bg.vertex(260, 452);
  bg.vertex(340, 446);
  bg.vertex(410, 458);
  bg.vertex(490, 442);
  bg.vertex(570, 454);
  bg.vertex(660, 446);
  bg.vertex(660, 500);
  bg.vertex(-20, 500);
  bg.endShape(CLOSE);

  // 지면의 균열
  bg.stroke(255, 110, 35, 140);
  bg.strokeWeight(2);
  bg.line(120, 470, 148, 486);
  bg.line(150, 474, 164, 466);
  bg.line(420, 474, 444, 490);
  bg.line(444, 482, 462, 472);
  bg.line(540, 476, 560, 490);

  // 비네트
  const vg = ctx.createRadialGradient(
    width / 2,
    height / 2,
    130,
    width / 2,
    height / 2,
    430
  );
  vg.addColorStop(0, "rgba(0,0,0,0)");
  vg.addColorStop(1, "rgba(0,0,0,0.55)");
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, width, height);
}

function initEmbers() {
  embers = [];
  for (let i = 0; i < 46; i++) {
    embers.push({
      x: random(width),
      y: random(height),
      speed: random(0.25, 1.3),
      size: random(1.5, 3.8),
      phase: random(TWO_PI),
      drift: random(-0.25, 0.25),
    });
  }
}

function updateEmbers() {
  for (const e of embers) {
    e.y -= e.speed;
    e.x += sin(frameCount * 0.02 + e.phase) * 0.3 + e.drift;
    if (e.y < -10) {
      e.y = height + 10;
      e.x = random(width);
    }
    if (e.x < -10) e.x = width + 10;
    if (e.x > width + 10) e.x = -10;
  }
}

function drawEmbers() {
  push();
  noStroke();

  for (const e of embers) {
    const twinkle = 0.5 + 0.5 * sin(frameCount * 0.1 + e.phase);
    fill(255, 135 + 80 * twinkle, 45, 70 + 130 * twinkle);
    circle(e.x, e.y, e.size);
  }

  pop();
}

/* ============================================================
   7. HUD
   ============================================================ */

function drawHUD() {
  push();

  // 상단 띠
  noStroke();
  fill(7, 3, 9, 175);
  rect(0, 0, width, 66);

  const barW = 226;
  const barH = 16;

  drawHealthBar(dragons[0], 18, 20, barW, barH, false);
  drawHealthBar(dragons[1], width - 18 - barW, 20, barW, barH, true);

  // 이름
  textStyle(BOLD);
  textSize(13);
  const c0 = dragons[0].colors;
  const c1 = dragons[1].colors;
  fill(c0.body[0], c0.body[1], c0.body[2]);
  textAlign(LEFT, TOP);
  text(dragons[0].name, 18, 42);
  fill(c1.body[0], c1.body[1], c1.body[2]);
  textAlign(RIGHT, TOP);
  text(dragons[1].name, width - 18, 42);

  // VS
  textAlign(CENTER, CENTER);
  textSize(17);
  fill(255, 210, 145);
  text("VS", width / 2, 30);

  // 하단 조작 안내
  textStyle(NORMAL);
  textSize(12);
  textAlign(CENTER, BOTTOM);
  fill(235, 205, 180, 190);
  text(
    "엄지·검지를 벌려 불! · 손을 움직여 조준 · R 다시 시작",
    width / 2,
    height - 8
  );

  // 사운드 안내
  if (!(audio.ctx && audio.ctx.state === "running")) {
    textAlign(LEFT, BOTTOM);
    fill(255, 185, 110, 150 + 90 * sin(millis() * 0.005));
    text("클릭하면 소리가 켜집니다", 14, height - 26);
  }

  pop();
}

function drawHealthBar(d, x, y, w, h, mirror) {
  push();
  noStroke();

  fill(8, 3, 10, 210);
  rect(x, y, w, h, 8);

  const ratio = constrain(d.hp / 100, 0, 1);
  const fillW = w * ratio;
  const col = d.colors.body;

  if (fillW > 0) {
    fill(col[0], col[1], col[2]);
    if (mirror) rect(x + w - fillW, y, fillW, h, 8);
    else rect(x, y, fillW, h, 8);
  }

  if (d.hitFlash > 0.02) {
    fill(255, 255, 255, 180 * d.hitFlash);
    rect(x, y, w, h, 8);
  }

  noFill();
  stroke(255, 150, 100, 90);
  strokeWeight(1.5);
  rect(x, y, w, h, 8);

  noStroke();
  fill(255, 238, 215);
  textSize(11);
  textAlign(mirror ? LEFT : RIGHT, CENTER);
  text(
    String(ceil(d.hp)),
    mirror ? x + 6 : x + w - 6,
    y + h / 2 + 0.5
  );

  pop();
}

/* ============================================================
   8. 오버레이
   ============================================================ */

function panel(cx, cy, w, h) {
  push();
  rectMode(CENTER);
  noStroke();
  fill(12, 5, 16, 205);
  rect(cx, cy, w, h, 16);
  noFill();
  stroke(255, 125, 60, 150);
  strokeWeight(1.5);
  rect(cx, cy, w, h, 16);
  pop();
}

function drawOverlay() {
  push();
  textAlign(CENTER, CENTER);

  if (phase === "waiting") {
    panel(width / 2, height / 2, 440, 138);

    noStroke();
    textStyle(BOLD);
    textSize(22);
    fill(255, 232, 200);
    text(
      started ? "한 손이 사라졌어요" : "양손을 카메라에 보여 주세요",
      width / 2,
      height / 2 - 33
    );

    textStyle(NORMAL);
    textSize(14);
    fill(238, 205, 180);
    text(
      started
        ? "양손을 다시 보여 주면 이어서 싸웁니다"
        : "엄지와 검지 사이에 용이 나타납니다",
      width / 2,
      height / 2 + 2
    );

    fill(255, 170, 110);
    text(
      started ? "" : "두 손가락을 벌려 불을 뿜고, 상대 용을 쓰러뜨리세요!",
      width / 2,
      height / 2 + 32
    );
  }

  if (phase === "playing") {
    const elapsed = millis() - roundStart;
    if (elapsed < 1600) {
      const alpha =
        elapsed < 1100 ? 255 : map(elapsed, 1100, 1600, 255, 0);

      textStyle(BOLD);
      textSize(54);
      stroke(90, 20, 10, alpha);
      strokeWeight(7);
      fill(255, 222, 145, alpha);
      text("FIGHT!", width / 2, height / 2 - 6);
    }
  }

  if (phase === "over") {
    noStroke();
    fill(0, 0, 0, 150);
    rect(0, 0, width, height);

    panel(width / 2, height / 2, 450, 155);

    const msg =
      winner === -1 ? "무승부!" : `${dragons[winner].name} 승리!`;

    noStroke();
    textStyle(BOLD);
    textSize(44);
    fill(255, 230, 160);
    text(msg, width / 2, height / 2 - 26);

    textStyle(NORMAL);
    textSize(14);
    fill(226, 196, 172);
    text(
      "R 키 또는 화면 클릭으로 다시 시작",
      width / 2,
      height / 2 + 34
    );
  }

  pop();
}

/* ============================================================
   9. 게임 진행
   ============================================================ */

function updatePhase(valid) {
  if (phase === "over") return;

  if (valid.length >= 2) {
    if (phase === "waiting") {
      if (!started) {
        startRound(valid);
      } else {
        phase = "playing";
        roundStart = millis();
      }
    }
  } else if (phase === "playing") {
    phase = "waiting";
  }
}

function startRound(valid) {
  started = true;
  phase = "playing";
  winner = null;
  roundStart = millis();
  flames.length = 0;
  sparks.length = 0;

  dragons.forEach((d) => {
    d.hp = 100;
    d.dead = false;
    d.celebrate = false;
    d.hitFlash = 0;
    d.fire = 0;
  });

  // 시작은 화면 기준 왼쪽 손 → 청룡, 오른쪽 손 → 홍룡
  const sorted = [...valid].sort(
    (a, b) => handTarget(a).pos.x - handTarget(b).pos.x
  );
  dragons[0].hand = sorted[0];
  dragons[1].hand = sorted[1];

  dragons.forEach((d) => {
    const t = handTarget(d.hand);
    d.pos.set(t.pos);
    d.angle = t.angle;
    d.scale = constrain(t.handSize / DRAGON_BASE_SIZE, 0.55, 1.4);
    d.active = true;
  });
}

function applyFireDamage(dt) {
  if (millis() - roundStart < ROUND_GRACE_MS) return;

  const hits = [];

  for (let i = 0; i < 2; i++) {
    const attacker = dragons[i];
    const target = dragons[1 - i];

    if (attacker.dead || target.dead || attacker.fire < 0.55) continue;

    const v = p5.Vector.sub(target.pos, attacker.pos);
    const distance = v.mag();
    if (distance < 1 || distance > FIRE_RANGE) continue;
    if (abs(angleDiff(v.heading(), attacker.angle)) > FIRE_CONE) continue;

    const falloff = constrain(
      1.15 - (distance / FIRE_RANGE) * 0.5,
      0.65,
      1.15
    );

    hits.push({
      target,
      attacker,
      amount:
        DAMAGE_PER_SEC * dt * attacker.fire * falloff,
    });
  }

  if (hits.length === 0) return;

  for (const hit of hits) {
    hit.target.hp = max(0, hit.target.hp - hit.amount);
    hit.target.hitFlash = 1;
    spawnHitSparks(hit.target.pos, hit.attacker);
  }

  shake = max(shake, 5);

  if (millis() - lastHitSound > 100) {
    lastHitSound = millis();
    audio.hit();
  }

  const dead0 = dragons[0].hp <= 0;
  const dead1 = dragons[1].hp <= 0;

  if (dead0 || dead1) {
    endRound(dead0 && dead1 ? -1 : dead0 ? 1 : 0);
  }
}

function endRound(winnerIndex) {
  phase = "over";
  winner = winnerIndex;
  shake = 18;

  dragons.forEach((d, i) => {
    d.fire = 0;
    if (winnerIndex === -1) {
      d.dead = true;
    } else if (i === winnerIndex) {
      d.celebrate = true;
    } else {
      d.dead = true;
    }
  });

  if (winnerIndex === -1) {
    spawnExplosion(dragons[0].pos, 0);
    spawnExplosion(dragons[1].pos, 1);
  } else {
    const loser = dragons[1 - winnerIndex];
    spawnExplosion(loser.pos, loser.id);
  }

  audio.boom();
  audio.roar();
}

function restartGame() {
  if (phase !== "over") return;

  phase = "waiting";
  started = false;
  winner = null;
  roundStart = 0;
  shake = 0;
  validHandCount = 0;
  flames.length = 0;
  sparks.length = 0;

  dragons.forEach((d) => {
    d.hp = 100;
    d.dead = false;
    d.celebrate = false;
    d.hitFlash = 0;
    d.fire = 0;
    d.hand = null;
    d.scale = 0;
    d.pos.set(d.homeX, height * 0.52);
    d.angle = -Math.PI / 2;
  });
}

function updateAudio() {
  if (!audio.ctx || audio.ctx.state !== "running") return;

  dragons.forEach((d, i) => {
    const pan = map(d.pos.x, 0, width, -0.75, 0.75, true);
    audio.setFire(i, d.fire, pan);
  });
}

function updateShake() {
  shake *= 0.9;
  if (shake < 0.3) shake = 0;
  shakeX = random(-shake, shake);
  shakeY = random(-shake, shake);
}

/* ============================================================
   10. 키포인트 표시 · 입력 · 유틸
   ============================================================ */

function drawHandDots(valid) {
  push();
  noStroke();
  fill(180, 255, 225, 90);

  for (const hand of valid) {
    if (!hand.keypoints) continue;
    for (const k of hand.keypoints) {
      circle(k.x, k.y, 5);
    }
  }

  pop();
}

function keyPressed() {
  unlockAudio();
  if (key === "r" || key === "R") restartGame();
}

function mousePressed() {
  unlockAudio();
  if (phase === "over") restartGame();
}

function lerpAngle(a, b, t) {
  const diff = angleDiff(b, a);
  return a + diff * t;
}

function angleDiff(a, b) {
  return atan2(sin(a - b), cos(a - b));
}

function mixColor(a, b, t) {
  return [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
    a[2] + (b[2] - a[2]) * t,
  ];
}


