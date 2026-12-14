/* ============================================================
   동의 키오스크 / Consent Kiosk   v0.2
   두 사람의 접촉으로만 작동하는 무인 동의 단말기
   ------------------------------------------------------------
   세션 규칙
     · 질문 10개가 무작위로 이어진다
     · 손을 계속 잡고 있으면 = 동의 (질문당 10초)
     · 손을 떼면 = 거절, 즉시 다음 질문
     · 두 판이 동시에 눌려야 연결로 인정된다
     · 계속 잡고 있으면 10개를 연속으로 동의하게 된다

   입력 (Makey Makey)
     ←  (LEFT)   : 금속판 A  ┐
     →  (RIGHT)  : 금속판 B  ┘ 둘 다 "연결" 센서
     EARTH       : A 지점 금속 손잡이

   회로: EARTH - 손잡이 - A의 몸 - (A·B 접촉) - B의 몸 - 금속판 - 입력

   테스트: 컴퓨터 키보드의 ← 또는 → 를 누르고 있으면 연결 상태가 된다.
   ============================================================ */

const HOLD_MS       = 10000;  // 질문마다 동의를 고민하는 시간 (10초)
const RELEASE_GRACE = 140;    // 손떨림 방지
const STAMP_MS      = 620;    // 동의/거절 표시 시간
const SUMMARY_MS    = 14000;  // 결과 화면 유지
const IDLE_RESET_MS = 45000;  // 무응답 시 초기화

const C_BG   = '#0B0B0C';
const C_TEXT = '#F2F0EB';
const C_DIM  = '#6E6A63';
const C_YES  = '#E8A33D';
const C_NO   = '#7EA6C4';
const C_OK   = '#6FCF97';
const C_WARN = '#E2604A';

const QUESTIONS = [
  '당신은 언젠가 반드시 죽는다는 것을 받아들였습니까?',
  '당신의 삶은 당신이 선택한 것입니까?',
  '사랑하는 사람의 죽음을 대신 선택할 수 있습니까?',
  '기억이 모두 사라진다면, 당신은 아직 당신입니까?',
  '태어나지 않았으면 더 좋았을 삶도 있다고 생각합니까?',
  '당신은 누군가를 위해 자신을 희생할 수 있습니까?',
  '인간은 본래 선하다고 믿습니까?',
  '누군가를 지키기 위한 거짓말은 괜찮습니까?',
  '잊히는 삶은 의미가 없다고 생각합니까?',
  '이 사람에게 당신의 죽음을 이야기할 수 있습니까?'
];
const TOTAL_Q = QUESTIONS.length;

let state = 'intro';    // intro | asking | holding | accepted | refused | summary
let stateSince = 0;

let order = [];         // 이번 세션의 질문 순서
let qi = 0;             // 현재 질문 인덱스
let results = [];       // [{ choice, ms }]

let holdStart = 0;
let progress = 0;
let stampProgress = 0;
let lastRelease = 0;
let sessionStart = 0;
let lastTouch = 0;
let pulse = 0;

const keysDown = new Set();

let audioCtx = null;
let hum = null;

/* ------------------------------------------------------------ */
/*  SETUP                                                       */
/* ------------------------------------------------------------ */

function setup() {
  createCanvas(windowWidth, windowHeight);
  textFont('"Apple SD Gothic Neo", "Noto Sans KR", "Malgun Gothic", sans-serif');
  textAlign(CENTER, CENTER);

  state = 'intro';
  stateSince = millis();
  lastTouch = millis();

  window.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight' && e.key !== ' ') return;
    e.preventDefault();
    if (e.repeat) return;
    onDown(e.key);
  });

  window.addEventListener('keyup', (e) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight' && e.key !== ' ') return;
    e.preventDefault();
    onUp(e.key);
  });

  window.addEventListener('blur', () => {
    keysDown.clear();
    lastRelease = millis();
  });
}

function windowResized() {
  resizeCanvas(windowWidth, windowHeight);
}

/* ------------------------------------------------------------ */
/*  INPUT                                                       */
/* ------------------------------------------------------------ */

function onDown(key) {
  keysDown.add(key);
  lastTouch = millis();
  initAudio();

  if (state === 'intro') { startSession(); return; }
  if (state === 'summary') { if (key === ' ') resetToIntro(); return; }

  // 두 판이 모두 눌려야만 연결이다
  if (state === 'asking' && bothHeld()) beginHold();
}

