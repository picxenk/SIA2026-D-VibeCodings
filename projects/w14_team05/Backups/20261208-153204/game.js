'use strict';

/* ============================================================
   토론 윷놀이 — 안건 투표 베타
   - 2인, 말 1개씩
   - P1과 P2가 한 번씩 이동한 뒤 10초 토론 → 3·2·1 → 안건 투표
   - P1: 1(찬) / 2(반), P2: ←(찬) / →(반)
   - 둘 다 찬성: 각 1칸 / 둘 다 반대: 0칸 / 한 명만 반대: 그 사람 2칸
   - 연속 반대 3회 이상이면 그때마다 본인 말 2칸 후퇴
   ============================================================ */

const AGENDAS = [
  { statement: '배달 앱 없이도 살 수 있다', desc: '수수료와 노동' },
  { statement: 'AI가 쓴 글도 내 글이다', desc: '도구인가, 표절인가' },
  { statement: '주 4일제는 가능하다', desc: '생산성과 휴식 사이' },
  { statement: '무인 매장이 더 편하다', desc: '편함과 일자리 사이' },
  { statement: '1인 가구가 더 행복하다', desc: '독립과 고립 사이' },
  { statement: '숏폼은 끊어야 한다', desc: '짧은 재미와 긴 집중력' },
  { statement: '중고거래는 환경을 살린다', desc: '아껴 쓰기와 새것 사기' }
];

/* ---------------- 보드 ---------------- */

const OUTER_POS = [
  [60, 540], [156, 540], [252, 540], [348, 540], [444, 540], [540, 540],
  [540, 444], [540, 348], [540, 252], [540, 156], [540, 60],
  [444, 60], [348, 60], [252, 60], [156, 60], [60, 60],
  [60, 156], [60, 252], [60, 348], [60, 444]
];

const DIAG_POS = {
  20: [450, 450], 21: [375, 375], 23: [225, 225], 24: [150, 150],
  25: [150, 450], 26: [225, 375], 27: [375, 225], 28: [450, 150]
};

const DIAG_A = [5, 20, 21, 23, 24, 15];
const DIAG_B = [0, 25, 26, 27, 28, 10];

const POS = {};
OUTER_POS.forEach((p, i) => { POS[i] = p; });
Object.assign(POS, DIAG_POS);

/* ---------------- 상태 ---------------- */

let S = null;
let board;
let modal;
let modalBox;
let debateTimer = null;
let countdownTimer = null;
let throwTimeout = null;
let audioCtx = null;
let noiseBuffer = null;

/* ---------------- 초기화 ---------------- */

document.addEventListener('DOMContentLoaded', () => {
  board = document.getElementById('board');
  modal = document.getElementById('modal');
  modalBox = document.getElementById('modalBox');

  document.getElementById('throwBtn').addEventListener('click', throwYut);
  document.getElementById('restartBtn').addEventListener('click', () => {
    closeModal();
    newGame();
  });
  document.addEventListener('keydown', onKeyDown);

  newGame();
});

/* ---------------- 게임 시작 ---------------- */

function newGame() {
  clearDebate();
  if (throwTimeout) {
    clearTimeout(throwTimeout);
    throwTimeout = null;
  }
  S = {
    turn: 0,
    phase: 'idle',
    steps: 0,
    yut: null,
    lastYut: null,
    extra: [false, false],
    flash: null,
    moved: [false, false],
    streak: [0, 0],
    count: 3,
    agenda: null,
    lastAgenda: -1,
    players: [0, 1].map((p) => ({
      mals: [{
        owner: p, id: 0, node: 0, route: 'outer', finished: false,
        history: [{ node: 0, route: 'outer' }]
      }]
    })),
    log: []
  };
  addLog('게임 시작');
  resetSticks();
  render();
}

/* ---------------- 렌더링 ---------------- */

function render() {
  renderBoard();
  renderPanel();
}

