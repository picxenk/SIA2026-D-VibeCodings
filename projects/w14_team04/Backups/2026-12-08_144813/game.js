(function () {
  'use strict';

  const MAX_TENSION = 10;   // 의심도 상한 (도달 시 함정 강제)
  const TRAP_MIN = 5;       // 이 의심도부터 자발적 함정 가능
  const TRAP_PENALTY = 10;  // 함정에 걸린 쪽의 추가 책임

  /* ---------------- 색과 속성 ---------------- */

  const META = {
    blue:  { han: '靑', name: '공유', hex: '#3f97c9', desc: '나 +1, 상대 +1' },
    white: { han: '白', name: '중립', hex: '#fbf7ea', desc: '나 +1' },
    gold:  { han: '黃', name: '견제', hex: '#dfae35', desc: '상대 -1' },
    red:   { han: '紅', name: '탐욕', hex: '#cf4b45', desc: '나 +3' },
    black: { han: '黑', name: '빚',   hex: '#3b3540', desc: '나 +2, 빚 +1' }
  };

  /* ---------------- 협동실뜨기 매듭들 ---------------- */

  const FRAME =
    'M 340 190 H 660 Q 690 190 690 220 V 350 Q 690 380 660 380 ' +
    'H 340 Q 310 380 310 350 V 220 Q 310 190 340 190 Z';

  const FIGURES = {
    natteul: {
      name: '날틀', color: 'white', count: 2, tension: 0,
      paths: [FRAME,
        'M 350 215 L 650 355', 'M 650 215 L 350 355']
    },
    jaengban: {
      name: '쟁반', color: 'blue', count: 3, tension: 0,
      paths: [FRAME,
        'M 350 215 L 650 355', 'M 650 215 L 350 355',
        'M 500 205 L 350 355', 'M 500 205 L 650 355']
    },
    jeotgarak: {
      name: '젓가락', color: 'white', count: 3, tension: 0,
      paths: [FRAME,
        'M 330 245 L 670 245', 'M 330 285 L 670 285', 'M 330 325 L 670 325']
    },
    beteul: {
      name: '베틀', color: 'gold', count: 4, tension: 1,
      paths: [FRAME,
        'M 350 215 L 650 355', 'M 650 215 L 350 355',
        'M 500 205 L 350 355', 'M 500 205 L 650 355']
    },
    bangseok: {
      name: '방석', color: 'blue', count: 4, tension: 1,
      paths: [FRAME,
        'M 500 215 L 650 285 L 500 355 L 350 285 Z',
        'M 350 215 L 650 355', 'M 650 215 L 350 355']
    },
    dasibangseok: {
      name: '다시방석', color: 'red', count: 5, tension: 2,
      paths: [
        'M 330 215 L 670 355', 'M 670 215 L 330 355',
        'M 360 240 L 640 330', 'M 640 240 L 360 330']
    },
    mulgori: {
      name: '물고기', color: 'gold', count: 4, tension: 1,
      paths: [
        'M 320 285 Q 400 210 600 235 Q 660 260 680 285 Q 660 310 600 335 Q 400 360 320 285 Z',
        'M 410 245 L 590 325', 'M 590 245 L 410 325',
        'M 400 285 L 600 285']
    },
    dongjeon: {
      name: '동전뜨기', color: 'black', count: 5, tension: 2,
      paths: [
        'M 340 285 L 660 285', 'M 500 180 L 500 390',
        'M 370 250 L 630 250', 'M 370 320 L 630 320',
        'M 470 260 L 530 260 L 530 310 L 470 310 Z']
    },
    soeye: {
      name: '소의 눈', color: 'gold', count: 4, tension: 1,
      paths: [
        'M 500 175 L 655 235 L 655 335 L 500 395 L 345 335 L 345 235 Z',
        'M 345 235 L 655 335', 'M 655 235 L 345 335',
        'M 500 175 L 500 395']
    },
    cheolgu: {
      name: '절굿공이', color: 'red', count: 5, tension: 2,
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

  /* ---------------- 상태 ---------------- */

  let state = null;
  const el = {};

  const other = p => (p === 'P1' ? 'P2' : 'P1');
  const particle = p => (p === 'P1' ? '이' : '가');

  function withParticle(word) {
    const c = word.charCodeAt(word.length - 1);
    const hasBatchim = c >= 0xAC00 && c <= 0xD7A3 && (c - 0xAC00) % 28 !== 0;
    return word + (hasBatchim ? '이' : '가');
  }

  function shuffle(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  /* ---------------- 매듭판 그리기 ---------------- */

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
      .map(([x, y]) => `<circle cx="${x}" cy="${y}" r="4.5" fill="currentColor" opacity="0.45"/>`)
      .join('');
  }

  function buildWeb() {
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

  /* ---------------- 게임 로직 ---------------- */

  function newGame() {
    closeTrapModal();

    state = {
      current: START,
      holder: null,
      turn: 'P1',
      phase: 'play',
      tension: 0,
      scores: { P1: 0, P2: 0 },
      debts: { P1: 0, P2: 0 },
      claimed: { P1: 0, P2: 0 },
      counts: { [START]: 1 },
      lastRaiser: null,
      moves: 0,
      over: false,
      result: null,
      trap: null,
      log: []
    };

    pushLog('날틀이 놓여 있다. 1P부터 다음 매듭을 만든다.');
    render();
  }

  function applyEffect(colorKey, t) {
    const o = other(t);
    switch (colorKey) {
      case 'blue':
        state.scores[t] += 1;
        state.scores[o] += 1;
        break;
      case 'white':
        state.scores[t] += 1;
        break;
      case 'gold':
        state.scores[o] -= 1;
        break;
      case 'red':
        state.scores[t] += 3;
        break;
      case 'black':
        state.scores[t] += 2;
        state.debts[t] += 1;
        break;
    }
  }

  function move(target) {
    if (state.over || state.phase !== 'play') return;
    const options = NEXT[state.current] || [];
    if (!options.includes(target)) return;

    const fig = FIGURES[target];
    const t = state.turn;
    const o = other(t);

    applyEffect(fig.color, t);
    state.claimed[t] += fig.count;
    state.tension += fig.tension;
    state.lastRaiser = t;
    state.counts[target] = (state.counts[target] || 0) + 1;
    state.current = target;
    state.holder = t;
    state.turn = o;
    state.moves += 1;

    pushLog(
      `${t} · ${fig.name} 매듭을 만들어 넘김 → ${META[fig.color].desc}` +
      ` · 의심 +${fig.tension} · 가닥 +${fig.count}`
    );

    if (state.tension >= MAX_TENSION) {
      beginTrap(t, '의심이 가득 차');
      return;
    }
    if (state.counts[target] >= 3) {
      beginTrap(t, '같은 매듭이 굳어');
      return;
    }
    if (state.moves >= 24) {
      beginTrap(t, '실이 지쳐');
      return;
    }

    render();
  }

  /* ---------------- 함정 (두뇌 퍼즐) ---------------- */

  function setTrap() {
    if (state.over || state.phase !== 'play') return;
    if (state.tension < TRAP_MIN) return;

    const t = state.turn;
    state.scores[t] += 2;
    pushLog(`${t} · 함정을 놓았다 (+2). 상대가 풀지 못하면 승리한다.`);
    beginTrap(t, '스스로');
  }

  function beginTrap(setter, reason) {
    state.phase = 'trap';
    state.turn = other(setter);

    const puzzle = buildTrapPuzzle(state.current);

    state.trap = {
      setter,
      reason,
      options: puzzle.options,
      correct: puzzle.correct,
      clues: puzzle.clues,
      selected: null,
      resolved: false
    };

    pushLog(`${reason} 함정이 드러났다. ${other(setter)}가 단서를 풀어야 한다.`);
    render();
    renderTrapModal();
  }

  // 단서 두 개를 모두 만족하는 매듭이 하나뿐인 퍼즐을 만든다.
  function buildTrapPuzzle(F) {
    const Ff = FIGURES[F];
    const pool = Object.keys(FIGURES).filter(id => id !== F);

    const defs = [
      {
        test: o => FIGURES[o].color !== Ff.color,
        text: () => `색이 ${META[Ff.color].han} ${withParticle(META[Ff.color].name)} 아니다`
      },
      {
        test: o => FIGURES[o].count > Ff.count,
        text: () => `가닥 수가 ${Ff.count}개보다 많다`
      },
      {
        test: o => FIGURES[o].count < Ff.count,
        text: () => `가닥 수가 ${Ff.count}개보다 적다`
      },
      {
        test: o => (state.counts[o] || 0) === 0,
        text: () => `이번 판에서 아직 나오지 않은 매듭이다`
      },
      {
        test: o => (state.counts[o] || 0) > 0,
        text: () => `이번 판에서 이미 나온 매듭이다`
      },
      {
        test: o => FIGURES[o].tension < Ff.tension,
        text: () => `의심을 ${Ff.tension}보다 적게 올리는 매듭이다`
      },
      {
        test: o => FIGURES[o].tension > Ff.tension,
        text: () => `의심을 ${Ff.tension}보다 많이 올리는 매듭이다`
      }
    ];

    for (let attempt = 0; attempt < 1200; attempt++) {
      const options = shuffle(pool).slice(0, 4);

      for (let i = 0; i < defs.length; i++) {
        for (let j = i + 1; j < defs.length; j++) {
          const c1 = defs[i];
          const c2 = defs[j];
          const satBoth = options.filter(o => c1.test(o) && c2.test(o));
          const sat1 = options.filter(o => c1.test(o));
          const sat2 = options.filter(o => c2.test(o));

          if (satBoth.length === 1 && sat1.length >= 2 && sat2.length >= 2) {
            return {
              options,
              correct: satBoth[0],
              clues: [c1.text(), c2.text()]
            };
          }
        }
      }
    }

    // 안전한 폴백: 색과 가닥 수를 직접 제시
    const correct = pool[Math.floor(Math.random() * pool.length)];
    const m = META[FIGURES[correct].color];
    const others = shuffle(
      pool.filter(o =>
        o !== correct &&
        !(FIGURES[o].color === FIGURES[correct].color &&
          FIGURES[o].count === FIGURES[correct].count)
      )
    ).slice(0, 3);

    return {
      options: shuffle([correct, ...others]),
      correct,
      clues: [
        `색은 ${m.han} ${m.name}이다`,
        `가닥 수는 ${FIGURES[correct].count}개다`
      ]
    };
  }

  function trapAttrs(id) {
    const f = FIGURES[id];
    const m = META[f.color];
    const seen = (state.counts[id] || 0) > 0 ? '이미 나온 매듭' : '새 매듭';
    return `${m.han} ${m.name} · 가닥 ${f.count} · 의심 +${f.tension} · ${seen}`;
  }

  function renderTrapModal() {
    const trap = state.trap;
    const setter = trap.setter;
    const escaper = other(setter);

    el.trapContent.innerHTML = `
      <h2>함정</h2>
      <p><b>${setter}</b>${particle(setter)} 놓은 함정입니다.
         <b>${escaper}</b>는 아래 단서를 <b>모두</b> 만족하는 매듭을 골라
         실을 풀어내야 합니다.</p>

      <div class="trap-current">
        함정 매듭 <b>${FIGURES[state.current].name}</b>
      </div>

      <div class="trap-clues-wrap">
        <div class="trap-clues-title">단서</div>
        <ul class="trap-clues">
          ${trap.clues.map(c => `<li>${c}</li>`).join('')}
        </ul>
      </div>

      <div class="trap-options">
        ${trap.options.map(id => trapOptionCard(id)).join('')}
      </div>

      <div class="modal-actions">
        <button class="primary" id="trapConfirm" type="button" disabled>이 매듭으로 풀기</button>
      </div>
    `;

    el.trapModal.classList.remove('hidden');

    el.trapContent.querySelectorAll('.trap-option').forEach(btn => {
      btn.onclick = () => {
        state.trap.selected = btn.getAttribute('data-trap-target');
        el.trapContent.querySelectorAll('.trap-option').forEach(b => {
          b.classList.toggle('selected', b === btn);
        });
        const confirm = document.getElementById('trapConfirm');
        confirm.disabled = false;
      };
    });

    document.getElementById('trapConfirm').onclick = () => {
      if (!state.trap.selected) return;
      resolveTrap(state.trap.selected === state.trap.correct);
    };
  }

  function trapOptionCard(id) {
    return `<button class="trap-option" data-trap-target="${id}" type="button">
      <div class="opt-preview">${previewSVG(id)}</div>
      <div class="trap-opt-name">${FIGURES[id].name}</div>
      <div class="trap-opt-attrs">${trapAttrs(id)}</div>
    </button>`;
  }

  function resolveTrap(success) {
    const trap = state.trap;
    if (!trap || trap.resolved) return;
    trap.resolved = true;

    const setter = trap.setter;
    const escaper = other(setter);
    const culprit = success ? setter : escaper;

    closeTrapModal();
    finishTrap(culprit, success);
    render();
    showResult();
  }

  function finishTrap(culprit, escaped) {
    state.over = true;
    state.phase = 'over';

    const s = state.scores;
    const d = state.debts;
    const claimed = { P1: state.claimed.P1, P2: state.claimed.P2 };
    const totalDebt = d.P1 + d.P2;
    const finals = { P1: s.P1, P2: s.P2 };

    finals[culprit] = s[culprit] - totalDebt * 3 - TRAP_PENALTY;

    let winner;
    if (finals.P1 !== finals.P2) winner = finals.P1 > finals.P2 ? 'P1' : 'P2';
    else if (d.P1 !== d.P2) winner = d.P1 < d.P2 ? 'P1' : 'P2';
    else if (claimed.P1 !== claimed.P2) winner = claimed.P1 < claimed.P2 ? 'P1' : 'P2';
    else winner = 'tie';

    state.result = {
      escaped,
      culprit,
      setter: state.trap.setter,
      finals,
      winner,
      claimed,
      totalDebt,
      base: { ...s }
    };
  }

  /* ---------------- 렌더링 ---------------- */

  function pushLog(msg) {
    state.log.push(msg);
    if (state.log.length > 40) state.log.shift();
  }

  function updatePanel(panel, p) {
    panel.querySelector('[data-score]').textContent = state.scores[p];
    panel.querySelector('[data-debt]').textContent = state.debts[p];
    panel.querySelector('[data-owned]').textContent = state.claimed[p];
    panel.classList.toggle('active', !state.over && state.turn === p);
  }

  function renderFigure() {
    const fig = FIGURES[state.current];
    const color = META[fig.color].hex;

    el.figureGroup.innerHTML =
      fig.paths.map(d => `<path class="f-casing" d="${d}"/>`).join('') +
      fig.paths.map(d => `<path class="f-core" d="${d}" stroke="${color}"/>`).join('');

    el.figureGroup.classList.remove('pop');
    void el.figureGroup.getBoundingClientRect();
    el.figureGroup.classList.add('pop');
  }

  function previewSVG(id) {
    const fig = FIGURES[id];
    const color = META[fig.color].hex;
    return `<svg viewBox="300 160 400 250" preserveAspectRatio="xMidYMid meet">
      ${fig.paths.map(d => `<path class="p-casing" d="${d}"/>`).join('')}
      ${fig.paths.map(d => `<path class="p-core" d="${d}" stroke="${color}"/>`).join('')}
    </svg>`;
  }

  function render() {
    const shown = Math.min(state.tension, MAX_TENSION);
    el.tensionValue.textContent = shown;
    el.tensionFill.style.width = (shown / MAX_TENSION) * 100 + '%';
    el.tensionFill.classList.toggle('danger', state.tension >= 7);

    updatePanel(el.panelP1, 'P1');
    updatePanel(el.panelP2, 'P2');

    el.turnBadge.textContent = state.over
      ? '정산'
      : `${state.turn === 'P1' ? '1P' : '2P'} 차례`;
    el.turnBadge.classList.toggle('p2', !state.over && state.turn === 'P2');

    el.handsGroup.style.color =
      state.holder === 'P1' ? '#9b4d8e' :
      state.holder === 'P2' ? '#2f7d6f' : '#7d6c52';

    renderFigure();

    const fig = FIGURES[state.current];
    el.stageCaption.innerHTML =
      `현재 매듭 <b>${fig.name}</b> · ` +
      (state.holder ? `${state.holder}의 손` : '아직 놓여 있음');

    renderOptions();

    el.log.innerHTML = state.log.slice(-10).map(m => `<p>${m}</p>`).join('');
    el.log.scrollTop = el.log.scrollHeight;
  }

  function renderOptions() {
    if (state.over) {
      el.choiceHead.innerHTML = '';
      el.options.innerHTML = '';
      return;
    }
    if (state.phase === 'trap') {
      el.choiceHead.innerHTML = '함정을 푸는 중…';
      el.options.innerHTML = '';
      return;
    }

    const t = state.turn;
    const o = other(t);

    el.choiceHead.innerHTML = state.holder
      ? `<b>${t}</b> 차례 — <b>${state.holder}</b>의 손에서 실을 받아 다음 매듭을 만드세요.`
      : `<b>${t}</b> 차례 — 놓인 <b>${FIGURES[state.current].name}</b>을 받아 첫 매듭을 만드세요.`;

    const ids = NEXT[state.current] || [];

    let html = ids.map(id => {
      const f = FIGURES[id];
      const m = META[f.color];
      const after = Math.min(MAX_TENSION, state.tension + f.tension);
      const risk =
        state.tension + f.tension >= MAX_TENSION - 2 &&
        state.claimed[t] + f.count > state.claimed[o];

      return `<button class="option" data-target="${id}" type="button">
        <div class="opt-preview">${previewSVG(id)}</div>
        <div class="opt-info">
          <div class="opt-name"><span class="dot" style="background:${m.hex}"></span>${f.name}</div>
          <div class="opt-effect">${m.han} ${m.name} · ${m.desc}</div>
          <div class="opt-stats">의심 +${f.tension} (→ ${after}) · 가닥 +${f.count}</div>
          ${risk ? '<div class="opt-risk">⚠ 함정 위험</div>' : ''}
        </div>
      </button>`;
    }).join('');

    if (state.tension >= TRAP_MIN) {
      html += `<button class="option trap-set" data-trap="1" type="button">
        <div class="opt-preview trap-preview">⚠</div>
        <div class="opt-info">
          <div class="opt-name">함정 놓기</div>
          <div class="opt-effect">상대가 단서를 못 풀면 내 승리</div>
          <div class="opt-stats">풀리면 내가 독박 · 의심 ${TRAP_MIN} 이상</div>
        </div>
      </button>`;
    }

    el.options.innerHTML = html;
  }

  /* ---------------- 결과 / 규칙 모달 ---------------- */

  function openModal(html) {
    el.modalContent.innerHTML = html;
    el.modal.classList.remove('hidden');
  }
  function closeModal() {
    el.modal.classList.add('hidden');
  }
  function closeTrapModal() {
    el.trapModal.classList.add('hidden');
  }

  function showResult() {
    const r = state.result;
    const title = r.escaped ? '함정을 풀어냈다' : '함정에 걸렸다';

    const verdict = r.escaped
      ? `<p class="verdict">상대가 단서를 모두 맞혀 함정을 풀어냈다. 함정을 놓은 <b>${r.culprit}</b>${particle(r.culprit)} 제 함정에 걸렸다.<br>가장 많이 쥐었기에, 가장 많이 묶였다.</p>`
      : `<p class="verdict"><b>${r.culprit}</b>${particle(r.culprit)} 단서를 맞히지 못했다.<br>손대는 순간, 실이 풀려버렸다.</p>`;

    const rows = ['P1', 'P2'].map(p => {
      const base = r.base[p];
      const detail = p === r.culprit
        ? `누적 ${base} · 가닥 ${r.claimed[p]} · 빚 ${r.totalDebt}×3 = ${-r.totalDebt * 3} · 함정 ${-TRAP_PENALTY}`
        : `누적 ${base} · 가닥 ${r.claimed[p]} · 빚 면제`;
      const winClass = r.winner === p ? 'win' : '';
      return `<tr class="${winClass}">
        <td>${p}<br><span style="font-size:11px;color:#6f6555">${detail}</span></td>
        <td class="num" style="font-size:18px">${r.finals[p]}</td>
      </tr>`;
    }).join('');

    const winnerText = r.winner === 'tie' ? '무승부' : `${r.winner} 승리`;

    openModal(`
      <h2>${title}</h2>
      ${verdict}
      <table class="score-table">
        <thead><tr><th>플레이어</th><th class="num">최종 점수</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
      <div class="winner-line">${winnerText}</div>
      <div class="modal-actions">
        <button class="primary" id="againBtn" type="button">다시 하기</button>
        <button class="secondary" id="closeResult" type="button">닫기</button>
      </div>
    `);

    document.getElementById('againBtn').onclick = () => {
      closeModal();
      newGame();
    };
    document.getElementById('closeResult').onclick = closeModal;
  }

  function showRules() {
    openModal(`
      <h2>규칙</h2>
      <p><b>협동실뜨기</b>는 원래 두 사람이 실을 주고받으며 매듭을 이어 가는 놀이입니다. 실이 얽히고 풀리는 모습이 사람 사이의 관계와도 닮았다고 하지요. 이 게임은 그 협동 위에 <b>개인 점수</b>와 <b>함정</b>을 얹었습니다.</p>

      <h3>진행</h3>
      <ul>
        <li>현재 매듭은 한 사람의 손에 있습니다. <b>다른 사람</b>이 그 실을 받아 다음 매듭을 만듭니다.</li>
        <li>화면 아래에서 이어 갈 매듭을 하나 고르면 점수·의심·가닥이 적용되고 실이 상대에게 넘어갑니다.</li>
        <li>실뜨기 매듭: 날틀, 쟁반, 젓가락, 베틀, 방석, 다시방석, 물고기, 동전뜨기, 소의 눈, 절굿공이.</li>
      </ul>

      <h3>가닥의 색</h3>
      <table class="color-table">
        <tr><td><span class="swatch" style="background:#3f97c9"></span>靑 공유</td><td>나 +1, 상대 +1</td></tr>
        <tr><td><span class="swatch" style="background:#fbf7ea"></span>白 중립</td><td>나 +1</td></tr>
        <tr><td><span class="swatch" style="background:#dfae35"></span>黃 견제</td><td>상대 -1</td></tr>
        <tr><td><span class="swatch" style="background:#cf4b45"></span>紅 탐욕</td><td>나 +3</td></tr>
        <tr><td><span class="swatch" style="background:#3b3540"></span>黑 빚</td><td>나 +2, 빚 +1</td></tr>
      </table>

      <h3>의심도와 함정</h3>
      <p>매듭을 만들 때마다 <b>의심도</b>가 오릅니다. 의심도가 5 이상이면 <b>함정 놓기</b>를 선택할 수 있고, 10에 닿거나 같은 매듭이 세 번 나오면 함정이 강제로 드러납니다.</p>
      <p>함정에 걸린 상대는 <b>단서 두 개를 모두 만족하는 매듭</b>을 찾아 풀어야 합니다. 시간 제한은 없고, 오직 추론으로 풉니다.</p>
      <ul>
        <li><b>풀어내면</b> → 함정을 놓은 쪽이 제 함정에 걸린다 (자승자박).</li>
        <li><b>못 풀면</b> → 함정에 걸린 쪽이 그대로 당한다.</li>
      </ul>

      <h3>독박</h3>
      <p>함정에 걸린 쪽이 <b>독박자</b>가 되어, 양쪽의 빚 전부(빚 1개당 -3)와 함정 책임(-10)을 혼자 부담합니다. 그 뒤 최종 점수가 높은 쪽이 이깁니다.</p>
      <p>함정은 상대를 끝낼 수도 있지만, 풀리면 그대로 내 목에 걸립니다.</p>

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
      if (btn.hasAttribute('data-trap')) { setTrap(); return; }
      move(btn.getAttribute('data-target'));
    });

    el.restartBtn.addEventListener('click', () => {
      closeModal();
      newGame();
    });
    el.rulesBtn.addEventListener('click', showRules);
    el.modal.addEventListener('click', e => {
      if (e.target === el.modal) closeModal();
    });
  }

  function buildLegend() {
    el.legend.innerHTML = Object.values(META)
      .map(m =>
        `<span class="chip"><i style="background:${m.hex}"></i>` +
        `<b>${m.han} ${m.name}</b> ${m.desc}</span>`
      )
      .join('');
  }

  function cacheEls() {
    el.svg = document.getElementById('web');
    el.tensionValue = document.getElementById('tensionValue');
    el.tensionFill = document.getElementById('tensionFill');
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
    el.modal = document.getElementById('modal');
    el.modalContent = document.getElementById('modalContent');
    el.trapModal = document.getElementById('trapModal');
    el.trapContent = document.getElementById('trapContent');
  }

  function init() {
    cacheEls();
    buildWeb();
    buildLegend();
    bindEvents();
    newGame();
  }

  document.addEventListener('DOMContentLoaded', init);
})();