function onUp(key) {
  keysDown.delete(key);
  if (!bothHeld()) lastRelease = millis();
}

function bothHeld() {
  return keysDown.has('ArrowLeft') && keysDown.has('ArrowRight');
}

/* ------------------------------------------------------------ */
/*  SESSION                                                     */
/* ------------------------------------------------------------ */

function startSession() {
  order = shuffle(QUESTIONS.slice());
  results = [];
  qi = 0;
  progress = 0;
  sessionStart = millis();
  lastTouch = millis();

  state = 'asking';
  stateSince = millis();

  if (bothHeld()) beginHold();
}

function beginHold() {
  holdStart = millis();
  progress = 0;
  state = 'holding';
  stateSince = millis();
  startHum();
}

function accept() {
  results.push({ choice: 'yes', ms: millis() - holdStart });
  stampProgress = 1;
  state = 'accepted';
  stateSince = millis();
  stopHum(0.22);
  beep(700, 0.14, 0.10);
  setTimeout(() => beep(1050, 0.22, 0.08), 110);
}

function refuse() {
  results.push({ choice: 'no', ms: millis() - holdStart });
  stampProgress = progress;
  state = 'refused';
  stateSince = millis();
  stopHum(0.14);
  beep(220, 0.18, 0.09, 'triangle');
}

function advance() {
  qi++;
  progress = 0;
  stateSince = millis();

  if (qi >= TOTAL_Q) {
    state = 'summary';
    stopHum(0.1);
    summaryChime();
    printSessionReceipt();
    return;
  }

  state = 'asking';
  if (bothHeld()) beginHold();
}

function resetToIntro() {
  state = 'intro';
  stateSince = millis();
  results = [];
  qi = 0;
  progress = 0;
  lastTouch = millis();
}

/* ------------------------------------------------------------ */
/*  DRAW                                                        */
/* ------------------------------------------------------------ */

function draw() {
  background(C_BG);
  pulse += 0.02;
  noCursor();

  updateHold();
  updateTransitions();

  if (state === 'intro') {
    drawIntro();
  } else if (state === 'summary') {
    drawSummary();
  } else if (state === 'accepted') {
    drawQuestion();
    drawStamp(C_OK, '동의', '기록되었습니다');
  } else if (state === 'refused') {
    drawQuestion();
    drawStamp(C_WARN, '거절', '다음 질문으로 넘어갑니다');
  } else {
    drawQuestion();
  }
}

function updateHold() {
  if (state === 'holding') {
    const el = millis() - holdStart;
    progress = constrain(el / HOLD_MS, 0, 1);

    if (progress >= 1) {
      accept();
      return;
    }

    // 두 판 중 하나라도 떨어지면 연결이 끊긴 것
    if (!bothHeld() && millis() - lastRelease > RELEASE_GRACE) {
      refuse();
      return;
    }

    updateHum(progress);
  }
}

function updateTransitions() {
  const t = millis() - stateSince;

  if ((state === 'accepted' || state === 'refused') && t > STAMP_MS) {
    advance();
    return;
  }

  if (state === 'summary' && t > SUMMARY_MS) {
    resetToIntro();
    return;
  }

  // 무응답 초기화 (질문이 떠 있는데 아무도 잡지 않는 경우)
  if (state === 'asking' && keysDown.size === 0 && millis() - lastTouch > IDLE_RESET_MS) {
    resetToIntro();
  }
}

/* ------------------------------------------------------------ */
/*  SCREENS                                                     */
/* ------------------------------------------------------------ */

