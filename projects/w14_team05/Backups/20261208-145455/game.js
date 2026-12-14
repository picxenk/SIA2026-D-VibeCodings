'use strict';

/* ============================================================
   토론 윷놀이 — 찬반 토론 베타
   - 2인, 말 1개씩, 의제 1개
   - P1 = 찬성, P2 = 반대
   - 먼저 골인한 쪽이 승리
   ============================================================ */

const TOPICS = {
  war: {
    name: '전쟁 기억',
    statement: '전쟁의 기억은 교육해야 한다',
    desc: '기억은 반복을 막는가, 상처를 재생산하는가.'
  },
  climate: {
    name: '기후 소비',
    statement: '기후 위기를 위해 개인의 소비를 규제해야 한다',
    desc: '오늘의 자유와 내일의 생존 사이.'
  },
  housing: {
    name: '청년 주거',
    statement: '청년 주거는 국가가 보장해야 한다',
    desc: '시장에 맡길 일인가, 공공의 책임인가.'
  },
  labor: {
    name: '이주 노동',
    statement: '이주노동자에게 동등한 노동권을 보장해야 한다',
    desc: '인력난과 권리의 경계.'
  },
  digital: {
    name: '플랫폼 규제',
    statement: '디지털 플랫폼 규제를 강화해야 한다',
    desc: '혁신과 보호 사이.'
  }
};

/* 토론의 논점 라벨 (칸 1~19) */
const DEBATE_LABELS = [
  '주장', '근거', '반론', '비용', '원칙',
  '예외', '사례', '형평', '현실', '신뢰',
  '경청', '감정', '자료', '해석', '책임',
  '한계', '대안', '합의', '검증'
];

/* ---------------- 보드 ---------------- */

const OUTER_POS = [
  [60, 540], [156, 540], [252, 540], [348, 540], [444, 540], [540, 540],
  [540, 444], [540, 348], [540, 252], [540, 156], [540, 60],
  [444, 60], [348, 60], [252, 60], [156, 60], [60, 60],
  [60, 156], [60, 252], [60, 348], [60, 444]
];

const DIAG_POS = {
  20: [450, 450], 21: [375, 375], 22: [300, 300], 23: [225, 225], 24: [150, 150],
  25: [150, 450], 26: [225, 375], 27: [375, 225], 28: [450, 150]
};

const DIAG_A = [5, 20, 21, 22, 23, 24, 15];
const DIAG_B = [0, 25, 26, 22, 27, 28, 10];

const POS = {};
OUTER_POS.forEach((p, i) => { POS[i] = p; });
Object.assign(POS, DIAG_POS);

const TYPE_CYCLE = ['발언', '대화', '연대', '침묵', '균열'];

/* 이벤트가 열리는 칸 (전체 29칸 중 10칸) */
const EVENT_NODES = new Set([3, 7, 11, 15, 19, 21, 22, 23, 25, 27]);
function isEventNode(node) {
  return EVENT_NODES.has(node);
}

/* ---------------- 이벤트 카드 ---------------- */

const CARDS = [
  {
    type: '발언', title: '근거를 먼저 댈까',
    text: '주장만으로는 부족하다. 근거를 어떻게 꺼낼 것인가.',
    options: [
      { label: '내 논리를 밀어붙인다' },
      { label: '상대 근거부터 듣는다' }
    ]
  },
  {
    type: '발언', title: '불리한 사실을 인정할까',
    text: '내 주장에 불리한 자료가 나왔다.',
    options: [
      { label: '인정한다' },
      { label: '축소한다' }
    ]
  },
  {
    type: '발언', title: '말의 온도',
    text: '토론이 뜨거워졌다. 목소리가 높아진다.',
    options: [
      { label: '차분하게 말한다' },
      { label: '목소리를 높인다' }
    ]
  },
  {
    type: '대화', title: '같은 사실, 다른 해석',
    text: '같은 자료, 다른 해석. 한마디씩 보탠다.'
  },
  {
    type: '대화', title: '신뢰의 시작',
    text: '먼저 손을 내밀까, 내 주장을 지킬까.'
  },
  {
    type: '대화', title: '감정이 앞설 때',
    text: '감정이 올랐다. 경청할까, 관철할까.'
  },
  {
    type: '연대', title: '공동의 규칙',
    text: '토론의 규칙을 함께 정할 수 있다.',
    options: [
      { label: '함께 만든다' },
      { label: '내 방식대로' }
    ]
  },
  {
    type: '연대', title: '절충안',
    text: '양쪽이 조금씩 양보하는 절충안이 나왔다.',
    options: [
      { label: '절충을 받아들인다' },
      { label: '끝까지 간다' }
    ]
  },
  {
    type: '침묵', title: '모르는 척',
    text: '상대가 실수한 것 같다. 짚고 넘어갈까.',
    options: [
      { label: '질문한다' },
      { label: '넘어간다' }
    ]
  },
  {
    type: '침묵', title: '말하지 않기',
    text: '불리한 지점을 말하지 않으면 모를 수도 있다.',
    options: [
      { label: '입장을 밝힌다' },
      { label: '침묵한다' }
    ]
  },
  {
    type: '균열', title: '책임 공방',
    text: '토론이 엉뚱한 책임 공방으로 번졌다.',
    options: [
      { label: '내 책임을 인정한다' },
      { label: '남에게 돌린다' }
    ]
  },
  {
    type: '균열', title: '토론이 격해질 때',
    text: '감정이 터졌다. 중재할 것인가, 지켜볼 것인가.',
    options: [
      { label: '중재한다' },
      { label: '방관한다' }
    ]
  }
];

