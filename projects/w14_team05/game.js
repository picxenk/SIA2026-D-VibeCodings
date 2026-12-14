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

const CHARACTERS = {
  cat: { face: '🐱', name: '고양이', desc: '조용히 지켜보다 한 번에 움직인다.' },
  dog: { face: '🐶', name: '강아지', desc: '먼저 다가가 분위기를 연다.' },
  hamster: { face: '🐹', name: '햄스터', desc: '작은 것도 놓치지 않고 모은다.' },
  squirrel: { face: '🐿️', name: '다람쥐', desc: '빠르게 오가며 판을 흔든다.' }
};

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
let charging = false;
let chargeRAF = null;

/* ---------------- 초기화 ---------------- */

document.addEventListener('DOMContentLoaded', () => {
  board = document.getElementById('board');
  modal = document.getElementById('modal');
  modalBox = document.getElementById('modalBox');

  document.getElementById('throwBtn').addEventListener('click', () => throwYut(0.6));
  document.getElementById('restartBtn').addEventListener('click', () => {
    showCharacterSelect();
  });
  document.getElementById('tutSkip').addEventListener('click', finishTutorial);
  document.addEventListener('keydown', onKeyDown);
  document.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', () => {
    if (charging) {
      cancelCharge();
      render();
    }
  });

  showCharacterSelect();
});

/* ---------------- 게임 시작 ---------------- */

function showCharacterSelect() {
  cancelCharge();
  clearDebate();
  if (throwTimeout) {
    clearTimeout(throwTimeout);
    throwTimeout = null;
  }

  S = null;
  render();
  resetSticks();

  const pick = [null, null];
  let step = 0;

  function draw() {
    if (step < 2) {
      const chooser = step;
      let html = `<h2>캐릭터 선택</h2><p>P${chooser + 1}의 말을 고르세요.</p>`;

      if (pick[0]) {
        const c = CHARACTERS[pick[0]];
        html += `<p class="muted">P1: ${c.face} ${c.name}</p>`;
      }

      html += '<div class="char-grid">';
      Object.entries(CHARACTERS).forEach(([id, c]) => {
        const used = pick.includes(id);
        html += `<button class="char-card" data-c="${id}" ${used ? 'disabled' : ''}>
          <span class="face">${c.face}</span>
          <span class="cname">${c.name}</span>
          <small>${c.desc}</small>
        </button>`;
      });
      html += '</div>';

      openModal(html);
      modalBox.querySelectorAll('.char-card').forEach((btn) => {
        btn.onclick = () => {
          pick[chooser] = btn.dataset.c;
          step++;
          draw();
        };
      });
      return;
    }

    const a = CHARACTERS[pick[0]];
    const b = CHARACTERS[pick[1]];
    openModal(`
      <h2>대결</h2>
      <div class="char-vs">
        <div class="char-mini">
          <span class="face">${a.face}</span>
          <strong>P1 · ${a.name}</strong>
          <small>${a.desc}</small>
        </div>
        <div class="vs">VS</div>
        <div class="char-mini">
          <span class="face">${b.face}</span>
          <strong>P2 · ${b.name}</strong>
          <small>${b.desc}</small>
        </div>
      </div>
      <div class="row">
        <button id="tutorialBtn" class="primary">튜토리얼</button>
        <button id="charStart" class="ghost">바로 시작</button>
      </div>
    `);

    document.getElementById('tutorialBtn').onclick = () => {
      closeModal();
      startTutorial({ 0: pick[0], 1: pick[1] });
    };
    document.getElementById('charStart').onclick = () => {
      closeModal();
      newGame({ 0: pick[0], 1: pick[1] });
    };
  }

  draw();
}