function drawIntro() {
  const u = unit();
  const cx = width / 2;
  const cy = height / 2;

  // 모티프 — 두 원이 가까워지지만 닿지 않는다
  const breathe = 0.5 + 0.5 * sin(pulse * 0.9);
  const gap = (16 + breathe * 8) * u;
  const r = 8 * u;
  const my = cy - 258 * u;

  noFill();
  stroke(242, 240, 235, 45);
  strokeWeight(1.4 * u);
  circle(cx - gap - r, my, r * 2);
  circle(cx + gap + r, my, r * 2);

  drawingContext.setLineDash([2 * u, 7 * u]);
  stroke(242, 240, 235, 35);
  line(cx - gap * 0.8, my, cx + gap * 0.8, my);
  drawingContext.setLineDash([]);
  noStroke();

  fill(C_DIM);
  textSize(12 * u);
  text('무인 동의 단말기   /   CONSENT TERMINAL', cx, cy - 312 * u);

  fill(C_TEXT);
  textSize(42 * u);
  textLeading(52 * u);
  text('이 기계는 혼자서는\n작동하지 않습니다.', cx, cy - 172 * u);

  fill(C_DIM);
  textSize(16 * u);
  textLeading(28 * u);
  text('두 사람이 판을 잡고 서로 손을 잡으면 시작됩니다.\n열 개의 질문이 무작위로 이어집니다.', cx, cy - 14 * u);

  // 규칙
  const ry = cy + 78 * u;
  fill(C_OK);
  textSize(14 * u);
  textAlign(RIGHT, CENTER);
  text('동의', cx - 12 * u, ry);
  fill(242, 240, 235, 150);
  textAlign(LEFT, CENTER);
  text('계속 잡고 있기', cx + 12 * u, ry);

  fill(C_WARN);
  textAlign(RIGHT, CENTER);
  text('거절', cx - 12 * u, ry + 30 * u);
  fill(242, 240, 235, 150);
  textAlign(LEFT, CENTER);
  text('손을 떼기', cx + 12 * u, ry + 30 * u);
  textAlign(CENTER, CENTER);

  fill(242, 240, 235, 40);
  textSize(12 * u);
  text('질문 하나에 ' + (HOLD_MS / 1000).toFixed(1) + '초가 걸립니다.',
       cx, cy + 158 * u);
}

function drawQuestion() {
  const u = unit();
  const cx = width / 2;
  const cy = height / 2;

  drawHeader(u);

  const p = state === 'accepted' ? 1
          : state === 'refused' ? stampProgress
          : progress;

  // 질문
  fill(C_DIM);
  textSize(12 * u);
  text('질문', cx, cy - 210 * u);

  fill(C_TEXT);
  textSize(27 * u);
  textLeading(38 * u);
  text(currentQuestion(), cx, cy - 150 * u);

  // 링
  const R = 104 * u;
  const ry = cy + 45 * u;
  const ringCol = state === 'accepted' ? C_OK
                : state === 'refused' ? C_WARN
                : C_YES;

  noFill();
  stroke(242, 240, 235, 20);
  strokeWeight(1.5 * u);
  circle(cx, ry, R * 2);

  if (p > 0.001) {
    stroke(ringCol);
    strokeWeight(5 * u);
    strokeCap(ROUND);
    arc(cx, ry, R * 2, R * 2, -HALF_PI, -HALF_PI + TWO_PI * p);
  }
  noStroke();

  // 링 안쪽
  const holding = state === 'holding';
  const oneHand = state === 'asking' && keysDown.size === 1;

  if (state === 'accepted' || state === 'refused') {
    // 스탬프가 덮으므로 링 안쪽은 비워 둔다
  } else if (holding) {
    const elapsed = millis() - holdStart;
    const remain = Math.max(0, (HOLD_MS - elapsed) / 1000);
    fill(C_YES);
    textSize(15 * u);
    text('동의까지', cx, ry - 30 * u);
    fill(C_YES);
    textSize(38 * u);
    text(remain.toFixed(1), cx, ry + 6 * u);
    fill(C_DIM);
    textSize(10 * u);
    text('SEC', cx, ry + 38 * u);
  } else if (oneHand) {
    fill(C_WARN);
    textSize(16 * u);
    text('한 사람', cx, ry - 8 * u);
    fill(242, 240, 235, 55);
    textSize(11 * u);
    text('두 사람이 필요합니다', cx, ry + 24 * u);
  } else {
    fill(242, 240, 235, 115);
    textSize(16 * u);
    text('손을 잡으십시오', cx, ry - 8 * u);
    fill(242, 240, 235, 45);
    textSize(11 * u);
    text('두 사람', cx, ry + 24 * u);
  }

  // 하단 안내
  if (oneHand) {
    fill(C_WARN);
    textSize(13 * u);
    text('한 사람만 연결되었습니다 · 두 판을 모두 잡아야 합니다.', cx, height - 46 * u);
  } else if (state === 'asking') {
    fill(242, 240, 235, 85);
    textSize(13 * u);
    text('두 사람이 손을 잡으면 질문이 시작됩니다.', cx, height - 46 * u);
  } else {
    drawRuleHint(u);
  }

  drawProgressDots(u);
}