function renderBoard() {
  if (!S) {
    board.innerHTML = '';
    return;
  }

  let svg = '';

  const line = (a, b) =>
    `<line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" stroke="#d8cfc0" stroke-width="4" />`;

  for (let i = 0; i < 20; i++) svg += line(OUTER_POS[i], OUTER_POS[(i + 1) % 20]);
  for (let i = 0; i < DIAG_A.length - 1; i++) svg += line(POS[DIAG_A[i]], POS[DIAG_A[i + 1]]);
  for (let i = 0; i < DIAG_B.length - 1; i++) svg += line(POS[DIAG_B[i]], POS[DIAG_B[i + 1]]);

  for (let i = 0; i < 20; i++) {
    const [x, y] = OUTER_POS[i];
    const isStart = i === 0;
    svg += `<circle cx="${x}" cy="${y}" r="15" fill="${isStart ? '#efe6d2' : '#fffdf8'}" stroke="#b3a58e" stroke-width="2" />`;
    if (isStart) {
      svg += `<text x="${x}" y="${y + 33}" text-anchor="middle" font-size="11" fill="#6d6456">출발</text>`;
    }
  }

  for (const n of Object.keys(DIAG_POS)) {
    const [x, y] = DIAG_POS[n];
    svg += `<circle cx="${x}" cy="${y}" r="13" fill="#fffdf8" stroke="#c9bfae" stroke-width="1.5" />`;
  }

  const groups = {};
  S.players.forEach((pl, p) => {
    pl.mals.forEach((m) => {
      if (m.finished) return;
      const key = m.node;
      if (!groups[key]) groups[key] = [];
      groups[key].push({ p, m });
    });
  });

  const offsets = [[-9, -9], [9, 9]];
  for (const key in groups) {
    const [x, y] = POS[Number(key)];
    groups[key].forEach((g, i) => {
      const [dx, dy] = offsets[i % offsets.length];
      const color = g.p === 0 ? '#2b6cb0' : '#c53030';
      svg += `<g data-mal="${g.p}-${g.m.id}">
        <circle cx="${x + dx}" cy="${y + dy}" r="11" fill="${color}" stroke="#fff" stroke-width="2" />
        <text x="${x + dx}" y="${y + dy + 4}" text-anchor="middle" font-size="10" fill="#fff">${g.p + 1}</text>
      </g>`;
    });
  }

  board.innerHTML = svg;
}

function renderPanel() {
  const badge = document.getElementById('turnBadge');
  if (!S) {
    badge.textContent = '준비 중…';
    badge.className = 'turn-badge';
  } else if (S.phase === 'over') {
    badge.textContent = '게임 종료';
    badge.className = 'turn-badge';
  } else if (S.phase === 'throwing') {
    badge.textContent = '윷 던지는 중';
    badge.className = 'turn-badge';
  } else if (S.phase === 'debate') {
    badge.textContent = '10초 토론';
    badge.className = 'turn-badge';
  } else if (S.phase === 'countdown') {
    badge.textContent = '3 · 2 · 1';
    badge.className = 'turn-badge';
  } else if (S.phase === 'agenda' || S.phase === 'agendaResult') {
    badge.textContent = '안건 투표';
    badge.className = 'turn-badge';
  } else {
    badge.textContent = `P${S.turn + 1} 차례`;
    badge.className = `turn-badge ${S.turn === 0 ? 'p1' : 'p2'}`;
  }

  document.getElementById('p1done').textContent = S
    ? (S.players[0].mals[0].finished ? '골인' : '이동 중') : '-';
  document.getElementById('p2done').textContent = S
    ? (S.players[1].mals[0].finished ? '골인' : '이동 중') : '-';

  const res = document.getElementById('yutResult');
  if (!S) {
    res.textContent = '아직 던지지 않았습니다.';
  } else if (S.phase === 'over') {
    res.textContent = '게임이 끝났습니다.';
  } else if (S.phase === 'throwing') {
    res.textContent = '던지는 중…';
  } else if (S.flash) {
    res.textContent = S.flash;
  } else if (S.yut) {
    res.textContent = `${S.yut.name} · ${S.steps}칸${S.yut.extra ? ' · 한 번 더' : ''}`;
  } else if (S.lastYut) {
    res.textContent = `마지막: ${S.lastYut.name} · ${S.lastYut.steps}칸`;
  } else {
    res.textContent = '윷을 던지세요.';
  }

  document.getElementById('throwBtn').disabled = !S || S.phase !== 'idle';

  const log = document.getElementById('log');
  if (!S) {
    log.innerHTML = '';
  } else {
    log.innerHTML = S.log.slice(-10).reverse()
      .map((l) => `<div class="${l.p === 0 ? 'p1' : l.p === 1 ? 'p2' : ''}">${l.text}</div>`)
      .join('');
  }
}