function newGame(chars) {
  cancelCharge();
  clearDebate();
  if (throwTimeout) {
    clearTimeout(throwTimeout);
    throwTimeout = null;
  }
  S = {
    chars: chars || { 0: 'cat', 1: 'dog' },
    tutorial: false,
    tutorialStep: 0,
    tutorialThrows: 0,
    turn: 0,
    phase: 'idle',
    steps: 0,
    yut: null,
    lastYut: null,
    extra: [false, false],
    flash: null,
    harmony: 50,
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

function startTutorial(chars) {
  newGame(chars);
  S.tutorial = true;
  S.tutorialStep = 1;
  S.tutorialThrows = 2;
  addLog('튜토리얼 시작');
  render();
}

function finishTutorial() {
  const chars = S ? S.chars : null;
  if (!chars) return;

  closeModal();
  newGame(chars);
  addLog('튜토리얼 완료');
  openModal(`
    <h2>튜토리얼 완료</h2>
    <p>이제 실제 게임을 시작합니다.</p>
    <button id="playBtn" class="primary">게임 시작</button>
  `);
  document.getElementById('playBtn').onclick = closeModal;
}

function updateTutorialBanner() {
  const box = document.getElementById('tutorialBox');
  const text = document.getElementById('tutText');
  if (!box) return;

  const active = !!(S && S.tutorial && S.tutorialStep > 0 && S.tutorialStep <= 2);
  box.classList.toggle('hidden', !active);
  if (!active) return;

  text.textContent = S.tutorialStep === 1
    ? '① 스페이스바를 누르고 있다가 떼서 윷을 던져보세요.'
    : '② 이번엔 P2 차례입니다. 한 번 더 던져보세요.';
}

/* ---------------- 렌더링 ---------------- */

function render() {
  renderBoard();
  renderPanel();
  renderHarmony();
}

function renderHarmony() {
  const h = S ? S.harmony : 50;
  const fill = document.getElementById('harmonyFill');
  fill.style.width = `${h}%`;
  fill.style.background = h >= 60 ? '#4f8a5b' : h >= 30 ? '#b08a2e' : '#b04a3a';
  document.getElementById('harmonyVal').textContent = h;
}

function renderBoard() {
  if (!S) {
    board.innerHTML = '';
    return;
  }

  let svg = `
    <defs>
      <pattern id="paperGrid" width="26" height="26" patternUnits="userSpaceOnUse">
        <path d="M 26 0 L 0 0 0 26" fill="none" stroke="#ecdcbd" stroke-width="1" />
      </pattern>
      <radialGradient id="nodeGrad" cx="35%" cy="30%" r="75%">
        <stop offset="0%" stop-color="#fff6dc" />
        <stop offset="100%" stop-color="#e6c78d" />
      </radialGradient>
      <radialGradient id="cornerGrad" cx="35%" cy="30%" r="75%">
        <stop offset="0%" stop-color="#fff2b8" />
        <stop offset="100%" stop-color="#dfb15a" />
      </radialGradient>
    </defs>
  `;

  svg += `<rect x="14" y="14" width="572" height="572" rx="34" fill="#f5e0b6" stroke="#c99a4f" stroke-width="4" />`;
  svg += `<rect x="30" y="30" width="540" height="540" rx="24" fill="#fdf6e6" stroke="#e3d0a8" stroke-width="2" />`;
  svg += `<rect x="30" y="30" width="540" height="540" rx="24" fill="url(#paperGrid)" opacity="0.8" />`;

  const line = (a, b) => `
    <line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" stroke="#c3a065" stroke-width="7" stroke-linecap="round" opacity="0.18" transform="translate(0,2)" />
    <line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" stroke="#d6b477" stroke-width="4" stroke-linecap="round" />
  `;

  for (let i = 0; i < 20; i++) svg += line(OUTER_POS[i], OUTER_POS[(i + 1) % 20]);
  for (let i = 0; i < DIAG_A.length - 1; i++) svg += line(POS[DIAG_A[i]], POS[DIAG_A[i + 1]]);
  for (let i = 0; i < DIAG_B.length - 1; i++) svg += line(POS[DIAG_B[i]], POS[DIAG_B[i + 1]]);

  svg += `<path d="M300 286 l5 9 9 5 -9 5 -5 9 -5 -9 -9 -5 9 -5 z" fill="#d9b26a" opacity="0.5" />`;

  const corners = new Set([0, 5, 10, 15]);
  for (let i = 0; i < 20; i++) {
    const [x, y] = OUTER_POS[i];
    const isCorner = corners.has(i);
    const r = isCorner ? 18 : 13;

    svg += `<circle cx="${x}" cy="${y}" r="${r}" fill="url(#${isCorner ? 'cornerGrad' : 'nodeGrad'})" stroke="${isCorner ? '#a9762f' : '#b7884a'}" stroke-width="${isCorner ? 3 : 2.5}" />`;
    if (isCorner) {
      svg += `<circle cx="${x}" cy="${y}" r="11.5" fill="none" stroke="#f0cf7a" stroke-width="2" />`;
    }
    if (i === 0) {
      svg += `<text x="${x}" y="${y + 40}" text-anchor="middle" font-size="11" font-weight="700" fill="#8a6a3a">출발</text>`;
    }
  }

  for (const n of Object.keys(DIAG_POS)) {
    const [x, y] = DIAG_POS[n];
    svg += `<circle cx="${x}" cy="${y}" r="12" fill="url(#nodeGrad)" stroke="#b7884a" stroke-width="2.2" />`;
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

  for (const key in groups) {
    const [x, y] = POS[Number(key)];
    const members = groups[key];

    members.forEach((g, i) => {
      const dx = members.length > 1 ? (i % 2 === 0 ? -15 : 15) : 0;
      const dy = 0;
      const color = g.p === 0 ? '#2b6cb0' : '#c53030';
      const ch = CHARACTERS[S.chars[g.p]];
      svg += `<g data-mal="${g.p}-${g.m.id}">
        <circle cx="${x + dx + 1}" cy="${y + dy + 2}" r="12" fill="#7a5428" opacity="0.18" />
        <circle cx="${x + dx}" cy="${y + dy}" r="12" fill="#fff8ea" stroke="${color}" stroke-width="3" />
        <text x="${x + dx}" y="${y + dy + 5}" text-anchor="middle" font-size="14">${ch.face}</text>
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
  } else if (S.phase === 'charging') {
    badge.textContent = '힘 조절 중';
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
    const ch = CHARACTERS[S.chars[S.turn]];
    badge.textContent = `${ch.face} ${ch.name} 차례`;
    badge.className = `turn-badge ${S.turn === 0 ? 'p1' : 'p2'}`;
  }

  if (S) {
    const c1 = CHARACTERS[S.chars[0]];
    const c2 = CHARACTERS[S.chars[1]];
    document.getElementById('p1name').textContent = `${c1.face} ${c1.name}`;
    document.getElementById('p2name').textContent = `${c2.face} ${c2.name}`;
  } else {
    document.getElementById('p1name').textContent = 'P1';
    document.getElementById('p2name').textContent = 'P2';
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

  renderPower();
  updateTutorialBanner();
}

/* ---------------- 윷 던지기 ---------------- */

function startCharge() {
  if (!S || S.phase !== 'idle' || charging) return;

  initAudio();
  charging = true;
  S.phase = 'charging';
  S.power = 0;
  render();

  let dir = 1;
  const tick = () => {
    if (!charging || !S || S.phase !== 'charging') return;

    S.power += dir * 0.015;
    if (S.power >= 1) { S.power = 1; dir = -1; }
    else if (S.power <= 0) { S.power = 0; dir = 1; }

    renderPower();
    chargeRAF = requestAnimationFrame(tick);
  };
  tick();
}

function releaseCharge() {
  if (!charging) return;

  charging = false;
  if (chargeRAF) {
    cancelAnimationFrame(chargeRAF);
    chargeRAF = null;
  }
  if (!S) return;

  const power = Math.max(0.15, S.power);
  S.power = 0;
  S.phase = 'idle';
  throwYut(power);
}

function cancelCharge() {
  charging = false;
  if (chargeRAF) {
    cancelAnimationFrame(chargeRAF);
    chargeRAF = null;
  }
  if (S) {
    S.power = 0;
    if (S.phase === 'charging') S.phase = 'idle';
  }
}

function renderPower() {
  const wrap = document.getElementById('powerWrap');
  if (!wrap) return;

  const active = !!(S && S.phase === 'charging');
  wrap.classList.toggle('hidden', !active);

  if (active) {
    document.getElementById('powerFill').style.width = `${Math.round(S.power * 100)}%`;
  }
}

function onKeyUp(e) {
  if (e.code === 'Space' && charging) {
    e.preventDefault();
    releaseCharge();
  }
}

function throwYut(power = 0.6) {
  if (!S || S.phase !== 'idle') return;
  S.flash = null;
  initAudio();

  const boost = Math.max(0.15, Math.min(1, power));
  let faces;

  if (S.tutorialThrows > 0) {
    S.tutorialThrows--;
    faces = [true, true, false, false].sort(() => Math.random() - 0.5);
  } else {
    faces = [];
    for (let i = 0; i < 4; i++) faces.push(Math.random() < 0.5);
  }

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

  const duration = 0.9 - boost * 0.2;
  renderSticks(faces, true, boost);
  playThrowSound(boost);
  render();

  throwTimeout = setTimeout(() => {
    throwTimeout = null;
    if (!S || S.phase !== 'throwing') return;

    renderSticks(faces, false, boost);
    playLandSound(boost);

    if (res.extra) S.extra[S.turn] = true;
    addLog(`P${S.turn + 1} ${res.name} · ${res.steps}칸${res.extra ? ' (한 번 더)' : ''}`, S.turn);

    S.phase = 'selectMal';
    render();
    chooseMal(S.players[S.turn].mals[0]);
  }, duration * 1000 + 150);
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

  if (S.tutorial && S.tutorialStep === 1) S.tutorialStep = 2;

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
  if (S.tutorial) S.tutorialStep = 3;
  S.debateLeft = S.tutorial ? 3 : 10;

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
    <p class="warn">지금 ${S.debateLeft}초 동안 서로 의견을 말해보세요.${S.tutorial ? ' (튜토리얼)' : ''}</p>
    <p class="debate-count"><span id="debateCount">${S.debateLeft}</span>초</p>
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
    <p class="muted">현재 화합 ${S.harmony} · 0이 되면 공멸</p>
    ${S.tutorial ? '<p class="warn">튜토리얼: P1은 1, P2는 ←를 눌러 둘 다 찬성해보세요.</p>' : ''}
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
  if (e.code === 'Space') {
    if (S && S.phase === 'idle') {
      e.preventDefault();
      startCharge();
    }
    return;
  }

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

  let dh = 0;
  if (v0 === '찬' && v1 === '찬') dh = 10;
  else if (v0 === '반' && v1 === '반') dh = -10;
  else dh = -5;
  S.harmony = Math.max(0, Math.min(100, S.harmony + dh));
  msg += ` · 화합 ${dh > 0 ? '+' : ''}${dh}`;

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

  if (S.harmony <= 0) {
    gameOver('collapse');
    return;
  }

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

  if (S.tutorial) {
    openModal(`
      <h2>투표 결과</h2>
      <p>${msg}</p>
      <p class="muted">합의는 화합을 올리고, 반대는 화합을 깎습니다. 화합이 0이 되면 둘 다 공멸합니다.</p>
      <button id="tutDone" class="primary">튜토리얼 완료</button>
    `);
    document.getElementById('tutDone').onclick = finishTutorial;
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

  if (winner === 'collapse') {
    openModal(`<h2>공멸</h2><p>화합이 0이 되었습니다. 둘 다 길을 잃었습니다.</p><button id="againBtn" class="primary">다시 시작</button>`);
    document.getElementById('againBtn').onclick = () => {
      closeModal();
      showCharacterSelect();
    };
    return;
  }

  const draw = winner === 'draw';
  const ch = draw ? null : CHARACTERS[S.chars[winner]];
  const title = draw ? '무승부' : `${ch.face} ${ch.name} 승리`;
  const text = draw
    ? '두 말이 동시에 골인했습니다.'
    : `${ch.face} ${ch.name}이 먼저 골인했습니다.`;

  openModal(`<h2>${title}</h2><p>${text}</p><button id="againBtn" class="primary">다시 시작</button>`);
  document.getElementById('againBtn').onclick = () => {
    closeModal();
    showCharacterSelect();
  };
}

/* ---------------- 윷가락 연출 / 소리 ---------------- */

const STICK_DX = [-18, -6, 6, 18];

function renderSticks(faces, throwing, power = 0.6) {
  const sticks = document.querySelectorAll('#yutSticks .stick');
  const scale = 0.7 + power * 0.9;
  const duration = 0.9 - power * 0.2;

  sticks.forEach((el, i) => {
    el.classList.remove('throwing');
    el.style.animationDelay = '';
    el.style.animationDuration = '';

    if (throwing) {
      el.classList.remove('flat');
      el.style.transform = '';
      void el.offsetWidth;
      el.style.setProperty('--dx', `${STICK_DX[i] * scale}px`);
      el.style.setProperty('--lift', `${8 + power * 44}px`);
      el.style.animationDuration = `${duration}s`;
      el.style.animationDelay = `${i * 40}ms`;
      el.classList.add('throwing');
    } else {
      el.classList.toggle('flat', !!faces[i]);
      el.style.transform = `translateX(${STICK_DX[i] * scale}px)`;
    }
  });
}

function resetSticks() {
  const sticks = document.querySelectorAll('#yutSticks .stick');
  sticks.forEach((el) => {
    el.classList.remove('throwing', 'flat');
    el.style.animationDelay = '';
    el.style.animationDuration = '';
    el.style.transform = '';
    el.style.removeProperty('--dx');
    el.style.removeProperty('--lift');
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

function playThrowSound(power = 0.6) {
  if (!audioCtx) return;

  const t = audioCtx.currentTime;
  const vol = 0.05 + power * 0.07;
  const src = audioCtx.createBufferSource();
  src.buffer = getNoiseBuffer();

  const bp = audioCtx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.setValueAtTime(300, t);
  bp.frequency.exponentialRampToValueAtTime(1100, t + 0.25);
  bp.Q.value = 0.8;

  const gain = audioCtx.createGain();
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(vol, t + 0.03);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);

  src.connect(bp).connect(gain).connect(audioCtx.destination);
  src.start(t);
  src.stop(t + 0.32);
}

function woodClack(when, pitch, vol = 0.2) {
  const src = audioCtx.createBufferSource();
  src.buffer = getNoiseBuffer();

  const bp = audioCtx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.value = 1400 * pitch;
  bp.Q.value = 1.2;

  const gain = audioCtx.createGain();
  gain.gain.setValueAtTime(0.0001, when);
  gain.gain.exponentialRampToValueAtTime(vol, when + 0.003);
  gain.gain.exponentialRampToValueAtTime(0.0001, when + 0.06);

  src.connect(bp).connect(gain).connect(audioCtx.destination);
  src.start(when);
  src.stop(when + 0.08);

  const osc = audioCtx.createOscillator();
  const og = audioCtx.createGain();

  osc.type = 'sine';
  osc.frequency.setValueAtTime(250 * pitch, when);
  osc.frequency.exponentialRampToValueAtTime(120 * pitch, when + 0.05);

  og.gain.setValueAtTime(vol * 0.75, when);
  og.gain.exponentialRampToValueAtTime(0.0001, when + 0.07);

  osc.connect(og).connect(audioCtx.destination);
  osc.start(when);
  osc.stop(when + 0.08);
}

function playLandSound(power = 0.6) {
  if (!audioCtx) return;

  const t = audioCtx.currentTime;
  const vol = 0.14 + power * 0.12;
  [0, 0.055, 0.105, 0.16].forEach((delay, i) => {
    woodClack(t + delay, [1, 0.92, 1.08, 0.86][i], vol);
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
