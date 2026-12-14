(() => {
  'use strict';

  /* ============================================================
     기본 설정
     ============================================================ */
  const W = 960;
  const H = 640;
  const HUD_TOP = 512;

  const WORLD = { w: 1600, h: 1100 };
  const PLAYER_RADIUS = 16;
  const PLAYER_SPEED = 220;

  const SEAT_RADIUS = 92;
  const PICKUP_RADIUS = 64;
  const MAX_DED = 3;
  const WARN_DUR = 1.0;

  const FONT =
    'system-ui, -apple-system, "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';

  /* ============================================================
     좌석 / 교실 데이터
     ============================================================ */
  const SEAT_DEFS = {
    p1: {
      x: 430,
      y: 860,
      color: '#4da3ff',
      label: 'P1',
      desk: { x: 350, y: 760, w: 160, h: 60 },
    },
    p2: {
      x: 1170,
      y: 860,
      color: '#ff6b6b',
      label: 'P2',
      desk: { x: 1090, y: 760, w: 160, h: 60 },
    },
  };

  const DESK_W = 150;
  const DESK_H = 60;
  const STUDENT_DESKS = [];
  for (let row = 0; row < 2; row += 1) {
    const y = 370 + row * 170;
    for (let col = 0; col < 5; col += 1) {
      STUDENT_DESKS.push({ x: 145 + col * 280, y, w: DESK_W, h: DESK_H });
    }
  }

  const TEACHER_DESK = { x: 680, y: 240, w: 240, h: 60 };

  const SHELVES = [
    { x: 40, y: 430, w: 60, h: 260 },
    { x: 1500, y: 430, w: 60, h: 260 },
    { x: 40, y: 900, w: 60, h: 140 },
    { x: 1500, y: 900, w: 60, h: 140 },
  ];

  const BAGS = [
    { x: 330, y: 500, w: 64, h: 56 },
    { x: 960, y: 500, w: 64, h: 56 },
    { x: 200, y: 720, w: 64, h: 56 },
    { x: 1380, y: 720, w: 64, h: 56 },
    { x: 620, y: 980, w: 64, h: 56 },
    { x: 980, y: 980, w: 64, h: 56 },
  ];

  const PENCIL_CASES = [
    { x: 470, y: 470, w: 50, h: 22 },
    { x: 1170, y: 470, w: 50, h: 22 },
    { x: 160, y: 620, w: 50, h: 22 },
    { x: 1390, y: 620, w: 50, h: 22 },
    { x: 520, y: 1010, w: 50, h: 22 },
    { x: 1080, y: 1010, w: 50, h: 22 },
  ];

  const SHOES = [
    { x: 170, y: 1000, w: 60, h: 34 },
    { x: 430, y: 1040, w: 60, h: 34 },
    { x: 1130, y: 1040, w: 60, h: 34 },
    { x: 1480, y: 1000, w: 60, h: 34 },
  ];

  const BOOKS = [
    { x: 640, y: 320, w: 60, h: 42 },
    { x: 900, y: 320, w: 60, h: 42 },
    { x: 110, y: 760, w: 60, h: 42 },
    { x: 1460, y: 760, w: 60, h: 42 },
    { x: 680, y: 660, w: 60, h: 42 },
    { x: 920, y: 660, w: 60, h: 42 },
  ];

  const OBSTACLES = [
    ...STUDENT_DESKS,
    SEAT_DEFS.p1.desk,
    SEAT_DEFS.p2.desk,
    TEACHER_DESK,
    ...SHELVES,
    ...BAGS,
    ...PENCIL_CASES,
    ...SHOES,
    ...BOOKS,
  ];

  const ITEM_SPOTS = [
    { x: 180, y: 330 },
    { x: 1420, y: 330 },
    { x: 600, y: 470 },
    { x: 1000, y: 470 },
    { x: 250, y: 660 },
    { x: 1460, y: 660 },
    { x: 800, y: 690 },
    { x: 800, y: 1010 },
  ];

  const INTRO_SLIDES = [
    {
      type: 'title',
      img: 'assets/intro-glasses.svg',
    },
    {
      type: 'scene',
      img: 'assets/intro-exam.svg',
      text: '난 이번 기말고사 만큼은\n좋은 점수를 받아야만 한다….',
    },
    {
      type: 'scene',
      img: 'assets/intro-glasses.svg',
      text: '이것만은 참으려고 했지만\n사용해야겠군….\n\n(AI 안경을 쓰며)',
    },
  ];

  /* ============================================================
     DOM / 캔버스
     ============================================================ */
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  const DPR = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = W * DPR;
  canvas.height = H * DPR;
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);

  const ui = {
    menu: document.getElementById('menu'),
    result: document.getElementById('result'),
    ending: document.getElementById('ending'),
    intro: document.getElementById('intro'),
    introImg: document.getElementById('introImg'),
    introText: document.getElementById('introText'),
    introTitle: document.getElementById('introTitle'),
    introDots: document.getElementById('introDots'),
    introHint: document.getElementById('introHint'),
    skipIntro: document.getElementById('skipIntro'),
    start: document.getElementById('startBtn'),
    again: document.getElementById('againBtn'),
    endingRestart: document.getElementById('endingRestart'),
    endingImg: document.getElementById('endingImg'),
    endingBadge: document.getElementById('endingBadge'),
    endingEyebrow: document.getElementById('endingEyebrow'),
    endingTitle: document.getElementById('endingTitle'),
    endingText: document.getElementById('endingText'),
    endingFoot: document.getElementById('endingFoot'),
    resultEyebrow: document.getElementById('resultEyebrow'),
    resultTitle: document.getElementById('resultTitle'),
    resultBody: document.getElementById('resultBody'),
    resultFoot: document.getElementById('resultFoot'),
    mute: document.getElementById('muteBtn'),
  };

  /* ============================================================
     상태
     ============================================================ */
  const state = {
    mode: 'menu', // menu | intro | playing | ending | win
    elapsed: 0,
    roundId: 0,
    soundOn: true,

    players: [],
    items: [],
    teacher: { phase: 'safe', timer: 4.2, face: 0 },

    effects: [],
    shake: 0,
    flash: 0,
    toast: null,
    speech: null,
    watchBanner: 0,
    warningBanner: 0,

    intro: {
      index: 0,
      typing: false,
      shown: 0,
      fullText: '',
      timer: null,
    },

    caught: null,
    result: null,
  };

  const cam = { cx: WORLD.w / 2, cy: WORLD.h / 2, zoom: 0.8, initialized: false };
  const keys = new Set();

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const rand = (a, b) => a + Math.random() * (b - a);
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

  function shuffle(arr) {
    const out = arr.slice();
    for (let i = out.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  }

  /* ============================================================
     오디오
     ============================================================ */
  let audioCtx = null;

  function ensureAudio() {
    if (!audioCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      try {
        audioCtx = new AC();
      } catch (err) {
        audioCtx = null;
        return;
      }
    }
    if (audioCtx.state === 'suspended') audioCtx.resume();
  }

  function tone(freq, dur, type = 'sine', vol = 0.05, delay = 0) {
    if (!state.soundOn) return;
    ensureAudio();
    if (!audioCtx) return;
    try {
      const t = audioCtx.currentTime + delay;
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(vol, t + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(gain).connect(audioCtx.destination);
      osc.start(t);
      osc.stop(t + dur + 0.03);
    } catch (err) {
      /* optional audio */
    }
  }

  const playWarningCue = () => {
    tone(680, 0.06, 'square', 0.045);
    tone(900, 0.06, 'square', 0.045, 0.085);
  };
  const playWatchCue = () => tone(170, 0.16, 'sawtooth', 0.06);
  const playPickupCue = () => {
    tone(660, 0.09, 'sine', 0.06);
    tone(990, 0.14, 'sine', 0.06, 0.09);
  };
  const playFakeCue = () => {
    tone(240, 0.12, 'sawtooth', 0.07);
    tone(150, 0.2, 'sawtooth', 0.06, 0.11);
  };
  const playSolveCue = () => {
    [523, 659, 784, 1046].forEach((f, i) =>
      tone(f, 0.15, 'sine', 0.06, i * 0.08)
    );
  };
  const playPenaltyCue = () => {
    tone(150, 0.12, 'square', 0.09);
    tone(92, 0.22, 'sawtooth', 0.08, 0.1);
  };
  const playWinCue = () => {
    [523, 659, 784, 1046, 1318].forEach((f, i) =>
      tone(f, 0.18, 'sine', 0.06, i * 0.1)
    );
  };
  const playLoseCue = () => {
    [392, 330, 262, 196].forEach((f, i) =>
      tone(f, 0.22, 'triangle', 0.06, i * 0.13)
    );
  };

  function updateMuteButton() {
    ui.mute.textContent = state.soundOn ? '🔊' : '🔇';
    ui.mute.setAttribute('aria-label', state.soundOn ? '소리 끄기' : '소리 켜기');
  }

  /* ============================================================
     8비트 칩튠 BGM (WebAudio 신디사이저)
     ============================================================ */
  const bgm = {
    playing: false,
    timer: null,
    step: 0,
    nextTime: 0,
    master: null,
    noise: null,

    ensureNodes() {
      if (!audioCtx) return;
      if (!this.master) {
        this.master = audioCtx.createGain();
        this.master.gain.value = 0.16;
        this.master.connect(audioCtx.destination);
      }
      if (!this.noise) {
        const length = Math.floor(audioCtx.sampleRate * 0.08);
        const buffer = audioCtx.createBuffer(1, length, audioCtx.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < length; i += 1) {
          data[i] = Math.random() * 2 - 1;
        }
        this.noise = buffer;
      }
    },

    start() {
      if (this.playing) return;
      ensureAudio();
      if (!audioCtx) return;
      this.ensureNodes();
      if (!this.master) return;

      this.playing = true;
      this.step = 0;
      this.nextTime = audioCtx.currentTime + 0.08;
      this.master.gain.cancelScheduledValues(audioCtx.currentTime);
      this.master.gain.setValueAtTime(
        state.soundOn ? 0.16 : 0.0001,
        audioCtx.currentTime
      );

      if (this.timer) clearInterval(this.timer);
      this.timer = setInterval(() => this.tick(), 25);
    },

    stop() {
      this.playing = false;
      if (this.timer) {
        clearInterval(this.timer);
        this.timer = null;
      }
      if (this.master && audioCtx) {
        this.master.gain.cancelScheduledValues(audioCtx.currentTime);
        this.master.gain.setTargetAtTime(0.0001, audioCtx.currentTime, 0.04);
      }
    },

    tick() {
      if (!this.playing || !audioCtx || !this.master) return;
      this.master.gain.setTargetAtTime(
        state.soundOn ? 0.16 : 0.0001,
        audioCtx.currentTime,
        0.03
      );

      while (this.nextTime < audioCtx.currentTime + 0.22) {
        this.playStep(this.step, this.nextTime);
        this.step = (this.step + 1) % 32;
        this.nextTime += 60 / 140 / 2; // 140 BPM, 8분음표
      }
    },

    note(freq, time, dur, type, vol) {
      if (!audioCtx || !this.master || !freq) return;
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, time);
      gain.gain.setValueAtTime(0.0001, time);
      gain.gain.exponentialRampToValueAtTime(vol, time + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, time + dur);
      osc.connect(gain).connect(this.master);
      osc.start(time);
      osc.stop(time + dur + 0.03);
    },

    hat(time) {
      if (!audioCtx || !this.master || !this.noise) return;
      const src = audioCtx.createBufferSource();
      const filter = audioCtx.createBiquadFilter();
      const gain = audioCtx.createGain();
      src.buffer = this.noise;
      filter.type = 'highpass';
      filter.frequency.value = 6200;
      gain.gain.setValueAtTime(0.05, time);
      gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.04);
      src.connect(filter).connect(gain).connect(this.master);
      src.start(time);
      src.stop(time + 0.05);
    },

    kick(time) {
      if (!audioCtx || !this.master) return;
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(120, time);
      osc.frequency.exponentialRampToValueAtTime(45, time + 0.1);
      gain.gain.setValueAtTime(0.3, time);
      gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.12);
      osc.connect(gain).connect(this.master);
      osc.start(time);
      osc.stop(time + 0.14);
    },

    playStep(step, time) {
      const melody = [
        523.25, 659.25, 783.99, 659.25,
        880.0, 783.99, 659.25, 587.33,
        523.25, 659.25, 783.99, 1046.5,
        987.77, 783.99, 659.25, 587.33,
        880.0, 783.99, 659.25, 523.25,
        587.33, 659.25, 783.99, 880.0,
        783.99, 659.25, 587.33, 523.25,
        587.33, 659.25, 587.33, 493.88,
      ];
      const bass = [130.81, 98.0, 110.0, 87.31, 130.81, 98.0, 87.31, 98.0];

      this.note(melody[step], time, 0.16, 'square', 0.16);
      if (step % 4 === 0) {
        this.note(bass[Math.floor(step / 4)], time, 0.38, 'triangle', 0.28);
      }
      if (step % 2 === 0) this.hat(time);
      if (step % 4 === 0) this.kick(time);
    },
  };

  /* ============================================================
     라운드 구성
     ============================================================ */
  function makePlayer(id) {
    const seat = SEAT_DEFS[id];
    return {
      id,
      label: id === 'p1' ? 'P1' : 'P2',
      color: seat.color,
      keyLabel: id === 'p1' ? 'E' : 'Enter',
      x: seat.x,
      y: seat.y,
      seat: { x: seat.x, y: seat.y },
      ded: 0,
      carried: null,
      solved: false,
      stun: 0,
      moving: false,
      penalizedThisWatch: false,
    };
  }

  function prepareRound() {
    state.players = [makePlayer('p1'), makePlayer('p2')];

    const flags = shuffle([
      true,
      true,
      true,
      true,
      false,
      false,
      false,
      false,
    ]);
    state.items = ITEM_SPOTS.map((spot, i) => ({
      id: `g${i}`,
      x: spot.x,
      y: spot.y,
      real: flags[i],
      state: 'idle',
      carrier: null,
    }));

    state.teacher = { phase: 'safe', timer: 4.2, face: 0 };
    state.effects.length = 0;
    state.shake = 0;
    state.flash = 0;
    state.toast = null;
    state.speech = null;
    state.watchBanner = 0;
    state.warningBanner = 0;
    state.caught = null;
    state.result = null;
    cam.initialized = false;
  }

  /* ============================================================
     인트로
     ============================================================ */
  function startIntro() {
    ensureAudio();
    bgm.stop();
    prepareRound();
    state.mode = 'intro';
    keys.clear();

    ui.menu.classList.add('hidden');
    ui.result.classList.add('hidden');
    ui.ending.classList.add('hidden');
    ui.intro.classList.remove('hidden');

    state.intro.index = 0;
    showIntroSlide(0);
  }

  function showIntroSlide(index) {
    const slide = INTRO_SLIDES[index];
    const isTitle = slide.type === 'title';

    state.intro.index = index;
    state.intro.shown = 0;
    state.intro.fullText = slide.text || '';
    state.intro.typing = !isTitle;

    ui.introImg.src = slide.img;
    ui.introTitle.classList.toggle('hidden', !isTitle);
    ui.introText.classList.toggle('hidden', isTitle);
    ui.introText.classList.remove('typing');
    ui.introText.textContent = '';

    ui.introHint.textContent =
      index === INTRO_SLIDES.length - 1
        ? '클릭 또는 Enter로 시작'
        : '클릭 또는 Enter로 계속';

    ui.introDots.innerHTML = '';
    INTRO_SLIDES.forEach((_, i) => {
      const dot = document.createElement('span');
      if (i === index) dot.classList.add('active');
      ui.introDots.appendChild(dot);
    });

    if (state.intro.timer) {
      clearInterval(state.intro.timer);
      state.intro.timer = null;
    }

    if (isTitle) return;

    ui.introText.classList.add('typing');
    state.intro.timer = window.setInterval(() => {
      state.intro.shown += 1;
      ui.introText.textContent = state.intro.fullText.slice(
        0,
        state.intro.shown
      );
      if (state.intro.shown >= state.intro.fullText.length) {
        finishIntroTyping();
      }
    }, 30);
  }

  function finishIntroTyping() {
    if (state.intro.timer) {
      clearInterval(state.intro.timer);
      state.intro.timer = null;
    }
    state.intro.typing = false;
    ui.introText.textContent = state.intro.fullText;
    ui.introText.classList.remove('typing');
  }

  function advanceIntro() {
    if (state.mode !== 'intro') return;
    if (state.intro.typing) {
      finishIntroTyping();
      return;
    }
    if (state.intro.index < INTRO_SLIDES.length - 1) {
      showIntroSlide(state.intro.index + 1);
      return;
    }
    beginGame();
  }

  function beginGame() {
    if (state.intro.timer) {
      clearInterval(state.intro.timer);
      state.intro.timer = null;
    }
    ui.intro.classList.add('hidden');
    state.mode = 'playing';
    state.roundId += 1;
    keys.clear();
    cam.initialized = false;
    bgm.start();
  }

  function restartGame() {
    ensureAudio();
    prepareRound();
    state.mode = 'playing';
    state.roundId += 1;
    keys.clear();
    ui.menu.classList.add('hidden');
    ui.result.classList.add('hidden');
    ui.ending.classList.add('hidden');
    ui.intro.classList.add('hidden');
    if (state.intro.timer) {
      clearInterval(state.intro.timer);
      state.intro.timer = null;
    }
    cam.initialized = false;
    bgm.start();
  }

  /* ============================================================
     승리 / 적발 엔딩
     ============================================================ */
  function triggerWin() {
    if (state.mode !== 'playing') return;
    state.mode = 'win';
    state.result = { type: 'win' };
    state.shake = 5;
    bgm.stop();
    playWinCue();
    const round = state.roundId;
    window.setTimeout(() => {
      if (state.mode === 'win' && state.roundId === round) {
        showEnding('win');
      }
    }, 950);
  }

  function triggerCaught(player) {
    if (state.mode !== 'playing') return;
    state.mode = 'ending';
    state.caught = player;
    state.result = { type: 'caught' };
    state.shake = 15;
    state.flash = 0.55;
    bgm.stop();
    playLoseCue();
    const round = state.roundId;
    window.setTimeout(() => {
      if (state.mode === 'ending' && state.roundId === round) {
        showEnding('caught');
      }
    }, 950);
  }

  function showEnding(type) {
    const isWin = type === 'win';
    const [p1, p2] = state.players;

    ui.ending.classList.toggle('win-ending', isWin);
    ui.endingBadge.classList.toggle('live', isWin);

    if (isWin) {
      ui.endingImg.src = 'assets/youtube-live.svg';
      ui.endingImg.alt = '비어 있는 유튜브 라이브 문제풀이 방송 세트';
      ui.endingBadge.textContent = 'LIVE';
      ui.endingEyebrow.textContent = '유튜브 라이브 문제풀이 · 불참';
      ui.endingTitle.textContent = '라이브에 나오지 못했다';
      ui.endingText.textContent =
        '시험 만점 의혹을 받은 두 사람은 유튜브 라이브 문제풀이에 초대를 받았으나 참석하지 못했습니다. ' +
        '라이브는 시작되지 않았고, 채팅창에는 의혹만 쏟아졌습니다. ' +
        '결국 AI 안경의 존재는 세상에 알려지고 말았습니다…';
      ui.endingFoot.textContent =
        `P1 감점 ${p1.ded}회 · P2 감점 ${p2.ded}회 · 결국 만점은 의혹으로 남았다`;
    } else {
      const caught = state.caught || p1;
      ui.endingImg.src = 'assets/press-conference.svg';
      ui.endingImg.alt = '기자회견장에서 눈물을 흘리는 학생';
      ui.endingBadge.textContent = '속보';
      ui.endingEyebrow.textContent = '기말고사 부정행위 스캔들';
      ui.endingTitle.textContent = '부정행위 적발!';
      ui.endingText.textContent =
        `${caught.label}이(가) 자리 이탈 3회로 적발되었습니다. ` +
        `P1 감점 ${p1.ded}회 · P2 감점 ${p2.ded}회`;
      ui.endingFoot.textContent =
        '수많은 기자들 앞에서 눈물의 기자회견이 열렸다…';
    }

    ui.ending.classList.remove('hidden');
  }

  /* ============================================================
     입력
     ============================================================ */
  window.addEventListener('keydown', (e) => {
    if (
      e.code === 'ArrowUp' ||
      e.code === 'ArrowDown' ||
      e.code === 'ArrowLeft' ||
      e.code === 'ArrowRight' ||
      e.code === 'Space' ||
      e.code === 'Enter' ||
      e.code === 'NumpadEnter'
    ) {
      e.preventDefault();
    }

    if (e.code === 'KeyM' && !e.repeat) {
      state.soundOn = !state.soundOn;
      updateMuteButton();
      if (state.soundOn) tone(660, 0.08, 'sine', 0.05);
      return;
    }

    if (state.mode === 'ending' || state.mode === 'win') {
      const endingVisible = !ui.ending.classList.contains('hidden');
      const resultVisible = !ui.result.classList.contains('hidden');
      const overlayVisible = endingVisible || resultVisible;
      if (
        !e.repeat &&
        (e.code === 'KeyR' ||
          ((e.code === 'Enter' || e.code === 'Space') && overlayVisible))
      ) {
        restartGame();
      }
      return;
    }

    if (state.mode === 'menu') {
      if (!e.repeat && (e.code === 'Enter' || e.code === 'Space')) {
        startIntro();
      }
      return;
    }

    if (state.mode === 'intro') {
      if (!e.repeat && (e.code === 'Enter' || e.code === 'Space')) {
        advanceIntro();
      } else if (!e.repeat && e.code === 'Escape') {
        beginGame();
      }
      return;
    }

    if (state.mode !== 'playing') return;

    if (
      e.code === 'KeyW' ||
      e.code === 'KeyA' ||
      e.code === 'KeyS' ||
      e.code === 'KeyD' ||
      e.code === 'ArrowUp' ||
      e.code === 'ArrowDown' ||
      e.code === 'ArrowLeft' ||
      e.code === 'ArrowRight'
    ) {
      keys.add(e.code);
      return;
    }

    if (e.code === 'KeyE' && !e.repeat) {
      interactFor(state.players[0]);
      return;
    }

    if ((e.code === 'Enter' || e.code === 'NumpadEnter') && !e.repeat) {
      interactFor(state.players[1]);
    }
  });

  window.addEventListener('keyup', (e) => {
    keys.delete(e.code);
  });

  window.addEventListener('blur', () => keys.clear());
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      keys.clear();
      bgm.stop();
    } else if (state.mode === 'playing') {
      bgm.start();
    }
  });

  ui.intro.addEventListener('click', (e) => {
    if (e.target.closest('.cutscene-skip')) return;
    advanceIntro();
  });
  ui.skipIntro.addEventListener('click', (e) => {
    e.stopPropagation();
    beginGame();
  });

  /* ============================================================
     충돌 / 이동
     ============================================================ */
  function circleHitsRect(cx, cy, r, rect) {
    const nx = clamp(cx, rect.x, rect.x + rect.w);
    const ny = clamp(cy, rect.y, rect.y + rect.h);
    const dx = cx - nx;
    const dy = cy - ny;
    return dx * dx + dy * dy < r * r;
  }

  function collides(x, y) {
    for (const rect of OBSTACLES) {
      if (circleHitsRect(x, y, PLAYER_RADIUS, rect)) return true;
    }
    return false;
  }

  function axesFor(id) {
    let ax = 0;
    let ay = 0;
    if (id === 'p1') {
      if (keys.has('KeyA')) ax -= 1;
      if (keys.has('KeyD')) ax += 1;
      if (keys.has('KeyW')) ay -= 1;
      if (keys.has('KeyS')) ay += 1;
    } else {
      if (keys.has('ArrowLeft')) ax -= 1;
      if (keys.has('ArrowRight')) ax += 1;
      if (keys.has('ArrowUp')) ay -= 1;
      if (keys.has('ArrowDown')) ay += 1;
    }
    if (ax !== 0 && ay !== 0) {
      ax *= Math.SQRT1_2;
      ay *= Math.SQRT1_2;
    }
    return { ax, ay };
  }

  function isSeated(player) {
    return dist(player, player.seat) <= SEAT_RADIUS;
  }

  function nearestItem(player) {
    let best = null;
    let bestDist = PICKUP_RADIUS;
    for (const item of state.items) {
      if (item.state !== 'idle') continue;
      const d = Math.hypot(player.x - item.x, player.y - item.y);
      if (d < bestDist) {
        bestDist = d;
        best = item;
      }
    }
    return best;
  }

  function interactFor(player) {
    if (state.mode !== 'playing') return;
    if (player.solved || player.stun > 0) return;
    if (player.carried) return;

    const item = nearestItem(player);
    if (!item) {
      if (isSeated(player)) {
        addEffect(player.x, player.y - 50, 'AI 안경을 찾아오세요', '#9fb0c7', 1.3);
      }
      return;
    }

    if (item.real) {
      item.state = 'carried';
      item.carrier = player.id;
      player.carried = item;
      state.toast = {
        text: `${player.label} 진짜 AI 안경 획득!`,
        color: '#ffd166',
        life: 2.1,
        maxLife: 2.1,
      };
      addEffect(player.x, player.y - 52, '진짜 AI 안경!', '#ffd166', 1.5);
      playPickupCue();
    } else {
      item.state = 'gone';
      player.stun = 1.0;
      state.toast = {
        text: `${player.label} 짝퉁 AI 안경이었다!`,
        color: '#ff7b7b',
        life: 2.1,
        maxLife: 2.1,
      };
      addEffect(player.x, player.y - 52, '짝퉁! 꽝!', '#ff5a5a', 1.6);
      state.shake = 7;
      playFakeCue();
    }
  }

  function solvePlayer(player) {
    const item = player.carried;
    if (!item) return;
    item.state = 'used';
    item.carrier = null;
    player.carried = null;
    player.solved = true;

    state.toast = {
      text: `${player.label} 시험 문제를 풀었다!`,
      color: '#6ee7a8',
      life: 2.6,
      maxLife: 2.6,
    };
    addEffect(player.x, player.y - 58, '시험 문제를 풀었다!', '#6ee7a8', 2.4);
    addEffect(player.seat.x, player.seat.y - 86, '만점!', '#ffd166', 2.2);
    state.shake = 4;
    playSolveCue();
  }

  function penalize(player) {
    if (state.mode !== 'playing') return;
    player.penalizedThisWatch = true;
    player.ded += 1;
    state.shake = 13;
    state.flash = 0.45;
    state.speech = { text: '거기! 자리에 앉아!', life: 1.8 };
    state.toast = {
      text: `선생님: ${player.label} 자리 이탈! 감점 ${player.ded}/${MAX_DED}`,
      color: '#ff7b7b',
      life: 2.3,
      maxLife: 2.3,
    };
    addEffect(player.x, player.y - 50, `${player.label} 감점!`, '#ff5a5a', 1.7);
    playPenaltyCue();

    if (player.carried) {
      const item = player.carried;
      item.state = 'idle';
      item.x = player.x;
      item.y = player.y;
      item.carrier = null;
      player.carried = null;
      addEffect(player.x, player.y - 18, '안경을 떨어뜨렸다!', '#ff9f43', 1.5);
    }

    if (player.ded >= MAX_DED) {
      triggerCaught(player);
    }
  }

  function checkSeating() {
    if (state.teacher.phase !== 'watch') return;
    for (const player of state.players) {
      if (player.penalizedThisWatch) continue;
      if (!isSeated(player)) {
        penalize(player);
        if (state.mode !== 'playing') return;
      }
    }
  }

  /* ============================================================
     업데이트
     ============================================================ */
  function updateTeacher(dt) {
    const t = state.teacher;
    t.timer -= dt;

    if (t.timer <= 0) {
      if (t.phase === 'safe') {
        t.phase = 'warning';
        t.timer = WARN_DUR;
        state.warningBanner = WARN_DUR;
        playWarningCue();
      } else if (t.phase === 'warning') {
        t.phase = 'watch';
        t.timer = rand(1.8, 2.7);
        state.watchBanner = 1.8;
        for (const player of state.players) {
          player.penalizedThisWatch = false;
        }
        checkSeating();
        if (state.mode === 'playing') playWatchCue();
      } else {
        t.phase = 'safe';
        t.timer = rand(5.2, 7.2);
        for (const player of state.players) {
          player.penalizedThisWatch = false;
        }
        tone(520, 0.05, 'sine', 0.03);
      }
    }

    const target = t.phase === 'safe' ? 0 : 1;
    t.face += (target - t.face) * Math.min(1, dt * 14);
  }

  function updatePlayers(dt) {
    for (const player of state.players) {
      let moving = false;

      if (player.stun > 0) {
        player.stun = Math.max(0, player.stun - dt);
      } else {
        const { ax, ay } = axesFor(player.id);
        if (ax !== 0 || ay !== 0) {
          const minX = 20 + PLAYER_RADIUS;
          const maxX = WORLD.w - 20 - PLAYER_RADIUS;
          const minY = 120 + PLAYER_RADIUS;
          const maxY = WORLD.h - 20 - PLAYER_RADIUS;

          const nx = clamp(player.x + ax * PLAYER_SPEED * dt, minX, maxX);
          if (!collides(nx, player.y)) {
            if (Math.abs(nx - player.x) > 0.001) moving = true;
            player.x = nx;
          }

          const ny = clamp(player.y + ay * PLAYER_SPEED * dt, minY, maxY);
          if (!collides(player.x, ny)) {
            if (Math.abs(ny - player.y) > 0.001) moving = true;
            player.y = ny;
          }
        }
      }

      player.moving = moving;
    }

    checkSeating();
    if (state.mode !== 'playing') return;

    for (const player of state.players) {
      if (!player.solved && player.carried && isSeated(player)) {
        solvePlayer(player);
        if (state.mode !== 'playing') return;
      }
    }

    if (state.players.length === 2 && state.players.every((p) => p.solved)) {
      triggerWin();
    }
  }

  function updateCamera(dt, snap = false) {
    if (state.players.length < 2) return;
    const [a, b] = state.players;

    const minX = Math.min(a.x, b.x);
    const maxX = Math.max(a.x, b.x);
    const minY = Math.min(a.y, b.y);
    const maxY = Math.max(a.y, b.y);

    const pad = 300;
    const bboxW = Math.max(240, maxX - minX) + pad * 2;
    const bboxH = Math.max(200, maxY - minY) + pad * 2;

    let zoom = Math.min(W / bboxW, HUD_TOP / bboxH);
    zoom = clamp(zoom, 0.45, 1.05);

    let cx = (minX + maxX) / 2;
    let cy = (minY + maxY) / 2;

    const halfW = W / (2 * zoom);
    const halfH = HUD_TOP / (2 * zoom);

    if (halfW * 2 < WORLD.w) cx = clamp(cx, halfW, WORLD.w - halfW);
    else cx = WORLD.w / 2;

    if (halfH * 2 < WORLD.h) cy = clamp(cy, halfH, WORLD.h - halfH);
    else cy = WORLD.h / 2;

    if (snap || !cam.initialized) {
      cam.cx = cx;
      cam.cy = cy;
      cam.zoom = zoom;
      cam.initialized = true;
      return;
    }

    const k = Math.min(1, dt * 4.5);
    cam.cx += (cx - cam.cx) * k;
    cam.cy += (cy - cam.cy) * k;
    cam.zoom += (zoom - cam.zoom) * k;
  }

  function updateEffects(dt) {
    for (let i = state.effects.length - 1; i >= 0; i -= 1) {
      const e = state.effects[i];
      e.life -= dt;
      e.y -= 26 * dt;
      if (e.life <= 0) state.effects.splice(i, 1);
    }
  }

  function addEffect(x, y, text, color, life = 1) {
    state.effects.push({ x, y, text, color, life, maxLife: life });
  }

  /* ============================================================
     그리기 도우미
     ============================================================ */
  function circle(x, y, r) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
  }

  function roundRect(x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  function font(weight, size) {
    ctx.font = `${weight} ${size}px ${FONT}`;
  }

  function worldToScreen(x, y) {
    return {
      x: (x - cam.cx) * cam.zoom + W / 2,
      y: (y - cam.cy) * cam.zoom + HUD_TOP / 2,
    };
  }

  function drawScreenPill(cx, cy, text, opts = {}, size = 12) {
    font(800, size);
    const padX = 12;
    const h = size + 13;
    const w = ctx.measureText(text).width + padX * 2;
    const x = clamp(cx - w / 2, 6, W - w - 6);
    const y = cy - h / 2;

    ctx.fillStyle = opts.bg || 'rgba(11, 18, 28, 0.86)';
    roundRect(x, y, w, h, h / 2);
    ctx.fill();
    ctx.strokeStyle = opts.border || 'rgba(255, 255, 255, 0.18)';
    ctx.lineWidth = 1.5;
    roundRect(x, y, w, h, h / 2);
    ctx.stroke();

    ctx.fillStyle = opts.color || '#ffffff';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x + padX, y + h / 2 + 1);
    ctx.textBaseline = 'alphabetic';
  }

  /* ============================================================
     월드 배경
     ============================================================ */
  function drawBoardText() {
    const t = state.teacher;
    let main = '무궁화 꽃이 피었습니다';
    let sub = '지금은 움직여도 좋아요';
    let color = 'rgba(232, 244, 235, 0.94)';
    let subColor = 'rgba(232, 244, 235, 0.58)';

    if (state.mode === 'menu') {
      sub = 'AI 안경을 찾아라';
    } else if (t.phase === 'warning') {
      main = '돌아본다!';
      sub = '곧 감시 시작';
      color = '#ffd166';
      subColor = 'rgba(255, 209, 102, 0.7)';
    } else if (t.phase === 'watch') {
      main = '감시 중 · 멈춰!';
      sub = '자리에 앉아!';
      color = '#ff7b7b';
      subColor = 'rgba(255, 123, 123, 0.75)';
    }

    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    font(700, 25);
    ctx.fillStyle = color;
    ctx.fillText(main, 800, 52);
    font(600, 13);
    ctx.fillStyle = subColor;
    ctx.fillText(sub, 800, 78);
  }

  function drawRoom() {
    // 월드 바닥
    ctx.fillStyle = '#e6d5b7';
    ctx.fillRect(0, 120, WORLD.w, WORLD.h - 120);

    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 120, WORLD.w, WORLD.h - 120);
    ctx.clip();

    for (let y = 120; y < WORLD.h; y += 80) {
      for (let x = 0; x < WORLD.w; x += 80) {
        const alt = ((x / 80 + y / 80) & 1) === 0;
        ctx.fillStyle = alt ? '#eadcc2' : '#e2d0ae';
        ctx.fillRect(x, y, 80, 80);
      }
    }

    ctx.strokeStyle = 'rgba(120, 90, 55, 0.08)';
    ctx.lineWidth = 1;
    for (let y = 120; y <= WORLD.h; y += 80) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(WORLD.w, y);
      ctx.stroke();
    }
    for (let x = 0; x <= WORLD.w; x += 80) {
      ctx.beginPath();
      ctx.moveTo(x, 120);
      ctx.lineTo(x, WORLD.h);
      ctx.stroke();
    }

    // 바닥 낙서/먼지
    ctx.fillStyle = 'rgba(120, 90, 55, 0.16)';
    for (let i = 0; i < 18; i += 1) {
      const x = (i * 233 + 71) % WORLD.w;
      const y = 160 + ((i * 157) % 880);
      ctx.fillRect(x, y, 14, 3);
    }

    ctx.restore();

    // 벽
    ctx.fillStyle = '#efe4cf';
    ctx.fillRect(0, 0, WORLD.w, 120);
    ctx.fillStyle = '#cdbb9c';
    ctx.fillRect(0, 112, WORLD.w, 8);

    // 벽 그림자
    const shade = ctx.createLinearGradient(0, 120, 0, 180);
    shade.addColorStop(0, 'rgba(70, 45, 20, 0.2)');
    shade.addColorStop(1, 'rgba(70, 45, 20, 0)');
    ctx.fillStyle = shade;
    ctx.fillRect(0, 120, WORLD.w, 60);

    // 왼쪽/오른쪽 창문
    for (const wx of [80, 1140]) {
      ctx.fillStyle = '#163043';
      roundRect(wx, 18, 380, 82, 8);
      ctx.fill();
      ctx.strokeStyle = '#8a6a3f';
      ctx.lineWidth = 6;
      roundRect(wx, 18, 380, 82, 8);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(160, 205, 235, 0.28)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(wx + 190, 22);
      ctx.lineTo(wx + 190, 96);
      ctx.moveTo(wx + 8, 60);
      ctx.lineTo(wx + 372, 60);
      ctx.stroke();
      const light = ctx.createLinearGradient(wx, 20, wx, 100);
      light.addColorStop(0, 'rgba(120, 180, 230, 0.16)');
      light.addColorStop(1, 'rgba(120, 180, 230, 0)');
      ctx.fillStyle = light;
      ctx.fillRect(wx + 6, 22, 368, 76);
    }

    // 칠판
    ctx.fillStyle = '#24352c';
    roundRect(560, 14, 480, 92, 10);
    ctx.fill();
    ctx.strokeStyle = '#8a6a3f';
    ctx.lineWidth = 7;
    roundRect(560, 14, 480, 92, 10);
    ctx.stroke();
    drawBoardText();

    // 시계
    ctx.fillStyle = '#0d1722';
    circle(520, 58, 26);
    ctx.fill();
    ctx.strokeStyle = '#4b6478';
    ctx.lineWidth = 4;
    circle(520, 58, 26);
    ctx.stroke();
    ctx.strokeStyle = '#dce8f2';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(520, 58);
    ctx.lineTo(520, 42);
    ctx.moveTo(520, 58);
    ctx.lineTo(532, 64);
    ctx.stroke();

    // 월드 테두리
    ctx.strokeStyle = 'rgba(20, 14, 8, 0.4)';
    ctx.lineWidth = 10;
    ctx.strokeRect(0, 0, WORLD.w, WORLD.h);
  }

  /* ============================================================
     오브젝트 그리기
     ============================================================ */
  function drawDesk(rect, opts = {}) {
    // 그림자
    ctx.fillStyle = 'rgba(60, 40, 20, 0.15)';
    ctx.beginPath();
    ctx.ellipse(
      rect.x + rect.w / 2,
      rect.y + rect.h + 8,
      rect.w * 0.52,
      10,
      0,
      0,
      Math.PI * 2
    );
    ctx.fill();

    if (opts.chair) {
      ctx.fillStyle = '#6d4c33';
      roundRect(rect.x + rect.w / 2 - 22, rect.y + rect.h + 10, 44, 20, 7);
      ctx.fill();
      ctx.fillStyle = '#8a6244';
      roundRect(rect.x + rect.w / 2 - 22, rect.y + rect.h + 10, 44, 9, 4);
      ctx.fill();
    }

    ctx.fillStyle = opts.bodyColor || '#8a5a34';
    roundRect(rect.x, rect.y, rect.w, rect.h, 9);
    ctx.fill();

    ctx.fillStyle = opts.topColor || '#c98d55';
    roundRect(rect.x + 4, rect.y + 4, rect.w - 8, rect.h - 10, 6);
    ctx.fill();

    ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
    roundRect(rect.x + 8, rect.y + 7, rect.w - 16, 5, 3);
    ctx.fill();

    if (opts.accent) {
      ctx.strokeStyle = opts.accent;
      ctx.lineWidth = 3;
      roundRect(rect.x, rect.y, rect.w, rect.h, 9);
      ctx.stroke();
    }

    if (opts.paper) {
      ctx.save();
      ctx.translate(rect.x + rect.w / 2, rect.y + rect.h * 0.5);
      ctx.rotate(-0.05);
      ctx.fillStyle = '#fffdf5';
      roundRect(-40, -15, 80, 30, 3);
      ctx.fill();
      ctx.strokeStyle = 'rgba(90, 60, 20, 0.2)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(-30, -6);
      ctx.lineTo(30, -6);
      ctx.moveTo(-30, 0);
      ctx.lineTo(30, 0);
      ctx.moveTo(-30, 6);
      ctx.lineTo(10, 6);
      ctx.stroke();

      if (opts.stamp) {
        ctx.strokeStyle = 'rgba(200, 150, 30, 0.9)';
        ctx.lineWidth = 3;
        circle(20, 12, 11);
        ctx.stroke();
        font(800, 8);
        ctx.fillStyle = 'rgba(200, 150, 30, 0.9)';
        ctx.textAlign = 'center';
        ctx.fillText('만점', 20, 15);
      }
      ctx.restore();
    }

    if (opts.books) {
      ctx.fillStyle = '#4d7aa8';
      roundRect(rect.x + 16, rect.y + 12, 30, 18, 3);
      ctx.fill();
      ctx.fillStyle = '#d98b5f';
      roundRect(rect.x + 22, rect.y + 8, 28, 17, 3);
      ctx.fill();
    }
  }

  function drawStudentDesks() {
    STUDENT_DESKS.forEach((desk, i) => {
      drawDesk(desk, {
        chair: true,
        paper: i % 3 === 0,
        books: i % 4 === 1,
      });
    });
  }

  function drawSeatZones() {
    for (const player of state.players) {
      const away = !isSeated(player);
      const danger =
        away &&
        (state.teacher.phase === 'warning' || state.teacher.phase === 'watch');

      ctx.save();
      ctx.setLineDash([10, 10]);
      ctx.lineWidth = danger ? 4 : 2.5;
      const pulse = 0.5 + 0.5 * Math.sin(state.elapsed * (danger ? 10 : 4));
      ctx.strokeStyle = danger
        ? `rgba(255, 90, 90, ${0.5 + pulse * 0.45})`
        : player.solved
          ? 'rgba(110, 231, 168, 0.55)'
          : `rgba(${player.id === 'p1' ? '77, 163, 255' : '255, 107, 107'}, 0.4)`;
      circle(player.seat.x, player.seat.y, SEAT_RADIUS);
      ctx.stroke();
      ctx.restore();

      // 자리 표시 점
      ctx.fillStyle = danger ? '#ff5a5a' : player.color;
      circle(player.seat.x, player.seat.y, 4);
      ctx.fill();
    }
  }

  function drawSeatDesks() {
    for (const player of state.players) {
      const def = SEAT_DEFS[player.id];
      drawDesk(def.desk, {
        chair: true,
        paper: true,
        stamp: player.solved,
        accent: player.solved ? '#6ee7a8' : player.color,
      });

      // 좌석 안내선 (책상 아래)
      ctx.fillStyle = 'rgba(20, 15, 8, 0.2)';
      roundRect(player.seat.x - 30, player.seat.y + 14, 60, 6, 3);
      ctx.fill();
    }
  }

  function drawProps() {
    // 선생님 책상
    drawDesk(TEACHER_DESK, { chair: false, books: true });
    ctx.fillStyle = '#f7f4ea';
    roundRect(TEACHER_DESK.x + 20, TEACHER_DESK.y + 14, 62, 22, 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(90, 60, 20, 0.18)';
    ctx.strokeRect(TEACHER_DESK.x + 20, TEACHER_DESK.y + 14, 62, 22);

    // 사물함/책장
    for (const shelf of SHELVES) {
      ctx.fillStyle = '#6d7f90';
      roundRect(shelf.x, shelf.y, shelf.w, shelf.h, 7);
      ctx.fill();
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.22)';
      ctx.lineWidth = 2;
      for (let y = shelf.y + 26; y < shelf.y + shelf.h; y += 36) {
        ctx.beginPath();
        ctx.moveTo(shelf.x + 4, y);
        ctx.lineTo(shelf.x + shelf.w - 4, y);
        ctx.stroke();
      }
      ctx.fillStyle = '#d7e0ea';
      for (let y = shelf.y + 42; y < shelf.y + shelf.h - 10; y += 36) {
        roundRect(shelf.x + 10, y, 10, 3, 2);
        ctx.fill();
        roundRect(shelf.x + shelf.w - 20, y, 10, 3, 2);
        ctx.fill();
      }
    }

    // 가방
    for (const bag of BAGS) {
      ctx.fillStyle = '#4a6da8';
      roundRect(bag.x, bag.y, bag.w, bag.h, 12);
      ctx.fill();
      ctx.strokeStyle = '#345080';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(bag.x + bag.w / 2, bag.y + 12, 12, Math.PI, 0);
      ctx.stroke();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.18)';
      roundRect(bag.x + 10, bag.y + 14, bag.w - 20, 7, 3);
      ctx.fill();
    }

    // 필통
    const pencilColors = ['#d96c5f', '#e0b766', '#6fa8dc', '#8fcf9f'];
    PENCIL_CASES.forEach((pc, i) => {
      ctx.fillStyle = pencilColors[i % pencilColors.length];
      roundRect(pc.x, pc.y, pc.w, pc.h, 8);
      ctx.fill();
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.2)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(pc.x + 6, pc.y + pc.h / 2);
      ctx.lineTo(pc.x + pc.w - 6, pc.y + pc.h / 2);
      ctx.stroke();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
      roundRect(pc.x + pc.w - 12, pc.y + 5, 5, 5, 2);
      ctx.fill();
    });

    // 실내화
    for (const shoe of SHOES) {
      ctx.fillStyle = '#dfe8f2';
      roundRect(shoe.x, shoe.y, shoe.w * 0.45, shoe.h, 8);
      ctx.fill();
      roundRect(shoe.x + shoe.w * 0.55, shoe.y, shoe.w * 0.45, shoe.h, 8);
      ctx.fill();
      ctx.fillStyle = '#7aa7c9';
      roundRect(shoe.x + 4, shoe.y + shoe.h - 9, shoe.w * 0.45 - 8, 5, 2);
      ctx.fill();
      roundRect(
        shoe.x + shoe.w * 0.55 + 4,
        shoe.y + shoe.h - 9,
        shoe.w * 0.45 - 8,
        5,
        2
      );
      ctx.fill();
    }

    // 책더미
    const bookColors = ['#4d7aa8', '#d98b5f', '#8fcf9f', '#c58ad9', '#e0b766'];
    BOOKS.forEach((stack, i) => {
      for (let j = 0; j < 3; j += 1) {
        ctx.fillStyle = bookColors[(i + j) % bookColors.length];
        roundRect(
          stack.x + j * 3,
          stack.y + stack.h - 10 - j * 9,
          stack.w - j * 4,
          8,
          2
        );
        ctx.fill();
      }
    });
  }

  function drawGlassesIcon(x, y, scale = 1, glow = true) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);

    if (glow) {
      ctx.shadowColor = 'rgba(255, 209, 102, 0.9)';
      ctx.shadowBlur = 14;
    }

    ctx.fillStyle = 'rgba(100, 210, 255, 0.3)';
    circle(-8, 0, 7);
    ctx.fill();
    circle(8, 0, 7);
    ctx.fill();

    ctx.strokeStyle = '#ffd166';
    ctx.lineWidth = 3;
    circle(-8, 0, 7);
    ctx.stroke();
    circle(8, 0, 7);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(-1, 0);
    ctx.lineTo(1, 0);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(-15, -2);
    ctx.lineTo(-19, -4);
    ctx.moveTo(15, -2);
    ctx.lineTo(19, -4);
    ctx.stroke();

    ctx.restore();
  }

  function drawItems() {
    for (const item of state.items) {
      if (item.state !== 'idle') continue;
      const pulse = 0.5 + 0.5 * Math.sin(state.elapsed * 4 + item.x);
      const glow = ctx.createRadialGradient(
        item.x,
        item.y,
        2,
        item.x,
        item.y,
        34 + pulse * 6
      );
      glow.addColorStop(0, `rgba(255, 209, 102, ${0.3 + pulse * 0.18})`);
      glow.addColorStop(1, 'rgba(255, 209, 102, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(item.x - 44, item.y - 44, 88, 88);

      ctx.strokeStyle = `rgba(255, 209, 102, ${0.35 + pulse * 0.4})`;
      ctx.lineWidth = 2;
      circle(item.x, item.y, 18 + pulse * 4);
      ctx.stroke();

      ctx.fillStyle = 'rgba(60, 40, 20, 0.18)';
      ctx.beginPath();
      ctx.ellipse(item.x, item.y + 12, 16, 6, 0, 0, Math.PI * 2);
      ctx.fill();

      drawGlassesIcon(item.x, item.y, 1.15);
    }
  }

  function drawTeacher() {
    const t = state.teacher;
    const x = 800;
    const headY = 194;
    const f = clamp(t.face, 0, 1);

    ctx.fillStyle = 'rgba(60, 40, 20, 0.18)';
    ctx.beginPath();
    ctx.ellipse(x, 246, 34, 9, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#3a4d6e';
    roundRect(x - 34, 216, 68, 34, 16);
    ctx.fill();

    ctx.fillStyle = '#e7b98f';
    ctx.fillRect(x - 8, 200, 16, 16);

    ctx.fillStyle = '#f3c9a3';
    circle(x, headY, 25);
    ctx.fill();

    if (f < 0.99) {
      ctx.globalAlpha = 1 - f;
      ctx.fillStyle = '#2d221a';
      circle(x, headY, 26);
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
      circle(x - 7, headY - 8, 6);
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    ctx.fillStyle = '#2d221a';
    ctx.beginPath();
    ctx.arc(x, headY, 26, Math.PI * 1.04, Math.PI * 1.96);
    ctx.fill();

    const fa = clamp((f - 0.12) / 0.88, 0, 1);
    if (fa > 0.01) {
      ctx.globalAlpha = fa;

      ctx.strokeStyle = '#4a3523';
      ctx.lineWidth = 2.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x - 16, headY + 1);
      ctx.lineTo(x - 5, headY + 2);
      ctx.moveTo(x + 5, headY + 2);
      ctx.lineTo(x + 16, headY + 1);
      ctx.stroke();

      ctx.fillStyle = '#26303f';
      circle(x - 10, headY + 8, 3.2);
      ctx.fill();
      circle(x + 10, headY + 8, 3.2);
      ctx.fill();

      ctx.strokeStyle = '#1b2430';
      ctx.lineWidth = 2.4;
      circle(x - 10, headY + 8, 8);
      ctx.stroke();
      circle(x + 10, headY + 8, 8);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x - 2, headY + 8);
      ctx.lineTo(x + 2, headY + 8);
      ctx.stroke();

      ctx.strokeStyle = '#9c6350';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x - 5, headY + 20);
      ctx.lineTo(x + 5, headY + 20);
      ctx.stroke();

      ctx.globalAlpha = 1;
    }

    if (t.phase === 'watch') {
      ctx.globalAlpha = 0.55 + 0.35 * Math.sin(state.elapsed * 12);
      ctx.fillStyle = '#ff4d4d';
      circle(x - 10, headY + 8, 5);
      ctx.fill();
      circle(x + 10, headY + 8, 5);
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    if (t.phase === 'warning') {
      const bounce = 1 + Math.sin(state.elapsed * 28) * 0.12;
      ctx.fillStyle = '#ffd166';
      circle(x + 44, 154, 15 * bounce);
      ctx.fill();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      font(900, 20);
      ctx.fillStyle = '#3a2600';
      ctx.fillText('!', x + 44, 155);
      ctx.textBaseline = 'alphabetic';
    }
  }

  function drawPlayersWorld() {
    for (const player of state.players) {
      const bob = player.moving
        ? Math.sin(state.elapsed * 15 + (player.id === 'p2' ? 1.3 : 0)) * 2
        : Math.sin(state.elapsed * 3 + (player.id === 'p2' ? 1 : 0)) * 0.5;
      const x = player.x;
      const y = player.y + bob;

      if (player.solved) {
        const pulse = 0.5 + 0.5 * Math.sin(state.elapsed * 4);
        const aura = ctx.createRadialGradient(x, y - 10, 4, x, y - 10, 46);
        aura.addColorStop(0, `rgba(255, 209, 102, ${0.22 + pulse * 0.1})`);
        aura.addColorStop(1, 'rgba(255, 209, 102, 0)');
        ctx.fillStyle = aura;
        ctx.fillRect(x - 54, y - 64, 108, 108);
      }

      ctx.fillStyle = 'rgba(60, 40, 20, 0.22)';
      ctx.beginPath();
      ctx.ellipse(player.x, player.y + 19, 17, 7, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = player.color;
      roundRect(x - 15, y - 7, 30, 30, 10);
      ctx.fill();
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.22)';
      ctx.lineWidth = 2;
      roundRect(x - 15, y - 7, 30, 30, 10);
      ctx.stroke();

      ctx.fillStyle = '#f6cda6';
      circle(x, y - 19, 14);
      ctx.fill();

      ctx.fillStyle = '#32251b';
      ctx.beginPath();
      ctx.arc(x, y - 21, 14, Math.PI, 0);
      ctx.fill();

      ctx.fillStyle = '#26303f';
      circle(x - 5, y - 18, 2);
      ctx.fill();
      circle(x + 5, y - 18, 2);
      ctx.fill();

      if (player.carried) {
        const float = Math.sin(state.elapsed * 4) * 2;
        drawGlassesIcon(x, y - 52 + float, 0.95);
      }

      if (player.stun > 0) {
        ctx.fillStyle = '#ffd166';
        font(800, 12);
        ctx.textAlign = 'center';
        ctx.fillText('당황!', x, y - 42);
      }
    }
  }

  /* ============================================================
     월드 렌더
     ============================================================ */
  function drawWorld() {
    drawRoom();
    drawStudentDesks();
    drawProps();
    drawSeatZones();
    drawSeatDesks();
    drawTeacher();
    drawItems();
    drawPlayersWorld();
  }

  /* ============================================================
     화면 오버레이
     ============================================================ */
  function drawPlayerOverlays() {
    for (const player of state.players) {
      const away = !isSeated(player);
      const danger =
        away &&
        (state.teacher.phase === 'warning' || state.teacher.phase === 'watch');

      const labelPos = worldToScreen(player.x, player.y - 42);
      const seatPos = worldToScreen(player.seat.x, player.seat.y + 34);

      let label = player.label;
      let labelColor = player.color;
      let border = player.color;

      if (player.solved) {
        label = `${player.label} ✓`;
        labelColor = '#6ee7a8';
        border = '#6ee7a8';
      } else if (player.carried) {
        label = `${player.label} · AI 안경`;
        labelColor = '#ffd166';
        border = '#ffd166';
      } else if (player.stun > 0) {
        label = `${player.label} · 당황`;
        labelColor = '#ff9f43';
        border = '#ff9f43';
      }

      if (
        labelPos.y > 12 &&
        labelPos.y < HUD_TOP - 4 &&
        labelPos.x > -80 &&
        labelPos.x < W + 80
      ) {
        drawScreenPill(labelPos.x, labelPos.y, label, {
          bg: 'rgba(10, 16, 25, 0.82)',
          border,
          color: labelColor,
        });

        let prompt = '';
        let promptColor = '#ffd166';
        let promptBorder = 'rgba(255, 209, 102, 0.65)';

        if (player.solved) {
          prompt = '';
        } else if (player.carried) {
          prompt = `${player.keyLabel} · ${player.label} 자리로!`;
        } else if (player.stun > 0) {
          prompt = '';
        } else {
          const item = nearestItem(player);
          if (item) {
            prompt = `${player.keyLabel} · 안경 열어보기`;
            if (danger) {
              prompt += ' (적발 위험!)';
              promptColor = '#ff7b7b';
              promptBorder = 'rgba(255, 90, 90, 0.8)';
            }
          }
        }

        if (prompt) {
          const pp = worldToScreen(player.x, player.y - 72);
          drawScreenPill(pp.x, pp.y, prompt, {
            bg: 'rgba(35, 28, 12, 0.9)',
            border: promptBorder,
            color: promptColor,
          });
        }
      }

      // 좌석 라벨
      if (
        seatPos.y > 12 &&
        seatPos.y < HUD_TOP - 4 &&
        seatPos.x > -80 &&
        seatPos.x < W + 80
      ) {
        let seatText = `${player.label} 자리`;
        let seatColor = player.color;
        let seatBorder = player.color;
        if (player.solved) {
          seatText = `${player.label} 만점`;
          seatColor = '#6ee7a8';
          seatBorder = '#6ee7a8';
        } else if (danger) {
          const pulse = 0.6 + 0.4 * Math.sin(state.elapsed * 10);
          seatText = `${player.label} 자리로!`;
          seatColor = '#ff7b7b';
          seatBorder = `rgba(255, 90, 90, ${pulse})`;
        }
        drawScreenPill(seatPos.x, seatPos.y, seatText, {
          bg: 'rgba(10, 16, 25, 0.55)',
          border: seatBorder,
          color: seatColor,
        });
      }
    }
  }

  function drawSpeechBubble() {
    if (!state.speech) return;
    const p = worldToScreen(800, 148);
    if (p.y < 8 || p.y > HUD_TOP - 8) return;

    const text = state.speech.text;
    font(800, 13);
    const padX = 14;
    const w = ctx.measureText(text).width + padX * 2;
    const h = 30;
    const x = clamp(p.x - w / 2, 10, W - w - 10);
    const y = p.y - h - 8;

    ctx.fillStyle = 'rgba(250, 247, 239, 0.95)';
    roundRect(x, y, w, h, 10);
    ctx.fill();
    ctx.strokeStyle = 'rgba(120, 40, 40, 0.7)';
    ctx.lineWidth = 2;
    roundRect(x, y, w, h, 10);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(p.x - 7, y + h);
    ctx.lineTo(p.x + 7, y + h);
    ctx.lineTo(p.x, y + h + 10);
    ctx.closePath();
    ctx.fillStyle = 'rgba(250, 247, 239, 0.95)';
    ctx.fill();

    ctx.fillStyle = '#7a2d2d';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x + w / 2, y + h / 2 + 1);
    ctx.textBaseline = 'alphabetic';
  }

  function drawEffectsScreen() {
    if (state.effects.length === 0) return;

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const e of state.effects) {
      const p = worldToScreen(e.x, e.y);
      if (p.x < -100 || p.x > W + 100 || p.y < -30 || p.y > HUD_TOP + 20) {
        continue;
      }
      const alpha = clamp(e.life / e.maxLife, 0, 1);
      ctx.globalAlpha = alpha;
      font(900, 20);
      ctx.lineWidth = 5;
      ctx.strokeStyle = 'rgba(10, 14, 20, 0.7)';
      ctx.strokeText(e.text, p.x, p.y);
      ctx.fillStyle = e.color;
      ctx.fillText(e.text, p.x, p.y);
    }
    ctx.globalAlpha = 1;
    ctx.textBaseline = 'alphabetic';
  }

  function drawMinimap() {
    const mw = 176;
    const mh = 121;
    const mx = 18;
    const my = 18;

    ctx.fillStyle = 'rgba(7, 12, 19, 0.72)';
    roundRect(mx, my, mw, mh, 10);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.lineWidth = 1.5;
    roundRect(mx, my, mw, mh, 10);
    ctx.stroke();

    const mapX = (wx) => mx + (wx / WORLD.w) * mw;
    const mapY = (wy) => my + (wy / WORLD.h) * mh;

    // 교실 바닥
    ctx.fillStyle = 'rgba(232, 216, 187, 0.16)';
    ctx.fillRect(mapX(0), mapY(120), mw, mh - mapY(120) + my);

    // 선생님
    ctx.fillStyle = 'rgba(255, 209, 102, 0.9)';
    circle(mapX(800), mapY(194), 4.5);
    ctx.fill();

    // 좌석
    for (const player of state.players) {
      ctx.strokeStyle = player.color;
      ctx.lineWidth = 2;
      circle(mapX(player.seat.x), mapY(player.seat.y), 5);
      ctx.stroke();
    }

    // 플레이어
    for (const player of state.players) {
      ctx.fillStyle = player.color;
      circle(mapX(player.x), mapY(player.y), 4);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.8)';
      ctx.lineWidth = 1.2;
      circle(mapX(player.x), mapY(player.y), 4);
      ctx.stroke();
    }

    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    font(700, 9);
    ctx.fillStyle = 'rgba(220, 232, 245, 0.55)';
    ctx.fillText('교실 지도', mx + 10, my + mh - 8);
  }

  function drawHudCard(player, x) {
    const y = 524;
    const w = 280;
    const h = 100;

    ctx.fillStyle = 'rgba(16, 24, 37, 0.96)';
    roundRect(x, y, w, h, 14);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
    ctx.lineWidth = 1;
    roundRect(x, y, w, h, 14);
    ctx.stroke();

    ctx.fillStyle = player.color;
    circle(x + 22, y + 24, 7);
    ctx.fill();

    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    font(900, 16);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(player.label, x + 38, y + 30);

    let status = '안경 찾는 중';
    let statusColor = '#c9d6e6';
    if (player.solved) {
      status = '시험 완료';
      statusColor = '#6ee7a8';
    } else if (player.carried) {
      status = 'AI 안경 보유';
      statusColor = '#ffd166';
    } else if (player.stun > 0) {
      status = '당황!';
      statusColor = '#ff9f43';
    }
    font(600, 12);
    ctx.fillStyle = statusColor;
    ctx.fillText(status, x + 22, y + 54);

    font(600, 10);
    ctx.fillStyle = '#7d8ea6';
    ctx.fillText('감점', x + 22, y + 78);

    for (let i = 0; i < MAX_DED; i += 1) {
      const cx = x + 62 + i * 20;
      if (i < player.ded) {
        ctx.fillStyle = '#ff5a5a';
        circle(cx, y + 74, 6);
        ctx.fill();
      } else {
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
        ctx.lineWidth = 1.5;
        circle(cx, y + 74, 6);
        ctx.stroke();
      }
    }

    font(600, 10);
    ctx.fillStyle = '#6d7f95';
    ctx.fillText(
      `${player.keyLabel} 상호작용 · ${player.ded} / ${MAX_DED}`,
      x + 132,
      y + 78
    );
  }

  function drawHud() {
    ctx.fillStyle = '#0e1622';
    ctx.fillRect(0, HUD_TOP, W, H - HUD_TOP);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.fillRect(0, HUD_TOP, W, 1);

    const [p1, p2] = state.players;
    if (!p1 || !p2) return;

    drawHudCard(p1, 18);
    drawHudCard(p2, W - 18 - 280);

    // 중앙: 목표 + 선생님 상태
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';

    font(600, 10);
    ctx.fillStyle = '#7d8ea6';
    ctx.fillText('목표', W / 2, 538);

    font(800, 15);
    ctx.fillStyle = '#eef3fb';
    ctx.fillText('AI 안경을 찾아 각자의 자리로!', W / 2, 560);

    const t = state.teacher;
    let teacherText = '선생님 · 안전';
    let teacherColor = '#6ee7a8';
    let teacherBg = 'rgba(30, 80, 55, 0.55)';
    if (t.phase === 'warning') {
      teacherText = '선생님 · 돌아보는 중';
      teacherColor = '#ffd166';
      teacherBg = 'rgba(90, 70, 20, 0.55)';
    } else if (t.phase === 'watch') {
      teacherText = '선생님 · 감시 중';
      teacherColor = '#ff7b7b';
      teacherBg = 'rgba(90, 24, 24, 0.65)';
    }

    font(800, 12);
    const tw = ctx.measureText(teacherText).width;
    const pillW = tw + 32;
    const pillX = W / 2 - pillW / 2;
    const pillY = 572;
    ctx.fillStyle = teacherBg;
    roundRect(pillX, pillY, pillW, 26, 13);
    ctx.fill();
    ctx.strokeStyle = teacherColor;
    ctx.lineWidth = 1.3;
    roundRect(pillX, pillY, pillW, 26, 13);
    ctx.stroke();
    ctx.fillStyle = teacherColor;
    ctx.fillText(teacherText, W / 2, pillY + 17);

    const solvedCount = state.players.filter((p) => p.solved).length;
    font(600, 11);
    ctx.fillStyle = solvedCount === 2 ? '#6ee7a8' : '#9fb0c7';
    ctx.fillText(
      `시험 완료 ${solvedCount} / 2   ·   P1 WASD·E   P2 방향키·Enter`,
      W / 2,
      618
    );

    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
  }

  function drawBanners() {
    const t = state.teacher;

    if (t.phase === 'warning') {
      const pulse = 0.85 + 0.15 * Math.sin(state.elapsed * 18);
      ctx.fillStyle = `rgba(90, 70, 18, ${0.92 * pulse})`;
      const text = '선생님이 돌아본다!';
      font(900, 14);
      const w = ctx.measureText(text).width + 40;
      ctx.fillStyle = 'rgba(90, 70, 18, 0.92)';
      roundRect(W / 2 - w / 2, 20, w, 36, 18);
      ctx.fill();
      ctx.strokeStyle = `rgba(255, 209, 102, ${pulse})`;
      ctx.lineWidth = 2;
      roundRect(W / 2 - w / 2, 20, w, 36, 18);
      ctx.stroke();
      ctx.fillStyle = '#ffd166';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, W / 2, 39);
      ctx.textBaseline = 'alphabetic';
    } else if (t.phase === 'watch') {
      const pulse = 0.7 + 0.3 * Math.sin(state.elapsed * 10);
      const text = '선생님이 돌아봤다! 자리로!';
      font(900, 15);
      const w = ctx.measureText(text).width + 44;
      ctx.fillStyle = `rgba(120, 24, 24, ${0.9 * pulse})`;
      roundRect(W / 2 - w / 2, 20, w, 38, 19);
      ctx.fill();
      ctx.strokeStyle = `rgba(255, 90, 90, ${pulse})`;
      ctx.lineWidth = 2;
      roundRect(W / 2 - w / 2, 20, w, 38, 19);
      ctx.stroke();
      ctx.fillStyle = '#ffe1e1';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, W / 2, 40);
      ctx.textBaseline = 'alphabetic';
    }

    // 토스트
    if (state.toast) {
      const toast = state.toast;
      const bannerVisible = t.phase === 'warning' || t.phase === 'watch';
      const y = bannerVisible ? 82 : 32;
      drawScreenPill(W / 2, y, toast.text, {
        bg: 'rgba(12, 18, 28, 0.92)',
        border: toast.color,
        color: toast.color,
      }, 13);
    }
  }

  function drawPhaseFx() {
    const t = state.teacher;

    if (state.mode === 'playing' && t.phase === 'watch') {
      ctx.fillStyle = 'rgba(255, 40, 40, 0.05)';
      ctx.fillRect(0, 0, W, HUD_TOP);
      const a = 0.38 + 0.15 * Math.sin(state.elapsed * 10);
      ctx.strokeStyle = `rgba(255, 74, 74, ${a})`;
      ctx.lineWidth = 10;
      ctx.strokeRect(5, 5, W - 10, H - 10);
    } else if (state.mode === 'playing' && t.phase === 'warning') {
      const a = 0.25 + 0.15 * Math.sin(state.elapsed * 18);
      ctx.strokeStyle = `rgba(255, 209, 102, ${a})`;
      ctx.lineWidth = 7;
      ctx.strokeRect(4, 4, W - 8, H - 8);
    }

    if (state.flash > 0) {
      ctx.fillStyle = `rgba(255, 50, 50, ${state.flash * 0.45})`;
      ctx.fillRect(0, 0, W, H);
    }
  }

  /* ============================================================
     렌더
     ============================================================ */
  function render() {
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#060a10';
    ctx.fillRect(0, 0, W, H);

    ctx.save();
    if (state.shake > 0) {
      ctx.translate(
        (Math.random() - 0.5) * state.shake,
        (Math.random() - 0.5) * state.shake
      );
    }

    ctx.translate(W / 2, HUD_TOP / 2);
    ctx.scale(cam.zoom, cam.zoom);
    ctx.translate(-cam.cx, -cam.cy);
    drawWorld();

    ctx.restore();

    drawPlayerOverlays();
    drawSpeechBubble();
    drawEffectsScreen();
    drawMinimap();
    drawHud();
    drawBanners();
    drawPhaseFx();
  }

  /* ============================================================
     메인 루프
     ============================================================ */
  let lastTs = performance.now();

  function tick(dt) {
    state.elapsed += dt;
    state.flash = Math.max(0, state.flash - dt);
    state.shake = Math.max(0, state.shake - dt * 45);
    state.watchBanner = Math.max(0, state.watchBanner - dt);
    state.warningBanner = Math.max(0, state.warningBanner - dt);

    if (state.toast) {
      state.toast.life -= dt;
      if (state.toast.life <= 0) state.toast = null;
    }
    if (state.speech) {
      state.speech.life -= dt;
      if (state.speech.life <= 0) state.speech = null;
    }

    if (state.mode === 'playing') {
      updateTeacher(dt);
      if (state.mode === 'playing') updatePlayers(dt);
      if (state.mode === 'playing') updateCamera(dt);
    }

    updateEffects(dt);
    render();
  }

  function loop(now) {
    const dt = Math.min(0.05, (now - lastTs) / 1000);
    lastTs = now;
    tick(dt);
    window.requestAnimationFrame(loop);
  }

  /* ============================================================
     초기화
     ============================================================ */
  ui.start.addEventListener('click', startIntro);
  ui.again.addEventListener('click', restartGame);
  ui.endingRestart.addEventListener('click', restartGame);
  ui.mute.addEventListener('click', () => {
    state.soundOn = !state.soundOn;
    updateMuteButton();
    if (state.soundOn) tone(660, 0.08, 'sine', 0.05);
  });

  prepareRound();
  updateCamera(0, true);
  updateMuteButton();

  // 디버깅용 상태 노출
  window.__examGame = state;
  window.__examCam = cam;
  window.__bgm = bgm;
  window.__examStep = (dt = 1 / 60) => {
    tick(Math.min(0.05, Math.max(0, dt)));
    return {
      mode: state.mode,
      elapsed: state.elapsed,
      phase: state.teacher.phase,
      ded: state.players.map((p) => p.ded),
    };
  };

  window.requestAnimationFrame(loop);
})();