/* ---------------- 윷 던지기 ---------------- */

function throwYut() {
  if (!S || S.phase !== 'idle') return;
  S.flash = null;
  initAudio();

  const faces = [];
  for (let i = 0; i < 4; i++) faces.push(Math.random() < 0.5);
  const flats = faces.filter(Boolean).length;

  const table = {
    0: { name: '모', steps: 5, extra: true },
    1: { name: '도', steps: 1, extra: false },
    2: { name: '개', steps: 2, extra: false },
    3: { name: '걸', steps: 3, extra: false },
    4: { name: '윷', steps: 4, extra: true }
  };

  const res = table[flats];
  S.yut = res;
  S.lastYut = res;
  S.steps = res.steps;
  S.phase = 'throwing';

  renderSticks(faces, true);
  playThrowSound();
  render();

  throwTimeout = setTimeout(() => {
    throwTimeout = null;
    if (!S || S.phase !== 'throwing') return;

    renderSticks(faces, false);
    playLandSound();

    if (res.extra) S.extra[S.turn] = true;
    addLog(`P${S.turn + 1} ${res.name} · ${res.steps}칸${res.extra ? ' (한 번 더)' : ''}`, S.turn);

    S.phase = 'selectMal';
    render();
    chooseMal(S.players[S.turn].mals[0]);
  }, 950);
}

/* ---------------- 이동 ---------------- */

function nextOf(node, route) {
  if (route === 'A') {
    const i = DIAG_A.indexOf(node);
    if (i >= 0 && i < DIAG_A.length - 1) return { node: DIAG_A[i + 1], route: 'A' };
    if (node === 15) return { node: 16, route: 'outer' };
  }
  if (route === 'B') {
    const i = DIAG_B.indexOf(node);
    if (i >= 0 && i < DIAG_B.length - 1) return { node: DIAG_B[i + 1], route: 'B' };
    if (node === 10) return { node: 11, route: 'outer' };
  }
  if (node === 19) return { node: 'home', route: 'outer' };
  return { node: node + 1, route: 'outer' };
}

function walk(mal, steps, route) {
  let node = mal.node;
  let r = route || mal.route;
  const path = [];

  for (let i = 0; i < steps; i++) {
    const n = nextOf(node, r);
    if (n.node === 'home') return { node: 'home', route: 'outer', path };
    node = n.node;
    r = n.route;
    path.push({ node, route: r });
  }

  return { node, route: r, path };
}

function chooseMal(mal) {
  if (!S || S.phase !== 'selectMal' || mal.finished) return;
  if (mal.owner !== S.turn) return;

  // 출발(0)에서는 무조건 오른쪽 외곽길, 아래 모서리(5)에서는 지름길
  if (mal.node === 0 && mal.route === 'outer') {
    doMove(mal, walk(mal, S.steps, 'outer'));
    return;
  }
  if (mal.node === 5 && mal.route === 'outer') {
    doMove(mal, walk(mal, S.steps, 'A'));
    return;
  }

  doMove(mal, walk(mal, S.steps, mal.route));
}

function doMove(mal, dest) {
  if (!dest) return;

  if (dest.node === 'home') {
    mal.finished = true;
    mal.node = null;
    addLog(`P${mal.owner + 1} 골인!`, mal.owner);
    render();
    if (checkWin(mal.owner)) return;
    endTurn();
    return;
  }

  mal.node = dest.node;
  mal.route = dest.route;
  mal.history.push(...dest.path);
  render();
  endTurn();
}

/* ---------------- 턴 / 라운드 ---------------- */

function endTurn() {
  if (!S || S.phase === 'over') return;

  const p = S.turn;
  S.moved[p] = true;

  if (S.extra[p]) {
    S.extra[p] = false;
    S.phase = 'idle';
    S.yut = null;
    S.steps = 0;
    render();
    return;
  }

  if (S.moved[0] && S.moved[1]) {
    openAgenda();
    return;
  }

  S.turn = 1 - p;
  S.phase = 'idle';
  S.yut = null;
  S.steps = 0;
  render();
}

