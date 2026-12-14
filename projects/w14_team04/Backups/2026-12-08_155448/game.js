(function () {
  'use strict';

  const TARGET = 20;
  const TRAP_BONUS = 5;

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
  const ESCAPE = 'natteul';

  const DEFAULTS = {
    P1: { plus1: 'jaengban', plus2: 'beteul', plus3: 'soeye', minus: 'dasibangseok' },
    P2: { plus1: 'bangseok', plus2: 'mulgori', plus3: 'jeotgarak', minus: 'cheolgu' }
  };

  // 함정 퀴즈: 속담 앞부분 → 알맞은 뒷부분
  const QUIZ = [
    { prompt: '가는 말이 고와야', answer: '오는 말이 곱다' },
    { prompt: '실이 엉키면 풀 수 있어도', answer: '마음이 엉키면 풀기 어렵다' },
    { prompt: '백지장도 맞들면', answer: '낫다' },
    { prompt: '티끌 모아', answer: '태산' },
    { prompt: '고생 끝에', answer: '낙이 온다' },
    { prompt: '발 없는 말이', answer: '천 리 간다' },
    { prompt: '세 살 버릇', answer: '여든까지 간다' },
    { prompt: '하늘이 무너져도', answer: '솟아날 구멍이 있다' },
    { prompt: '빈 수레가', answer: '요란하다' },
    { prompt: '낫 놓고', answer: '기역자도 모른다' },
    { prompt: '원숭이도', answer: '나무에서 떨어진다' },
    { prompt: '호랑이도', answer: '제 말 하면 온다' },
    { prompt: '낮말은 새가 듣고', answer: '밤말은 쥐가 듣는다' },
    { prompt: '소 잃고', answer: '외양간 고친다' },
    { prompt: '돌다리도', answer: '두들겨 보고 건너라' },
    { prompt: '급할수록', answer: '돌아가라' },
    { prompt: '열 번 찍어', answer: '안 넘어가는 나무 없다' },
    { prompt: '웃는 얼굴에', answer: '침 뱉을 수 없다' },
    { prompt: '먼 친척보다', answer: '가까운 이웃' },
    { prompt: '고래 싸움에', answer: '새우 등 터진다' },
    { prompt: '남의 떡이', answer: '커 보인다' }
  ];

  /* ---------------- 상태 ---------------- */

  let state = null;
  const el = {};
  let audioStarted = false;
  let revealTimer = null;
  let toastTimer = null;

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
    if (revealTimer) { clearTimeout(revealTimer); revealTimer = null; }
    if (toastTimer) { clearTimeout(toastTimer); toastTimer = null; }
    if (el.toast) el.toast.classList.add('hidden');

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
      items: { P1: 0, P2: 0 },
      reveal: null,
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
        <p>상대가 고를 매듭 4개에 점수를 겁니다. 상대가 그 매듭을 만들면 <b>내 점수</b>가 오릅니다.
           <b>상대 -1</b>은 상대 점수를 깎습니다. <b>상대에게는 비공개.</b></p>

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

    if (!audioStarted && window.Sound) {
      Sound.startMusic();
      audioStarted = true;
      el.soundBtn.textContent = '소리 끄기';
    }

    el.setupModal.classList.add('hidden');
    maybeGrantItem('P1');
    showTurnHandoff();
  }

  /* ---------------- 실마리 아이템 ---------------- */

  function maybeGrantItem(player) {
    if (!state || state.over || state.phase === 'setup') return;
    if (state.items[player] >= 2) return;
    if (Math.random() < 0.35) {
      state.items[player] += 1;
      pushLog(`${player} · 실마리 아이템을 주웠다.`);
    }
  }

  function useItem(player) {
    if (state.phase !== 'play' || state.over || state.handoff) return;
    if (state.items[player] <= 0) return;

    state.items[player] -= 1;
    state.reveal = { player, until: Date.now() + 5000 };
    pushLog(`${player} · 실마리로 점수를 확인했다.`);

    if (revealTimer) clearTimeout(revealTimer);
    revealTimer = setTimeout(() => {
      if (state.reveal && state.reveal.player === player) {
        state.reveal = null;
        renderPrivate();
      }
    }, 5000);

    renderPrivate();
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
      <p class="handoff-warn">내 예측은 상대에게 비공개입니다.</p>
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

  /* ---------------- 예측과 점수 ---------------- */

  function effectFor(player, shapeId) {
    const a = state.assignments && state.assignments[player];
    if (!a) return { cls: 'none', text: '—' };

    if (a.plus1 === shapeId) return { cls: 'plus', text: '+1' };
    if (a.plus2 === shapeId) return { cls: 'plus', text: '+2' };
    if (a.plus3 === shapeId) return { cls: 'plus', text: '+3' };
    if (a.minus === shapeId) return { cls: 'minus', text: '상대 -1' };
    return { cls: 'none', text: '—' };
  }

  // 상대가 shapeId를 만들었을 때, 예측한 쪽(player=상대)의 점수를 적용
  function settlePrediction(former, shapeId) {
    const predictor = other(former);
    const eff = effectFor(predictor, shapeId);

    if (eff.cls === 'plus') {
      state.scores[predictor] += Number(eff.text.slice(1));
    } else if (eff.cls === 'minus') {
      state.scores[former] -= 1;
    }
    return eff;
  }

  function checkWin() {
    const p1 = state.scores.P1;
    const p2 = state.scores.P2;
    let winner = null;

    if (p1 >= TARGET && p2 >= TARGET) winner = p1 >= p2 ? 'P1' : 'P2';
    else if (p1 >= TARGET) winner = 'P1';
    else if (p2 >= TARGET) winner = 'P2';

    if (!winner) return false;

    state.over = true;
    state.phase = 'over';
    state.handoff = false;
    state.result = { kind: 'win', finals: { P1: p1, P2: p2 }, winner, moves: state.moves, trap: state.trap };
    el.trapModal.classList.add('hidden');
    el.handoffModal.classList.add('hidden');
    if (window.Sound) Sound.win();
    render();
    showResult();
    return true;
  }

  /* ---------------- 진행 ---------------- */

  function move(target) {
    if (state.phase !== 'play' || state.over || state.handoff) return;
    if (!(NEXT[state.current] || []).includes(target)) return;

    const t = state.turn;
    const o = other(t);

    const eff = settlePrediction(t, target);

    if (window.Sound) {
      if (eff.cls === 'none') Sound.pluck();
      else Sound.hit();
    }

    state.current = target;
    state.holder = t;
    state.turn = o;
    state.moves += 1;

    pushLog(`${t} · ${FIGURES[target].name} 매듭을 넘김`);

    if (checkWin()) return;

    if (TRAPS.has(target)) {
      pushLog(`${t} · ${FIGURES[target].name} 함정 매듭을 만들었다.`);
      openTrapModal(t, target);
      return;
    }

    maybeGrantItem(o);
    showTurnHandoff();
  }

  /* ---------------- 함정 ---------------- */

  function openTrapModal(maker, shapeId) {
    state.phase = 'trap';
    state.trap = { maker, shape: shapeId, escaper: other(maker) };
    if (window.Sound) Sound.trap();
    render();

    const escaper = state.trap.escaper;
    const quiz = QUIZ[Math.floor(Math.random() * QUIZ.length)];
    const wrong = shuffle(
      QUIZ.filter(q => q.answer !== quiz.answer).map(q => q.answer)
    ).slice(0, 3);
    const choices = shuffle([quiz.answer, ...wrong]);

    state.trap.correctIndex = choices.indexOf(quiz.answer);
    state.trap.choices = choices;

    el.trapContent.innerHTML = `
      <h2>함정 퀴즈</h2>
      <p><b>${maker}</b>${particle(maker)} <b>${FIGURES[shapeId].name}</b> 함정 매듭을 만들었다.</p>

      <div class="technique">
        <div class="quiz-label">속담의 뒷부분을 고르세요</div>
        <div class="quiz-prompt">“${quiz.prompt} …”</div>
      </div>

      <p><b>${escaper}</b>, 정답을 고르세요.</p>
      <div class="trap-choices quiz-text">
        ${choices.map((ans, i) => `<button class="trap-choice quiz-text-choice" data-answer="${i}" type="button">
          <span class="quiz-letter">${'ABCD'[i]}</span>
          <span class="quiz-answer">${ans}</span>
        </button>`).join('')}
      </div>

      <p class="quiz-foot">정답이면 <b>+${TRAP_BONUS}</b>, 틀리면 함정을 만든 쪽이 <b>+${TRAP_BONUS}</b>.</p>`;

    el.trapModal.classList.remove('hidden');
  }

  function resolveTrap(index) {
    const trap = state.trap;
    const escaper = trap.escaper;
    const maker = trap.maker;
    const success = Number(index) === trap.correctIndex;

    el.trapModal.classList.add('hidden');

    if (success) {
      state.scores[escaper] += TRAP_BONUS;
      pushLog(`${escaper} · 함정을 풀어 +${TRAP_BONUS}`);
      showToast('함정 성공 · +5');
    } else {
      state.scores[maker] += TRAP_BONUS;
      pushLog(`${escaper} · 함정 실패 · ${maker} +${TRAP_BONUS}`);
      showToast('함정 실패 · 만든 쪽 +5');
    }

    if (window.Sound) {
      if (success) Sound.trapWin();
      else Sound.trapLose();
    }

    if (checkWin()) return;

    state.phase = 'play';
    state.current = ESCAPE;
    state.holder = escaper;
    state.turn = maker;
    state.moves += 1;

    maybeGrantItem(maker);
    showTurnHandoff();
  }

  /* ---------------- 렌더링 ---------------- */

  function pushLog(msg) {
    state.log.push(msg);
    if (state.log.length > 30) state.log.shift();
  }

  function showToast(text, ms) {
    if (!el.toast) return;
    el.toast.textContent = text;
    el.toast.classList.remove('hidden');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.toast.classList.add('hidden'), ms || 2200);
  }

  function render() {
    // 점수는 게임이 끝날 때까지 모두 비공개
    el.panelP1.querySelector('[data-score]').textContent = '?';
    el.panelP2.querySelector('[data-score]').textContent = '?';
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
      `<b>${state.turn === 'P1' ? '1P' : '2P'}</b> 차례 — 다음 매듭을 고르세요.`;

    const ids = NEXT[state.current] || [];
    el.options.innerHTML = ids.map(id => {
      const isTrap = TRAPS.has(id);
      return `<button class="option ${isTrap ? 'trap-option' : ''}" data-target="${id}" type="button">
        <div class="opt-preview">${previewSVG(id)}</div>
        <div class="opt-info">
          <div class="opt-name">${FIGURES[id].name}${isTrap ? '<span class="trap-badge">함정</span>' : ''}</div>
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

  function itemHTML(player) {
    if (state.reveal && state.reveal.player === player) {
      const o = other(player);
      return `<span class="peek-note">내 점수 ${state.scores[player]} · 상대 점수 ${state.scores[o]}</span>
        <span class="peek-spent">잠시 후 사라집니다</span>`;
    }
    if (state.items[player] > 0) {
      return `<button class="peek-btn" data-item="1" type="button">실마리 사용 (${state.items[player]})</button>
        <span class="peek-hint">내 점수·상대 점수 잠시 확인</span>`;
    }
    return `<span class="peek-spent">실마리 없음</span>`;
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
      <div class="peek-box">${itemHTML(t)}</div>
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
    const winnerText = r.winner === 'tie' ? '무승부' : `${r.winner} 승리`;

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

    openModal(`
      <h2>${TARGET}점 달성</h2>
      <p class="verdict"><b>${r.winner}</b>${particle(r.winner)} ${TARGET}점에 먼저 도달했다.<br>상대의 선택을 읽은 쪽이 이겼다.</p>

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
    openModal(`
      <h2>규칙</h2>
      <ul>
        <li>상대가 고를 매듭 4개에 <b>+1 / +2 / +3 / 상대 -1</b>을 겁니다. (비공개)</li>
        <li>상대가 그 매듭을 만들면 <b>내 점수</b>가 오릅니다. <b>상대 -1</b>은 상대 점수가 깎입니다.</li>
        <li><b>점수는 끝까지 비공개.</b> 게임이 끝날 때 공개됩니다.</li>
        <li>가끔 <b>실마리 아이템</b>을 얻습니다. 쓰면 내 점수와 상대 점수를 <b>잠시</b> 볼 수 있습니다.</li>
        <li><b>먼저 ${TARGET}점</b>이면 승리합니다.</li>
        <li><b>함정 매듭</b>(다시방석·절굿공이)이 나오면 <b>속담 퀴즈</b>가 열립니다.
            정답이면 <b>+${TRAP_BONUS}</b>, 틀리면 만든 쪽 <b>+${TRAP_BONUS}</b>.</li>
      </ul>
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

    el.trapContent.addEventListener('click', e => {
      const btn = e.target.closest('[data-answer]');
      if (!btn) return;
      resolveTrap(btn.getAttribute('data-answer'));
    });

    el.legend.addEventListener('click', e => {
      const btn = e.target.closest('[data-item]');
      if (!btn) return;
      useItem(state.turn);
    });

    el.soundBtn.addEventListener('click', () => {
      if (!window.Sound) return;
      if (!audioStarted) {
        Sound.startMusic();
        audioStarted = true;
        el.soundBtn.textContent = '소리 끄기';
        return;
      }
      const on = Sound.toggle();
      el.soundBtn.textContent = on ? '소리 끄기' : '소리 켜기';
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
    el.soundBtn = document.getElementById('soundBtn');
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
    el.toast = document.getElementById('toast');
  }

  function init() {
    cacheEls();
    bindEvents();
    newGame();
  }

  document.addEventListener('DOMContentLoaded', init);
})();
