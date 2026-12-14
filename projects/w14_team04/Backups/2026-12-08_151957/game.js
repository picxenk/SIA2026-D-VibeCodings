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

  const TRAPS = new Set(['dasibangseok', 'cheolgu']);
  const START = 'natteul';
  const ESCAPE = 'natteul'; // 함정을 푸는 매듭법

  const DEFAULTS = {
    P1: { plus1: 'jaengban', plus2: 'beteul', plus3: 'soeye', minus: 'dongjeon' },
    P2: { plus1: 'bangseok', plus2: 'mulgori', plus3: 'jeotgarak', minus: 'natteul' }
  };

  /* ---------------- 상태 ---------------- */

  let state = null;
  const el = {};

  const other = p => (p === 'P1' ? 'P2' : 'P1');
  const low = p => p.toLowerCase();
  const particle = p => (p === 'P1' ? '이' : '가');

  function shuffle(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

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

  /* ---------------- 초기화 ---------------- */

  function newGame() {
    state = {
      current: START,
      holder: null,
      turn: 'P1',
      phase: 'setup',
      scores: { P1: 0, P2: 0 },
      assignments: null,
      pendingP1: null,
      moves: 0,
      handoff: false,
      over: false,
      result: null,
      trap: null,
      peek: { P1: null, P2: null },
      peekUsed: { P1: false, P2: false },
      log: []
    };

    buildBoard();
    render();
    renderSetup('P1');
  }

  /* ---------------- 시작 전 예측 ---------------- */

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
      const trap = TRAPS.has(id) ? '<span class="gal-trap">함정</span>' : '';
      return `<div class="gal-item">
        ${previewSVG(id)}
        <div class="gal-name">${FIGURES[id].name}${trap}</div>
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

    el.setupModal.classList.add('hidden');
    pushLog('예측이 봉인되었다. 실이 팽팽해진다.');
    showTurnHandoff();
  }

  /* ---------------- 턴 핸드오프 ---------------- */

  function showTurnHandoff() {
    state.handoff = true;
    render();

    const t = state.turn;
    const o = other(t);

    el.handoffContent.innerHTML = `
      <div class="handoff-owner ${low(t)}">${t}</div>
      <h2>${t}의 차례</h2>
      <p>${o}${o === 'P1' ? '은' : '는'} 화면을 보지 마세요.</p>
      <p class="handoff-warn">예측과 점수는 상대에게 비공개입니다.</p>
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

  /* ---------------- 예측 효과 ---------------- */

  function effectFor(player, shapeId) {
    const a = state.assignments && state.assignments[player];
    if (!a) return { cls: 'none', text: '—' };

    if (a.plus1 === shapeId) return { cls: 'plus', text: '+1' };
    if (a.plus2 === shapeId) return { cls: 'plus', text: '+2' };
    if (a.plus3 === shapeId) return { cls: 'plus', text: '+3' };
    if (a.minus === shapeId) return { cls: 'minus', text: '상대 -1' };
    return { cls: 'none', text: '—' };
  }

  function applyPrediction(player, shapeId) {
    const eff = effectFor(player, shapeId);
    if (eff.cls === 'plus') {
      state.scores[player] += Number(eff.text.slice(1));
    } else if (eff.cls === 'minus') {
      state.scores[other(player)] -= 1;
    }
    return eff;
  }

  /* ---------------- 진행 ---------------- */

  function move(target) {
    if (state.phase !== 'play' || state.over || state.handoff) return;
    if (!(NEXT[state.current] || []).includes(target)) return;

    const t = state.turn;
    const o = other(t);

    applyPrediction(t, target);

    state.current = target;
    state.holder = t;
    state.turn = o;
    state.moves += 1;

    if (TRAPS.has(target)) {
      pushLog(`${t} · ${FIGURES[target].name} 함정 매듭을 만들었다.`);
      openTrapModal(t, target);
      return;
    }

    pushLog(`${t} · ${FIGURES[target].name} 매듭을 이어 넘겼다.`);

    if (state.moves >= 30) {
      finish('worn');
      return;
    }

    showTurnHandoff();
  }

  /* ---------------- 함정 ---------------- */

  function openTrapModal(maker, shapeId) {
    state.phase = 'trap';
    state.trap = { maker, shape: shapeId, escaper: other(maker) };
    render();

    const escaper = state.trap.escaper;
    const pool = Object.keys(FIGURES).filter(id => id !== ESCAPE && id !== shapeId);
    const wrong = shuffle(pool).slice(0, 2);
    const choices = shuffle([ESCAPE, ...wrong]);

    el.trapContent.innerHTML = `
      <h2>함정 매듭</h2>
      <p><b>${maker}</b>${particle(maker)} <b>${FIGURES[shapeId].name}</b> 함정 매듭을 만들었다.</p>
      <div class="technique">
        <b>매듭법</b> — 함정은 <b>${FIGURES[ESCAPE].name}</b>으로 되돌려야 풀린다.
        다른 매듭을 고르면 실이 풀린다.
      </div>

      <p><b>${escaper}</b>, 함정을 풀 매듭을 고르세요.</p>
      <div class="trap-choices">
        ${choices.map(id => `<button class="trap-choice" data-escape="${id}" type="button">
          <div class="opt-preview">${previewSVG(id)}</div>
          <div class="trap-choice-name">${FIGURES[id].name}</div>
        </button>`).join('')}
      </div>

      <div class="peek-box" id="trapPeekBox">
        ${peekBoxHTML(escaper, 'data-trap-peek')}
      </div>

      <div class="modal-actions">
        <button class="secondary" id="trapFold" type="button">풀지 않고 판을 끝내기</button>
      </div>`;

    el.trapModal.classList.remove('hidden');
  }

  function escapeTrap() {
    const trap = state.trap;
    const escaper = trap.escaper;
    const maker = trap.maker;

    el.trapModal.classList.add('hidden');
    state.phase = 'play';
    state.current = ESCAPE;
    state.holder = escaper;
    state.turn = maker;
    state.moves += 1;

    applyPrediction(escaper, ESCAPE);
    pushLog(`${escaper} · 함정을 풀어냈다.`);

    showTurnHandoff();
  }

  function endTrap(kind) {
    el.trapModal.classList.add('hidden');
    finish(kind);
  }

  function finish(kind) {
    state.over = true;
    state.phase = 'over';
    state.handoff = false;

    const finals = { ...state.scores };
    let winner;
    if (finals.P1 !== finals.P2) winner = finals.P1 > finals.P2 ? 'P1' : 'P2';
    else winner = 'tie';

    state.result = { kind, finals, winner, moves: state.moves, trap: state.trap };
    el.handoffModal.classList.add('hidden');
    render();
    showResult();
  }

  /* ---------------- 렌더링 ---------------- */

  function pushLog(msg) {
    state.log.push(msg);
    if (state.log.length > 30) state.log.shift();
  }

  function peekBoxHTML(player, attr) {
    if (!state.peekUsed[player]) {
      return `<span>실마리 (1회)</span>
        <button class="peek-btn" ${attr}="own" type="button">내 점수 보기</button>
        <button class="peek-btn" ${attr}="opp" type="button">상대 점수 보기</button>`;
    }
    const p = state.peek[player];
    if (p) {
      return `<span class="peek-note">실마리: ${p.type === 'own' ? '내' : '상대'} 점수 ${p.value}</span>`;
    }
    return `<span class="peek-spent">실마리 사용됨</span>`;
  }

  function usePeek(player, type) {
    if (state.peekUsed[player]) return;
    const target = type === 'own' ? player : other(player);
    state.peek[player] = { type, value: state.scores[target] };
    state.peekUsed[player] = true;

    renderPrivate();
    const box = document.getElementById('trapPeekBox');
    if (box) box.innerHTML = peekBoxHTML(player, 'data-trap-peek');
  }

  function render() {
    const reveal = state.over;

    el.panelP1.querySelector('[data-score]').textContent = reveal ? state.scores.P1 : '?';
    el.panelP2.querySelector('[data-score]').textContent = reveal ? state.scores.P2 : '?';
    el.panelP1.classList.toggle('active', state.phase === 'play' && !state.handoff && state.turn === 'P1');
    el.panelP2.classList.toggle('active', state.phase === 'play' && !state.handoff && state.turn === 'P2');

    el.turnBadge.textContent =
      state.phase === 'setup' ? '예측 중' :
      state.over ? '정산' :
      state.phase === 'trap' ? '함정' :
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
      el.stageCaption.textContent = '판이 끝났다';
    } else if (state.phase === 'trap') {
      el.stageCaption.textContent = '함정 매듭이 열렸다';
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
    if (state.phase === 'trap') {
      el.choiceHead.textContent = '함정을 푸는 중…';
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
      const isTrap = TRAPS.has(id);
      return `<button class="option ${isTrap ? 'trap-option' : ''}" data-target="${id}" type="button">
        <div class="opt-preview">${previewSVG(id)}</div>
        <div class="opt-info">
          <div class="opt-name">${FIGURES[id].name}${isTrap ? '<span class="trap-badge">함정</span>' : ''}</div>
          <div class="opt-effect">내 예측 <span class="effect ${eff.cls}">${eff.text}</span></div>
          ${isTrap ? '<div class="trap-note">만들면 함정이 열린다</div>' : ''}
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
      <div class="peek-box">${peekBoxHTML(t, 'data-peek')}</div>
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
    const tr = r.trap;

    let title, verdict;
    if (r.kind === 'spring') {
      title = '함정이 터졌다';
      verdict = `<p class="verdict">${tr.escaper}${particle(tr.escaper)} 함정을 풀지 못했다.<br>실이 풀리며 판이 끝났다.</p>`;
    } else if (r.kind === 'fold') {
      title = '함정을 두고 판을 끝냈다';
      verdict = `<p class="verdict">${tr.escaper}${particle(tr.escaper)} 함정을 풀지 않고 판을 끝냈다.<br>최종 점수로 승부를 가린다.</p>`;
    } else {
      title = '실이 낡았다';
      verdict = `<p class="verdict">오래 얽힌 실이 풀리며 판이 끝났다.<br>최종 점수로 승부를 가린다.</p>`;
    }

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
      <h2>${title}</h2>
      ${verdict}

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
         예측과 점수는 서로에게 비공개입니다.</p>

      <h3>1. 시작 전 예측 (비공개)</h3>
      <p>각자 <b>+1, +2, +3, 상대 -1</b>을 서로 다른 매듭 4개에 배정합니다.
         내가 그 매듭을 만들면 점수가 적용됩니다. 상대의 예측은 끝까지 비공개입니다.</p>

      <h3>2. 점수는 비밀</h3>
      <p>서로 몇 점인지 알 수 없습니다. 대신 각자 <b>실마리</b>를 한 번 써서
         <b>내 점수</b> 또는 <b>상대 점수</b> 하나를 확인할 수 있습니다.</p>

      <h3>3. 함정 매듭</h3>
      <p><b>다시방석</b>과 <b>절굿공이</b>는 함정 매듭입니다. 누군가 이 매듭을 만들면
         상대가 함정을 마주합니다.</p>
      <ul>
        <li><b>매듭법</b>: 함정은 <b>날틀</b>로 되돌려야 풀립니다.</li>
        <li>맞히면 함정이 풀리고 게임이 이어집니다.</li>
        <li>틀리면 실이 풀리며 판이 끝납니다.</li>
        <li>풀지 않고 <b>판을 끝낼 수도</b> 있습니다. 점수는 그때 공개됩니다.</li>
      </ul>
      <p>점수를 모르기 때문에, 지금 끝내는 게 좋은지 풀고 이어 가는 게 좋은지는
         실마리와 예측을 보고 판단해야 합니다.</p>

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

    el.legend.addEventListener('click', e => {
      const btn = e.target.closest('[data-peek]');
      if (!btn) return;
      usePeek(state.turn, btn.getAttribute('data-peek'));
    });

    el.trapContent.addEventListener('click', e => {
      const escapeBtn = e.target.closest('[data-escape]');
      if (escapeBtn) {
        if (escapeBtn.getAttribute('data-escape') === ESCAPE) escapeTrap();
        else endTrap('spring');
        return;
      }

      const peekBtn = e.target.closest('[data-trap-peek]');
      if (peekBtn) {
        usePeek(state.trap.escaper, peekBtn.getAttribute('data-trap-peek'));
        return;
      }

      if (e.target.closest('#trapFold')) endTrap('fold');
    });

    el.restartBtn.addEventListener('click', () => {
      closeModal();
      el.handoffModal.classList.add('hidden');
      el.trapModal.classList.add('hidden');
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
    el.trapModal = document.getElementById('trapModal');
    el.trapContent = document.getElementById('trapContent');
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
