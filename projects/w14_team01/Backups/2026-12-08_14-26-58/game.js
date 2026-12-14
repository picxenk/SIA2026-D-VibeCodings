(() => {
  'use strict';

  // 계급 정의: 낮을수록 목표 구간이 좁고 커서가 훨씬 빠르다.
  const RANKS = [
    { label: '인턴', lives: 2, zone: 10, sweep: 1.0, speed: '매우 빠름' },
    { label: '대리', lives: 1, zone: 18, sweep: 1.55, speed: '보통' },
    { label: '사장', lives: 1, zone: 28, sweep: 2.4, speed: '느림' },
  ];
  const TOP = RANKS.length - 1;
  const MAX_ROUNDS = 3;

  const CHARACTERS = [
    { id: 'kim', emoji: '🧑‍💼', name: '김성실', tag: '성실 그 자체' },
    { id: 'park', emoji: '👩‍💻', name: '박야근', tag: '야근의 화신' },
    { id: 'choi', emoji: '🧔‍♂️', name: '최회식', tag: '회식 전사' },
    { id: 'lee', emoji: '👩‍🎨', name: '이부업', tag: '사이드잡 마스터' },
    { id: 'han', emoji: '🦸‍♂️', name: '한영업', tag: '전설의 영업왕' },
    { id: 'jung', emoji: '🧙‍♀️', name: '정보고', tag: '보고서 마법사' },
  ];

  const PERFECT_MSG = [
    '완벽한 강도! 딱지가 두 동강 났다!',
    '손맛이 미쳤다! 딱지가 산산조각!',
    '이게 바로 프로의 힘!',
  ];
  const GOOD_MSG = [
    '좋은 강도! 딱지가 시원하게 뒤집혔다!',
    '제법인데? 딱지가 말을 들었다!',
    '한 방 먹였다! 딱지가 뒤집혔다!',
  ];
  const WEAK_MSG = [
    '힘이 약했다… 딱지가 꿈쩍도 안 한다.',
    '살짝 모자랐다. 딱지가 비웃는다.',
    '아깝다! 힘이 1% 부족했다.',
  ];
  const STRONG_MSG = [
    '너무 셌다! 딱지가 손을 벗어났다.',
    '과했다! 딱지가 저 멀리 날아갔다.',
    '힘 조절 실패! 딱지가 도망갔다.',
  ];

  const $ = (id) => document.getElementById(id);

  const els = {
    round: $('roundLabel'),
    reset: $('resetBtn'),
    status: $('status'),
    hint: $('hint'),
    gauge: $('gauge'),
    zone: $('zone'),
    cursor: $('cursor'),
    gaugeMeta: $('gaugeMeta'),
    shotMsg: $('shotMsg'),
    ddakji: $('ddakji'),
    cards: [$('card-0'), $('card-1')],
    badges: [$('rankBadge-0'), $('rankBadge-1')],
    hearts: [$('hearts-0'), $('hearts-1')],
    powers: [$('power-0'), $('power-1')],
    tiers: [$('tier-0'), $('tier-1'), $('tier-2')],
    avatars: [$('avatar-0'), $('avatar-1')],
    avatarFaces: [$('avatarFace-0'), $('avatarFace-1')],
    charNames: [$('charName-0'), $('charName-1')],
    charTags: [$('charTag-0'), $('charTag-1')],
    wins: [$('wins-0'), $('wins-1')],
  };

  const state = {
    phase: 'select', // select | ready | aim | between | result | over
    round: 0,
    current: 0,
    selector: 0,
    rankView: 0,
    target: 50,
    pos: 50,
    dir: 1,
    lastTs: 0,
    raf: 0,
    players: [
      { rank: 0, lives: RANKS[0].lives, last: null },
      { rank: 0, lives: RANKS[0].lives, last: null },
    ],
    chars: [null, null],
    roundWins: [0, 0],
    totalPower: [0, 0],
  };

  const pickOne = (arr) => arr[Math.floor(Math.random() * arr.length)];
  const playerLabel = (i) => '플레이어 ' + (i + 1);

  function setStatus(text) {
    els.status.textContent = text;
  }

  function setHint(text) {
    els.hint.textContent = text;
  }

  function showShot(text, type) {
    const el = els.shotMsg;
    el.classList.remove('show', 'success', 'fail', 'pop');
    void el.offsetWidth;
    el.textContent = text || '';
    if (text) el.classList.add('show', type, 'pop');
  }

  function render() {
    state.players.forEach((p, i) => {
      const rank = RANKS[p.rank];

      els.badges[i].textContent = rank.label;
      els.badges[i].dataset.rank = String(p.rank);

      let hearts = '';
      for (let k = 0; k < rank.lives; k += 1) {
        hearts += `<span class="heart${k < p.lives ? ' on' : ''}">♥</span>`;
      }
      els.hearts[i].innerHTML = hearts;

      els.powers[i].textContent = p.last == null ? '–' : String(p.last);

      const char = state.chars[i];
      els.avatarFaces[i].textContent = char ? char.emoji : '?';
      els.avatars[i].classList.toggle('filled', !!char);
      els.charNames[i].textContent = char ? char.name : '캐릭터 미정';
      els.charTags[i].textContent = char ? char.tag : '스페이스바로 뽑기';

      let wins = '<span class="wins-label">승점</span>';
      for (let k = 0; k < MAX_ROUNDS; k += 1) {
        wins += `<span class="pip${k < state.roundWins[i] ? ' on' : ''}"></span>`;
      }
      els.wins[i].innerHTML = wins;

      els.cards[i].classList.toggle('active', state.phase === 'aim' && state.current === i);
      els.cards[i].classList.toggle('picking', state.phase === 'select' && state.selector === i);
    });

    // 계급 사다리의 플레이어 위치 표시
    els.tiers.forEach((el) => {
      el.innerHTML = '';
    });
    state.players.forEach((p, i) => {
      const chip = document.createElement('span');
      chip.className = 'token token-' + (i + 1);
      chip.textContent = 'P' + (i + 1);
      els.tiers[p.rank].appendChild(chip);
    });

    // 게이지 (현재 도전 중인 계급 기준)
    const view = RANKS[state.rankView];
    els.zone.style.width = view.zone + '%';
    els.zone.style.left = state.target - view.zone / 2 + '%';
    els.cursor.style.left = state.pos + '%';

    const dim = state.phase === 'select' || state.phase === 'ready' || state.phase === 'over';
    els.gauge.classList.toggle('dim', dim);
    els.zone.style.opacity = dim ? '0.25' : '1';

    els.gaugeMeta.textContent = dim
      ? '—'
      : `${view.label} · 목표 폭 ${view.zone}% · 커서 ${view.speed}`;

    const selecting = state.phase === 'select' || state.phase === 'ready';
    els.round.textContent = selecting
      ? '캐릭터 뽑기'
      : `라운드 ${state.round} / ${MAX_ROUNDS}`;
  }

  function tick(ts) {
    if (state.phase !== 'aim') return;

    if (state.lastTs === 0) state.lastTs = ts;
    const dt = Math.min((ts - state.lastTs) / 1000, 0.05);
    state.lastTs = ts;

    const sweep = RANKS[state.players[state.current].rank].sweep;
    state.pos += state.dir * (100 / sweep) * dt;

    if (state.pos >= 100) {
      state.pos = 100;
      state.dir = -1;
    } else if (state.pos <= 0) {
      state.pos = 0;
      state.dir = 1;
    }

    els.cursor.style.left = state.pos + '%';
    state.raf = requestAnimationFrame(tick);
  }

  function beginTurn(i) {
    state.current = i;
    state.rankView = state.players[i].rank;
    state.pos = 0;
    state.dir = 1;
    state.lastTs = 0;
    state.phase = 'aim';
    showShot('', '');

    const char = state.chars[i];
    setStatus(
      `${playerLabel(i)}${char ? ' · ' + char.name : ''} — 목표 구간에 커서를 맞추고 스페이스바`
    );
    setHint('SPACE — 지금!');
    render();

    cancelAnimationFrame(state.raf);
    state.raf = requestAnimationFrame(tick);
  }

  function newRound() {
    state.round += 1;
    state.players.forEach((p) => {
      p.last = null;
    });
    // 두 플레이어가 같은 목표 지점에 도전한다.
    state.target = 22 + Math.random() * 56;
    state.pos = 0;
    state.dir = 1;
    state.rankView = state.players[0].rank;
    beginTurn(0);
  }

  function lock() {
    if (state.phase !== 'aim') return;

    cancelAnimationFrame(state.raf);
    state.phase = 'locked';

    const i = state.current;
    const player = state.players[i];
    const half = RANKS[player.rank].zone / 2;
    const distance = Math.abs(state.pos - state.target);

    // 목표 구간 중심에 가까울수록 강도가 높다.
    player.last = distance <= half
      ? Math.round(100 - (distance / half) * 45)
      : 0;

    if (player.last > 0) {
      const pool = player.last >= 90 ? PERFECT_MSG : GOOD_MSG;
      showShot(`${pickOne(pool)} (강도 ${player.last})`, 'success');
    } else {
      const pool = state.pos < state.target ? WEAK_MSG : STRONG_MSG;
      showShot(`${pickOne(pool)} (강도 0)`, 'fail');
    }

    if (i === 0) {
      state.phase = 'between';
      state.current = 1;
      setStatus(`플레이어 1 강도 ${player.last}. 스페이스바로 플레이어 2 차례`);
      setHint('SPACE — 계속');
      render();
    } else {
      resolve();
    }
  }

  function decideWinner() {
    if (state.roundWins[0] !== state.roundWins[1]) {
      return state.roundWins[0] > state.roundWins[1] ? 0 : 1;
    }
    if (state.players[0].rank !== state.players[1].rank) {
      return state.players[0].rank > state.players[1].rank ? 0 : 1;
    }
    if (state.totalPower[0] !== state.totalPower[1]) {
      return state.totalPower[0] > state.totalPower[1] ? 0 : 1;
    }
    return -1;
  }

  function endMatch(winner, prefix) {
    state.phase = 'over';
    const score = `${state.roundWins[0]} : ${state.roundWins[1]}`;

    if (winner < 0) {
      setStatus(`${prefix} 최종 승점 ${score} — 무승부! 스페이스바로 새 게임`);
    } else {
      const char = state.chars[winner];
      setStatus(
        `${prefix} 최종 승점 ${score} — ${char.emoji} ${char.name} (${playerLabel(winner)}) 우승! 스페이스바로 새 게임`
      );
    }
    setHint('SPACE — 새 게임');
    render();
  }

  function resolve() {
    const a = state.players[0].last == null ? 0 : state.players[0].last;
    const b = state.players[1].last == null ? 0 : state.players[1].last;
    state.totalPower[0] += a;
    state.totalPower[1] += b;

    const scoreLine = `이번 라운드 ${a} : ${b}`;
    const notes = [];
    let fired = -1;

    if (a !== b) {
      const winner = a > b ? 0 : 1;
      const loser = 1 - winner;
      state.roundWins[winner] += 1;

      const wp = state.players[winner];
      if (wp.rank < TOP) {
        wp.rank += 1;
        wp.lives = RANKS[wp.rank].lives;
        notes.push(`플레이어 ${winner + 1} 승진 → ${RANKS[wp.rank].label}`);
      } else {
        notes.push(`플레이어 ${winner + 1} 사장 유지`);
      }

      const lp = state.players[loser];
      lp.lives -= 1;
      if (lp.lives <= 0) {
        if (lp.rank === 0) {
          lp.lives = 0;
          fired = loser;
        } else {
          lp.rank -= 1;
          lp.lives = RANKS[lp.rank].lives;
          notes.push(`플레이어 ${loser + 1} 강등 → ${RANKS[lp.rank].label}`);
        }
      } else {
        notes.push(`플레이어 ${loser + 1} 목숨 -1 (${lp.lives} 남음)`);
      }

      els.ddakji.classList.toggle('flip');
    }

    if (fired >= 0) {
      endMatch(1 - fired, `${scoreLine} — 플레이어 ${fired + 1} 해고!`);
      return;
    }

    if (state.round >= MAX_ROUNDS) {
      endMatch(decideWinner(), `${scoreLine} — 3라운드 종료.`);
      return;
    }

    state.phase = 'result';
    if (a === b) {
      setStatus(`${scoreLine} — 무승부. 계급 변동 없음. 스페이스바로 다음 라운드`);
    } else {
      setStatus(`${scoreLine} — ${notes.join(' · ')}. 스페이스바로 다음 라운드`);
    }
    setHint('SPACE — 다음 라운드');
    render();
  }

  function drawCharacter() {
    const i = state.selector;
    const used = new Set(state.chars.filter(Boolean).map((c) => c.id));
    const pool = CHARACTERS.filter((c) => !used.has(c.id));
    const pick = pool[Math.floor(Math.random() * pool.length)];
    state.chars[i] = pick;

    if (i === 0) {
      state.selector = 1;
      setStatus(
        `플레이어 1은 ${pick.name}! 플레이어 2 — 스페이스바로 캐릭터를 뽑으세요`
      );
      setHint('SPACE — 캐릭터 뽑기');
    } else {
      state.phase = 'ready';
      setStatus(
        `${state.chars[0].emoji} ${state.chars[0].name} vs ${state.chars[1].emoji} ${state.chars[1].name} — 스페이스바로 라운드 1 시작`
      );
      setHint('SPACE — 시작');
    }

    render();

    els.avatarFaces[i].parentElement.classList.remove('pop');
    void els.avatarFaces[i].parentElement.offsetWidth;
    els.avatarFaces[i].parentElement.classList.add('pop');
  }

  function startMatch() {
    state.round = 0;
    newRound();
  }

  function initGame() {
    cancelAnimationFrame(state.raf);
    state.phase = 'select';
    state.round = 0;
    state.current = 0;
    state.selector = 0;
    state.rankView = 0;
    state.target = 50;
    state.pos = 50;
    state.dir = 1;
    state.lastTs = 0;
    state.players = [
      { rank: 0, lives: RANKS[0].lives, last: null },
      { rank: 0, lives: RANKS[0].lives, last: null },
    ];
    state.chars = [null, null];
    state.roundWins = [0, 0];
    state.totalPower = [0, 0];

    els.ddakji.classList.remove('flip');
    showShot('', '');
    setStatus('플레이어 1 — 스페이스바로 캐릭터를 뽑으세요');
    setHint('SPACE — 캐릭터 뽑기');
    render();
  }

  function handleSpace() {
    switch (state.phase) {
      case 'select':
        drawCharacter();
        break;
      case 'ready':
        startMatch();
        break;
      case 'aim':
        lock();
        break;
      case 'between':
        beginTurn(1);
        break;
      case 'result':
        newRound();
        break;
      case 'over':
        initGame();
        break;
      default:
        break;
    }
  }

  window.addEventListener('keydown', (e) => {
    if (e.code !== 'Space' && e.key !== ' ') return;
    e.preventDefault();
    if (e.repeat) return;
    handleSpace();
  });

  els.reset.addEventListener('click', () => {
    initGame();
    els.reset.blur();
  });

  initGame();
})();
