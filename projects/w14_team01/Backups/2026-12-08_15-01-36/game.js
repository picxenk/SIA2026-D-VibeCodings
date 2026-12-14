(() => {
  'use strict';

  // 계급 정의: 낮을수록 커서가 빠르고, 성공 시 가산점이 붙는다.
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
    screens: {
      intro: $('screen-intro'),
      draw: $('screen-draw'),
      match: $('screen-match'),
    },
    startBtn: $('startBtn'),
    introHelpBtn: $('introHelpBtn'),
    drawBtn: $('drawBtn'),
    drawStatus: $('drawStatus'),
    drawCards: [$('drawCard-0'), $('drawCard-1')],
    drawAvatars: [$('drawAvatar-0'), $('drawAvatar-1')],
    drawNames: [$('drawName-0'), $('drawName-1')],
    drawTags: [$('drawTag-0'), $('drawTag-1')],
    drawRanks: [$('drawRank-0'), $('drawRank-1')],
    round: $('roundLabel'),
    score: $('scoreLabel'),
    soundBtn: $('soundBtn'),
    helpBtn: $('helpBtn'),
    resetBtn: $('resetBtn'),
    strips: [$('strip-0'), $('strip-1')],
    miniAvatars: [$('miniAvatar-0'), $('miniAvatar-1')],
    playerNames: [$('playerName-0'), $('playerName-1')],
    badges: [$('rankBadge-0'), $('rankBadge-1')],
    hearts: [$('hearts-0'), $('hearts-1')],
    powers: [$('power-0'), $('power-1')],
    ddakji: $('ddakji'),
    shotMsg: $('shotMsg'),
    status: $('status'),
    gauge: $('gauge'),
    zone: $('zone'),
    cursor: $('cursor'),
    gaugeMeta: $('gaugeMeta'),
    actionBtn: $('actionBtn'),
    helpModal: $('helpModal'),
    helpCloseBtn: $('helpCloseBtn'),
    helpOkBtn: $('helpOkBtn'),
    ending: $('ending'),
    endingWinnerFace: $('endingWinnerFace'),
    endingQuote: $('endingQuote'),
    endingProverb: $('endingProverb'),
    endingMeaning: $('endingMeaning'),
    endingSub: $('endingSub'),
    endingScore: $('endingScore'),
    endingBtn: $('endingBtn'),
    clock: $('officeClock'),
  };

  const state = {
    phase: 'intro', // intro | select | ready | aim | between | result | over
    round: 0,
    current: 0,
    selector: 0,
    rankView: 0,
    target: 50,
    pos: 50,
    dir: 1,
    lastTs: 0,
    raf: 0,
    paused: false,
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

  function setAction(text) {
    els.actionBtn.textContent = text;
  }

  function showShot(text, type) {
    const el = els.shotMsg;
    el.classList.remove('show', 'success', 'fail');
    el.textContent = text || '';
    if (text) el.classList.add('show', type);
  }

  function showScreen(name) {
    els.screens.intro.hidden = name !== 'intro';
    els.screens.draw.hidden = name !== 'draw';
    els.screens.match.hidden = name !== 'match';
  }

  function renderDraw() {
    state.chars.forEach((char, i) => {
      const p = state.players[i];
      els.drawAvatars[i].textContent = char ? char.emoji : '?';
      els.drawNames[i].textContent = char ? char.name : '???';
      els.drawTags[i].textContent = char ? char.tag : '아직 뽑지 않음';
      els.drawRanks[i].textContent = char ? `계급 ${RANKS[p.rank].label}` : '계급 ?';
      els.drawCards[i].classList.toggle(
        'picking',
        state.phase === 'select' && state.selector === i
      );
    });

    if (state.phase === 'ready') {
      els.drawStatus.textContent = '준비 완료 — 대결을 시작하세요';
      els.drawBtn.textContent = '대결 시작';
    } else {
      els.drawStatus.textContent =
        `플레이어 ${state.selector + 1} 차례 — 캐릭터와 계급을 뽑으세요`;
      els.drawBtn.textContent = '뽑기';
    }
  }

  function renderMatch() {
    els.round.textContent = `라운드 ${Math.min(state.round, MAX_ROUNDS)} / ${MAX_ROUNDS}`;
    els.score.textContent = `승점 ${state.roundWins[0]} : ${state.roundWins[1]}`;

    state.players.forEach((p, i) => {
      const char = state.chars[i];
      const rank = RANKS[p.rank];

      els.miniAvatars[i].textContent = char ? char.emoji : '?';
      els.playerNames[i].textContent = char ? char.name : '???';
      els.badges[i].textContent = rank.label;
      els.badges[i].dataset.rank = String(p.rank);

      let hearts = '';
      for (let k = 0; k < rank.lives; k += 1) {
        hearts += `<span class="heart${k < p.lives ? ' on' : ''}">♥</span>`;
      }
      els.hearts[i].innerHTML = hearts;

      els.powers[i].textContent = p.last == null ? '–' : String(p.last);
      els.powers[i].classList.toggle('empty', p.last == null);

      els.strips[i].classList.toggle(
        'active',
        state.phase === 'aim' && state.current === i
      );
    });

    const view = RANKS[state.rankView];
    els.zone.style.width = view.zone + '%';
    els.zone.style.left = state.target - view.zone / 2 + '%';
    els.cursor.style.left = state.pos + '%';
    els.gaugeMeta.textContent =
      `${view.label} · 목표 폭 ${view.zone}% · 커서 ${view.sweep}초`;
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
    state.paused = false;
    showShot('', '');

    setStatus(`${playerLabel(i)} — 스페이스바로 멈추기`);
    setAction('멈추기!');
    renderMatch();

    cancelAnimationFrame(state.raf);
    state.raf = requestAnimationFrame(tick);
  }

  function newRound() {
    state.round += 1;
    state.players.forEach((p) => {
      p.last = null;
    });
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

    const base = distance <= half
      ? Math.round(100 - (distance / half) * 45)
      : 0;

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
      setStatus(`플레이어 1 강도 ${player.last} — 다음 선수`);
      setAction('플레이어 2 시작');
      renderMatch();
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
      els.endingSub.textContent =
        `회장 김승범 → ${playerLabel(winner)} · ${state.chars[winner].name}`;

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
    const loserRank = loser >= 0 && state.rankBeforeFinal
      ? state.rankBeforeFinal[loser]
      : -1;

    if (winner < 0) {
      setStatus(`무승부 — 최종 승점 ${score}`);
    } else {
      setStatus(`플레이어 ${winner + 1} 우승! — 최종 승점 ${score}`);
    }
    setAction('새 게임');
    renderMatch();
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
        notes.push(`플레이어 ${loser + 1} 목숨 -1`);
      }

      els.ddakji.classList.toggle('flip');
    }

    if (state.round >= MAX_ROUNDS) {
      endMatch(decideWinner(), `${a} : ${b}`);
      return;
    }

    state.phase = 'result';
    if (a === b) {
      setStatus(`${a} : ${b} — 무승부`);
    } else {
      setStatus(`${a} : ${b} — ${notes.join(' · ')}`);
    }
    setAction('다음 라운드');
    renderMatch();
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
      state.phase = 'select';
    } else {
      state.phase = 'ready';
    }

    renderDraw();

    els.drawCards[i].classList.remove('pop');
    void els.drawCards[i].offsetWidth;
    els.drawCards[i].classList.add('pop');
  }

  function resetMatch() {
    cancelAnimationFrame(state.raf);
    state.round = 0;
    state.current = 0;
    state.selector = 0;
    state.rankView = 0;
    state.target = 50;
    state.pos = 50;
    state.dir = 1;
    state.lastTs = 0;
    state.paused = false;
    state.players = [
      { rank: 0, lives: RANKS[0].lives, last: null },
      { rank: 0, lives: RANKS[0].lives, last: null },
    ];
    state.chars = [null, null];
    state.roundWins = [0, 0];
    state.totalPower = [0, 0];
    state.rankBeforeFinal = null;
    els.ddakji.classList.remove('flip');
    showShot('', '');
  }

  function beginDraw() {
    resetMatch();
    state.phase = 'select';
    els.ending.hidden = true;
    els.ending.classList.remove('show');
    els.helpModal.hidden = true;
    showScreen('draw');
    renderDraw();
  }

  function startMatch() {
    showScreen('match');
    state.round = 0;
    newRound();
  }

  function initGame() {
    resetMatch();
    state.phase = 'intro';
    els.ending.hidden = true;
    els.ending.classList.remove('show');
    els.helpModal.hidden = true;
    showScreen('intro');
  }

  function handleAction() {
    if (!els.helpModal.hidden) return;
    Sound.start();

    switch (state.phase) {
      case 'intro':
        beginDraw();
        break;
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

  function openHelp() {
    if (state.phase === 'aim') {
      cancelAnimationFrame(state.raf);
      state.paused = true;
    }
    els.helpModal.hidden = false;
  }

  function closeHelp() {
    els.helpModal.hidden = true;
    if (state.paused) {
      state.paused = false;
      state.lastTs = 0;
      state.raf = requestAnimationFrame(tick);
    }
  }

  function updateSoundBtn(muted) {
    els.soundBtn.textContent = muted ? '🔇' : '🔊';
    els.soundBtn.classList.toggle('muted', muted);
    els.soundBtn.setAttribute('aria-pressed', String(!muted));
  }

  function updateClock() {
    const now = new Date();
    els.clock.textContent =
      String(now.getHours()).padStart(2, '0') + ':' + String(now.getMinutes()).padStart(2, '0');
  }

  els.startBtn.addEventListener('click', () => handleAction());
  els.drawBtn.addEventListener('click', () => handleAction());
  els.actionBtn.addEventListener('click', () => handleAction());
  els.endingBtn.addEventListener('click', () => initGame());

  els.introHelpBtn.addEventListener('click', openHelp);
  els.helpBtn.addEventListener('click', openHelp);
  els.helpCloseBtn.addEventListener('click', closeHelp);
  els.helpOkBtn.addEventListener('click', closeHelp);

  els.resetBtn.addEventListener('click', () => {
    initGame();
    els.resetBtn.blur();
  });

  els.soundBtn.addEventListener('click', () => {
    const muted = Sound.toggle();
    updateSoundBtn(muted);
    els.soundBtn.blur();
  });

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (!els.helpModal.hidden) closeHelp();
      return;
    }

    if (e.code !== 'Space' && e.key !== ' ') return;
    e.preventDefault();
    if (e.repeat) return;

    if (!els.helpModal.hidden) {
      closeHelp();
      return;
    }

    handleAction();
  });

  updateClock();
  setInterval(updateClock, 15000);

  initGame();
})();