function drawRuleHint(u) {
  const parts = [
    { t: '동의 ', c: C_OK },
    { t: '계속 잡고 있기', c: [242, 240, 235, 105] },
    { t: '   ·   ', c: [242, 240, 235, 45] },
    { t: '거절 ', c: C_WARN },
    { t: '손을 떼기', c: [242, 240, 235, 105] }
  ];

  textSize(13 * u);
  const total = parts.reduce((s, p) => s + textWidth(p.t), 0);

  let x = width / 2 - total / 2;
  const y = height - 46 * u;

  textAlign(LEFT, CENTER);
  for (const p of parts) {
    if (Array.isArray(p.c)) fill(p.c[0], p.c[1], p.c[2], p.c[3]);
    else fill(p.c);
    text(p.t, x, y);
    x += textWidth(p.t);
  }
  textAlign(CENTER, CENTER);
}

function drawHeader(u) {
  const y = 62 * u;

  fill(C_DIM);
  textAlign(LEFT, CENTER);
  textSize(13 * u);
  text('질문  ' + pad2(Math.min(qi + 1, TOTAL_Q)) + '  /  ' + TOTAL_Q, 56 * u, y);
  textAlign(CENTER, CENTER);
}

function drawProgressDots(u) {
  const gap = 26 * u;
  const r = 4 * u;
  const totalW = (TOTAL_Q - 1) * gap;
  const x0 = width / 2 - totalW / 2;
  const y = height - 92 * u;

  for (let i = 0; i < TOTAL_Q; i++) {
    const x = x0 + i * gap;
    const res = results[i];

    if (res) {
      noStroke();
      fill(res.choice === 'yes' ? C_OK : C_WARN);
      circle(x, y, r * 1.5);
    } else if (i === qi && state !== 'summary' && state !== 'intro') {
      noStroke();
      fill(C_TEXT);
      circle(x, y, r * 1.2);
    } else {
      noFill();
      stroke(242, 240, 235, 35);
      strokeWeight(1.1 * u);
      circle(x, y, r * 1.5);
      noStroke();
    }
  }
}

function drawStamp(col, word, sub) {
  const u = unit();

  noStroke();
  fill(11, 11, 12, 226);
  rect(0, 0, width, height);

  fill(col);
  textSize(62 * u);
  text(word, width / 2, height / 2 - 10 * u);

  fill(C_DIM);
  textSize(13 * u);
  text(sub, width / 2, height / 2 + 56 * u);
}

function drawSummary() {
  const u = unit();
  const cx = width / 2;
  const cy = height / 2;

  const yes = results.filter(r => r.choice === 'yes').length;
  const no = results.length - yes;
  const total = (millis() - sessionStart) / 1000;

  fill(C_DIM);
  textSize(12 * u);
  text('세션 종료   /   SESSION COMPLETE', cx, cy - 240 * u);

  // 결과 점
  const gap = 30 * u;
  const r = 5 * u;
  const totalW = (TOTAL_Q - 1) * gap;
  const x0 = cx - totalW / 2;
  const dy = cy - 170 * u;

  for (let i = 0; i < TOTAL_Q; i++) {
    const res = results[i];
    noStroke();
    if (res && res.choice === 'yes') {
      fill(C_OK);
      circle(x0 + i * gap, dy, r * 1.9);
    } else {
      fill(C_WARN);
      circle(x0 + i * gap, dy, r * 1.9);
    }
  }

  // 숫자
  fill(C_OK);
  textSize(46 * u);
  textAlign(RIGHT, CENTER);
  text(String(yes), cx - 42 * u, cy - 40 * u);

  fill(C_DIM);
  textSize(22 * u);
  textAlign(CENTER, CENTER);
  text('·', cx, cy - 44 * u);

  fill(C_WARN);
  textAlign(LEFT, CENTER);
  text(String(no), cx + 42 * u, cy - 40 * u);
  textAlign(CENTER, CENTER);

  fill(C_DIM);
  textSize(12 * u);
  textAlign(RIGHT, CENTER);
  text('동의', cx - 42 * u, cy - 4 * u);
  textAlign(LEFT, CENTER);
  text('거절', cx + 42 * u, cy - 4 * u);
  textAlign(CENTER, CENTER);

  // 문장
  let line;
  if (yes === TOTAL_Q) {
    line = '열 번 모두, 손을 놓지 않았습니다.';
  } else if (yes === 0) {
    line = '한 번도, 끝까지 잡고 있지 않았습니다.';
  } else {
    line = TOTAL_Q + '번 중 ' + yes + '번, 손을 놓지 않았습니다.';
  }

  fill(C_TEXT);
  textSize(20 * u);
  text(line, cx, cy + 70 * u);

  fill(242, 240, 235, 50);
  textSize(12 * u);
  text('총 ' + total.toFixed(1) + '초   ·   ' + stamp(new Date()), cx, cy + 118 * u);

  fill(242, 240, 235, 30);
  textSize(11 * u);
  text('다시 시작하려면 SPACE', cx, cy + 160 * u);
}