/* ---------------- 상태 ---------------- */

let S = null;
let board;
let modal;
let modalBox;

/* ---------------- 초기화 ---------------- */

document.addEventListener('DOMContentLoaded', () => {
  board = document.getElementById('board');
  modal = document.getElementById('modal');
  modalBox = document.getElementById('modalBox');

  board.addEventListener('click', onBoardClick);
  document.getElementById('throwBtn').addEventListener('click', throwYut);
  document.getElementById('restartBtn').addEventListener('click', () => {
    closeModal();
    showTopicDraw();
  });

  render();
  showTopicDraw();
});

/* ---------------- 게임 시작 ---------------- */

function showTopicDraw() {
  const keys = Object.keys(TOPICS);
  const key = keys[Math.floor(Math.random() * keys.length)];
  const t = TOPICS[key];

  openModal(`
    <h2>오늘의 의제</h2>
    <h3>${t.statement}</h3>
    <p>${t.desc}</p>
    <p><strong>P1은 찬성</strong>, <strong>P2는 반대</strong> 입장입니다.</p>
    <p class="muted">말 1개 · 먼저 골인한 쪽이 승리</p>
    <div class="row">
      <button id="startBtn" class="primary">이 의제로 시작</button>
      <button id="rerollBtn" class="ghost">다시 뽑기</button>
    </div>
  `);

  document.getElementById('startBtn').onclick = () => {
    closeModal();
    newGame(key);
  };
  document.getElementById('rerollBtn').onclick = showTopicDraw;
}

function newGame(topicKey) {
  const t = TOPICS[topicKey];
  S = {
    topic: topicKey,
    turn: 0,
    phase: 'idle',
    steps: 0,
    yut: null,
    extra: [false, false],
    flash: null,
    players: [0, 1].map((p) => ({
      mals: [{ owner: p, id: 0, node: 0, route: 'outer', finished: false }]
    })),
    log: []
  };
  addLog(`의제: ${t.statement}`);
  render();
}

/* ---------------- 렌더링 ---------------- */

function render() {
  renderHeader();
  renderBoard();
  renderPanel();
}

function renderHeader() {
  document.getElementById('themeName').textContent = S ? `· ${TOPICS[S.topic].name}` : '';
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
    if (isEventNode(i)) svg += `<circle cx="${x + 11}" cy="${y - 11}" r="4" fill="#c98a2e" />`;
    const label = isStart ? '출발' : DEBATE_LABELS[i - 1];
    svg += `<text x="${x}" y="${y + 33}" text-anchor="middle" font-size="11" fill="#6d6456">${label}</text>`;
  }

  for (const n of Object.keys(DIAG_POS)) {
    const [x, y] = DIAG_POS[n];
    svg += `<circle cx="${x}" cy="${y}" r="13" fill="#fffdf8" stroke="#c9bfae" stroke-width="1.5" />`;
    if (isEventNode(Number(n))) svg += `<circle cx="${x + 10}" cy="${y - 10}" r="4" fill="#c98a2e" />`;
  }
  svg += `<text x="300" y="342" text-anchor="middle" font-size="11" fill="#a08b62">공론장</text>`;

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
      const movable = S.phase === 'selectMal' && g.p === S.turn;
      svg += `<g data-mal="${g.p}-${g.m.id}" style="cursor:${movable ? 'pointer' : 'default'}">
        <circle cx="${x + dx}" cy="${y + dy}" r="11" fill="${color}" stroke="#fff" stroke-width="2"${movable ? ' class="movable"' : ''} />
        <text x="${x + dx}" y="${y + dy + 4}" text-anchor="middle" font-size="10" fill="#fff">${g.p === 0 ? '찬' : '반'}</text>
      </g>`;
    });
  }

  board.innerHTML = svg;
}

