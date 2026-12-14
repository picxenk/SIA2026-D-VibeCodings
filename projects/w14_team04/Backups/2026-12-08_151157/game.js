(function () {
  'use strict';

  /* ---------------- 매듭(모양)들 ---------------- */

  const FRAME =
    'M 340 190 H 660 Q 690 190 690 220 V 350 Q 690 380 660 380 ' +
    'H 340 Q 310 380 310 350 V 220 Q 310 190 340 190 Z';

  const FIGURES = {
    natteul: {
      name: '날틀',
      paths: [FRAME, 'M 350 215 L 650 355', 'M 650 215 L 350 355']
    },
    jaengban: {
      name: '쟁반',
      paths: [FRAME,
        'M 350 215 L 650 355', 'M 650 215 L 350 355',
        'M 500 205 L 350 355', 'M 500 205 L 650 355']
    },
    jeotgarak: {
      name: '젓가락',
      paths: [FRAME,
        'M 330 245 L 670 245', 'M 330 285 L 670 285', 'M 330 325 L 670 325']
    },
    beteul: {
      name: '베틀',
      paths: [FRAME,
        'M 350 215 L 650 355', 'M 650 215 L 350 355',
        'M 500 205 L 350 355', 'M 500 205 L 650 355']
    },
    bangseok: {
      name: '방석',
      paths: [FRAME,
        'M 500 215 L 650 285 L 500 355 L 350 285 Z',
        'M 350 215 L 650 355', 'M 650 215 L 350 355']
    },
    dasibangseok: {
      name: '다시방석',
      paths: [
        'M 330 215 L 670 355', 'M 670 215 L 330 355',
        'M 360 240 L 640 330', 'M 640 240 L 360 330']
    },
    mulgori: {
      name: '물고기',
      paths: [
        'M 320 285 Q 400 210 600 235 Q 660 260 680 285 Q 660 310 600 335 Q 400 360 320 285 Z',
        'M 410 245 L 590 325', 'M 590 245 L 410 325',
        'M 400 285 L 600 285']
    },
    dongjeon: {
      name: '동전뜨기',
      paths: [
        'M 340 285 L 660 285', 'M 500 180 L 500 390',
        'M 370 250 L 630 250', 'M 370 320 L 630 320',
        'M 470 260 L 530 260 L 530 310 L 470 310 Z']
    },
    soeye: {
      name: '소의 눈',
      paths: [
        'M 500 175 L 655 235 L 655 335 L 500 395 L 345 335 L 345 235 Z',
        'M 345 235 L 655 335', 'M 655 235 L 345 335',
        'M 500 175 L 500 395']
    },
    cheolgu: {
      name: '절굿공이',
      paths: [
        'M 320 285 Q 500 205 680 285 Q 500 365 320 285 Z',
        'M 390 240 L 610 330', 'M 610 240 L 390 330',
        'M 360 285 L 640 285']
    }
  };

  const NEXT = {
    natteul:      ['jaengban', 'jeotgarak'],
    jaengban:     ['jeotgarak', 'beteul'],
    jeotgarak:    ['beteul', 'bangseok'],
    beteul:       ['bangseok', 'dasibangseok', 'soeye'],
    bangseok:     ['dasibangseok', 'mulgori', 'soeye'],
    dasibangseok: ['mulgori', 'dongjeon', 'cheolgu'],
    mulgori:      ['dongjeon', 'natteul', 'cheolgu'],
    dongjeon:     ['natteul', 'jaengban'],
    soeye:        ['bangseok', 'beteul'],
    cheolgu:      ['dasibangseok', 'mulgori']
  };

  const START = 'natteul';

  const DEFAULTS = {
    P1: { plus1: 'jaengban', plus2: 'beteul', plus3: 'dasibangseok', minus: 'dongjeon' },
    P2: { plus1: 'bangseok', plus2: 'mulgori', plus3: 'soeye', minus: 'cheolgu' }
  };

  /* ---------------- 상태 ---------------- */

  let state = null;
  const el = {};

  const other = p => (p === 'P1' ? 'P2' : 'P1');
  const low = p => p.toLowerCase();

  /* ---------------- 매듭판 ---------------- */

  function handMarkup(side) {
    if (side === 'left') {
      return `
        <g class="hand">
          <ellipse cx="135" cy="285" rx="60" ry="92" fill="currentColor" opacity="0.14"/>
          <g fill="none" stroke="currentColor" stroke-linecap="round">
            <line x1="165" y1="255" x2="300" y2="205" stroke-width="30"/>
            <line x1="172" y1="250" x2="338" y2="232" stroke-width="28"/>
            <line x1="176" y1="285" x2="348" y2="285" stroke-width="30"/>
            <line x1="172" y1="320" x2="338" y2="338" stroke-width="28"/>
            <line x1="165" y1="350" x2="300" y2="365" stroke-width="24"/>
          </g>
        </g>`;
    }
    return `
      <g class="hand">
        <ellipse cx="865" cy="285" rx="60" ry="92" fill="currentColor" opacity="0.14"/>
        <g fill="none" stroke="currentColor" stroke-linecap="round">
          <line x1="835" y1="255" x2="700" y2="205" stroke-width="30"/>
          <line x1="828" y1="250" x2="662" y2="232" stroke-width="28"/>
          <line x1="824" y1="285" x2="652" y2="285" stroke-width="30"/>
          <line x1="828" y1="320" x2="662" y2="338" stroke-width="28"/>
          <line x1="835" y1="350" x2="700" y2="365" stroke-width="24"/>
        </g>
      </g>`;
  }

  function knotsMarkup() {
    const tips = [
      [300, 205], [338, 232], [348, 285], [338, 338], [300, 365],
      [700, 205], [662, 232], [652, 285], [662, 338], [700, 365]
    ];
    return tips
      .map(([x, y]) => `<circle cx="${x}" cy="${y}" r="4.5" fill="currentColor" opacity="0.4"/>`)
      .join('');
  }

  function buildBoard() {
    el.svg.innerHTML = `
      <g class="hands" id="handsGroup">
        ${handMarkup('left')}
        ${handMarkup('right')}
        ${knotsMarkup()}
      </g>
      <g class="figure" id="figureGroup"></g>`;
    el.handsGroup = document.getElementById('handsGroup');
    el.figureGroup = document.getElementById('figureGroup');
  }

  function previewSVG(id) {
    const fig = FIGURES[id];
    return `<svg viewBox="300 160 400 250" preserveAspectRatio="xMidYMid meet">
      ${fig.paths.map(d => `<path class="mini-casing" d="${d}"/>`).join('')}
      ${fig.paths.map(d => `<path class="mini-core" d="${d}"/>`).join('')}
    </svg>`;
  }

  /* ---------------- 게임 초기화 ---------------- */

  function newGame() {
    state = {
      current: START,
      holder: null,
      turn: 'P1',
      phase: 'setup',
      scores: { P1: 0, P2: 0 },
      assignments: null,
      pendingP1: null,
      trapMax: 0,
      trapIn: 0,
      moves: 0,
      handoff: false,
      over: false,
      result: null,
      log: []
    };

    buildBoard();
    render();
    renderSetup('P1');
  }

  /* ---------------- 시작 전 예측(비공개) ---------------- */

  function selectHTML(player, key, def) {
    return `<select id="${player}-${key}">` +
      Object.keys(FIGURES).map(id =>
        `<option value="${id}"${id === def ? ' selected' : ''}>${FIGURES[id].name}</option>`
      ).join('') +
      `</select>`;
  }

  function setupRow(player, key, label, cls, def) {
    return `<div class="setup-row">
      <span class="tok ${cls}">${label}</span>
      ${selectHTML(player, key, def)}
    </div>`;
  }

  function galleryHTML() {
    return Object.keys(FIGURES).map(id => {
      const nxt = (NEXT[id] || []).map(x => FIGURES[x].name).join(' · ');
      return `<div class="gal-item">
        ${previewSVG(id)}
        <div class="gal-name">${FIGURES[id].name}</div>
        <div class="gal-next">→ ${nxt}</div>
      </div>`;
    }).join('');
  }

  function readPlayer(p) {
    const val = id => document.getElementById(id).value;
    const a = {
      plus1: val(`${p}-plus1`),
      plus2: val(`${p}-plus2`),
      plus3: val(`${p}-plus3`),
      minus: val(`${p}-minus`)
    };

    if (new Set(Object.values(a)).size < 4) {
      return { error: `${p}의 예측이 겹칩니다. 서로 다른 매듭 4개를 골라 주세요.` };
    }
    return { assignment: a };
  }

  function renderSetup(step) {
    if (step === 'handoff') {
      el.setupContent.innerHTML = `
        <h2>예측 교대</h2>
        <p>1P의 예측을 저장했습니다.</p>
        <p class="handoff-warn">기기를 2P에게 넘기고, 1P는 화면을 보지 마세요.</p>
        <div class="modal-actions">
          <button class="ghost" id="setupRules" type="button">규칙 보기</button>
          <button class="primary" id="toP2" type="button">2P, 예측 시작</button>
        </div>`;
    } else {
      const p = step;
      const d = DEFAULTS[p];
      el.setupContent.innerHTML = `
        <h2>시작 전 예측</h2>
        <p>이번 판에 점수를 걸 매듭을 정하세요. <b>+1, +2, +3, 상대 -1</b>을
           서로 다른 매듭에 하나씩 배정합니다. <b>상대에게는 공개되지 않습니다.</b></p>

        <div class="gallery">${galleryHTML()}</div>

        <div class="setup-col ${low(p)}">
          <div class="setup-title">${p} 예측</div>
          ${setupRow(p, 'plus1', '+1', 'plus', d.plus1)}
          ${setupRow(p, 'plus2', '+2', 'plus', d.plus2)}
          ${setupRow(p, 'plus3', '+3', 'plus', d.plus3)}
          ${setupRow(p, 'minus', '상대 -1', 'minus', d.minus)}
        </div>

        <div class="setup-error" id="setupError"></div>

        <div class="modal-actions">
          <button class="ghost" id="setupRules" type="button">규칙 보기</button>
          <button class="primary" id="${p === 'P1' ? 'p1Done' : 'startBtn'}" type="button">
            ${p === 'P1' ? '1P 예측 완료' : '실뜨기 시작'}
          </button>
        </div>`;
    }

    el.setupModal.classList.remove('hidden');

    const rules = document.getElementById('setupRules');
    if (rules) rules.onclick = showRules;

    if (step === 'handoff') {
      document.getElementById('toP2').onclick = () => renderSetup('P2');
    } else if (step === 'P1') {
      document.getElementById('p1Done').onclick = () => {
        const r = readPlayer('P1');
        if (r.error) {
          document.getElementById('setupError').textContent = r.error;
          return;
        }
        state.pendingP1 = r.assignment;
        renderSetup('handoff');
      };
    } else {
      document.getElementById('startBtn').onclick = startGame;
    }
  }

  function startGame() {
    const r = readPlayer('P2');
    if (r.error) {
      document.getElementById('setupError').textContent = r.error;
      return;
    }

    state.assignments = { P1: state.pendingP1, P2: r.assignment };
    state.phase = 'play';
    state.trapMax = 8 + Math.floor(Math.random() * 7); // 8~14, 비공개
    state.trapIn = state.trapMax;

    el.setupModal.classList.add('hidden');
    pushLog('예측 완료. 1P부터 실을 잇는다.');
    showTurnHandoff();
  }

  /* ---------------- 턴 핸드오프(예측 비공개) ---------------- */

  function showTurnHandoff() {
    state.handoff = true;
    render();

    const t = state.turn;
    const o = other(t);

    el.handoffContent.innerHTML = `
      <div class="handoff-owner ${low(t)}">${t}</div>
      <h2>${t}의 차례</h2>
      <p>${o}${o === 'P1' ? '은' : '는'} 화면을 보지 마세요.</p>
      <p class="handoff-warn">예측은 상대에게 비공개입니다.</p>
      <div class="modal-actions">
        <button class="primary" id="handoffStart" type="button">준비됐으면 시작</button>
      </div>`;

    el.handoffModal.classList.remove('hidden');

    document.getElementById('handoffStart').onclick = () => {
      state.handoff = false;
      el.handoffModal.classList.add('hidden');
      render();
    };
  }

  /* ---------------- 게임 진행 ---------------- */

  function effectFor(player, shapeId) {
    const a = state.assignments && state.assignments[player];
    if (!a) return { cls: 'none', text: '—' };

    if (a.plus1 === shapeId) return { cls: 'plus', text: '+1' };
    if (a.plus2 === shapeId) return { cls: 'plus', text: '+2' };
    if (a.plus3 === shapeId) return { cls: 'plus', text: '+3' };
    if (a.minus === shapeId) return { cls: 'minus', text: '상대 -1' };
    return { cls: 'none', text: '—' };
  }

  function move(target) {
    if (state.phase !== 'play' || state.over || state.handoff) return;
    if (!(NEXT[state.current] || []).includes(target)) return;

    const t = state.turn;
    const o = other(t);
    const eff = effectFor(t, target);

    if (eff.cls === 'plus') {
      state.scores[t] += Number(eff.text.slice(1));
    } else if (eff.cls === 'minus') {
      state.scores[o] -= 1;
    }

    state.current = target;
    state.holder = t;
    state.turn = o;
    state.moves += 1;
    state.trapIn -= 1;

    pushLog(`${t} · ${FIGURES[target].name} 매듭을 넘김 · ${eff.text}`);

    if (state.trapIn <= 0) {
      finish();
      return;
    }

    showTurnHandoff();
  }

  function finish() {
    state.over = true;
    state.phase = 'over';
    state.handoff = false;

    const finals = { ...state.scores };
    let winner;
    if (finals.P1 !== finals.P2) winner = finals.P1 > finals.P2 ? 'P1' : 'P2';
    else winner = 'tie';

    state.result = { finals, winner, moves: state.moves };
    el.handoffModal.classList.add('hidden');
    render();
    showResult();
  }

  /* ---------------- 렌더링 ---------------- */

  function pushLog(msg) {
    state.log.push(msg);
    if (state.log.length > 30) state.log.shift();
  }

  function render() {
    el.panelP1.querySelector('[data-score]').textContent = state.scores.P1;
    el.panelP2.querySelector('[data-score]').textContent = state.scores.P2;
    el.panelP1.classList.toggle('active', state.phase === 'play' && !state.handoff && state.turn === 'P1');
    el.panelP2.classList.toggle('active', state.phase === 'play' && !state.handoff && state.turn === 'P2');

    el.turnBadge.textContent =
      state.phase === 'setup' ? '예측 중' :
      state.over ? '정산' :
      state.handoff ? `${state.turn === 'P1' ? '1P' : '2P'} 준비` :
      `${state.turn === 'P1' ? '1P' : '2P'} 차례`;
    el.turnBadge.classList.toggle('p2', state.phase === 'play' && state.turn === 'P2');

    el.handsGroup.style.color =
      state.holder === 'P1' ? '#9b4d8e' :
      state.holder === 'P2' ? '#2f7d6f' : '#7d6c52';

    renderFigure();

    if (state.phase === 'setup') {
      el.stageCaption.textContent = '시작 전 예측을 정하세요';
    } else if (state.over) {
      el.stageCaption.textContent = '실이 끊어졌다';
    } else if (state.handoff) {
      el.stageCaption.textContent = `${state.turn}에게 실을 넘기는 중`;
    } else {
      el.stageCaption.innerHTML =
        `현재 매듭 <b>${FIGURES[state.current].name}</b> · ` +
        (state.holder ? `${state.holder}의 손` : '아직 놓여 있음');
    }

    renderOptions();
    renderPrivate();

    el.log.innerHTML = state.log.slice(-8).map(m => `<p>${m}</p>`).join('');
    el.log.scrollTop = el.log.scrollHeight;
  }

  function renderFigure() {
    const fig = FIGURES[state.current];
    el.figureGroup.innerHTML =
      fig.paths.map(d => `<path class="f-casing" d="${d}"/>`).join('') +
      fig.paths.map(d => `<path class="f-core" d="${d}"/>`).join('');

    el.figureGroup.classList.remove('pop');
    void el.figureGroup.getBoundingClientRect();
    el.figureGroup.classList.add('pop');
  }

  function renderOptions() {
    if (state.handoff) {
      el.choiceHead.textContent = '상대에게 화면을 넘기는 중…';
      el.options.innerHTML = '';
      return;
    }
    if (state.phase === 'setup') {
      el.choiceHead.textContent = '시작 전 예측을 정하세요.';
      el.options.innerHTML = '';
      return;
    }
    if (state.over) {
      el.choiceHead.textContent = '판이 끝났습니다.';
      el.options.innerHTML = '';
      return;
    }

    el.choiceHead.innerHTML =
      `<b>${state.turn === 'P1' ? '1P' : '2P'}</b> 차례 — 실을 이어갈 매듭을 고르세요.`;

    const ids = NEXT[state.current] || [];
    el.options.innerHTML = ids.map(id => {
      const eff = effectFor(state.turn, id);
      return `<button class="option" data-target="${id}" type="button">
        <div class="opt-preview">${previewSVG(id)}</div>
        <div class="opt-info">
          <div class="opt-name">${FIGURES[id].name}</div>
          <div class="opt-effect">내 예측 <span class="effect ${eff.cls}">${eff.text}</span></div>
        </div>
      </button>`;
    }).join('');
  }

  function chipsFor(p) {
    const a = state.assignments[p];
    const items = [
      ['plus', '+1', a.plus1],
      ['plus', '+2', a.plus2],
      ['plus', '+3', a.plus3],
      ['minus', '상대 -1', a.minus]
    ];
    return items.map(([cls, label, id]) =>
      `<span class="pred-item"><span class="tok ${cls}">${label}</span>${FIGURES[id].name}</span>`
    ).join('');
  }

  function renderPrivate() {
    if (state.phase !== 'play' || state.over || state.handoff || !state.assignments) {
      el.legend.innerHTML = '';
      return;
    }

    const t = state.turn;
    el.legend.innerHTML = `<div class="pred private">
      <b class="${low(t)}">${t}의 예측</b>
      ${chipsFor(t)}
      <span class="pred-note">상대에게 보이지 않게</span>
    </div>`;
  }

  /* ---------------- 결과 / 규칙 ---------------- */

  function openModal(html) {
    el.modalContent.innerHTML = html;
    el.modal.classList.remove('hidden');
  }
  function closeModal() {
    el.modal.classList.add('hidden');
  }

  function showResult() {
    const r = state.result;

    const rows = ['P1', 'P2'].map(p => {
      const winClass = r.winner === p ? 'win' : '';
      return `<tr class="${winClass}">
        <td>${p}</td>
        <td class="num" style="font-size:18px">${r.finals[p]}</td>
      </tr>`;
    }).join('');

    const reveal = ['P1', 'P2'].map(p =>
      `<div class="pred"><b class="${low(p)}">${p}</b>${chipsFor(p)}</div>`
    ).join('');

    const winnerText = r.winner === 'tie' ? '무승부' : `${r.winner} 승리`;

    openModal(`
      <h2>함정이 나타났다</h2>
      <p class="verdict">실이 끊어지며 판이 끝났다.<br>함정은 <b>${r.moves}수째</b>에 나타났다.</p>

      <table class="score-table">
        <thead><tr><th>플레이어</th><th class="num">최종 점수</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>

      <h3>예측 공개</h3>
      <div class="reveal">${reveal}</div>

      <div class="winner-line">${winnerText}</div>
      <div class="modal-actions">
        <button class="primary" id="againBtn" type="button">다시 하기</button>
        <button class="secondary" id="closeResult" type="button">닫기</button>
      </div>
    `);

    document.getElementById('againBtn').onclick = () => { closeModal(); newGame(); };
    document.getElementById('closeResult').onclick = closeModal;
  }

  function showRules() {
    const map = Object.entries(NEXT).map(([from, to]) =>
      `${FIGURES[from].name} → ${to.map(x => FIGURES[x].name).join(', ')}`
    ).join('<br>');

    openModal(`
      <h2>규칙</h2>
      <p>하나의 실을 두 사람이 번갈아 이어 가는 <b>협동실뜨기</b>입니다.
         시작 전에 이번 판의 점수를 <b>예측</b>하고, 함정이 나타날 때까지 매듭을 이어 갑니다.</p>

      <h3>1. 시작 전 예측 (비공개)</h3>
      <p>각자 <b>+1, +2, +3, 상대 -1</b>을 서로 다른 매듭 4개에 배정합니다.
         내가 그 매듭을 만들면 예측이 적중되어 점수가 적용됩니다.
         상대의 예측은 게임이 끝날 때까지 공개되지 않습니다.</p>

      <h3>2. 실뜨기 진행</h3>
      <p>현재 매듭에서 이어 갈 수 있는 다음 매듭 중 하나를 고릅니다.
         고른 매듭이 내 예측과 맞으면 <b>+1/+2/+3</b>, 또는 <b>상대 -1</b>이 적용됩니다.
         매듭을 고르면 실은 상대에게 넘어갑니다.</p>

      <h3>3. 함정</h3>
      <p>함정까지 남은 수는 <b>공개되지 않습니다</b>. 어느 순간 실이 끊어지고 판이 끝납니다.
         마지막 수의 점수까지 반영한 뒤 <b>최종 점수가 높은 쪽</b>이 이깁니다.</p>

      <h3>매듭 지도</h3>
      <p class="knot-map">${map}</p>

      <div class="modal-actions">
        <button class="primary" id="closeRules" type="button">알겠다</button>
      </div>
    `);
    document.getElementById('closeRules').onclick = closeModal;
  }

  /* ---------------- 이벤트 ---------------- */

  function bindEvents() {
    el.options.addEventListener('click', e => {
      const btn = e.target.closest('.option');
      if (!btn) return;
      move(btn.getAttribute('data-target'));
    });

    el.restartBtn.addEventListener('click', () => {
      closeModal();
      el.handoffModal.classList.add('hidden');
      newGame();
    });
    el.rulesBtn.addEventListener('click', showRules);
    el.modal.addEventListener('click', e => {
      if (e.target === el.modal) closeModal();
    });
  }

  function cacheEls() {
    el.svg = document.getElementById('web');
    el.panelP1 = document.getElementById('panelP1');
    el.panelP2 = document.getElementById('panelP2');
    el.turnBadge = document.getElementById('turnBadge');
    el.stageCaption = document.getElementById('stageCaption');
    el.choiceHead = document.getElementById('choiceHead');
    el.options = document.getElementById('options');
    el.restartBtn = document.getElementById('restartBtn');
    el.rulesBtn = document.getElementById('rulesBtn');
    el.legend = document.getElementById('legend');
    el.log = document.getElementById('log');
    el.setupModal = document.getElementById('setupModal');
    el.setupContent = document.getElementById('setupContent');
    el.handoffModal = document.getElementById('handoffModal');
    el.handoffContent = document.getElementById('handoffContent');
    el.modal = document.getElementById('modal');
    el.modalContent = document.getElementById('modalContent');
  }

  function init() {
    cacheEls();
    bindEvents();
    newGame();
  }

  document.addEventListener('DOMContentLoaded', init);
})();