/* ---------------- 안건 투표 ---------------- */

function openAgenda() {
  S.phase = 'debate';
  S.yut = null;
  S.steps = 0;
  S.debateLeft = 10;

  let idx = Math.floor(Math.random() * AGENDAS.length);
  if (idx === S.lastAgenda) idx = (idx + 1) % AGENDAS.length;
  S.lastAgenda = idx;

  S.agenda = { ...AGENDAS[idx], votes: [null, null] };
  render();
  renderDebate();

  clearDebate();
  debateTimer = setInterval(() => {
    if (!S || S.phase !== 'debate') {
      clearDebate();
      return;
    }
    S.debateLeft--;
    const el = document.getElementById('debateCount');
    if (el) el.textContent = S.debateLeft;
    if (S.debateLeft <= 0) endDebate();
  }, 1000);
}

function renderDebate() {
  const a = S.agenda;
  openModal(`
    <h2>안건</h2>
    <h3>${a.statement}</h3>
    <p class="muted">${a.desc}</p>
    <p class="warn">지금 10초 동안 서로 의견을 말해보세요.</p>
    <p class="debate-count"><span id="debateCount">10</span>초</p>
  `);
}

function endDebate() {
  if (!S || S.phase !== 'debate') {
    clearDebate();
    return;
  }
  startCountdown();
}

function startCountdown() {
  if (!S || S.phase !== 'debate') return;

  clearDebate();
  S.phase = 'countdown';
  S.count = 3;
  render();
  renderCountdown();

  countdownTimer = setInterval(() => {
    if (!S || S.phase !== 'countdown') {
      clearDebate();
      return;
    }
    S.count--;
    if (S.count <= 0) {
      clearDebate();
      S.phase = 'agenda';
      render();
      renderAgenda();
      return;
    }
    const el = document.getElementById('countNum');
    if (el) el.textContent = S.count;
  }, 1000);
}

function renderCountdown() {
  const a = S.agenda;
  openModal(`
    <h2>안건</h2>
    <h3>${a.statement}</h3>
    <p class="warn">곧 투표가 열립니다. 손을 준비하세요.</p>
    <p class="debate-count"><span id="countNum">3</span></p>
  `);
}

function clearDebate() {
  if (debateTimer) {
    clearInterval(debateTimer);
    debateTimer = null;
  }
  if (countdownTimer) {
    clearInterval(countdownTimer);
    countdownTimer = null;
  }
}

function renderAgenda() {
  const a = S.agenda;
  const both = !!(a.votes[0] && a.votes[1]);
  const label = (v) => {
    if (both) return v === '찬' ? '찬성' : '반대';
    return v ? '선택 완료' : '…';
  };

  openModal(`
    <h2>안건</h2>
    <h3>${a.statement}</h3>
    <p class="muted">${a.desc}</p>
    <p class="warn">P1: 1 찬성 · 2 반대<br>P2: ← 찬성 · → 반대</p>
    <div class="row">
      <button class="opt" data-p="0" data-v="찬"><strong>P1 찬성 (1)</strong></button>
      <button class="opt" data-p="0" data-v="반"><strong>P1 반대 (2)</strong></button>
    </div>
    <div class="row">
      <button class="opt" data-p="1" data-v="찬"><strong>P2 찬성 (←)</strong></button>
      <button class="opt" data-p="1" data-v="반"><strong>P2 반대 (→)</strong></button>
    </div>
    <p><strong>P1: ${label(a.votes[0])}</strong> · <strong>P2: ${label(a.votes[1])}</strong></p>
    <p class="muted">연속 반대 3회부터 2칸 후퇴 · P1 ${S.streak[0]}회 / P2 ${S.streak[1]}회</p>
  `);

  modalBox.querySelectorAll('[data-v]').forEach((btn) => {
    const p = Number(btn.dataset.p);
    btn.disabled = !!a.votes[p];
    btn.onclick = () => vote(p, btn.dataset.v);
  });
}

