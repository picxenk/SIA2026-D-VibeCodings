(() => {
  'use strict';

  // 계급 정의: 낮을수록 목표 구간이 좁고 커서가 훨씬 빠르다.
  const RANKS = [
    { label: '인턴', lives: 2, zone: 15, sweep: 0.45, bonus: 0.3 },
    { label: '대리', lives: 1, zone: 15, sweep: 0.68, bonus: 0.15 },
    { label: '사장', lives: 1, zone: 15, sweep: 1.0, bonus: 0 },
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

  // 긴박한 사내 분위기용 절차적 BGM (Web Audio API)
  const Sound = (() => {
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    const BPM = 140;
    const STEP = 60 / BPM / 4;
    const BASS = [55, 0, 0, 55, 0, 65.41, 0, 55, 0, 0, 82.41, 0, 73.42, 0, 65.41, 0];
    const LEAD = [220, 0, 0, 261.63, 0, 0, 329.63, 0, 0, 392, 0, 0, 329.63, 0, 261.63, 0];

    let ctx = null;
    let master = null;
    let noise = null;
    let timer = null;
    let nextTime = 0;
    let step = 0;
    let playing = false;
    let muted = false;

    function ensure() {
      if (ctx || !AudioCtor) return;
      ctx = new AudioCtor();
      master = ctx.createGain();
      master.gain.value = 0;

      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -20;
      comp.ratio.value = 6;
      master.connect(comp);
      comp.connect(ctx.destination);

      const len = Math.floor(ctx.sampleRate * 0.2);
      noise = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = noise.getChannelData(0);
      for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
    }

    function envelope(gain, t, peak, dur) {
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(peak, t + 0.006);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    }

    function kick(t) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(130, t);
      osc.frequency.exponentialRampToValueAtTime(45, t + 0.12);
      envelope(gain, t, 0.5, 0.16);
      osc.connect(gain).connect(master);
      osc.start(t);
      osc.stop(t + 0.18);
    }

    function bass(t, freq) {
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.value = freq;
      filter.type = 'lowpass';
      filter.frequency.value = 420;
      filter.Q.value = 6;
      envelope(gain, t, 0.2, 0.18);
      osc.connect(filter).connect(gain).connect(master);
      osc.start(t);
      osc.stop(t + 0.22);
    }

    function tick(t) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.value = 2100;
      envelope(gain, t, 0.045, 0.025);
      osc.connect(gain).connect(master);
      osc.start(t);
      osc.stop(t + 0.03);
    }

    function hat(t) {
      const src = ctx.createBufferSource();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      src.buffer = noise;
      filter.type = 'highpass';
      filter.frequency.value = 7000;
      envelope(gain, t, 0.06, 0.035);
      src.connect(filter).connect(gain).connect(master);
      src.start(t);
      src.stop(t + 0.05);
    }

    function stab(t, freq) {
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.value = freq;
      filter.type = 'lowpass';
      filter.frequency.value = 1800;
      envelope(gain, t, 0.11, 0.14);
      osc.connect(filter).connect(gain).connect(master);
      osc.start(t);
      osc.stop(t + 0.18);
    }

    function schedule() {
      if (!ctx || ctx.state !== 'running') return;
      if (nextTime < ctx.currentTime - 0.2) nextTime = ctx.currentTime + 0.05;
      while (nextTime < ctx.currentTime + 0.12) {
        const s = step % 16;
        if (s % 4 === 0) kick(nextTime);
        if (s % 4 === 2) tick(nextTime);
        if (s % 2 === 1) hat(nextTime);
        if (BASS[s]) bass(nextTime, BASS[s]);
        if (LEAD[s]) stab(nextTime, LEAD[s]);
        nextTime += STEP;
        step += 1;
      }
    }

    function applyGain(value) {
      if (!ctx) return;
      master.gain.cancelScheduledValues(ctx.currentTime);
      master.gain.setTargetAtTime(value, ctx.currentTime, 0.1);
    }

    function start() {
      ensure();
      if (!ctx) return;
      if (ctx.state === 'suspended') ctx.resume();
      if (playing) return;
      playing = true;
      muted = false;
      step = 0;
      nextTime = ctx.currentTime + 0.08;
      applyGain(0.24);
      clearInterval(timer);
      timer = setInterval(schedule, 25);
    }

    function toggle() {
      if (!playing) {
        start();
        return false;
      }
      muted = !muted;
      applyGain(muted ? 0 : 0.24);
      return muted;
    }

    return { start, toggle };
  })();

  const $ = (id) => document.getElementById(id);

  const els = {
    round: $('roundLabel'),
    reset: $('resetBtn'),
    soundBtn: $('soundBtn'),
    clock: $('officeClock'),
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
    ending: $('ending'),
    endingWinnerFace: $('endingWinnerFace'),
    endingQuote: $('endingQuote'),
    endingProverb: $('endingProverb'),
    endingMeaning: $('endingMeaning'),
    endingSub: $('endingSub'),
    endingScore: $('endingScore'),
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
    rankBeforeFinal: null,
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
      const revealed = !!state.chars[i];

      els.badges[i].textContent = revealed ? rank.label : '?';
      els.badges[i].dataset.rank = revealed ? String(p.rank) : '0';

      let hearts = '';
      if (revealed) {
        for (let k = 0; k < rank.lives; k += 1) {
          hearts += `<span class="heart${k < p.lives ? ' on' : ''}">♥</span>`;
        }
      }
      els.hearts[i].innerHTML = hearts;

      els.powers[i].textContent = p.last == null ? '–' : String(p.last);
      els.powers[i].classList.toggle('empty', p.last == null);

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
      if (!state.chars[i]) return;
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
      : `${view.label} · 목표 폭 ${view.zone}% · 커서 ${view.sweep}초`;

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

    // 목표 구간 중심에 가까울수록 기본 강도가 높다.
    const base = distance <= half
      ? Math.round(100 - (distance / half) * 45)
      : 0;

    // 계급이 낮을수록 성공 시 가산점을 받아 형평성을 맞춘다.
    const bonusRate = base > 0 ? RANKS[player.rank].bonus : 0;
    player.last = base > 0 ? Math.round(base * (1 + bonusRate)) : 0;

    if (base > 0) {
      const pool = base >= 90 ? PERFECT_MSG : GOOD_MSG;
      const bonusText = bonusRate > 0
        ? ` · ${RANKS[player.rank].label} 가산 +${Math.round(bonusRate * 100)}%`
        : '';
      showShot(`${pickOne(pool)} (강도 ${player.last}${bonusText})`, 'success');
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

  function showEnding(winner, score, loserRank) {
    els.endingWinnerFace.textContent = winner >= 0 ? state.chars[winner].emoji : '🤷';

    let quote = '“이번엔 회사를 물려줄 후계자를 정하지 못했군.”';
    let proverb = '';
    let meaning = '';
    let sad = true;

    if (winner >= 0) {
      sad = false;
      els.endingSub.textContent = `회장 김승범 → ${playerLabel(winner)} · ${state.chars[winner].name}`;

      if (loserRank === 0) {
        quote = '“지금까지 고생했다. 회사를 물려주겠다.”';
        proverb = '낙숫물이 댓돌을 뚫는다';
        meaning = '꾸준한 노력은 결국 이긴다.';
      } else if (loserRank === TOP) {
        quote = '“청출어람이라더니, 이제 회사를 물려주겠네.”';
        proverb = '청출어람(靑出於藍)';
        meaning = '제자가 스승보다 뛰어나다.';
      } else {
        quote = '“지금까지 고생했다. 회사를 물려주겠다.”';
        proverb = '고생 끝에 낙이 온다';
        meaning = '힘든 시간 뒤에는 좋은 날이 온다.';
      }
    } else {
      els.endingSub.textContent = '회장 김승범 → ???';
    }

    els.endingQuote.textContent = quote;
    els.endingQuote.classList.toggle('sad', sad);
    els.endingProverb.textContent = proverb;
    els.endingMeaning.textContent = meaning;
    els.endingProverb.hidden = !proverb;
    els.endingMeaning.hidden = !meaning;
    els.endingScore.textContent = `최종 승점 ${score}`;
    els.ending.hidden = false;
    els.ending.classList.remove('show');
    void els.ending.offsetWidth;
    els.ending.classList.add('show');
  }

  function endMatch(winner, prefix) {
    state.phase = 'over';
    const score = `${state.roundWins[0]} : ${state.roundWins[1]}`;
    const loser = winner >= 0 ? 1 - winner : -1;
    const loserRank = loser >= 0 && state.rankBeforeFinal ? state.rankBeforeFinal[loser] : -1;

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
    showEnding(winner, score, loserRank);
  }

  function resolve() {
    // 마지막 라운드 시작 시점의 계급을 엔딩 속담 판정에 사용한다.
    if (state.round === MAX_ROUNDS) {
      state.rankBeforeFinal = [state.players[0].rank, state.players[1].rank];
    }

    const a = state.players[0].last == null ? 0 : state.players[0].last;
    const b = state.players[1].last == null ? 0 : state.players[1].last;
    state.totalPower[0] += a;
    state.totalPower[1] += b;

    const scoreLine = `이번 라운드 ${a} : ${b}`;
    const notes = [];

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
          notes.push(`플레이어 ${loser + 1} 인턴 목숨 소진`);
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

    // 시작 계급도 함께 무작위로 뽑는다. 두 선수는 서로 다른 계급으로 시작한다.
    const excludedRank = i === 1 ? state.players[0].rank : null;
    const rankPool = RANKS
      .map((_, idx) => idx)
      .filter((idx) => idx !== excludedRank);
    const rank = rankPool[Math.floor(Math.random() * rankPool.length)];
    state.players[i].rank = rank;
    state.players[i].lives = RANKS[rank].lives;

    if (i === 0) {
      state.selector = 1;
      setStatus(
        `플레이어 1은 ${pick.name} · ${RANKS[rank].label}로 입사! 플레이어 2 — 스페이스바로 캐릭터와 계급을 뽑으세요`
      );
      setHint('SPACE — 캐릭터·계급 뽑기');
    } else {
      state.phase = 'ready';
      const c1 = state.chars[0];
      const c2 = state.chars[1];
      setStatus(
        `${c1.emoji} ${c1.name}(${RANKS[state.players[0].rank].label}) vs ${c2.emoji} ${c2.name}(${RANKS[state.players[1].rank].label}) — 스페이스바로 라운드 1 시작`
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
    state.rankBeforeFinal = null;

    els.ddakji.classList.remove('flip');
    els.ending.hidden = true;
    els.ending.classList.remove('show');
    showShot('', '');
    setStatus('플레이어 1 — 스페이스바로 캐릭터와 시작 계급을 뽑으세요');
    setHint('SPACE — 캐릭터·계급 뽑기');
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
    Sound.start();
    handleSpace();
  });

  els.reset.addEventListener('click', () => {
    Sound.start();
    initGame();
    els.reset.blur();
  });

  els.soundBtn.addEventListener('click', () => {
    const muted = Sound.toggle();
    els.soundBtn.textContent = muted ? '🔇 BGM' : '🔊 BGM';
    els.soundBtn.classList.toggle('muted', muted);
    els.soundBtn.setAttribute('aria-pressed', String(!muted));
    els.soundBtn.blur();
  });

  function updateClock() {
    const now = new Date();
    els.clock.textContent =
      String(now.getHours()).padStart(2, '0') + ':' + String(now.getMinutes()).padStart(2, '0');
  }

  updateClock();
  setInterval(updateClock, 15000);

  initGame();
})();