function renderPanel() {
  const badge = document.getElementById('turnBadge');
  if (!S) {
    badge.textContent = '의제를 뽑는 중…';
    badge.className = 'turn-badge';
  } else if (S.phase === 'over') {
    badge.textContent = '게임 종료';
    badge.className = 'turn-badge';
  } else {
    badge.textContent = `P${S.turn + 1} 차례 · ${S.turn === 0 ? '찬성' : '반대'}`;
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
  } else if (S.flash) {
    res.textContent = S.flash;
  } else if (S.yut) {
    res.textContent = `${S.yut.name} · ${S.steps}칸${S.yut.extra ? ' · 한 번 더' : ''}`;
  } else {
    res.textContent = '윷을 던지세요.';
  }

  document.getElementById('throwBtn').disabled = !S || S.phase !== 'idle';

  const log = document.getElementById('log');
  if (!S) {
    log.innerHTML = '';
  } else {
    log.innerHTML = S.log.slice(-12).reverse()
      .map((l) => `<div class="${l.p === 0 ? 'p1' : l.p === 1 ? 'p2' : ''}">${l.text}</div>`)
      .join('');
  }
}

/* ---------------- 윷 던지기 ---------------- */

function throwYut() {
  if (!S || S.phase !== 'idle') return;
  S.flash = null;

  let flats = 0;
  for (let i = 0; i < 4; i++) {
    if (Math.random() < 0.5) flats++;
  }

  const table = {
    0: { name: '모', steps: 5 },
    1: { name: '도', steps: 1, extra: false },
    2: { name: '개', steps: 2, extra: false },
    3: { name: '걸', steps: 3, extra: false },
    4: { name: '윷', steps: 4 }
  };

  const res = table[flats];
  S.yut = res;
  S.steps = res.steps;
  if (res.extra) S.extra[S.turn] = true;

  addLog(`${pname(S.turn)} ${res.name} · ${res.steps}칸${res.extra ? ' (한 번 더)' : ''}`, S.turn);

  S.phase = 'selectMal';
  render();

  const active = S.players[S.turn].mals.filter((m) => !m.finished);
  if (active.length === 1) chooseMal(active[0]);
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

  for (let i = 0; i < steps; i++) {
    const n = nextOf(node, r);
    if (n.node === 'home') {
      return { node: 'home', route: 'outer' };
    }
    node = n.node;
    r = n.route;
  }

  return { node, route: r };
}

function sameDest(a, b) {
  return a.node === b.node && a.route === b.route;
}

function chooseMal(mal) {
  if (!S || S.phase !== 'selectMal' || mal.finished) return;
  if (mal.owner !== S.turn) return;

  if ((mal.node === 0 || mal.node === 5) && mal.route === 'outer') {
    const outerDest = walk(mal, S.steps, 'outer');
    const diagDest = walk(mal, S.steps, mal.node === 0 ? 'B' : 'A');
    if (!sameDest(outerDest, diagDest)) {
      S.phase = 'selectRoute';
      showRouteChoice(mal, outerDest, diagDest);
      return;
    }
  }

  doMove(mal, walk(mal, S.steps, mal.route));
}

function doMove(mal, dest) {
  if (!dest) return;

  if (dest.node === 'home') {
    mal.finished = true;
    mal.node = null;
    addLog(`${pname(mal.owner)} 말 골인!`, mal.owner);
    render();
    if (checkWin(mal.owner)) return;
    endTurn();
    return;
  }

  mal.node = dest.node;
  mal.route = dest.route;
  render();

  S.phase = 'event';
  resolveLanding(mal);
}

function resolveLanding(mal) {
  const opp = 1 - mal.owner;
  const occupied = S.players[opp].mals.some((m) => !m.finished && m.node === mal.node);

  if (occupied) {
    const card = CARDS.find((c) => c.title === '감정이 앞설 때');
    openDialogue(card);
    return;
  }

  if (!isEventNode(mal.node)) {
    addLog(`${labelFor(mal.node)} · 통과`, mal.owner);
    endTurn();
    return;
  }

  const type = TYPE_CYCLE[(((mal.node - 1) % 5) + 5) % 5];
  const pool = CARDS.filter((c) => c.type === type);
  const card = pool[Math.floor(Math.random() * pool.length)];

  if (card.type === '대화') {
    openDialogue(card);
  } else {
    openCard(card, mal.node);
  }
}

/* ---------------- 이벤트 ---------------- */