function vote(p, choice) {
  if (!S || S.phase !== 'agenda') return;
  if (S.agenda.votes[p]) return;

  S.agenda.votes[p] = choice;
  renderAgenda();

  if (S.agenda.votes[0] && S.agenda.votes[1]) {
    setTimeout(resolveAgenda, 300);
  }
}

function onKeyDown(e) {
  if (!S || S.phase !== 'agenda') return;

  if (e.key === '1') vote(0, '찬');
  else if (e.key === '2') vote(0, '반');
  else if (e.key === 'ArrowLeft') {
    e.preventDefault();
    vote(1, '찬');
  } else if (e.key === 'ArrowRight') {
    e.preventDefault();
    vote(1, '반');
  }
}

function resolveAgenda() {
  if (!S || S.phase !== 'agenda') return;
  clearDebate();
  S.phase = 'agendaResult';

  const [v0, v1] = S.agenda.votes;

  if (v0 === '찬') S.streak[0] = 0;
  else S.streak[0]++;
  if (v1 === '찬') S.streak[1] = 0;
  else S.streak[1]++;

  let steps = [0, 0];
  let msg = '';

  if (v0 === '찬' && v1 === '찬') {
    steps = [1, 1];
    msg = '둘 다 찬성 — 각 1칸 전진';
  } else if (v0 === '반' && v1 === '반') {
    msg = '둘 다 반대 — 이동 없음';
  } else if (v0 === '반') {
    steps = [2, 0];
    msg = 'P1만 반대 — P1 2칸 전진';
  } else {
    steps = [0, 2];
    msg = 'P2만 반대 — P2 2칸 전진';
  }

  advance(0, steps[0]);
  advance(1, steps[1]);

  if (v0 === '반' && S.streak[0] >= 3) {
    const n = retreat(0, 2);
    if (n > 0) msg += ` P1 연속 반대 ${S.streak[0]}회 — ${n}칸 후퇴.`;
  }
  if (v1 === '반' && S.streak[1] >= 3) {
    const n = retreat(1, 2);
    if (n > 0) msg += ` P2 연속 반대 ${S.streak[1]}회 — ${n}칸 후퇴.`;
  }

  addLog(`안건 “${S.agenda.statement}” · ${msg}`);
  S.flash = msg;
  render();

  const f0 = S.players[0].mals[0].finished;
  const f1 = S.players[1].mals[0].finished;

  if (f0 && f1) {
    gameOver('draw');
    return;
  }
  if (f0) {
    gameOver(0);
    return;
  }
  if (f1) {
    gameOver(1);
    return;
  }

  openModal(`
    <h2>투표 결과</h2>
    <p>${msg}</p>
    <button id="nextBtn" class="primary">다음 라운드</button>
  `);
  document.getElementById('nextBtn').onclick = () => {
    closeModal();
    startRound();
  };
}

function advance(p, steps) {
  if (steps <= 0) return;
  const mal = S.players[p].mals[0];
  if (mal.finished) return;

  const dest = walk(mal, steps, mal.route);
  if (dest.node === 'home') {
    mal.finished = true;
    mal.node = null;
  } else {
    mal.node = dest.node;
    mal.route = dest.route;
    mal.history.push(...dest.path);
  }
}

function retreat(p, steps) {
  const mal = S.players[p].mals[0];
  if (mal.finished) return 0;

  const h = mal.history;
  const back = Math.min(steps, h.length - 1);
  if (back <= 0) return 0;

  h.splice(h.length - back, back);
  const last = h[h.length - 1];
  mal.node = last.node;
  mal.route = last.route;
  return back;
}

function startRound() {
  clearDebate();
  S.turn = 0;
  S.moved = [false, false];
  S.agenda = null;
  S.phase = 'idle';
  S.yut = null;
  S.steps = 0;
  render();
}

/* ---------------- 승패 ---------------- */

function checkWin(p) {
  if (S.players[p].mals.every((m) => m.finished)) {
    gameOver(p);
    return true;
  }
  return false;
}

