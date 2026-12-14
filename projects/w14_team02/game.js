(() => {
  'use strict';

  // ---------------------------------------------------------------------------
  // 기본 설정
  // ---------------------------------------------------------------------------
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  const W = 1280;
  const H = 720;
  canvas.width = W;
  canvas.height = H;

  const FONT = '"Pretendard", "Apple SD Gothic Neo", "Malgun Gothic", system-ui, sans-serif';
  const EMOJI_FONT = '"Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';

  const POND = { cx: 640, cy: 402, rx: 512, ry: 188 };
  const MIN_TRAP_GAP = 150;
  const TOTAL_TIME = 180;
  const ROUND_TIME = 22;
  const TOTAL_ROUNDS = 8;
  const PRACTICE_TIME = 10;
  const MAX_ANGLE = 1.3;        // 조준 가능 각도(라디안, 위쪽 기준, 약 ±75도)
  const ANGLE_SPEED = 2.2;      // 조준선 회전 속도(기존 1.7의 약 1.3배)
  const CHARGE_TIME = 0.91;     // 파워 100%까지 걸리는 시간(기존보다 약 15% 빠르게)
  const ARROW_TIME = 0.62;      // 화살 비행 시간

  const LILY_PADS = [
    { x: 196, y: 300, r: 16 },
    { x: 1082, y: 322, r: 13 },
    { x: 258, y: 512, r: 11 },
    { x: 1014, y: 508, r: 15 },
  ];

  const LOST_ITEMS = [
    {
      key: 'earbud', name: '에어팟 한쪽', emoji: '🎧', label: '에어팟',
      description: '1교시 지각한 복학생의 오른쪽 에어팟',
    },
    {
      key: 'dumbbell', name: '헬스장 덤벨', emoji: '🏋️', label: '덤벨',
      description: '새해 다짐용 3일짜리 헬스장 덤벨',
    },
    {
      key: 'duck', name: '러버덕', emoji: '🦆', label: '러버덕',
      description: '비 오는 날 산책하다 놓친 러버덕',
    },
    {
      key: 'phone', name: '깨진 스마트폰', emoji: '📱', label: '스마트폰',
      description: '액정 깨진 채 2년째 쓰는 스마트폰',
    },
    {
      key: 'tumbler', name: '텀블러', emoji: '🥤', label: '텀블러',
      description: '회사 탕비실에서 증발한 텀블러',
    },
    {
      key: 'sock', name: '한쪽 양말', emoji: '🧦', label: '양말',
      description: '세탁기 안에서 홀로 남은 한쪽 양말',
    },
    {
      key: 'glasses', name: '잃어버린 안경', emoji: '👓', label: '안경',
      description: '3D 영화관에서 바꿔 들고 나온 안경',
    },
    {
      key: 'keys', name: '분실된 열쇠', emoji: '🔑', label: '열쇠',
      description: '현관 앞에서 매일 사라지는 열쇠',
    },
  ];

  const AXES = [
    { key: 'gold', name: '금도끼', emoji: '🪓', label: '금도끼', axe: true, tone: '#ffd54a' },
    { key: 'silver', name: '은도끼', emoji: '🪓', label: '은도끼', axe: true, tone: '#dbe4ef' },
  ];

  const SPECIAL_ITEMS = [
    {
      key: 'magnet', name: '자석 부적', emoji: '🧲', label: '자석 부적', tag: '판정UP',
      special: 'magnet', tone: '#8fe3ff',
    },
    {
      key: 'redbag', name: '복주머니', emoji: '🧧', label: '복주머니', tag: '+150점',
      special: 'bonus', tone: '#ff9d7a',
    },
    {
      key: 'seaweed', name: '미역줄기', emoji: '🌿', label: '미역줄기', tag: '손떨림',
      special: 'tremor', tone: '#9ff0a8',
    },
    {
      key: 'frog', name: '청개구리 부적', emoji: '🐸', label: '청개구리 부적', tag: '상대반전',
      special: 'invert', tone: '#8fe38f',
    },
  ];

  const PLAYER_INFO = [
    {
      name: '나무꾼 1',
      color: '#4a9df8',
      dark: '#1d5fb8',
      leftKey: 'KeyA',
      rightKey: 'KeyD',
      chargeKey: 'Space',
      x: 410,
      y: 648,
    },
    {
      name: '나무꾼 2',
      color: '#f06a6a',
      dark: '#b83232',
      leftKey: 'ArrowLeft',
      rightKey: 'ArrowRight',
      chargeKey: 'Enter',
      x: 870,
      y: 648,
    },
  ];

  // ---------------------------------------------------------------------------
  // 입력: keydown / keyup 상태 객체로 동시 입력을 보존한다.
  // ---------------------------------------------------------------------------
  const keys = Object.create(null);
  const PREVENT_DEFAULT = new Set([
    'Space', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown',
    'Enter', 'KeyA', 'KeyD', 'KeyR',
  ]);

  window.addEventListener('keydown', (e) => {
    const isScrollKey = e.code === 'Space' || e.code.startsWith('Arrow');
    if (PREVENT_DEFAULT.has(e.code) || isScrollKey) e.preventDefault();
    ensureAudio();
    if (!e.repeat && e.code === 'Escape') resetToTitle();
    if (!e.repeat && e.code === 'KeyM') toggleBgmMute();
    if (!e.repeat) keys[e.code] = true;
  });

  window.addEventListener('pointerdown', () => ensureAudio());

  window.addEventListener('keyup', (e) => {
    const isScrollKey = e.code === 'Space' || e.code.startsWith('Arrow');
    if (PREVENT_DEFAULT.has(e.code) || isScrollKey) e.preventDefault();
    keys[e.code] = false;
  });

  window.addEventListener('blur', () => {
    for (const k in keys) keys[k] = false;
    for (const p of players) {
      stopChargeSound(p);
      p.charging = false;
      p.power = 0;
    }
  });

  // ---------------------------------------------------------------------------
  // 상태
  // ---------------------------------------------------------------------------
  const game = {
    state: 'title', // title | practice | playing | ending
    totalTime: TOTAL_TIME,
    practiceTime: PRACTICE_TIME,
    round: 1,
    roundTime: ROUND_TIME,
    phase: 'aim',   // aim | resolve
    phaseTimer: 0,
    items: [],
    targetName: '',
    shamanLine: '',
    msg: '',
    msgTimer: 0,
    shake: 0,
    hitFlash: 0,
    hammer: null,
    result: null,
    fever: false,
    cycleTimer: 15,
  };

  let players = [];
  let splashes = [];
  let floaters = [];
  let time = 0;
  let decor = [];
  let decorItems = [];

  // Web Audio: 외부 오디오 파일 없이 코드로 효과음을 합성한다.
  let audioCtx = null;
  let masterGain = null;
  let noiseBuffer = null;

  // ---------------------------------------------------------------------------
  // 유틸
  // ---------------------------------------------------------------------------
  function clamp(v, a, b) {
    return Math.max(a, Math.min(b, v));
  }

  function rand(a, b) {
    return a + Math.random() * (b - a);
  }

  function pick(arr) {
    return arr[Math.floor(Math.random() * arr.length)];
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function rgba(hex, a) {
    const h = hex.replace('#', '');
    const n = parseInt(h, 16);
    const r = (n >> 16) & 255;
    const g = (n >> 8) & 255;
    const b = n & 255;
    return `rgba(${r}, ${g}, ${b}, ${a})`;
  }

  function rr(x, y, w, h, r) {
    const rad = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.arcTo(x + w, y, x + w, y + h, rad);
    ctx.arcTo(x + w, y + h, x, y + h, rad);
    ctx.arcTo(x, y + h, x, y, rad);
    ctx.arcTo(x, y, x + w, y, rad);
    ctx.closePath();
  }

  function insidePond(x, y, scale = 1) {
    const dx = (x - POND.cx) / (POND.rx * scale);
    const dy = (y - POND.cy) / (POND.ry * scale);
    return dx * dx + dy * dy <= 1;
  }

  function randomPondPoint(existing, marginX = 90, marginY = 70, minGap = 105) {
    const rx = POND.rx - marginX;
    const ry = POND.ry - marginY;
    let best = { x: POND.cx, y: POND.cy };
    let bestGap = -1;

    for (let i = 0; i < 90; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = Math.sqrt(Math.random());
      const x = POND.cx + Math.cos(a) * rx * r;
      const y = POND.cy + Math.sin(a) * ry * r;

      let gap = Infinity;
      for (const p of existing) {
        const px = p.baseX !== undefined ? p.baseX : p.x;
        const py = p.baseY !== undefined ? p.baseY : p.y;
        const d = Math.hypot(px - x, (py - y) * 1.5);
        if (d < gap) gap = d;
      }

      if (gap > bestGap) {
        bestGap = gap;
        best = { x, y };
      }
      if (gap >= minGap) return { x, y };
    }
    return best;
  }

  function withObjectParticle(word) {
    const code = word.charCodeAt(word.length - 1);
    if (code >= 0xac00 && code <= 0xd7a3) {
      return ((code - 0xac00) % 28 !== 0) ? '을' : '를';
    }
    return '을(를)';
  }

  function playerLabel(id) {
    return id === 0 ? 'P1 나무꾼 1' : 'P2 나무꾼 2';
  }

  // ---------------------------------------------------------------------------
  // 산신령 대사: 상황별로 5개 이상 준비하고 매번 랜덤 선택한다.
  // ---------------------------------------------------------------------------
  const LINE_POOLS = {
    practiceIntro: [
      () => '10초 연습일세! A/D · ←/→로 조준하고, Space · Enter를 눌러 힘을 모으게!',
      () => '연습 과녁을 향해 던져보게. 키를 떼는 순간 화살이 날아간다네!',
      () => '착지 예고 원을 잘 보게나. 오래 누를수록 화살이 멀리 날아가지.',
      () => '10초뿐일세. 두 나무꾼 모두 감각을 끌어올려 보게!',
      () => '겁먹지 말고 마음껏 던져보게. 연습은 점수에 들어가지 않는다네!',
    ],
    practiceHit: [
      () => '좋아! 감각이 살아나는데?',
      () => '과녁 명중일세! 그 느낌을 기억하게.',
      () => '호오, 슬슬 손맛이 오는군!',
      () => '정확하군! 이제 진짜 연못에서도 통하겠어.',
      () => '훌륭해! 산신령도 감탄했네.',
    ],
    intro: [
      (d) => `「${d}」${withObjectParticle(d)} 찾아보게!`,
      (d) => `오늘의 사연: 「${d}」`,
      (d) => `「${d}」${withObjectParticle(d)} 건져오게!`,
      (d) => `이번 물건은 「${d}」${withObjectParticle(d)} 말일세!`,
      (d) => `「${d}」${withObjectParticle(d)} 잊지 말게!`,
    ],
    correct: [
      (n) => `정답일세! 「${n}」은 내가 잘 보관하지.`,
      (n) => `바로 그거라네! 눈썰미가 신령급이군.`,
      (n) => `호오, 「${n}」${withObjectParticle(n)} 정확히 낚아 올렸어!`,
      (n) => `그래, 그 물건이었네! 오늘 감각이 좋은데?`,
      (n) => `찾았다! 네 덕분에 내 연못이 조금 깨끗해졌군.`,
    ],
    wrong: [
      () => '그건 내 물건이 아니다!',
      () => '아니야, 그건 그냥 버려진 물건이라네!',
      () => '그걸 왜 건지나! 내가 찾는 건 따로 있다네.',
      () => '허허, 손이 앞서는군. 목표를 다시 보게!',
      () => '그런 걸 건지면 연못만 더러워진다네!',
    ],
    axe: [
      () => '욕심쟁이 녀석! 금도끼 은도끼에 눈이 멀었구나!',
      () => '뿅! 도끼에 손대면 산신령이 가만두지 않지!',
      () => '아이고, 욕심이 과했어! 뿅망치 맛 좀 보게!',
      () => '그 도끼는 장식이야! 뿅!',
      () => '네 마음이 금빛으로 보이는구나. 뿅!',
    ],
    miss: [
      () => '허허, 물만 출렁였구나.',
      () => '화살이 물고기랑 인사하고 왔나 보군.',
      () => '아깝다! 물속이 너무 넓었나?',
      () => '방향은 좋았네. 힘 조절만 다시 해보게.',
      () => '첨벙! 소리는 일품이야.',
    ],
    timeout: [
      () => '시간 초과일세! 다음 물건을 찾아보게.',
      () => '땡! 시간은 기다려주지 않는다네.',
      () => '이런, 라운드가 끝나버렸군. 정신 차리게!',
      () => '다음엔 조금 더 서두르게나, 나무꾼들!',
      () => '시간이 다 됐어. 서둘러 서둘러!',
    ],
    start: [
      () => '연습 끝! 이제 진짜 분실물 센터를 시작하지!',
      () => '좋아, 감각을 잡았군. 진짜 라운드로 들어간다네!',
      () => '이제 장난은 끝일세. 3분 안에 최선을 다하게!',
      () => '연습은 여기까지! 진짜 금도끼를 조심하게나!',
      () => '자, 본게임 시작일세. 산신령의 물건을 찾아보게!',
    ],
  };

  const lastLineIndex = Object.create(null);

  function pickLine(name, ...args) {
    const pool = LINE_POOLS[name];
    if (!pool || pool.length === 0) return '';
    let i = Math.floor(Math.random() * pool.length);
    if (pool.length > 1 && i === lastLineIndex[name]) {
      i = (i + 1) % pool.length;
    }
    lastLineIndex[name] = i;
    return pool[i](...args);
  }

  // ---------------------------------------------------------------------------
  // Web Audio 신디사이저
  // ---------------------------------------------------------------------------
  function ensureAudio() {
    try {
      if (!audioCtx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        audioCtx = new AC();
        masterGain = audioCtx.createGain();
        masterGain.gain.value = 0.45;
        masterGain.connect(audioCtx.destination);

        const len = Math.floor(audioCtx.sampleRate * 0.6);
        noiseBuffer = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
        const data = noiseBuffer.getChannelData(0);
        for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      }
      if (audioCtx.state === 'suspended') audioCtx.resume();
      return audioCtx;
    } catch (e) {
      return null;
    }
  }

  function tone(freq, type, when, dur, peak) {
    if (!audioCtx || !masterGain) return;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, when);
    gain.gain.setValueAtTime(0.0001, when);
    gain.gain.exponentialRampToValueAtTime(peak, when + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, when + dur);
    osc.connect(gain).connect(masterGain);
    osc.start(when);
    osc.stop(when + dur + 0.03);
  }

  function noiseBurst(when, dur, type, freqStart, freqEnd, peak) {
    if (!audioCtx || !masterGain || !noiseBuffer) return;
    const src = audioCtx.createBufferSource();
    src.buffer = noiseBuffer;
    const filter = audioCtx.createBiquadFilter();
    filter.type = type;
    filter.Q.value = 1.1;
    filter.frequency.setValueAtTime(freqStart, when);
    filter.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), when + dur);
    const gain = audioCtx.createGain();
    gain.gain.setValueAtTime(0.0001, when);
    gain.gain.exponentialRampToValueAtTime(peak, when + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, when + dur);
    src.connect(filter).connect(gain).connect(masterGain);
    src.start(when);
    src.stop(when + dur + 0.03);
  }

  function startChargeSound(p) {
    ensureAudio();
    if (!audioCtx || !masterGain || p.chargeSound) return;
    const t = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(180, t);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.035, t + 0.06);
    osc.connect(gain).connect(masterGain);
    osc.start(t);
    p.chargeSound = { osc, gain };
  }

  function updateChargeSound(p) {
    if (!audioCtx || !p.chargeSound) return;
    p.chargeSound.osc.frequency.setTargetAtTime(
      185 + 620 * p.power,
      audioCtx.currentTime,
      0.035
    );
  }

  function stopChargeSound(p) {
    const s = p.chargeSound;
    if (!s) return;
    p.chargeSound = null;
    if (!audioCtx) return;
    try {
      const t = audioCtx.currentTime;
      s.gain.gain.cancelScheduledValues(t);
      s.gain.gain.setValueAtTime(Math.max(s.gain.gain.value, 0.0001), t);
      s.gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.07);
      s.osc.stop(t + 0.09);
    } catch (e) {
      // 이미 정지된 노드는 무시한다.
    }
  }

  function stopAllChargeSounds() {
    for (const p of players) stopChargeSound(p);
  }

  function playWhoosh() {
    if (!ensureAudio()) return;
    const t = audioCtx.currentTime;
    noiseBurst(t, 0.32, 'bandpass', 2100, 420, 0.2);
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(900, t);
    osc.frequency.exponentialRampToValueAtTime(280, t + 0.26);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.05, t + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.27);
    osc.connect(gain).connect(masterGain);
    osc.start(t);
    osc.stop(t + 0.3);
  }

  function playSplash() {
    if (!ensureAudio()) return;
    const t = audioCtx.currentTime;
    noiseBurst(t, 0.38, 'lowpass', 1700, 260, 0.19);
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(430, t);
    osc.frequency.exponentialRampToValueAtTime(85, t + 0.2);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.1, t + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.24);
    osc.connect(gain).connect(masterGain);
    osc.start(t);
    osc.stop(t + 0.27);
  }

  function playCorrect() {
    if (!ensureAudio()) return;
    const t = audioCtx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((f, i) => tone(f, 'triangle', t + i * 0.065, 0.75, 0.1));
    tone(1568, 'sine', t + 0.27, 0.5, 0.045);
  }

  function playAxe() {
    if (!ensureAudio()) return;
    const t = audioCtx.currentTime;

    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(900, t);
    osc.frequency.exponentialRampToValueAtTime(90, t + 0.45);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.16, t + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.52);
    osc.connect(gain).connect(masterGain);

    const lfo = audioCtx.createOscillator();
    const lfoGain = audioCtx.createGain();
    lfo.frequency.value = 17;
    lfoGain.gain.value = 45;
    lfo.connect(lfoGain).connect(osc.frequency);
    lfo.start(t);
    lfo.stop(t + 0.55);
    osc.start(t);
    osc.stop(t + 0.55);

    tone(130, 'square', t, 0.22, 0.09);
    noiseBurst(t, 0.16, 'lowpass', 900, 180, 0.22);
  }

  function playWrong() {
    if (!ensureAudio()) return;
    const t = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(320, t);
    osc.frequency.exponentialRampToValueAtTime(170, t + 0.16);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.055, t + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
    osc.connect(gain).connect(masterGain);
    osc.start(t);
    osc.stop(t + 0.22);
  }

  function playPracticeHit() {
    if (!ensureAudio()) return;
    const t = audioCtx.currentTime;
    tone(659.25, 'triangle', t, 0.25, 0.08);
    tone(987.77, 'triangle', t + 0.08, 0.3, 0.07);
  }

  // ---------------------------------------------------------------------------
  // BGM: 한국 전통 5음계 기반 8마디 루프를 Web Audio로 합성한다.
  // ---------------------------------------------------------------------------
  const BGM_VOLUME = 0.09;
  const NOTE_HZ = {
    C2: 65.41, D2: 73.42, E2: 82.41, G2: 98.0, A2: 110.0,
    C4: 261.63, D4: 293.66, E4: 329.63, G4: 392.0, A4: 440.0,
    C5: 523.25,
  };

  const MELODY = [
    'C5 . G4 A4 C5 . G4 .',
    'A4 G4 E4 G4 A4 . E4 .',
    'G4 E4 D4 E4 G4 . A4 .',
    'C5 A4 G4 E4 D4 . C4 .',
    'E4 G4 A4 C5 A4 G4 E4 .',
    'D4 E4 G4 A4 G4 E4 D4 .',
    'C4 D4 E4 G4 A4 C5 A4 .',
    'G4 E4 D4 C4 . . . .',
  ].join(' ').split(/\s+/).map((n) => (n === '.' ? 0 : NOTE_HZ[n]));

  const BASS = [
    'C2 . . G2 . C2 . G2',
    'C2 . . G2 . D2 . G2',
    'A2 . . E2 . A2 . E2',
    'G2 . . D2 . G2 . D2',
    'C2 . . G2 . C2 . G2',
    'A2 . . E2 . A2 . E2',
    'D2 . . A2 . D2 . A2',
    'G2 . . D2 . G2 . D2',
  ].join(' ').split(/\s+/).map((n) => (n === '.' ? 0 : NOTE_HZ[n]));

  const bgm = {
    playing: false,
    muted: false,
    step: 0,
    nextStepTime: 0,
    gain: null,
  };

  function setBgmVolume(value, timeConstant = 0.02) {
    if (!audioCtx || !bgm.gain) return;
    const t = audioCtx.currentTime;
    const g = bgm.gain.gain;
    g.cancelScheduledValues(t);
    g.setTargetAtTime(value, t, timeConstant);
  }

  function startBgm() {
    if (!ensureAudio() || !audioCtx) return;
    if (bgm.playing) return;

    if (!bgm.gain) {
      bgm.gain = audioCtx.createGain();
      bgm.gain.gain.value = 0;
      bgm.gain.connect(audioCtx.destination);
    }

    const t = audioCtx.currentTime;
    bgm.gain.gain.cancelScheduledValues(t);
    bgm.gain.gain.setValueAtTime(bgm.muted ? 0 : BGM_VOLUME, t);
    bgm.playing = true;
    bgm.step = 0;
    bgm.nextStepTime = t + 0.08;
  }

  function stopBgm() {
    if (!bgm.playing) return;
    bgm.playing = false;
    bgm.step = 0;
    if (!audioCtx || !bgm.gain) return;
    const t = audioCtx.currentTime;
    const g = bgm.gain.gain;
    g.cancelScheduledValues(t);
    g.setValueAtTime(g.value, t);
    g.linearRampToValueAtTime(0, t + 0.1);
  }

  function toggleBgmMute() {
    bgm.muted = !bgm.muted;
    if (bgm.playing) setBgmVolume(bgm.muted ? 0 : BGM_VOLUME, 0.015);
  }

  function playPluck(freq, when, dur) {
    if (!audioCtx || !bgm.gain) return;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq * 1.01, when);
    osc.frequency.exponentialRampToValueAtTime(freq, when + 0.055);
    gain.gain.setValueAtTime(0.0001, when);
    gain.gain.exponentialRampToValueAtTime(0.55, when + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.12, when + 0.1);
    gain.gain.exponentialRampToValueAtTime(0.0001, when + dur);
    osc.connect(gain).connect(bgm.gain);
    osc.start(when);
    osc.stop(when + dur + 0.02);
  }

  function playBass(freq, when, dur) {
    if (!audioCtx || !bgm.gain) return;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, when);
    gain.gain.setValueAtTime(0.0001, when);
    gain.gain.exponentialRampToValueAtTime(0.5, when + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.1, when + 0.12);
    gain.gain.exponentialRampToValueAtTime(0.0001, when + dur);
    osc.connect(gain).connect(bgm.gain);
    osc.start(when);
    osc.stop(when + dur + 0.02);
  }

  function updateBgm() {
    if (!bgm.playing || !audioCtx) return;

    const bpm = (game.state === 'playing' && game.totalTime <= 45) ? 135 : 120;
    const stepDur = 60 / bpm / 2;
    const now = audioCtx.currentTime;

    if (bgm.nextStepTime < now - 0.25) bgm.nextStepTime = now + 0.05;

    while (bgm.nextStepTime < now + 0.12) {
      const i = bgm.step;
      const when = bgm.nextStepTime;

      if (MELODY[i]) playPluck(MELODY[i], when, Math.min(0.55, stepDur * 1.7));
      if (BASS[i]) playBass(BASS[i], when, Math.min(0.6, stepDur * 1.9));

      bgm.step = (bgm.step + 1) % MELODY.length;
      bgm.nextStepTime += stepDur;
    }
  }

  // ---------------------------------------------------------------------------
  // 초기화 / 라운드 구성
  // ---------------------------------------------------------------------------
  function makePlayers() {
    players = PLAYER_INFO.map((info, i) => ({
      ...info,
      id: i,
      angle: 0,
      power: 0,
      charging: false,
      score: 0,
      hits: 0,
      greed: 0,
      stunTime: 0,
      cooldown: 0,
      magnetTime: 0,
      tremorTime: 0,
      invertTime: 0,
      combo: 0,
      arrows: [],
      flash: 0,
      chargeSound: null,
    }));
  }

  function buildDecor() {
    decor = [];
    for (let i = 0; i < 80; i++) {
      let x = 0;
      let y = 0;
      let tries = 0;
      do {
        x = rand(0, W);
        y = rand(0, H);
        tries++;
      } while (insidePond(x, y, 1.2) && tries < 50);
      decor.push({
        x,
        y,
        r: rand(1, 3.2),
        a: rand(0.04, 0.16),
        flower: Math.random() < 0.22,
      });
    }

    decorItems = [];
    const emojis = ['🎧', '🦆', '🥤', '🏋️', '📱', '🪓', '🧦'];
    for (const emoji of emojis) {
      const p = randomPondPoint(decorItems, 120, 90, 130);
      decorItems.push({
        emoji,
        x: p.x,
        y: p.y,
        phase: Math.random() * Math.PI * 2,
      });
    }
  }

  function isTrapItem(it) {
    return !!it.axe || it.special === 'tremor';
  }

  function ensureTrapSpacing(items) {
    const targets = items.filter((it) => it.isTarget);
    if (targets.length === 0) return;

    for (const trap of items.filter(isTrapItem)) {
      let conflict = false;
      for (const target of targets) {
        const dx = trap.baseX - target.baseX;
        const dy = (trap.baseY - target.baseY) * 1.4;
        if (Math.hypot(dx, dy) < MIN_TRAP_GAP) {
          conflict = true;
          break;
        }
      }
      if (!conflict) continue;

      const others = items.filter((it) => it !== trap);
      const p = randomPondPoint(others, 90, 70, MIN_TRAP_GAP);
      trap.baseX = p.x;
      trap.baseY = p.y;
    }
  }

  function addItem(list, def, isTarget) {
    const p = randomPondPoint(list);
    list.push({
      ...def,
      baseX: p.x,
      baseY: p.y,
      phase: Math.random() * Math.PI * 2,
      isTarget: !!isTarget,
      r: 30,
    });
  }

  function buildRound() {
    const target = pick(LOST_ITEMS);
    game.targetName = target.name;
    game.shamanLine = pickLine('intro', target.description);

    const items = [];
    const targetCount = Math.random() < 0.5 ? 1 : 2;
    for (let i = 0; i < targetCount; i++) addItem(items, target, true);

    const wrongCount = 3 + (Math.random() < 0.5 ? 0 : 1);
    const wrongPool = LOST_ITEMS.filter((t) => t.key !== target.key);
    for (let i = 0; i < wrongCount; i++) addItem(items, pick(wrongPool), false);

    const axeCount = 1 + (Math.random() < 0.5 ? 0 : 1);
    for (let i = 0; i < axeCount; i++) addItem(items, pick(AXES), false);

    const specialPool = SPECIAL_ITEMS.slice();
    const specialCount = 1 + (Math.random() < 0.5 ? 0 : 1);
    for (let i = 0; i < specialCount && specialPool.length > 0; i++) {
      const idx = Math.floor(Math.random() * specialPool.length);
      const def = specialPool.splice(idx, 1)[0];
      addItem(items, def, false);
      const added = items[items.length - 1];
      if (def.special === 'bonus') {
        added.moving = true;
        added.vx = (Math.random() < 0.5 ? -1 : 1) * rand(65, 95);
        added.vy = rand(-18, 18);
      }
    }

    game.items = items;
    ensureTrapSpacing(game.items);
  }

  function spawnPracticeTarget(list) {
    const p = randomPondPoint(list, 110, 86, 150);
    list.push({
      key: 'practice',
      name: '연습 과녁',
      emoji: '🎯',
      label: '연습 과녁',
      practice: true,
      isTarget: false,
      axe: false,
      tone: '#ffe08a',
      r: 42,
      baseX: p.x,
      baseY: p.y,
      phase: Math.random() * Math.PI * 2,
    });
  }

  function buildPracticeItems() {
    const items = [];
    for (let i = 0; i < 3; i++) spawnPracticeTarget(items);
    return items;
  }

  function beginPractice() {
    stopAllChargeSounds();
    game.state = 'practice';
    game.practiceTime = PRACTICE_TIME;
    game.phase = 'aim';
    game.phaseTimer = 0;
    game.msg = '';
    game.msgTimer = 0;
    game.shake = 0;
    game.hitFlash = 0;
    game.hammer = null;
    game.result = null;
    splashes = [];
    floaters = [];
    makePlayers();
    game.items = buildPracticeItems();
    game.shamanLine = pickLine('practiceIntro');
    keys.Space = false;
    keys.Enter = false;
    startBgm();
  }

  function finishPractice() {
    startGame();
    say(pickLine('start'), 1.7);
  }

  function startRound() {
    game.phase = 'aim';
    game.roundTime = ROUND_TIME;
    game.msg = '';
    game.msgTimer = 0;
    game.cycleTimer = 15;
    buildRound();
    for (const p of players) {
      stopChargeSound(p);
      p.stunTime = 0;
      p.cooldown = 0;
      p.magnetTime = 0;
      p.tremorTime = 0;
      p.invertTime = 0;
      p.combo = 0;
      p.charging = false;
      p.power = 0;
      p.arrows = [];
    }
  }

  function refillTarget() {
    game.round += 1;
    game.cycleTimer = 15;
    game.msg = '';
    game.msgTimer = 0;
    buildRound();
    for (const p of players) p.arrows = [];
  }

  function resetToTitle() {
    stopAllChargeSounds();
    stopBgm();
    for (const k in keys) keys[k] = false;
    game.state = 'title';
    game.totalTime = TOTAL_TIME;
    game.practiceTime = PRACTICE_TIME;
    game.round = 1;
    game.roundTime = ROUND_TIME;
    game.phase = 'aim';
    game.phaseTimer = 0;
    game.items = [];
    game.targetName = '';
    game.shamanLine = '';
    game.msg = '';
    game.msgTimer = 0;
    game.shake = 0;
    game.hitFlash = 0;
    game.hammer = null;
    game.result = null;
    game.fever = false;
    game.cycleTimer = 15;
    splashes = [];
    floaters = [];
    makePlayers();
  }

  function startGame() {
    stopAllChargeSounds();
    game.state = 'playing';
    game.totalTime = TOTAL_TIME;
    game.round = 1;
    game.phase = 'aim';
    game.phaseTimer = 0;
    game.msg = '';
    game.msgTimer = 0;
    game.shake = 0;
    game.hitFlash = 0;
    game.hammer = null;
    game.result = null;
    game.fever = false;
    game.cycleTimer = 15;
    splashes = [];
    floaters = [];
    makePlayers();
    startRound();
    keys.Space = false;
    keys.Enter = false;
    startBgm();
  }

  function endGame() {
    if (game.state === 'ending') return;
    stopAllChargeSounds();
    stopBgm();
    game.state = 'ending';
    game.phase = 'aim';
    game.msg = '';
    game.msgTimer = 0;
    game.hitFlash = 0;
    floaters = [];
    for (const p of players) {
      p.arrows = [];
      p.charging = false;
      p.power = 0;
    }
    game.result = buildResult();
  }

  function evaluatePlayer(p, winnerIds) {
    const isWinner = winnerIds.includes(p.id);

    if (isWinner && p.hits === 0) {
      return {
        title: '연못 구경꾼 대표 상',
        comment: '점수는 0점인데 1등이라니, 오늘은 연못이 모두를 평등하게 대해줬군.',
      };
    }
    if (isWinner && p.greed >= 2) {
      return {
        title: '욕심도 1등 상',
        comment: `점수는 1등이지만 도끼에 ${p.greed}번 홀렸으니, 오늘의 주인공은 욕심인가 보군.`,
      };
    }
    if (isWinner && p.hits >= 5) {
      return {
        title: '산신령 VIP 단골 인증서',
        comment: `수거 성공 ${p.hits}회! 이 정도면 연못을 통째로 집어 올릴 기세일세.`,
      };
    }
    if (isWinner) {
      return {
        title: '오늘의 연못 지배자',
        comment: `${p.score}점으로 정상을 차지했네. 내 연못이 네 솜씨를 인정하지!`,
      };
    }
    if (p.greed >= 2) {
      return {
        title: '욕심꾸러기 상',
        comment: `도끼를 ${p.greed}번이나 건졌으니, 금도끼보다 뿅망치가 더 친한 친구겠구나.`,
      };
    }
    if (p.greed === 0 && p.hits >= 3) {
      return {
        title: '청렴결백 상',
        comment: `도끼는 쳐다보지도 않고 물건만 ${p.hits}개 건졌네. 참 기특한 나무꾼일세!`,
      };
    }
    if (p.hits === 0) {
      return {
        title: '연못 구경꾼 상',
        comment: '오늘은 물구경만 실컷 했구나. 다음엔 화살이 물고기랑 인사하지 않게!',
      };
    }
    if (p.score < 0) {
      return {
        title: '금도끼에 홀린 자',
        comment: '도끼의 유혹은 달콤하지만 뿅망치는 더 아프다네. 허허.',
      };
    }
    return {
      title: '성실한 나무꾼 상',
      comment: `${p.hits}개의 물건을 묵묵히 건져 올렸군. 산신령이 그 성실함을 기억하겠네.`,
    };
  }

  function buildResult() {
    const p1 = players[0];
    const p2 = players[1];

    const winnerIds = p1.score === p2.score ? [0, 1] : [p1.score > p2.score ? 0 : 1];
    let winnerText;
    if (winnerIds.length === 2) {
      winnerText = '무승부! 두 나무꾼 모두 산신령 VIP 단골 인증서 획득!';
    } else {
      winnerText = `${playerLabel(winnerIds[0])} — 산신령 VIP 단골 인증서 획득!`;
    }

    const maxGreed = Math.max(p1.greed, p2.greed);
    const greedIds = maxGreed > 0
      ? players.filter((p) => p.greed === maxGreed).map((p) => p.id)
      : [];
    const greedText = greedIds.length
      ? `${greedIds.map(playerLabel).join(' · ')} — 욕심꾸러기 상 (금도끼 ${maxGreed}회)`
      : '이번 판엔 욕심꾸러기가 없었네! 모두 청렴결백 상!';

    const maxHits = Math.max(p1.hits, p2.hits);
    const hitIds = maxHits > 0
      ? players.filter((p) => p.hits === maxHits).map((p) => p.id)
      : [];
    const hitText = hitIds.length
      ? `${hitIds.map(playerLabel).join(' · ')} — 투호 명인 상 (${maxHits}회 명중)`
      : '아무도 목표물을 낚지 못했네... 다음 생에 다시 도전하게!';

    const evaluations = players.map((p) => evaluatePlayer(p, winnerIds));
    const totalGreed = p1.greed + p2.greed;

    let overallComment;
    if (winnerIds.length === 2) {
      overallComment = totalGreed > 0
        ? `두 나무꾼이 똑같이 연못을 휘젓고 다녔군. 공동 1등이지만 도끼 욕심 ${totalGreed}회는 감점일세!`
        : '두 나무꾼이 똑같이 연못을 휘젓고 다녔군. 오늘은 둘 다 청렴결백 VIP일세!';
    } else {
      const winner = players[winnerIds[0]];
      overallComment = totalGreed > 0
        ? `${playerLabel(winner.id)}이 ${winner.score}점으로 연못을 가장 야무지게 뒤졌네. 다만 도끼 욕심 ${totalGreed}회는 다음 정산 때 반성하게나!`
        : `${playerLabel(winner.id)}이 ${winner.score}점으로 오늘의 연못을 평정했네. 도끼에 손대지 않은 청렴함까지, 참 기특하군!`;
    }

    return {
      winnerIds, greedIds, hitIds, winnerText, greedText, hitText,
      evaluations, overallComment,
    };
  }

  // ---------------------------------------------------------------------------
  // 업데이트
  // ---------------------------------------------------------------------------
  function say(msg, duration) {
    game.msg = msg;
    game.msgTimer = duration;
  }

  function addFloater(x, y, text, color) {
    floaters.push({ x, y: y - 24, text, color, t: 0, dur: 1.15 });
  }

  function updateFloaters(dt) {
    for (const f of floaters) f.t += dt;
    floaters = floaters.filter((f) => f.t < f.dur);
  }

  function finishRound() {
    game.phase = 'resolve';
    game.phaseTimer = 1.1;
    for (const p of players) {
      stopChargeSound(p);
      p.arrows = [];
      p.charging = false;
      p.power = 0;
    }
  }

  function advanceRound() {
    if (game.totalTime <= 0) {
      endGame();
      return;
    }
    if (game.round >= TOTAL_ROUNDS) {
      endGame();
      return;
    }
    game.round += 1;
    startRound();
  }

  function aimAngle(p) {
    if (p.tremorTime <= 0) return p.angle;
    return p.angle
      + Math.sin(time * 47 + p.id * 2.3) * 0.085
      + Math.sin(time * 83 + p.id) * 0.045;
  }

  function itemPos(it) {
    const driftX = it.moving ? 3 : 12;
    const driftY = it.moving ? 2 : 8;
    return {
      x: it.baseX + Math.sin(time * 0.55 + it.phase) * driftX,
      y: it.baseY + Math.cos(time * 0.44 + it.phase * 1.6) * driftY,
    };
  }

  function updateItems(dt) {
    const insetX = POND.rx - 70;
    const insetY = POND.ry - 60;

    for (const it of game.items) {
      if (!it.moving) continue;

      let nx = it.baseX + it.vx * dt;
      let ny = it.baseY + it.vy * dt;
      const dx = (nx - POND.cx) / insetX;
      const dy = (ny - POND.cy) / insetY;
      const dist = Math.hypot(dx, dy);

      if (dist > 1) {
        const ux = dx / dist;
        const uy = dy / dist;
        const dot = it.vx * ux + it.vy * uy;
        if (dot > 0) {
          it.vx -= 2 * dot * ux;
          it.vy -= 2 * dot * uy;
        }
        nx = POND.cx + dx * insetX * 0.98;
        ny = POND.cy + dy * insetY * 0.98;
      }

      it.baseX = nx;
      it.baseY = ny;
    }
  }

  function cycleNormalItems() {
    const normals = game.items.filter((it) => !it.axe && !it.special);
    if (normals.length > 1) {
      const positions = normals.map((it) => ({ x: it.baseX, y: it.baseY }));
      const shift = 1 + Math.floor(Math.random() * (normals.length - 1));
      normals.forEach((it, i) => {
        const p = positions[(i + shift) % positions.length];
        it.baseX = p.x;
        it.baseY = p.y;
      });
    }

    const wrong = game.items.filter(
      (it) => !it.axe && !it.special && !it.isTarget
    );
    if (wrong.length > 1) {
      const defs = wrong.map((it) => ({
        key: it.key,
        name: it.name,
        emoji: it.emoji,
        label: it.label,
        description: it.description,
      }));
      const shift = 1 + Math.floor(Math.random() * (wrong.length - 1));
      wrong.forEach((it, i) => {
        Object.assign(it, defs[(i + shift) % defs.length]);
      });
    }

    ensureTrapSpacing(game.items);
  }

  function computeLanding(p) {
    const dirX = Math.sin(aimAngle(p));
    const dirY = -Math.cos(aimAngle(p));
    const dist = 110 + p.power * 527.5; // 최대 사거리 기존 대비 약 25% 증가
    const ox = p.x;
    const oy = p.y - 58;

    let x = ox + dirX * dist;
    let y = oy + dirY * dist;

    const dx = x - POND.cx;
    const dy = y - POND.cy;
    const rx = POND.rx - 46;
    const ry = POND.ry - 40;
    const r = Math.sqrt((dx / rx) ** 2 + (dy / ry) ** 2);
    if (r > 1) {
      x = POND.cx + dx / r;
      y = POND.cy + dy / r;
    }
    return { x, y };
  }

  function throwArrow(p) {
    stopChargeSound(p);
    playWhoosh();
    const land = computeLanding(p);
    p.arrows.push({
      t: 0,
      dur: ARROW_TIME,
      x0: p.x,
      y0: p.y - 58,
      x1: land.x,
      y1: land.y,
      angle: aimAngle(p),
    });
    p.cooldown = 0.3;
  }

  function resolveArrow(p, a) {
    if (game.phase !== 'aim') return;

    splashes.push({ x: a.x1, y: a.y1, t: 0 });
    playSplash();

    const rangeMul = p.magnetTime > 0 ? 1.6 : 1;
    let hit = null;
    let best = Infinity;
    for (const it of game.items) {
      const pos = itemPos(it);
      const d = Math.hypot(a.x1 - pos.x, (a.y1 - pos.y) * 1.15);
      if (d < (it.r + 16) * rangeMul && d < best) {
        best = d;
        hit = it;
      }
    }

    if (game.state === 'practice') {
      if (!hit) {
        addFloater(a.x1, a.y1, '헛방!', '#cfd8d2');
        say(pickLine('miss'), 0.9);
        return;
      }
      game.items = game.items.filter((it) => it !== hit);
      p.hits += 1;
      p.flash = 0.6;
      playPracticeHit();
      addFloater(a.x1, a.y1, '명중!', '#ffe08a');
      say(pickLine('practiceHit'), 1.0);
      if (game.items.length < 3) spawnPracticeTarget(game.items);
      return;
    }

    if (!hit) {
      p.combo = 0;
      addFloater(a.x1, a.y1, '헛방!', '#cfd8d2');
      say(pickLine('miss'), 0.9);
      return;
    }

    game.items = game.items.filter((it) => it !== hit);

    if (hit.isTarget) {
      p.combo += 1;
      const base = game.totalTime <= 45 ? 200 : 100;
      const comboBonus = p.combo === 2 ? 20 : (p.combo >= 3 ? 50 : 0);
      const gained = base + comboBonus;
      p.score += gained;
      p.hits += 1;
      p.flash = 0.6;
      playCorrect();
      addFloater(a.x1, a.y1, `+${gained}!`, '#ffe37a');
      refillTarget();
      return;
    }

    if (hit.special) {
      p.flash = 0.6;

      if (hit.special === 'magnet') {
        p.magnetTime = Math.max(p.magnetTime, 8);
        playPracticeHit();
        addFloater(a.x1, a.y1, '자석 발동!', '#8fe3ff');
        say('자석 부적 획득! 8초간 판정 범위가 1.6배!', 1.3);
      } else if (hit.special === 'bonus') {
        p.score += 150;
        playCorrect();
        addFloater(a.x1, a.y1, '+150점!', '#ffd36a');
        say('복주머니 획득! +150점 보너스!', 1.3);
      } else if (hit.special === 'tremor') {
        p.tremorTime = Math.max(p.tremorTime, 5);
        p.combo = 0;
        playWrong();
        addFloater(a.x1, a.y1, '손떨림!', '#ffb27a');
        say('미역줄기! 5초간 조준이 덜덜 떨린다!', 1.3);
      } else if (hit.special === 'invert') {
        const opponent = players[p.id === 0 ? 1 : 0];
        opponent.invertTime = Math.max(opponent.invertTime, 5);
        playPracticeHit();
        addFloater(a.x1, a.y1, '상대 조작 반전!', '#8fe38f');
        say('청개구리 부적! 상대는 5초간 좌우가 반대로 움직인다!', 1.3);
      }
      return;
    }

    if (hit.axe) {
      p.score -= 50;
      p.greed += 1;
      p.stunTime = 4;
      p.combo = 0;
      stopChargeSound(p);
      p.charging = false;
      p.power = 0;
      p.arrows = [];
      game.hammer = { player: p, t: 0 };
      game.shake = 0.7;
      game.hitFlash = 0.3;
      playAxe();
      addFloater(a.x1, a.y1, '-50!', '#ff8a8a');
      say(pickLine('axe'), 1.5);
      return;
    }

    p.cooldown = 1.5;
    p.combo = 0;
    playWrong();
    addFloater(a.x1, a.y1, '오답!', '#ff8a8a');
    say(pickLine('wrong'), 1.5);
  }

  function updatePlayer(p, dt) {
    if (p.stunTime > 0) {
      stopChargeSound(p);
      p.charging = false;
      p.power = 0;
      return;
    }
    if (game.phase !== 'aim') {
      stopChargeSound(p);
      p.charging = false;
      p.power = 0;
      return;
    }

    const leftHeld = keys[p.leftKey];
    const rightHeld = keys[p.rightKey];
    const charge = keys[p.chargeKey];
    const inverted = p.invertTime > 0;
    const left = inverted ? rightHeld : leftHeld;
    const right = inverted ? leftHeld : rightHeld;

    if (left) p.angle -= ANGLE_SPEED * dt;
    if (right) p.angle += ANGLE_SPEED * dt;
    p.angle = clamp(p.angle, -MAX_ANGLE, MAX_ANGLE);

    const ready = p.cooldown <= 0 && p.arrows.length === 0;

    if (charge && ready) {
      if (!p.charging) {
        p.charging = true;
        startChargeSound(p);
      }
      p.power = Math.min(1, p.power + dt / CHARGE_TIME);
      updateChargeSound(p);
    } else if (!charge) {
      if (p.charging && p.power > 0.03) throwArrow(p);
      else stopChargeSound(p);
      p.charging = false;
      p.power = 0;
    } else {
      stopChargeSound(p);
      p.charging = false;
      p.power = 0;
    }
  }

  function updateArrows(dt) {
    for (const p of players) {
      for (const a of p.arrows) {
        if (a.done) continue;
        a.t += dt / a.dur;
        if (a.t >= 1) {
          a.t = 1;
          a.done = true;
          resolveArrow(p, a);
        }
      }
      p.arrows = p.arrows.filter((a) => !a.done);
    }
  }

  function update(dt) {
    time += dt;

    game.msgTimer = Math.max(0, game.msgTimer - dt);
    game.shake = Math.max(0, game.shake - dt);
    game.hitFlash = Math.max(0, game.hitFlash - dt);
    if (game.hammer) {
      game.hammer.t += dt;
      if (game.hammer.t > 1.0) game.hammer = null;
    }
    for (const s of splashes) s.t += dt;
    splashes = splashes.filter((s) => s.t < 0.9);
    updateFloaters(dt);

    updateBgm();

    if (game.state === 'title') {
      if (keys.Space || keys.Enter) beginPractice();
      return;
    }

    if (game.state === 'ending') {
      if (keys.KeyR) startGame();
      return;
    }

    for (const p of players) {
      p.stunTime = Math.max(0, p.stunTime - dt);
      p.cooldown = Math.max(0, p.cooldown - dt);
      p.magnetTime = Math.max(0, p.magnetTime - dt);
      p.tremorTime = Math.max(0, p.tremorTime - dt);
      p.invertTime = Math.max(0, p.invertTime - dt);
      p.flash = Math.max(0, p.flash - dt);
    }

    if (game.state === 'practice') {
      game.practiceTime -= dt;
      for (const p of players) updatePlayer(p, dt);
      updateArrows(dt);
      if (game.practiceTime <= 0) {
        game.practiceTime = 0;
        finishPractice();
      }
      return;
    }

    if (game.phase === 'resolve') {
      game.phaseTimer -= dt;
      if (game.phaseTimer <= 0) advanceRound();
      return;
    }

    game.totalTime -= dt;

    for (const p of players) updatePlayer(p, dt);
    updateItems(dt);
    updateArrows(dt);

    if (game.totalTime <= 0) {
      game.totalTime = 0;
      endGame();
      return;
    }

    if (!game.fever && game.totalTime <= 45) {
      game.fever = true;
      say('퇴근 임박 피버 타임! 목표 점수가 2배일세!', 2.2);
    }

    game.cycleTimer -= dt;
    if (game.cycleTimer <= 0) {
      game.cycleTimer = 15;
      cycleNormalItems();
    }
  }

  // ---------------------------------------------------------------------------
  // 그리기: 배경 / 연못
  // ---------------------------------------------------------------------------
  function drawBackground() {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#18382b');
    g.addColorStop(0.62, '#122c22');
    g.addColorStop(1, '#0b1e17');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    const rg = ctx.createRadialGradient(640, 60, 30, 640, 60, 720);
    rg.addColorStop(0, 'rgba(150, 220, 170, 0.10)');
    rg.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = rg;
    ctx.fillRect(0, 0, W, H);

    for (const d of decor) {
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
      ctx.fillStyle = d.flower
        ? `rgba(255, 220, 130, ${d.a + 0.05})`
        : `rgba(180, 230, 190, ${d.a})`;
      ctx.fill();
    }
  }

  function drawLilyPad(pad) {
    ctx.save();
    ctx.translate(pad.x, pad.y);
    ctx.scale(1, 0.45);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, pad.r, 0.35, Math.PI * 2 - 0.35);
    ctx.closePath();
    ctx.fillStyle = 'rgba(92, 172, 92, 0.5)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(205, 255, 205, 0.2)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  }

  function drawPond() {
    ctx.beginPath();
    ctx.ellipse(POND.cx, POND.cy, POND.rx + 30, POND.ry + 24, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#5f6d4b';
    ctx.fill();

    ctx.beginPath();
    ctx.ellipse(POND.cx, POND.cy, POND.rx + 14, POND.ry + 11, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#7b8961';
    ctx.fill();

    const wg = ctx.createLinearGradient(0, POND.cy - POND.ry, 0, POND.cy + POND.ry);
    wg.addColorStop(0, '#4ea9c9');
    wg.addColorStop(0.45, '#2f86a9');
    wg.addColorStop(1, '#1c5d7b');
    ctx.beginPath();
    ctx.ellipse(POND.cx, POND.cy, POND.rx, POND.ry, 0, 0, Math.PI * 2);
    ctx.fillStyle = wg;
    ctx.fill();

    ctx.save();
    ctx.clip();

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.ellipse(POND.cx, POND.cy, POND.rx - 4, POND.ry - 4, 0, 0, Math.PI * 2);
    ctx.stroke();

    const left = POND.cx - POND.rx - 20;
    const right = POND.cx + POND.rx + 20;
    for (let i = 0; i < 9; i++) {
      const y = POND.cy - POND.ry + 34 + i * ((POND.ry * 2 - 68) / 8);
      ctx.beginPath();
      for (let x = left; x <= right; x += 18) {
        const yy = y + Math.sin(x * 0.016 + time * 1.1 + i * 0.7) * 3.5;
        if (x === left) ctx.moveTo(x, yy);
        else ctx.lineTo(x, yy);
      }
      ctx.strokeStyle = `rgba(255, 255, 255, ${0.05 + 0.025 * Math.abs(Math.sin(i))})`;
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    for (let i = 0; i < 18; i++) {
      const gx = POND.cx + Math.sin(i * 37.7 + time * 0.25) * POND.rx * 0.85;
      const gy = POND.cy + Math.cos(i * 19.3 + time * 0.32) * POND.ry * 0.75;
      const a = 0.12 + 0.12 * Math.sin(time * 2 + i);
      if (a > 0.02) {
        ctx.beginPath();
        ctx.ellipse(gx, gy, 5, 1.6, 0, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(255, 255, 255, ${a})`;
        ctx.fill();
      }
    }

    ctx.restore();

    for (const pad of LILY_PADS) drawLilyPad(pad);

    ctx.beginPath();
    ctx.ellipse(POND.cx, POND.cy, POND.rx, POND.ry, 0, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(8, 30, 40, 0.35)';
    ctx.lineWidth = 3;
    ctx.stroke();
  }

  // ---------------------------------------------------------------------------
  // 그리기: 아이템 / 화살 / 이펙트
  // ---------------------------------------------------------------------------
  function drawDecorItems() {
    for (const d of decorItems) {
      const x = d.x + Math.sin(time * 0.5 + d.phase) * 10;
      const y = d.y + Math.cos(time * 0.4 + d.phase) * 6;
      ctx.save();
      ctx.globalAlpha = 0.85;
      ctx.font = `48px ${EMOJI_FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(d.emoji, x, y);
      ctx.restore();
    }
  }

  function drawItem(it) {
    const pos = itemPos(it);
    const bob = Math.sin(time * 2.2 + it.phase) * 3;
    const label = it.special && it.tag ? it.tag : it.label;
    const ringR = it.practice ? 44 : 36;
    const ringColor = it.practice
      ? 'rgba(255, 224, 120, 0.95)'
      : it.axe
        ? (it.key === 'gold' ? 'rgba(255, 214, 74, 0.95)' : 'rgba(225, 232, 245, 0.95)')
        : it.special
          ? rgba(it.tone, 0.95)
          : 'rgba(255, 255, 255, 0.62)';

    ctx.save();

    ctx.beginPath();
    ctx.ellipse(pos.x, pos.y + 26, ringR, ringR * 0.39, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(4, 34, 50, 0.2)';
    ctx.fill();

    ctx.beginPath();
    ctx.ellipse(pos.x, pos.y + 26, ringR, ringR * 0.39, 0, 0, Math.PI * 2);
    ctx.setLineDash([7, 6]);
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = ringColor;
    ctx.stroke();
    ctx.setLineDash([]);

    if (it.axe || it.practice || it.special) {
      ctx.shadowColor = it.tone;
      ctx.shadowBlur = 22;
    }
    ctx.font = `${it.practice ? 52 : 46}px ${EMOJI_FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(it.emoji, pos.x, pos.y + bob);
    ctx.shadowBlur = 0;

    ctx.font = `bold 11px ${FONT}`;
    const tw = ctx.measureText(label).width;
    ctx.fillStyle = it.axe
      ? 'rgba(40, 24, 0, 0.6)'
      : it.practice
        ? 'rgba(54, 44, 0, 0.62)'
        : it.special
          ? 'rgba(18, 16, 36, 0.64)'
          : 'rgba(8, 32, 42, 0.58)';
    rr(pos.x - tw / 2 - 6, pos.y + 48, tw + 12, 18, 9);
    ctx.fill();

    ctx.fillStyle = it.axe
      ? (it.key === 'gold' ? '#ffe082' : '#e6ecf5')
      : it.practice
        ? '#ffe9a8'
        : it.special
          ? it.tone
          : '#dff3fb';
    ctx.font = `bold 11px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, pos.x, pos.y + 57);

    ctx.restore();
  }

  function drawItems() {
    const sorted = game.items.slice().sort((a, b) => itemPos(a).y - itemPos(b).y);
    for (const it of sorted) drawItem(it);
  }

  function drawSplashes() {
    for (const s of splashes) {
      // 동심원 물결 3겹
      for (let ring = 0; ring < 3; ring++) {
        const k = (s.t - ring * 0.07) / 0.9;
        if (k <= 0 || k >= 1) continue;
        const rad = 6 + k * 34 + ring * 8;
        ctx.beginPath();
        ctx.ellipse(s.x, s.y, rad, rad * 0.38, 0, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(255, 255, 255, ${0.62 * (1 - k) * (1 - ring * 0.18)})`;
        ctx.lineWidth = Math.max(1, 2.6 - ring * 0.5);
        ctx.stroke();
      }

      // 튀어 오르는 물방울
      const dk = clamp(s.t / 0.62, 0, 1);
      if (dk < 1) {
        for (let j = 0; j < 6; j++) {
          const ang = (j / 6) * Math.PI * 2 + 0.35;
          const dist = 7 + dk * 30;
          const dx = s.x + Math.cos(ang) * dist;
          const dy = s.y + Math.sin(ang) * dist * 0.4 - Math.sin(dk * Math.PI) * 20;
          ctx.beginPath();
          ctx.arc(dx, dy, Math.max(0.5, 2.6 * (1 - dk)), 0, Math.PI * 2);
          ctx.fillStyle = `rgba(220, 246, 255, ${0.72 * (1 - dk)})`;
          ctx.fill();
        }
      }
    }
  }

  function drawFloaters() {
    for (const f of floaters) {
      const k = f.t / f.dur;
      const y = f.y - k * 42;
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - k);
      ctx.font = `bold 20px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(15, 28, 22, 0.72)';
      ctx.strokeText(f.text, f.x, y);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.x, y);
      ctx.restore();
    }
  }

  function drawArrows() {
    for (const p of players) {
      for (const a of p.arrows) {
        const t = Math.min(1, a.t);
        const x = lerp(a.x0, a.x1, t);
        const yBase = lerp(a.y0, a.y1, t);
        const y = yBase - Math.sin(Math.PI * t) * 130;
        const ang = Math.atan2(a.y1 - a.y0, a.x1 - a.x0);

        ctx.save();

        ctx.beginPath();
        ctx.ellipse(x, yBase, 9, 3.5, 0, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(0, 0, 0, 0.18)';
        ctx.fill();

        ctx.translate(x, y);
        ctx.rotate(ang);
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 4;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-18, 0);
        ctx.lineTo(7, 0);
        ctx.stroke();

        ctx.fillStyle = '#fdfdfd';
        ctx.beginPath();
        ctx.moveTo(7, -5);
        ctx.lineTo(18, 0);
        ctx.lineTo(7, 5);
        ctx.closePath();
        ctx.fill();

        ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-18, 0);
        ctx.lineTo(-25, -6);
        ctx.moveTo(-18, 0);
        ctx.lineTo(-25, 6);
        ctx.stroke();

        ctx.restore();
      }
    }
  }

  // ---------------------------------------------------------------------------
  // 그리기: 나무꾼
  // ---------------------------------------------------------------------------
  function drawPlayer(p) {
    const x = p.x;
    const y = p.y;

    if (game.state === 'playing' && game.phase === 'aim' && p.stunTime <= 0) {
      const land = computeLanding(p);
      const alpha = p.charging ? 0.85 : 0.32;

      ctx.save();
      ctx.strokeStyle = rgba(p.color, alpha);
      ctx.lineWidth = 2;
      ctx.setLineDash([7, 9]);
      ctx.beginPath();
      ctx.moveTo(x, y - 58);
      ctx.lineTo(land.x, land.y);
      ctx.stroke();

      if (p.charging) {
        const aimMul = p.magnetTime > 0 ? 1.6 : 1;
        ctx.setLineDash([5, 5]);
        ctx.beginPath();
        ctx.ellipse(land.x, land.y, 34 * aimMul, 14 * aimMul, 0, 0, Math.PI * 2);
        ctx.fillStyle = rgba(p.color, 0.16);
        ctx.fill();
        ctx.strokeStyle = rgba(p.color, 0.95);
        ctx.lineWidth = 3;
        ctx.stroke();
      }
      ctx.restore();
    }

    ctx.beginPath();
    ctx.ellipse(x, y + 30, 42, 13, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(x - 27, y - 4);
    ctx.quadraticCurveTo(x - 36, y + 26, x - 25, y + 40);
    ctx.lineTo(x + 25, y + 40);
    ctx.quadraticCurveTo(x + 36, y + 26, x + 27, y - 4);
    ctx.closePath();
    ctx.fillStyle = p.color;
    ctx.fill();
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.18)';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = p.dark;
    rr(x - 27, y + 14, 54, 10, 5);
    ctx.fill();

    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(x - 29, y + 8, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x + 29, y + 8, 8, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#f6d0a6';
    ctx.beginPath();
    ctx.arc(x, y - 34, 22, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#2a2018';
    ctx.beginPath();
    ctx.arc(x, y - 38, 22, Math.PI, Math.PI * 2);
    ctx.fill();

    ctx.beginPath();
    ctx.arc(x, y - 60, 6, 0, Math.PI * 2);
    ctx.fill();

    ctx.beginPath();
    ctx.arc(x - 7, y - 34, 2.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x + 7, y - 34, 2.6, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#8a5a3a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, y - 28, 6, 0.2, Math.PI - 0.2);
    ctx.stroke();

    if (p.charging) {
      const bw = 84;
      const bx = x - bw / 2;
      const by = y - 98;
      ctx.fillStyle = 'rgba(0, 0, 0, 0.4)';
      rr(bx - 2, by - 2, bw + 4, 12, 6);
      ctx.fill();
      ctx.fillStyle = p.color;
      rr(bx, by, Math.max(2, bw * p.power), 8, 4);
      ctx.fill();
    }

    if (p.flash > 0) {
      ctx.save();
      ctx.globalAlpha = p.flash / 0.6;
      ctx.strokeStyle = '#ffe37a';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(x, y - 20, 52, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    if (p.stunTime > 0) {
      ctx.save();
      ctx.globalAlpha = 0.9;
      ctx.font = `20px ${EMOJI_FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (let i = 0; i < 3; i++) {
        const a = time * 5 + (i * Math.PI * 2) / 3;
        ctx.fillText('💫', x + Math.cos(a) * 30, y - 72 + Math.sin(a) * 9);
      }
      ctx.fillStyle = '#ffef9a';
      ctx.font = `bold 16px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText('기절!', x, y - 106);
      ctx.restore();
    }

    if (p.invertTime > 0) {
      const text = `🐸 좌우반전 ${Math.ceil(p.invertTime)}초`;
      ctx.save();
      ctx.font = `bold 11px ${FONT}`;
      const tw = ctx.measureText(text).width;
      const bw = tw + 16;
      const bh = 18;
      const bx = x - bw / 2;
      const by = p.stunTime > 0 ? y - 132 : y - 82;
      ctx.fillStyle = 'rgba(28, 70, 38, 0.86)';
      ctx.strokeStyle = 'rgba(143, 227, 143, 0.9)';
      ctx.lineWidth = 1.5;
      rr(bx, by, bw, bh, 9);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#b8f5b0';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, x, by + bh / 2 + 0.5);
      ctx.restore();
    }
  }

  function drawPlayers() {
    for (const p of players) drawPlayer(p);
  }

  function drawHammer() {
    const h = game.hammer;
    if (!h) return;

    const p = h.player;
    const t = h.t;
    const swing = Math.sin(Math.min(1, t / 0.55) * Math.PI);
    const hx = p.x + 26;
    const hy = p.y - 78 - swing * 26;

    ctx.save();
    ctx.translate(hx, hy);
    ctx.rotate(Math.sin(t * 20) * 0.5 - 0.4 * swing);
    ctx.font = `72px ${EMOJI_FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('🔨', 0, 0);
    ctx.restore();

    const k = Math.min(1, t / 0.35);
    ctx.save();
    ctx.globalAlpha = 1 - k * 0.7;
    ctx.fillStyle = '#ffe066';
    ctx.strokeStyle = 'rgba(80, 40, 0, 0.6)';
    ctx.lineWidth = 4;
    ctx.font = `bold ${30 + k * 18}px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.strokeText('뿅!', p.x + 26, p.y - 128);
    ctx.fillText('뿅!', p.x + 26, p.y - 128);
    ctx.restore();
  }

  // ---------------------------------------------------------------------------
  // 그리기: 산신령 / HUD
  // ---------------------------------------------------------------------------
  function drawShaman() {
    const x = 640;
    const y = 44;

    ctx.save();

    ctx.fillStyle = '#3f7c66';
    ctx.beginPath();
    ctx.moveTo(x - 34, y + 44);
    ctx.quadraticCurveTo(x - 26, y - 4, x, y - 10);
    ctx.quadraticCurveTo(x + 26, y - 4, x + 34, y + 44);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.2)';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = '#f2cfa6';
    ctx.beginPath();
    ctx.arc(x, y - 18, 22, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#f8f6ee';
    ctx.beginPath();
    ctx.ellipse(x, y + 2, 25, 18, 0, 0, Math.PI);
    ctx.fill();

    ctx.fillStyle = '#1f1a16';
    ctx.beginPath();
    ctx.arc(x, y - 44, 7, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#3a2a1c';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x - 8, y - 22, 4, Math.PI * 1.1, Math.PI * 1.9);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x + 8, y - 22, 4, Math.PI * 1.1, Math.PI * 1.9);
    ctx.stroke();

    ctx.fillStyle = '#5a3a28';
    ctx.beginPath();
    ctx.arc(x, y - 12, 3, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();

    if (game.state === 'playing' || game.state === 'practice') {
      const text = game.msgTimer > 0 ? game.msg : game.shamanLine;
      drawBubble(text);
    }
  }

  function drawBubble(text) {
    const bx = 316;
    const by = 104;
    const bw = 648;
    const bh = 64;

    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.28)';
    ctx.shadowBlur = 14;
    ctx.shadowOffsetY = 4;
    ctx.fillStyle = '#fffdf5';
    rr(bx, by, bw, bh, 18);
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;

    ctx.beginPath();
    ctx.moveTo(620, by + 1);
    ctx.lineTo(640, by - 16);
    ctx.lineTo(660, by + 1);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#22352c';
    ctx.font = `bold 21px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 640, by + bh / 2 + 1, bw - 44);
    ctx.restore();
  }

  function drawHudBox(x, y, w, h) {
    ctx.save();
    ctx.fillStyle = 'rgba(5, 20, 15, 0.62)';
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.lineWidth = 1.5;
    rr(x, y, w, h, 14);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  function drawPracticeHUD() {
    ctx.save();

    drawHudBox(24, 22, 200, 76);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = '#9fd3c2';
    ctx.font = `13px ${FONT}`;
    ctx.fillText('연습 시간', 40, 46);

    const leftSec = Math.max(0, Math.ceil(game.practiceTime));
    ctx.fillStyle = leftSec <= 3 ? '#ff9d7a' : '#ffe08a';
    ctx.font = `bold 30px ${FONT}`;
    ctx.fillText(`${leftSec}초`, 40, 78);

    const pct = clamp(game.practiceTime / PRACTICE_TIME, 0, 1);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
    rr(150, 62, 58, 6, 3);
    ctx.fill();
    ctx.fillStyle = leftSec <= 3 ? '#ff9d7a' : '#ffe08a';
    rr(150, 62, Math.max(2, 58 * pct), 6, 3);
    ctx.fill();

    const rx = W - 224;
    drawHudBox(rx, 22, 200, 76);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#9fd3c2';
    ctx.font = `13px ${FONT}`;
    ctx.fillText('튜토리얼', rx + 16, 46);
    ctx.fillStyle = '#ffe08a';
    ctx.font = `bold 22px ${FONT}`;
    ctx.fillText('과녁 연습', rx + 16, 78);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#d7e8dd';
    ctx.font = `bold 13px ${FONT}`;
    ctx.fillText('점수 미반영', rx + 184, 78);

    ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
    rr(rx + 16, 86, 168, 5, 2.5);
    ctx.fill();
    ctx.fillStyle = '#ffe08a';
    rr(rx + 16, 86, Math.max(2, 168 * pct), 5, 2.5);
    ctx.fill();

    ctx.restore();
  }

  function drawTopHUD() {
    if (game.state === 'practice') {
      drawPracticeHUD();
      return;
    }

    ctx.save();

    drawHudBox(24, 22, 200, 76);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = '#9fd3c2';
    ctx.font = `13px ${FONT}`;
    ctx.fillText('전체 남은 시간', 40, 46);

    const s = Math.max(0, Math.ceil(game.totalTime));
    const txt = `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
    ctx.fillStyle = game.fever ? '#ff7b7b' : '#f3f7ee';
    ctx.font = `bold 30px ${FONT}`;
    ctx.fillText(txt, 40, 78);

    const pct = clamp(game.totalTime / TOTAL_TIME, 0, 1);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
    rr(150, 62, 58, 6, 3);
    ctx.fill();
    ctx.fillStyle = game.fever ? '#ff7b7b' : '#6fd6b0';
    rr(150, 62, Math.max(2, 58 * pct), 6, 3);
    ctx.fill();

    const rx = W - 224;
    drawHudBox(rx, 22, 200, 76);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#9fd3c2';
    ctx.font = `13px ${FONT}`;
    ctx.fillText('목표', rx + 16, 46);
    ctx.fillStyle = '#f3f7ee';
    ctx.font = `bold 26px ${FONT}`;
    ctx.fillText(`#${game.round}`, rx + 16, 78);

    ctx.textAlign = 'right';
    ctx.fillStyle = game.fever ? '#ff9d7a' : '#ffd98a';
    ctx.font = `bold 15px ${FONT}`;
    const feverLeft = Math.max(0, Math.ceil(game.totalTime - 45));
    const sub = game.fever
      ? `🔥 피버 ${Math.ceil(game.totalTime)}초`
      : `피버까지 ${feverLeft}초`;
    ctx.fillText(sub, rx + 184, 78);

    const rp = game.fever
      ? clamp(game.totalTime / 45, 0, 1)
      : clamp((TOTAL_TIME - game.totalTime) / (TOTAL_TIME - 45), 0, 1);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
    rr(rx + 16, 86, 168, 5, 2.5);
    ctx.fill();
    ctx.fillStyle = game.fever ? '#ff9d7a' : '#ffd98a';
    rr(rx + 16, 86, Math.max(2, 168 * rp), 5, 2.5);
    ctx.fill();

    ctx.restore();
  }

  function drawPlayerPanel(p, x) {
    const y = 604;
    const w = 360;
    const h = 100;

    ctx.save();
    ctx.fillStyle = 'rgba(5, 20, 15, 0.72)';
    ctx.strokeStyle = rgba(p.color, 0.8);
    ctx.lineWidth = 2;
    rr(x, y, w, h, 16);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = rgba(p.color, 0.9);
    rr(x, y + 14, 5, 72, 3);
    ctx.fill();

    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';

    ctx.fillStyle = p.color;
    ctx.font = `bold 16px ${FONT}`;
    ctx.fillText(`P${p.id + 1} · ${p.name}`, x + 18, y + 24);

    ctx.fillStyle = '#f5faf5';
    ctx.font = `bold 30px ${FONT}`;
    ctx.fillText(`${p.score}`, x + 18, y + 60);

    ctx.fillStyle = '#a9cabd';
    ctx.font = `13px ${FONT}`;
    ctx.fillText(`명중 ${p.hits}회`, x + 132, y + 46);
    ctx.fillText(`금도끼 유혹 ${p.greed}회`, x + 132, y + 64);

    let status = '준비 완료';
    let color = '#9fe0c4';
    if (p.stunTime > 0) {
      status = `기절 ${p.stunTime.toFixed(1)}초`;
      color = '#ff8a8a';
    } else if (p.charging) {
      status = `차징 ${Math.round(p.power * 100)}%`;
      color = '#ffd36a';
    } else if (p.cooldown > 0) {
      status = '딜레이...';
      color = '#ffb27a';
    } else if (p.arrows.length > 0) {
      status = '화살 비행 중';
      color = '#bfe9ff';
    } else if (game.state === 'practice') {
      status = '연습 중';
      color = '#ffe08a';
    }

    ctx.textAlign = 'right';
    ctx.fillStyle = color;
    ctx.font = `bold 13px ${FONT}`;
    ctx.fillText(status, x + w - 16, y + 24);

    const barW = w - 36;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
    rr(x + 18, y + 73, barW, 6, 3);
    ctx.fill();

    const pw = p.stunTime > 0 ? 0 : p.power;
    if (pw > 0.01) {
      ctx.fillStyle = p.color;
      rr(x + 18, y + 73, Math.max(3, barW * pw), 6, 3);
      ctx.fill();
    }

    const badges = [];
    if (p.stunTime > 0) badges.push({ text: `⚡ 기절 ${Math.ceil(p.stunTime)}초`, color: '#ff8a8a' });
    if (p.tremorTime > 0) badges.push({ text: `🌿 조준 떨림 ${Math.ceil(p.tremorTime)}초`, color: '#9ff0a8' });
    if (p.magnetTime > 0) badges.push({ text: `🧲 자석 ${Math.ceil(p.magnetTime)}초`, color: '#8fe3ff' });
    if (p.invertTime > 0) badges.push({ text: `🐸 좌우반전 ${Math.ceil(p.invertTime)}초`, color: '#8fe38f' });
    if (p.combo >= 2) badges.push({ text: `🔥 ${p.combo}콤보`, color: '#ffd36a' });

    if (badges.length > 0) {
      let bx = x + 16;
      const by = y + 82;
      const bh = 16;
      ctx.font = `bold 10px ${FONT}`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';

      for (let i = 0; i < badges.length; i++) {
        const b = badges[i];
        const tw = ctx.measureText(b.text).width;
        const bw = tw + 14;

        if (bx + bw > x + w - 16) {
          const more = `+${badges.length - i}`;
          const mw = ctx.measureText(more).width + 12;
          if (bx + mw <= x + w - 16) {
            ctx.fillStyle = 'rgba(255, 255, 255, 0.10)';
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
            ctx.lineWidth = 1;
            rr(bx, by, mw, bh, 8);
            ctx.fill();
            ctx.stroke();
            ctx.fillStyle = '#d7e8dd';
            ctx.fillText(more, bx + 6, by + bh / 2 + 0.5);
          }
          break;
        }

        ctx.fillStyle = rgba(b.color, 0.16);
        ctx.strokeStyle = rgba(b.color, 0.55);
        ctx.lineWidth = 1;
        rr(bx, by, bw, bh, 8);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = b.color;
        ctx.fillText(b.text, bx + 7, by + bh / 2 + 0.5);
        bx += bw + 5;
      }
    }

    ctx.restore();
  }

  function drawBottomPanels() {
    drawPlayerPanel(players[0], 20);
    drawPlayerPanel(players[1], W - 380);

    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(230, 245, 235, 0.36)';
    ctx.font = `13px ${FONT}`;
    ctx.fillText('P1  A/D + Space        P2  ←/→ + Enter', W / 2, 692);
    ctx.restore();
  }

  function drawMuteIndicator() {
    const w = 168;
    const h = 28;
    const x = W - w - 18;
    const y = 104;

    ctx.save();
    ctx.fillStyle = 'rgba(5, 20, 15, 0.62)';
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.lineWidth = 1;
    rr(x, y, w, h, 14);
    ctx.fill();
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = bgm.muted ? '#ff9d8a' : '#bfe9d8';
    ctx.font = `bold 12px ${FONT}`;
    ctx.fillText(bgm.muted ? '🔇 BGM 음소거 (M)' : '🔊 BGM 켜짐 (M)', x + w / 2, y + h / 2 + 1);
    ctx.restore();
  }

  // ---------------------------------------------------------------------------
  // 그리기: 시작 / 엔딩 화면
  // ---------------------------------------------------------------------------
  function drawControlCard(x, y, w, h, color, title, lines) {
    ctx.save();
    ctx.fillStyle = 'rgba(10, 28, 22, 0.8)';
    ctx.strokeStyle = rgba(color, 0.8);
    ctx.lineWidth = 2;
    rr(x, y, w, h, 18);
    ctx.fill();
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = color;
    ctx.font = `bold 20px ${FONT}`;
    ctx.fillText(title, x + 24, y + 40);

    ctx.fillStyle = '#e6f2ea';
    ctx.font = `17px ${FONT}`;
    lines.forEach((ln, i) => {
      ctx.fillText(ln, x + 24, y + 82 + i * 34);
    });
    ctx.restore();
  }

  function drawTitle() {
    ctx.save();
    ctx.fillStyle = 'rgba(4, 14, 11, 0.66)';
    ctx.fillRect(0, 0, W, H);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    ctx.font = `44px ${EMOJI_FONT}`;
    ctx.fillText('🪓', 250, 96);
    ctx.fillText('🎧', 1040, 104);
    ctx.fillText('🦆', 1120, 206);
    ctx.fillText('🥤', 172, 214);

    ctx.save();
    ctx.shadowColor = 'rgba(255, 210, 90, 0.5)';
    ctx.shadowBlur = 24;
    ctx.fillStyle = '#ffe8a3';
    ctx.font = `bold 54px ${FONT}`;
    ctx.fillText('산신령의 연못', W / 2, 112);
    ctx.restore();

    ctx.fillStyle = '#fff7df';
    ctx.font = `bold 62px ${FONT}`;
    ctx.fillText('분실물 센터', W / 2, 178);

    ctx.fillStyle = '#cfe6d8';
    ctx.font = `20px ${FONT}`;
    ctx.fillText('현대인들의 분실물로 가득 찬 산신령의 연못.', W / 2, 242);
    ctx.fillText('3분 안에 산신령이 찾는 물건만 투호 화살로 낚아 올려라!', W / 2, 272);

    drawControlCard(160, 310, 440, 200, PLAYER_INFO[0].color, 'P1 · 나무꾼 1 (파란 옷)', [
      'A / D — 조준선 회전',
      'Space 길게 누르기 — 파워 충전',
      'Space 떼기 — 투호 화살 발사',
    ]);
    drawControlCard(680, 310, 440, 200, PLAYER_INFO[1].color, 'P2 · 나무꾼 2 (빨간 옷)', [
      '← / → — 조준선 회전',
      'Enter 길게 누르기 — 파워 충전',
      'Enter 떼기 — 투호 화살 발사',
    ]);

    ctx.fillStyle = '#ffcf6b';
    ctx.font = `bold 18px ${FONT}`;
    ctx.fillText('금도끼 · 은도끼를 맞추면 -50점 & 4초 기절!', W / 2, 552);

    ctx.fillStyle = '#9fc9b7';
    ctx.font = `15px ${FONT}`;
    ctx.fillText('3분 타임어택 · 목표 명중 즉시 다음 목표 · 45초 이하 피버 2배!', W / 2, 582);

    ctx.fillStyle = '#ffe08a';
    ctx.font = `15px ${FONT}`;
    ctx.fillText('시작 전 10초 연습 과녁으로 두 사람 모두 조작을 익힐 수 있습니다', W / 2, 612);

    if (Math.sin(time * 4) > -0.35) {
      ctx.fillStyle = '#ffffff';
      ctx.font = `bold 26px ${FONT}`;
      ctx.fillText('Space 또는 Enter — 10초 연습 시작', W / 2, 648);
    }

    ctx.restore();
  }

  function wrapLines(text, maxWidth, font) {
    ctx.save();
    ctx.font = font;
    const words = text.split(' ');
    const lines = [];
    let line = '';
    for (const word of words) {
      const test = line ? `${line} ${word}` : word;
      if (!line || ctx.measureText(test).width <= maxWidth) {
        line = test;
      } else {
        lines.push(line);
        line = word;
      }
    }
    if (line) lines.push(line);
    ctx.restore();
    return lines;
  }

  function drawWrappedText(text, x, y, maxWidth, lineHeight, font, color, align) {
    ctx.save();
    ctx.font = font;
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.textBaseline = 'alphabetic';
    const lines = wrapLines(text, maxWidth, font);
    lines.forEach((line, i) => {
      ctx.fillText(line, x, y + i * lineHeight);
    });
    ctx.restore();
    return lines.length;
  }

  function drawLedgerStamp(cx, cy) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-0.14);
    ctx.strokeStyle = 'rgba(170, 52, 43, 0.9)';
    ctx.fillStyle = 'rgba(170, 52, 43, 0.9)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, 40, 0, Math.PI * 2);
    ctx.stroke();
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.arc(0, 0, 32, 0, Math.PI * 2);
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `bold 13px ${FONT}`;
    ctx.fillText('산신령', 0, -8);
    ctx.fillText('확인필', 0, 10);
    ctx.restore();
  }

  function drawLedgerCard(p, x, y, w, h, evaluation, isWinner) {
    const ev = evaluation || {
      title: '성실한 나무꾼 상',
      comment: '묵묵히 연못을 지킨 것만으로도 충분히 훌륭하네.',
    };

    ctx.save();
    ctx.shadowColor = 'rgba(70, 45, 20, 0.16)';
    ctx.shadowBlur = 12;
    ctx.shadowOffsetY = 4;
    ctx.fillStyle = '#fffaf0';
    ctx.strokeStyle = '#c9b48a';
    ctx.lineWidth = 1.5;
    rr(x, y, w, h, 12);
    ctx.fill();
    ctx.stroke();
    ctx.shadowColor = 'transparent';
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;

    ctx.fillStyle = rgba(p.color, 0.85);
    rr(x, y + 12, 6, h - 24, 3);
    ctx.fill();

    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';

    ctx.fillStyle = '#4a3520';
    ctx.font = `bold 21px ${FONT}`;
    ctx.fillText(`P${p.id + 1} · ${p.name}`, x + 26, y + 36);

    if (isWinner) {
      ctx.textAlign = 'right';
      ctx.font = `24px ${EMOJI_FONT}`;
      ctx.fillText('👑', x + w - 24, y + 38);
      ctx.textAlign = 'left';
    }

    ctx.font = `bold 14px ${FONT}`;
    const tw = ctx.measureText(ev.title).width;
    const pillW = Math.min(w - 52, tw + 24);
    ctx.fillStyle = rgba(p.color, 0.13);
    ctx.strokeStyle = rgba(p.color, 0.55);
    ctx.lineWidth = 1.2;
    rr(x + 26, y + 50, pillW, 26, 13);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#3f2f1d';
    ctx.font = `bold 14px ${FONT}`;
    ctx.fillText(ev.title, x + 38, y + 68);

    ctx.fillStyle = '#3f2f1d';
    ctx.font = `bold 44px ${FONT}`;
    const scoreText = `${p.score}`;
    ctx.fillText(scoreText, x + 26, y + 124);
    const sw = ctx.measureText(scoreText).width;
    ctx.fillStyle = '#7a6040';
    ctx.font = `15px ${FONT}`;
    ctx.fillText('점', x + 34 + sw, y + 122);

    ctx.fillStyle = '#6f5a3d';
    ctx.font = `15px ${FONT}`;
    ctx.fillText(`수거 성공  ${p.hits}회`, x + 26, y + 158);
    ctx.fillText(`금도끼 피격  ${p.greed}회`, x + 26, y + 186);

    ctx.strokeStyle = 'rgba(120, 90, 50, 0.3)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x + 26, y + 204);
    ctx.lineTo(x + w - 26, y + 204);
    ctx.stroke();

    ctx.fillStyle = '#8a6a3e';
    ctx.font = `bold 12px ${FONT}`;
    ctx.fillText('산신령 한마디', x + 26, y + 226);

    drawWrappedText(
      ev.comment,
      x + 26,
      y + 250,
      w - 52,
      20,
      `14px ${FONT}`,
      '#5a4630',
      'left'
    );

    ctx.restore();
  }

  function drawEnding() {
    ctx.save();
    ctx.fillStyle = 'rgba(3, 12, 10, 0.82)';
    ctx.fillRect(0, 0, W, H);

    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.4)';
    ctx.shadowBlur = 26;
    ctx.shadowOffsetY = 10;
    ctx.fillStyle = '#f3e7c9';
    ctx.strokeStyle = '#6f5432';
    ctx.lineWidth = 2;
    rr(80, 28, 1120, 664, 14);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    ctx.save();
    ctx.strokeStyle = 'rgba(120, 90, 50, 0.08)';
    ctx.lineWidth = 1;
    for (let yy = 150; yy <= 640; yy += 28) {
      ctx.beginPath();
      ctx.moveTo(100, yy);
      ctx.lineTo(1180, yy);
      ctx.stroke();
    }
    ctx.restore();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = '#8a6a3e';
    ctx.font = `bold 16px ${FONT}`;
    ctx.fillText('산신령 분실물 센터', W / 2, 58);

    ctx.fillStyle = '#4a3520';
    ctx.font = `bold 44px ${FONT}`;
    ctx.fillText('일일 정산서', W / 2, 102);

    ctx.fillStyle = '#8a6a3e';
    ctx.font = `14px ${FONT}`;
    ctx.fillText('오늘의 연못 결산 · 3분 타임어택', W / 2, 128);

    drawLedgerStamp(1090, 92);

    const res = game.result;
    if (res) {
      drawLedgerCard(
        players[0], 140, 158, 470, 300,
        res.evaluations[0], res.winnerIds.includes(0)
      );
      drawLedgerCard(
        players[1], 670, 158, 470, 300,
        res.evaluations[1], res.winnerIds.includes(1)
      );

      ctx.textAlign = 'center';
      ctx.textBaseline = 'alphabetic';
      ctx.fillStyle = '#7a2f25';
      ctx.font = `bold 21px ${FONT}`;
      ctx.fillText(`🏆 ${res.winnerText}`, W / 2, 496);

      ctx.fillStyle = '#6f5a3d';
      ctx.font = `15px ${FONT}`;
      ctx.fillText(res.greedText, W / 2, 524);
      ctx.fillText(res.hitText, W / 2, 548);

      drawWrappedText(
        res.overallComment,
        W / 2,
        580,
        1000,
        19,
        `14px ${FONT}`,
        '#4a3520',
        'center'
      );
    }

    if (Math.sin(time * 4) > -0.35) {
      ctx.fillStyle = '#7a2f25';
      ctx.font = `bold 24px ${FONT}`;
      ctx.fillText('R 키로 다시 시작', W / 2, 652);
    }

    ctx.restore();
  }

  // ---------------------------------------------------------------------------
  // 메인 루프
  // ---------------------------------------------------------------------------
  function draw() {
    ctx.clearRect(0, 0, W, H);

    let shakeX = 0;
    let shakeY = 0;
    if (game.shake > 0) {
      const k = game.shake / 0.7;
      shakeX = (Math.random() - 0.5) * 22 * k;
      shakeY = (Math.random() - 0.5) * 14 * k;
    }

    ctx.save();
    ctx.translate(shakeX, shakeY);

    drawBackground();
    drawPond();

    if (game.state === 'playing' || game.state === 'practice') {
      drawItems();
      drawSplashes();
      drawArrows();
      drawPlayers();
      drawHammer();
      drawFloaters();
    } else if (game.state === 'title') {
      drawDecorItems();
    } else if (game.state === 'ending') {
      drawItems();
      drawPlayers();
    }

    drawShaman();
    ctx.restore();

    if (game.hitFlash > 0) {
      ctx.fillStyle = `rgba(255, 96, 64, ${0.24 * (game.hitFlash / 0.3)})`;
      ctx.fillRect(0, 0, W, H);
    }

    if (game.state === 'playing' || game.state === 'practice') {
      drawTopHUD();
      drawBottomPanels();
      drawMuteIndicator();
    } else if (game.state === 'title') {
      drawTitle();
    } else if (game.state === 'ending') {
      drawEnding();
    }
  }

  let lastTime = performance.now();

  function loop(now) {
    let dt = (now - lastTime) / 1000;
    lastTime = now;
    if (!Number.isFinite(dt) || dt < 0) dt = 0;
    dt = Math.min(dt, 0.05);

    update(dt);
    draw();
    requestAnimationFrame(loop);
  }

  makePlayers();
  buildDecor();
  requestAnimationFrame(loop);
})();