function labelFor(node) {
  if (node === 0) return '출발';
  if (node >= 1 && node <= 19) return DEBATE_LABELS[node - 1];
  return '지름길';
}

function openCard(card, node) {
  S.phase = 'event';
  let html = `<p class="muted">${pname(S.turn)}의 선택</p><h2>${labelFor(node)}</h2><h3>${card.title}</h3><p>${card.text}</p><div class="opts">`;
  card.options.forEach((o, i) => {
    html += `<button class="opt" data-i="${i}"><strong>${o.label}</strong></button>`;
  });
  html += '</div>';
  openModal(html);

  modalBox.querySelectorAll('.opt').forEach((btn) => {
    btn.onclick = () => {
      const opt = card.options[Number(btn.dataset.i)];
      applyEffect(opt);
      closeModal();
      afterEvent();
    };
  });
}

function applyEffect(opt) {
  addLog(`${pname(S.turn)} “${opt.label}”`, S.turn);
}

/* ---------------- 대화 (동시 선택) ---------------- */

function openDialogue(card) {
  S.phase = 'event';
  S.dlg = { card, step: 0, choices: [] };
  renderDialogue();
}

function renderDialogue() {
  const d = S.dlg;
  const chooser = d.step === 0 ? S.turn : 1 - S.turn;

  openModal(`
    <h2>대화 · ${d.card.title}</h2>
    <p>${d.card.text}</p>
    <p class="warn">상대는 잠시 화면을 가려주세요.</p>
    <p><strong>${pname(chooser)} 한마디</strong></p>
    <div class="row">
      <button id="coopBtn"><strong>경청</strong></button>
      <button id="selfBtn"><strong>주장</strong></button>
    </div>
  `);

  document.getElementById('coopBtn').onclick = () => dialogueChoose('coop');
  document.getElementById('selfBtn').onclick = () => dialogueChoose('self');
}

function dialogueChoose(choice) {
  S.dlg.choices.push(choice);
  S.dlg.step++;
  if (S.dlg.step < 2) {
    renderDialogue();
  } else {
    resolveDialogue();
  }
}

function resolveDialogue() {
  const [a, b] = S.dlg.choices;
  let msg = '';

  if (a === 'coop' && b === 'coop') {
    msg = '둘 다 경청했습니다.';
  } else if (a === 'self' && b === 'self') {
    msg = '둘 다 자기 주장만 폈습니다.';
  } else {
    msg = '한쪽만 상대를 경청했습니다.';
  }

  addLog(msg);
  S.flash = msg;
  closeModal();
  afterEvent();
}

/* ---------------- 턴 종료 ---------------- */

function afterEvent() {
  endTurn();
}

function endTurn() {
  if (!S || S.phase === 'over') return;

  const p = S.turn;
  if (S.extra[p]) {
    S.extra[p] = false;
  } else {
    S.turn = 1 - p;
  }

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
  S.phase = 'over';
  S.yut = null;
  S.steps = 0;
  render();

  const side = winner === 0 ? '찬성' : '반대';
  openModal(`
    <h2>${side} 승리</h2>
    <p>${side} 측이 먼저 골인했습니다.</p>
    <button id="againBtn" class="primary">다시 시작</button>
  `);
  document.getElementById('againBtn').onclick = () => {
    closeModal();
    showTopicDraw();
  };
}

/* ---------------- UI 헬퍼 ---------------- */

function pname(p) {
  return `P${p + 1}(${p === 0 ? '찬성' : '반대'})`;
}

function showRouteChoice(mal, outerDest, diagDest) {
  const name = (d) => (d.node === 'home' ? '골인' : labelFor(d.node));

  openModal(`
    <h2>길을 고르세요</h2>
    <p>${labelFor(mal.node)}에서 두 갈래 길이 있습니다.</p>
    <div class="opts">
      <button class="opt" id="outerBtn"><strong>외곽 길</strong><small>${name(outerDest)}</small></button>
      <button class="opt" id="diagBtn"><strong>지름길</strong><small>${name(diagDest)}</small></button>
    </div>
  `);

  document.getElementById('outerBtn').onclick = () => {
    closeModal();
    doMove(mal, outerDest);
  };
  document.getElementById('diagBtn').onclick = () => {
    closeModal();
    doMove(mal, diagDest);
  };
}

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

function onBoardClick(e) {
  const el = e.target.closest ? e.target.closest('[data-mal]') : null;
  if (!el || !S || S.phase !== 'selectMal') return;

  const [p, id] = el.getAttribute('data-mal').split('-').map(Number);
  if (p !== S.turn) return;

  chooseMal(S.players[p].mals[id]);
}