function gameOver(winner) {
  clearDebate();
  S.phase = 'over';
  S.yut = null;
  S.steps = 0;
  render();

  const draw = winner === 'draw';
  const title = draw ? '무승부' : `P${winner + 1} 승리`;
  const text = draw
    ? '두 말이 동시에 골인했습니다.'
    : `P${winner + 1}이 먼저 골인했습니다.`;

  openModal(`<h2>${title}</h2><p>${text}</p><button id="againBtn" class="primary">다시 시작</button>`);
  document.getElementById('againBtn').onclick = () => {
    closeModal();
    newGame();
  };
}

/* ---------------- 윷가락 연출 / 소리 ---------------- */

const STICK_DX = [-18, -6, 6, 18];

function renderSticks(faces, throwing) {
  const sticks = document.querySelectorAll('#yutSticks .stick');
  sticks.forEach((el, i) => {
    el.classList.remove('throwing');
    el.style.animationDelay = '';

    if (throwing) {
      el.classList.remove('flat');
      el.style.transform = '';
      void el.offsetWidth;
      el.style.setProperty('--dx', `${STICK_DX[i]}px`);
      el.style.animationDelay = `${i * 40}ms`;
      el.classList.add('throwing');
    } else {
      el.classList.toggle('flat', !!faces[i]);
      el.style.transform = `translateX(${STICK_DX[i]}px)`;
    }
  });
}

function resetSticks() {
  const sticks = document.querySelectorAll('#yutSticks .stick');
  sticks.forEach((el) => {
    el.classList.remove('throwing', 'flat');
    el.style.animationDelay = '';
    el.style.transform = '';
  });
}

function initAudio() {
  if (!audioCtx) {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    audioCtx = new Ctx();
  }
  if (audioCtx.state === 'suspended') audioCtx.resume();
}

function getNoiseBuffer() {
  if (noiseBuffer) return noiseBuffer;

  const len = Math.floor(audioCtx.sampleRate * 0.2);
  const buf = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;

  noiseBuffer = buf;
  return buf;
}

function playThrowSound() {
  if (!audioCtx) return;

  const t = audioCtx.currentTime;
  const src = audioCtx.createBufferSource();
  src.buffer = getNoiseBuffer();

  const bp = audioCtx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.setValueAtTime(300, t);
  bp.frequency.exponentialRampToValueAtTime(1100, t + 0.25);
  bp.Q.value = 0.8;

  const gain = audioCtx.createGain();
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(0.09, t + 0.03);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);

  src.connect(bp).connect(gain).connect(audioCtx.destination);
  src.start(t);
  src.stop(t + 0.32);
}

function woodClack(when, pitch) {
  const src = audioCtx.createBufferSource();
  src.buffer = getNoiseBuffer();

  const bp = audioCtx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.value = 1400 * pitch;
  bp.Q.value = 1.2;

  const gain = audioCtx.createGain();
  gain.gain.setValueAtTime(0.0001, when);
  gain.gain.exponentialRampToValueAtTime(0.22, when + 0.003);
  gain.gain.exponentialRampToValueAtTime(0.0001, when + 0.06);

  src.connect(bp).connect(gain).connect(audioCtx.destination);
  src.start(when);
  src.stop(when + 0.08);

  const osc = audioCtx.createOscillator();
  const og = audioCtx.createGain();

  osc.type = 'sine';
  osc.frequency.setValueAtTime(250 * pitch, when);
  osc.frequency.exponentialRampToValueAtTime(120 * pitch, when + 0.05);

  og.gain.setValueAtTime(0.16, when);
  og.gain.exponentialRampToValueAtTime(0.0001, when + 0.07);

  osc.connect(og).connect(audioCtx.destination);
  osc.start(when);
  osc.stop(when + 0.08);
}

function playLandSound() {
  if (!audioCtx) return;

  const t = audioCtx.currentTime;
  [0, 0.055, 0.105, 0.16].forEach((delay, i) => {
    woodClack(t + delay, [1, 0.92, 1.08, 0.86][i]);
  });
}

/* ---------------- UI 헬퍼 ---------------- */

function openModal(html) {
  modalBox.innerHTML = html;
  modal.classList.remove('hidden');
}

function closeModal() {
  modal.classList.add('hidden');
  modalBox.innerHTML = '';
}

function addLog(text, p) {
  if (!S) return;
  S.log.push({ text, p: p === undefined ? null : p });
}