/* ------------------------------------------------------------ */
/*  UTIL                                                        */
/* ------------------------------------------------------------ */

function currentQuestion() {
  return order[qi] || '';
}

function pad2(n) {
  return String(n).padStart(2, '0');
}

function unit() {
  return constrain(Math.min(width, height) / 950, 0.55, 1.9);
}

function stamp(d) {
  const p = n => String(n).padStart(2, '0');
  return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) +
         '  ' + p(d.getHours()) + ':' + p(d.getMinutes()) + ':' + p(d.getSeconds());
}

/* ------------------------------------------------------------ */
/*  AUDIO                                                       */
/* ------------------------------------------------------------ */

function initAudio() {
  if (audioCtx) {
    if (audioCtx.state === 'suspended') audioCtx.resume();
    return;
  }
  try {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  } catch (e) {
    audioCtx = null;
  }
}

function startHum() {
  if (!audioCtx) return;
  stopHum(0.01);

  const o = audioCtx.createOscillator();
  const g = audioCtx.createGain();
  o.type = 'sine';
  o.frequency.value = 58;
  g.gain.value = 0.0001;

  const t = audioCtx.currentTime;
  g.gain.exponentialRampToValueAtTime(0.05, t + 0.35);
  o.connect(g).connect(audioCtx.destination);
  o.start(t);

  hum = { o, g };
}

function updateHum(p) {
  if (!hum || !audioCtx) return;
  hum.o.frequency.setTargetAtTime(58 + p * 72, audioCtx.currentTime, 0.08);
  hum.g.gain.setTargetAtTime(0.04 + p * 0.03, audioCtx.currentTime, 0.08);
}

function stopHum(fade) {
  if (!hum) return;
  const { o, g } = hum;
  hum = null;
  fade = fade || 0.2;
  try {
    const t = audioCtx.currentTime;
    const v = Math.max(g.gain.value, 0.0001);
    g.gain.cancelScheduledValues(t);
    g.gain.setValueAtTime(v, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + fade);
    o.stop(t + fade + 0.05);
  } catch (e) { /* 이미 정지됨 */ }
}

function beep(freq, dur, vol, type) {
  if (!audioCtx) return;
  const o = audioCtx.createOscillator();
  const g = audioCtx.createGain();
  const t = audioCtx.currentTime;

  o.type = type || 'sine';
  o.frequency.value = freq;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol || 0.1, t + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);

  o.connect(g).connect(audioCtx.destination);
  o.start(t);
  o.stop(t + dur + 0.03);
}

function summaryChime() {
  const notes = [523, 659, 784];
  notes.forEach((f, i) => setTimeout(() => beep(f, 0.35, 0.07), i * 150));
}

/* ------------------------------------------------------------ */
/*  RECEIPT  (선택: 감열 프린터)                                 */
/* ------------------------------------------------------------ */

function printSessionReceipt() {
  // 감열 프린터를 Web Serial로 연결했다면 아래 주석을 해제해 사용한다.
  // 크롬에서만 동작하며, 최초 1회 사용자 클릭으로 포트를 선택해야 한다.
  //
  // const yes = results.filter(r => r.choice === 'yes').length;
  // if (!navigator.serial) return;
  // const port = await navigator.serial.requestPort();
  // await port.open({ baudRate: 9600 });
  // const w = port.writable.getWriter();
  // const enc = new TextEncoder();
  // let body = '\n  동의 기록  ' + stamp(new Date()) + '\n';
  // body += '  ------------------------\n';
  // results.forEach((r, i) => {
  //   body += '  ' + pad2(i + 1) + '  ' + (r.choice === 'yes' ? 'O 동의' : 'X 거절') +
  //           '  ' + (r.ms / 1000).toFixed(1) + 's\n';
  // });
  // body += '  ------------------------\n';
  // body += '  동의 ' + yes + ' / ' + TOTAL_Q + '\n\n\n';
  // await w.write(enc.encode(body));
  // w.releaseLock();
  // await port.close();
}
