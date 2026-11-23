/* =========================================================
   🎤 발음 챌린지 (Word Pronunciation Game)
   - p5.js + Web Speech API (브라우저 음성인식)
   - 메인 화면에서 카테고리(학용품 / 도시 / 음식)를 고르고
     총 5단계, 단어를 하나씩 발음하며 진행한다.
   - ml5 SpeechCommands18w는 영어 18단어만 지원해서
     한국어 단어는 Web Speech API로 인식합니다.
   ---------------------------------------------------------
   크롬(Chrome)에서 실행하고, 마이크 권한을 허용하세요.
   T 키 : 마이크 없이 통과 (테스트용)
   R 키 : 카테고리 선택 화면으로
   ========================================================= */

// ---------- 1. 게임 데이터 ----------
// 카테고리별 단어 풀: 매 판마다 5개를 랜덤으로 뽑아 5단계로 진행한다.
const CATEGORIES = [
  {
    id: 'school',
    name: '학용품',
    emoji: '✏️',
    bg: '#EAF2FF',
    accent: '#3B82F6',
    words: [
      { word: '연필',     emoji: '✏️' },
      { word: '볼펜',     emoji: '🖊️' },
      { word: '크레파스', emoji: '🖍️' },
      { word: '자',       emoji: '📏' },
      { word: '가위',     emoji: '✂️' },
      { word: '공책',     emoji: '📓' },
      { word: '책가방',   emoji: '🎒' },
      { word: '교과서',   emoji: '📖' },
      { word: '압정',     emoji: '📌' },
      { word: '클립',     emoji: '📎' },
      { word: '계산기',   emoji: '🧮' },
      { word: '지구본',   emoji: '🌍' },
      { word: '붓',       emoji: '🖌️' },
      { word: '물감',     emoji: '🎨' },
      { word: '스케치북', emoji: '📒' }
    ]
  },
  {
    id: 'city',
    name: '도시',
    emoji: '🏙️',
    bg: '#EAF7F1',
    accent: '#10B981',
    words: [
      { word: '서울', emoji: '🏙️' },
      { word: '부산', emoji: '🌊' },
      { word: '인천', emoji: '✈️' },
      { word: '대구', emoji: '🏞️' },
      { word: '대전', emoji: '🔬' },
      { word: '광주', emoji: '🎨' },
      { word: '울산', emoji: '🏭' },
      { word: '수원', emoji: '🏯' },
      { word: '경주', emoji: '🏛️' },
      { word: '전주', emoji: '🥢' },
      { word: '제주', emoji: '🌴' },
      { word: '춘천', emoji: '🛶' },
      { word: '강릉', emoji: '☕' },
      { word: '여수', emoji: '🌉' },
      { word: '포항', emoji: '⚓' }
    ]
  },
  {
    id: 'food',
    name: '음식',
    emoji: '🍽️',
    bg: '#FFF0E6',
    accent: '#F97316',
    words: [
      { word: '김치',       emoji: '🥬' },
      { word: '비빔밥',     emoji: '🍚' },
      { word: '불고기',     emoji: '🥩' },
      { word: '떡볶이',     emoji: '🌶️' },
      { word: '라면',       emoji: '🍜' },
      { word: '김밥',       emoji: '🍙' },
      { word: '삼겹살',     emoji: '🥓' },
      { word: '치킨',       emoji: '🍗' },
      { word: '피자',       emoji: '🍕' },
      { word: '햄버거',     emoji: '🍔' },
      { word: '짜장면',     emoji: '🍝' },
      { word: '만두',       emoji: '🥟' },
      { word: '순두부찌개', emoji: '🍲' },
      { word: '카레',       emoji: '🍛' },
      { word: '아이스크림', emoji: '🍦' }
    ]
  }
];

// 발음이 비슷하게 인식될 수 있는 표현을 추가로 허용
const ALIASES = {
  '크레파스': ['크레용'],
  '스케치북': ['스케치 북'],
  '비빔밥': ['비빈밥'],
  '떡볶이': ['떡볶기', '떡복이'],
  '삼겹살': ['삼겹살', '삼겹사'],
  '아이스크림': ['아이스 크림', '아이스크림'],
  '순두부찌개': ['순두부찌게'],
  '짜장면': ['자장면'],
  '경주': ['경주시'],
  '춘천': ['춘천시']
};

const ROUNDS = 5;   // 총 단계 수

// ---------- 2. 상태 변수 ----------
const DW = 900;          // 디자인 기준 너비
const DH = 700;          // 디자인 기준 높이
let sc = 1, ox = 0, oy = 0;

let selectedCategory = null;   // 선택한 카테고리
let lineup = [];               // 이번 판 단어 5개 (매 판 랜덤)
let state = 'intro';           // intro | listen | success | done
let stageIndex = 0;
let attempts = 0;        // 현재 단계 시도 횟수
let totalAttempts = 0;   // 전체 시도 횟수 (별점 계산)
let stageTries = [];     // 단계별 시도 횟수 기록
let lastHeard = '';      // 마지막으로 들린 말
let statusMsg = '';      // 화면 아래 안내 문구
let errorMsg = '';       // 마이크 오류 안내

let gameStartMs = 0;
let gameEndMs = 0;
let successAt = 0;
let lastOneShot = false;

// 문 전환 모션
let door = null;
const DOOR_CLOSE_MS = 430;
const DOOR_OPEN_MS = 680;

// 음성인식
let recognition = null;
let recognitionSupported = false;
let wantListening = false;   // 사용자가 듣기를 원하는 상태
let micBlocked = false;      // 마이크 권한 거부/오류 상태
let restartTimer = null;

// 연출
let confetti = [];
let sparkles = [];

// ---------- 3. 레이아웃 (디자인 좌표) ----------
const CARD = { x: 120, y: 120, w: 660, h: 440 };
const BTN_MIC = { x: 356, y: 446, w: 270, h: 82 };
const BTN_SPEAK = { x: 262, y: 449, w: 76, h: 76 };
const BTN_NEXT = { x: 330, y: 470, w: 240, h: 66 };
const BTN_RESTART = { x: 300, y: 508, w: 300, h: 62 };
const BTN_HOME = { x: 24, y: 26, w: 84, h: 38 };
const BTN_PRACTICE = { x: 330, y: 530, w: 240, h: 30 };

// 카테고리 카드 3개 (가로 배치)
const CAT_CARD_W = 220;
const CAT_CARD_H = 265;
const CAT_CARD_Y = 228;
const CAT_CARD_GAP = 30;

function category() {
  return selectedCategory || CATEGORIES[0];
}

function catCardRect(i) {
  const totalW = CAT_CARD_W * CATEGORIES.length + CAT_CARD_GAP * (CATEGORIES.length - 1);
  const startX = (DW - totalW) / 2;
  return {
    x: startX + i * (CAT_CARD_W + CAT_CARD_GAP),
    y: CAT_CARD_Y,
    w: CAT_CARD_W,
    h: CAT_CARD_H
  };
}

// ---------- 3-1. 랜덤 단어 뽑기 ----------
function chooseLineup(cat) {
  const pool = cat.words.slice();
  // 피셔-예이츠 셔플
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, ROUNDS);
}

function currentItem() {
  return lineup[stageIndex] || lineup[0] || { word: '', emoji: '❓' };
}

// 단어를 음절로 끊어 힌트 문장 만들기: 포도 -> "포 + 도, 2박자로 말해보세요."
function makeHint(word) {
  const parts = Array.from(word);
  if (parts.length <= 1) return `'${word}' 한 글자예요. 짧고 또렷하게!`;
  return parts.join(' + ') + `, ${parts.length}박자로 말해보세요.`;
}

function variantsOf(word) {
  return [word].concat(ALIASES[word] || []);
}

// ---------- 4. 준비 ----------
function setup() {
  createCanvas(windowWidth, windowHeight);
  textAlign(CENTER, CENTER);
  updateScale();
  setupRecognition();
  resetGame();
  hideBootOverlay();
}

// index.html의 로딩 화면을 닫는다
function hideBootOverlay() {
  const boot = document.getElementById('boot');
  if (!boot) return;
  boot.classList.add('hide');
  setTimeout(() => boot.remove(), 500);
}

function resetGame() {
  stageIndex = 0;
  attempts = 0;
  totalAttempts = 0;
  stageTries = [];
  lastHeard = '';
  errorMsg = '';
  statusMsg = '';
  micBlocked = false;
  confetti = [];
  sparkles = [];
  gameStartMs = 0;
  gameEndMs = 0;
  selectedCategory = null;
  lineup = [];
  door = null;
  state = 'intro';
  stopListening();
}

// 카테고리 선택 화면으로 돌아가기
function goHome() {
  stopListening();
  confetti = [];
  sparkles = [];
  door = null;
  selectedCategory = null;
  lineup = [];
  stageIndex = 0;
  attempts = 0;
  statusMsg = '';
  errorMsg = '';
  state = 'intro';
}

function updateScale() {
  sc = Math.min(windowWidth / DW, windowHeight / DH);
  ox = (windowWidth - DW * sc) / 2;
  oy = (windowHeight - DH * sc) / 2;
}

function windowResized() {
  resizeCanvas(windowWidth, windowHeight);
  updateScale();
}

// ---------- 5. 음성인식 설정 ----------
function setupRecognition() {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) {
    recognitionSupported = false;
    return;
  }
  recognitionSupported = true;
  recognition = new SR();
  recognition.lang = 'ko-KR';
  recognition.continuous = true;
  recognition.interimResults = true;
  recognition.maxAlternatives = 5;

  recognition.onresult = onSpeechResult;

  recognition.onerror = (e) => {
    if (e.error === 'not-allowed' || e.error === 'service-not-allowed') {
      wantListening = false;
      micBlocked = true;
      statusMsg = 'T 키로 다음 단계로 넘어갈 수 있어요.';
      errorMsg = '마이크 권한이 필요해요. 주소창의 마이크 아이콘에서 허용해 주세요.';
    } else if (e.error === 'no-speech') {
      statusMsg = '소리가 잘 안 들렸어요. 조금 크게 말해볼까요?';
    } else if (e.error === 'audio-capture') {
      errorMsg = '마이크를 찾을 수 없어요. 마이크 연결을 확인해 주세요.';
    }
  };

  recognition.onend = () => {
    // 크롬은 침묵하면 자동으로 끝나므로, 계속 듣기 상태면 다시 켠다.
    if (wantListening && state === 'listen') {
      clearTimeout(restartTimer);
      restartTimer = setTimeout(() => {
        if (wantListening && state === 'listen') startRecognition();
      }, 250);
    }
  };
}

function startRecognition() {
  if (!recognitionSupported) {
    errorMsg = '이 브라우저는 음성인식을 지원하지 않아요. 크롬을 사용해 주세요.';
    return;
  }
  try {
    recognition.start();
  } catch (e) {
    // 이미 켜져 있는 경우는 무시
  }
}

function stopListening() {
  wantListening = false;
  clearTimeout(restartTimer);
  if (recognition) {
    try { recognition.abort(); } catch (e) {}
  }
}

function beginListening() {
  if (micBlocked || !recognitionSupported) {
    wantListening = false;
    statusMsg = '마이크를 사용할 수 없어요. T 키로 다음 단계로 넘어갈 수 있어요.';
    return;
  }
  wantListening = true;
  errorMsg = '';
  statusMsg = '듣고 있어요. 단어를 말해보세요!';
  startRecognition();
}

// ---------- 6. 인식 결과 처리 ----------
function onSpeechResult(ev) {
  if (state !== 'listen') return;

  const stage = currentItem();
  let finalText = '';

  for (let i = ev.resultIndex; i < ev.results.length; i++) {
    const res = ev.results[i];
    const alts = [];
    for (let j = 0; j < res.length; j++) alts.push(res[j].transcript || '');

    // 중간 결과라도 정답이면 바로 성공 처리
    if (alts.some(t => matches(t, stage))) {
      lastHeard = alts[0].trim();
      handleSuccess();
      return;
    }
    if (res.isFinal) finalText = (alts[0] || '').trim() || finalText;
  }

  if (finalText) {
    lastHeard = finalText;
    handleMiss(finalText);
  }
}

function normalize(s) {
  return (s || '').replace(/[\s.,!?~·'"()]/g, '').toLowerCase();
}

// 뒤에 붙는 조사/어미 (이것만 붙어 있으면 같은 단어로 본다)
const ENDINGS = [
  '입니다', '이에요', '예요', '이야', '이라고', '라고', '이랑', '랑',
  '은', '는', '이', '가', '을', '를', '의', '에', '도', '만', '요'
];

function stripEndings(s) {
  // 조사/어미를 최대 두 번까지만 떼어 본다 (단어 끝 글자를 지우지 않도록)
  const out = [s];
  let base = s;
  for (let i = 0; i < 2; i++) {
    let next = null;
    for (const e of ENDINGS) {
      if (base.length > e.length && base.endsWith(e)) {
        next = base.slice(0, -e.length);
        break;
      }
    }
    if (!next) break;
    out.push(next);
    base = next;
  }
  return out;
}

// 정답 판정: 정확히 그 단어이거나, 조사/어미만 붙은 경우만 정답.
// (예: "연필" 정답에 "색연필"처럼 다른 말이 섞이면 오답)
function matches(text, stage) {
  const t = normalize(text);
  if (!t) return false;
  return variantsOf(stage.word).some(v => {
    const n = normalize(v);
    if (!n) return false;
    return stripEndings(t).includes(n);
  });
}

// 정답 단어가 들어 있긴 하지만 다른 말이 섞인 경우 (안내 문구용)
function containsAnswer(text, stage) {
  const t = normalize(text);
  return variantsOf(stage.word).some(v => {
    const n = normalize(v);
    return n.length > 0 && t.includes(n);
  });
}

function handleSuccess() {
  stopListening();
  state = 'success';
  successAt = millis();
  lastOneShot = attempts === 0;
  attempts = Math.max(attempts, 1);
  totalAttempts += attempts;
  stageTries[stageIndex] = attempts;
  spawnConfetti();
  sparkles = [];
  for (let i = 0; i < 24; i++) {
    const a = random(TWO_PI);
    sparkles.push({
      x: 450, y: 300,
      vx: Math.cos(a) * random(2, 7),
      vy: Math.sin(a) * random(2, 7),
      r: random(3, 8),
      life: 255
    });
  }
  playChime();
}

function handleMiss(heard) {
  attempts++;
  const stage = currentItem();
  if (containsAnswer(heard, stage)) {
    statusMsg = `"${heard}" 로 들었어요. ‘${stage.word}’ 하나만 또렷하게 말해보세요!`;
    return;
  }
  if (attempts === 1) {
    statusMsg = `"${heard}" 로 들었어요. 다시 한 번!`;
  } else if (attempts === 2) {
    statusMsg = `"${heard}" 로 들었어요. ${makeHint(stage.word)}`;
  } else {
    statusMsg = `"${heard}" 로 들었어요. ${makeHint(stage.word)}`;
  }
}

// ---------- 7. 버튼 동작 ----------
function startGame(cat, practice) {
  resetGame();
  selectedCategory = cat;
  lineup = chooseLineup(cat);    // 선택한 카테고리에서 랜덤 5개
  state = 'listen';
  stageIndex = 0;
  attempts = 0;
  totalAttempts = 0;
  gameStartMs = millis();
  lastHeard = '';
  if (practice) {
    micBlocked = true;
    wantListening = false;
    statusMsg = '마이크 없이 연습 중이에요. T 키로 다음 단계로!';
  } else {
    statusMsg = '듣고 있어요. 단어를 말해보세요!';
    beginListening();
  }
}

function nextStage() {
  if (stageIndex >= ROUNDS - 1) {
    stopListening();
    state = 'done';
    gameEndMs = millis();
    playFanfare();
    spawnConfetti();
    return;
  }
  stageIndex++;
  attempts = 0;
  lastHeard = '';
  state = 'listen';
  statusMsg = '듣고 있어요. 단어를 말해보세요!';
  beginListening();
}

// ---------- 8. 그리기 ----------
function draw() {
  updateDoor();

  const stage = currentItem();
  const cat = category();
  const targetBg = state === 'intro' ? [255, 248, 240] :
    state === 'done' ? [240, 250, 245] : hexToRgb(cat.bg);

  background(lerpColor(color(255, 250, 244), color(...targetBg), 0.9));

  push();
  translate(ox, oy);
  scale(sc);

  // 문이 열릴 때 살짝 안으로 들어가는 카메라 줌
  let zoom = 1;
  if (door && door.phase === 'open') {
    const prog = constrain((millis() - door.phaseStart) / DOOR_OPEN_MS, 0, 1);
    zoom = 1.06 - 0.06 * easeInOutCubic(prog);
  }

  updateConfetti();
  updateSparkles();

  push();
  translate(DW / 2, DH / 2);
  scale(zoom);
  translate(-DW / 2, -DH / 2);

  if (state === 'intro') drawIntro();
  else if (state === 'done') {
    drawConfetti();   // 결과 카드 뒤로 지나가게
    drawDone();
  } else {
    drawHeader(cat);
    drawCard(cat, stage);
    drawFooter();
  }

  drawSparkles();
  if (state !== 'done') drawConfetti();
  pop();

  // 문 전환 모션은 맨 위에 그린다
  drawDoorTransition();

  pop();
}

// ---------- 8-1. 문 열고 들어가는 전환 모션 ----------
function easeInOutCubic(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function startDoorTransition() {
  if (door) return;
  stopListening();
  door = { phase: 'close', phaseStart: millis(), switched: false };
  playWhoosh();
}

function updateDoor() {
  if (!door) return;
  const elapsed = millis() - door.phaseStart;

  if (door.phase === 'close' && elapsed >= DOOR_CLOSE_MS) {
    // 문이 완전히 닫힌 순간 다음 단계로 교체
    if (!door.switched) {
      door.switched = true;
      nextStage();
    }
    door.phase = 'pause';
    door.phaseStart = millis();
  } else if (door.phase === 'pause' && elapsed >= 140) {
    door.phase = 'open';
    door.phaseStart = millis();
    playDoorOpen();
  } else if (door.phase === 'open' && elapsed >= DOOR_OPEN_MS) {
    door = null;
  }
}

function drawDoorTransition() {
  if (!door) return;

  const dur = door.phase === 'close' ? DOOR_CLOSE_MS : DOOR_OPEN_MS;
  const prog = constrain((millis() - door.phaseStart) / dur, 0, 1);

  // slide: 0 = 활짝 열림(화면 밖), 1 = 완전히 닫힘
  let slide;
  if (door.phase === 'close') slide = easeInOutCubic(prog);
  else if (door.phase === 'pause') slide = 1;
  else slide = 1 - easeInOutCubic(prog);

  const half = DW / 2;

  // 문틈 사이로 새어 나오는 빛 (부드러운 그라데이션)
  if (slide < 0.98) {
    const openAmount = 1 - slide;
    // 문이 거의 다 열리면 빛이 서서히 사라져 팝(pop)이 없도록
    const fade = constrain(slide / 0.35, 0, 1);
    const glowW = 60 + openAmount * 300;
    const ctx = drawingContext;
    const g = ctx.createLinearGradient(DW / 2 - glowW, 0, DW / 2 + glowW, 0);
    g.addColorStop(0, 'rgba(255,246,214,0)');
    g.addColorStop(0.42, `rgba(255,248,224,${0.30 * openAmount * fade})`);
    g.addColorStop(0.5, `rgba(255,252,236,${0.48 * openAmount * fade})`);
    g.addColorStop(0.58, `rgba(255,248,224,${0.30 * openAmount * fade})`);
    g.addColorStop(1, 'rgba(255,246,214,0)');
    ctx.fillStyle = g;
    ctx.fillRect(DW / 2 - glowW, 0, glowW * 2, DH);

    // 가운데 은은한 빛줄기
    noStroke();
    fill(255, 250, 228, 120 * openAmount * fade);
    rect(DW / 2 - 2, 0, 4, DH);
  }

  if (slide < 0.005) return;

  // 왼쪽 문 / 오른쪽 문
  drawDoorLeaf(half * (slide - 1), 0, half, DH, false, slide);
  drawDoorLeaf(DW - half * slide, 0, half, DH, true, slide);

  // 닫혔을 때 문틈 어둡게
  if (slide > 0.9) {
    noStroke();
    fill(45, 30, 20, 90 * (slide - 0.9) * 10);
    rect(DW / 2 - 2, 0, 4, DH);
  }

  // 문틀 (화면 가장자리)
  noFill();
  stroke('#3A2113');
  strokeWeight(24);
  rect(-12, -12, DW + 24, DH + 24);
  stroke('#8A5A33');
  strokeWeight(3);
  rect(6, 6, DW - 12, DH - 12);
  noStroke();

  // 바닥 문턱
  fill('#33200F');
  rect(0, DH - 16, DW, 16);
  fill(255, 236, 200, 40);
  rect(0, DH - 18, DW, 3);
  noStroke();
}

function drawDoorLeaf(x, y, w, h, isRight, slide) {
  // 나무 질감(세로 그라데이션)
  const mid = color('#A9713F');
  const light = color('#C08B55');
  const bands = 16;
  noStroke();
  for (let i = 0; i < bands; i++) {
    const t = i / (bands - 1);
    const c = t < 0.5
      ? lerpColor(mid, light, t * 2)
      : lerpColor(light, mid, (t - 0.5) * 2);
    fill(c);
    rect(x, y + (h * i) / bands, w, h / bands + 1);
  }

  // 바깥 테두리
  noFill();
  stroke('#5A361F');
  strokeWeight(7);
  rect(x + 3, y + 3, w - 6, h - 6);
  noStroke();

  // 나무결 (세로 결)
  stroke(92, 56, 30, 20);
  strokeWeight(2);
  for (let i = 0; i < 7; i++) {
    const gx = x + w * ((i + 0.5) / 7);
    line(gx, y + 12, gx + (i % 2 ? 7 : -6), y + h - 12);
  }
  noStroke();

  // 문 패널(몰딩) 2개
  const insetW = w * 0.62;
  const insetX = x + (w - insetW) / 2;
  fill('#8B5A32');
  rect(insetX, h * 0.10, insetW, h * 0.33, 10);
  rect(insetX, h * 0.55, insetW, h * 0.33, 10);

  fill(255, 230, 200, 26);
  rect(insetX + 4, h * 0.10 + 4, insetW - 8, 8, 4);
  rect(insetX + 4, h * 0.55 + 4, insetW - 8, 8, 4);

  // 문손잡이 (문틈 쪽 = 가운데)
  const knobX = isRight ? x + 26 : x + w - 26;
  const knobY = h * 0.52;
  fill(60, 45, 30, 60);
  circle(knobX + 2, knobY + 3, 22);
  fill('#E8C36A');
  circle(knobX, knobY, 20);
  fill('#FFF0BE');
  circle(knobX - 3, knobY - 3, 8);

  // 문이 닫힐수록 생기는 그림자
  fill(0, 0, 0, 30 * slide);
  rect(x, y, w, h);
}

// ---------- 인트로: 카테고리 선택 ----------
function drawIntro() {
  const m = { x: (mouseX - ox) / sc, y: (mouseY - oy) / sc };

  noStroke();
  fill('#2F2A3F');
  textStyle(BOLD);
  textSize(46);
  text('무엇을 말해볼까요?', 450, 122);

  fill('#7A7288');
  textStyle(NORMAL);
  textSize(19);
  text('카테고리를 고르면 단어 5개가 랜덤으로 나와요', 450, 174);

  // 카테고리 카드 3개
  for (let i = 0; i < CATEGORIES.length; i++) {
    const cat = CATEGORIES[i];
    const r = catCardRect(i);
    drawCategoryCard(cat, r, hitRect(m, r));
  }

  // 마이크 없이 연습
  const hoverPractice = hitRect(m, BTN_PRACTICE);
  fill(hoverPractice ? '#6B6478' : '#B9B2C4');
  textSize(14);
  text('마이크 없이 연습하기 (T 키)', 450, BTN_PRACTICE.y + 15);

  // 오류 / 안내
  if (errorMsg) {
    fill('#E0524B');
    textSize(14);
    text(errorMsg, 450, 600);
  } else if (!recognitionSupported) {
    fill('#E0524B');
    textSize(14);
    text('음성인식을 지원하지 않는 브라우저예요. 크롬에서 열어 주세요.', 450, 600);
  } else {
    fill('#A39BAF');
    textSize(14);
    text('카테고리를 누르면 마이크 권한을 요청해요. "허용"을 눌러 주세요.', 450, 600);
  }

  fill('#B9B2C4');
  textSize(13);
  text('한 단계씩 차례로 · 총 5단계', 450, 648);
}

function drawCategoryCard(cat, r, hover) {
  const accent = color(cat.accent);

  // 그림자 (호버 시 살짝 떠오름)
  noStroke();
  fill(60, 50, 90, hover ? 26 : 16);
  rect(r.x + 3, r.y + (hover ? 10 : 6), r.w, r.h, 28);

  fill(255, 255, 255, 250);
  rect(r.x, r.y - (hover ? 4 : 0), r.w, r.h, 28);

  // 상단 컬러 바
  fill(accent);
  rect(r.x + 28, r.y - (hover ? 4 : 0) + 0, r.w - 56, 6, 3);

  // 이모지
  textSize(64);
  text(cat.emoji, r.x + r.w / 2, r.y + 82 - (hover ? 4 : 0));

  // 이름
  fill('#2F2A3F');
  textStyle(BOLD);
  textSize(28);
  text(cat.name, r.x + r.w / 2, r.y + 150 - (hover ? 4 : 0));

  // 단계 수
  fill(accent);
  textStyle(NORMAL);
  textSize(14);
  text('5단계', r.x + r.w / 2, r.y + 184 - (hover ? 4 : 0));

  // 예시 단어
  fill('#A39BAF');
  textSize(13);
  const sample = cat.words.slice(0, 3).map(w => w.word).join(' · ');
  text(sample, r.x + r.w / 2, r.y + 218 - (hover ? 4 : 0));

  // 선택 표시
  fill(accent);
  textSize(13);
  text(hover ? '▶  시작!' : '눌러서 시작', r.x + r.w / 2, r.y + 244 - (hover ? 4 : 0));
}

// ---------- 헤더(진행도) ----------
function drawHeader(cat) {
  const accent = color(cat.accent);

  // 홈 버튼
  noStroke();
  fill(255, 255, 255, 235);
  rect(BTN_HOME.x, BTN_HOME.y, BTN_HOME.w, BTN_HOME.h, 19);
  fill('#6B6478');
  textStyle(BOLD);
  textSize(15);
  text('← 홈', BTN_HOME.x + BTN_HOME.w / 2, BTN_HOME.y + BTN_HOME.h / 2 + 1);

  // 제목
  noStroke();
  fill('#4A4356');
  textStyle(BOLD);
  textSize(21);
  text(`${cat.emoji} ${cat.name} 발음 챌린지`, 450, 48);

  // 5개 진행 점
  const gap = 46;
  const startX = 450 - gap * (ROUNDS - 1) / 2;
  for (let i = 0; i < ROUNDS; i++) {
    const x = startX + gap * i;
    const cleared = i < stageIndex || (i === stageIndex && state === 'success');
    const current = i === stageIndex;

    if (cleared) {
      fill('#4CC38A');
      circle(x, 92, 30);
      fill(255);
      textStyle(BOLD);
      textSize(16);
      text('✓', x, 92);
    } else if (current) {
      fill(255);
      stroke(accent);
      strokeWeight(3);
      circle(x, 92, 32);
      noStroke();
      fill(accent);
      circle(x, 92, 16);
    } else {
      fill(226, 221, 233);
      circle(x, 92, 28);
    }

    // 점 사이 연결선
    if (i < ROUNDS - 1) {
      stroke(cleared ? '#4CC38A' : '#E2DDE9');
      strokeWeight(3);
      line(x + 18, 92, x + gap - 18, 92);
      noStroke();
    }
  }
}

// ---------- 메인 카드 ----------
function drawCard(cat, stage) {
  const accent = color(cat.accent);

  // 그림자 + 카드
  noStroke();
  fill(60, 50, 90, 18);
  rect(CARD.x + 4, CARD.y + 8, CARD.w, CARD.h, 34);
  fill(255, 255, 255, 245);
  rect(CARD.x, CARD.y, CARD.w, CARD.h, 34);

  // 단계 표시
  fill(255);
  stroke(accent);
  strokeWeight(2);
  rect(CARD.x + 30, CARD.y + 26, 116, 38, 19);
  noStroke();
  fill(accent);
  textStyle(BOLD);
  textSize(17);
  text(`${stageIndex + 1}단계 / 5`, CARD.x + 88, CARD.y + 45);

  // 시도 횟수
  fill('#A39BAF');
  textStyle(NORMAL);
  textSize(15);
  textAlign(RIGHT, CENTER);
  text(`시도 ${attempts}회`, CARD.x + CARD.w - 30, CARD.y + 45);
  textAlign(CENTER, CENTER);

  // 단어 이모지 / 단어 / 힌트 (성공 화면에서는 가린다)
  if (state !== 'success') {
    textSize(128);
    text(stage.emoji, 450, 265);

    fill('#2F2A3F');
    textStyle(BOLD);
    const n = Array.from(stage.word).length;
    textSize(n <= 2 ? 66 : n === 3 ? 60 : n === 4 ? 52 : n === 5 ? 46 : 38);
    text(stage.word, 450, 385);

    const syl = makeHint(stage.word).split(',')[0];
    fill('#A39BAF');
    textStyle(NORMAL);
    textSize(15);
    text(syl, 450, 425);
  }

  if (state === 'listen') {
    // 듣기 중 펄스
    if (wantListening) {
      const p = (sin(frameCount * 0.08) + 1) / 2;
      noFill();
      stroke(accent.levels[0], accent.levels[1], accent.levels[2], 70 - p * 50);
      strokeWeight(3);
      rect(BTN_MIC.x - 8 - p * 10, BTN_MIC.y - 8 - p * 10,
        BTN_MIC.w + 16 + p * 20, BTN_MIC.h + 16 + p * 20, 48 + p * 10);
      noStroke();
    }
    drawSpeakButton(cat);
    drawButton(BTN_MIC, micBlocked ? '#B9B2C4' : cat.accent, '#FFFFFF',
      micBlocked ? '🔇 마이크 다시 켜기' : (wantListening ? '● 듣는 중...' : '🎤 말하기'), 21);

    // 마지막으로 들린 말
    fill('#B9B2C4');
    textSize(15);
    if (lastHeard) text(`들은 말: "${lastHeard}"`, 450, 544);
    else text('마이크에 대고 단어를 말해보세요', 450, 544);
  }

  if (state === 'success') {
    drawSuccessOverlay(cat, stage);
  }
}

function drawSpeakButton(cat) {
  const cx = BTN_SPEAK.x + BTN_SPEAK.w / 2;
  const cy = BTN_SPEAK.y + BTN_SPEAK.h / 2;
  const accent = color(cat.accent);
  noStroke();
  fill(accent.levels[0], accent.levels[1], accent.levels[2], 28);
  circle(cx, cy, BTN_SPEAK.w);
  fill(cat.accent);
  textSize(30);
  text('🔊', cx, cy + 1);
}

function drawSuccessOverlay(cat, stage) {
  const t = (millis() - successAt) / 1000;
  const a = constrain(t * 4, 0, 1);
  const accent = color(cat.accent);

  noStroke();
  fill(255, 255, 255, 252);
  rect(CARD.x, CARD.y, CARD.w, CARD.h, 34);

  // 트로피
  textSize(76);
  text('🎉', 450, 225);

  fill(accent.levels[0], accent.levels[1], accent.levels[2], 255 * a);
  textStyle(BOLD);
  textSize(42);
  text('정확해요!', 450, 315);

  fill('#6B6478');
  textStyle(NORMAL);
  textSize(20);
  text(`"${stage.word}" 아주 잘했어요`, 450, 365);

  if (lastOneShot) {
    fill('#4CC38A');
    textSize(16);
    text('한 번에 성공! ⭐', 450, 400);
  }

  if (t > 0.25) {
    drawButton(BTN_NEXT, cat.accent, '#FFFFFF',
      stageIndex === ROUNDS - 1 ? '결과 보기  ▶' : '다음 단계  ▶', 22);
  }
}

// ---------- 결과 화면 ----------
function drawDone() {
  const secs = (gameEndMs - gameStartMs) / 1000;
  const stars = totalAttempts <= 5 ? 3 : totalAttempts <= 9 ? 2 : 1;
  const cat = category();

  fill('#2F2A3F');
  textStyle(BOLD);
  textSize(48);
  text('모두 성공! 🏆', 450, 120);

  // 별 (3개 중 획득한 만큼만 금색)
  textStyle(NORMAL);
  textSize(50);
  const starY = 200;
  for (let i = 0; i < 3; i++) {
    const x = 450 + (i - 1) * 78;
    fill(i < stars ? '#F5B301' : '#E2DDE9');
    text('★', x, starY);
  }

  // 결과 카드
  noStroke();
  fill(60, 50, 90, 16);
  rect(230, 250, 440, 252, 26);
  fill(255, 255, 255, 252);
  rect(226, 244, 440, 252, 26);

  fill(cat.accent);
  textStyle(BOLD);
  textSize(18);
  text(`${cat.emoji} ${cat.name}`, 446, 275);

  fill('#4A4356');
  textStyle(NORMAL);
  textSize(16);
  text(`총 시도 ${totalAttempts}회`, 446, 301);

  // 단계별 기록
  textSize(16);
  const rowY = 334;
  for (let i = 0; i < lineup.length; i++) {
    const y = rowY + i * 28;
    textAlign(LEFT, CENTER);
    fill('#6B6478');
    text(`${i + 1}. ${lineup[i].emoji} ${lineup[i].word}`, 280, y);
    textAlign(RIGHT, CENTER);
    fill('#A39BAF');
    text(`${stageTries[i] || 1}회`, 612, y);
    textAlign(CENTER, CENTER);
  }

  fill('#9A92A8');
  textSize(13);
  text(`걸린 시간 ${secs.toFixed(1)}초`, 446, 474);

  drawButton(BTN_RESTART, '#4CC38A', '#FFFFFF', '카테고리 다시 고르기  ↻', 19);

  fill('#B9B2C4');
  textSize(13);
  text('R 키를 눌러도 카테고리 선택으로 돌아갈 수 있어요', 446, 612);
}

function drawFooter() {
  fill('#B9B2C4');
  textSize(13);
  text('T 키: 마이크 없이 통과   ·   R 키: 홈으로', 450, 660);

  if (statusMsg && state === 'listen') {
    fill('#6B6478');
    textSize(17);
    text(statusMsg, 450, 605);
  }
  if (errorMsg) {
    fill('#E0524B');
    textSize(15);
    text(errorMsg, 450, 632);
  }
}

// ---------- 버튼 그리기 ----------
function drawButton(b, bg, fg, label, size) {
  const hovering = hitRect(BTN_MOUSE(), b);
  noStroke();
  fill(lerpColor(color(bg), color(0, 0, 0), hovering ? 0.10 : 0));
  rect(b.x, b.y, b.w, b.h, b.h / 2);
  fill(fg);
  textStyle(BOLD);
  textSize(size);
  text(label, b.x + b.w / 2, b.y + b.h / 2 + 1);
}

function BTN_MOUSE() {
  return { x: (mouseX - ox) / sc, y: (mouseY - oy) / sc, w: 0, h: 0 };
}

function hitRect(m, b) {
  return m.x >= b.x && m.x <= b.x + b.w && m.y >= b.y && m.y <= b.y + b.h;
}

// ---------- 마우스 / 키 입력 ----------
function mousePressed() {
  const m = { x: (mouseX - ox) / sc, y: (mouseY - oy) / sc };

  // 문 전환 중에는 입력을 막는다
  if (door) return;

  if (state === 'intro') {
    // 카테고리 카드 선택
    for (let i = 0; i < CATEGORIES.length; i++) {
      if (hitRect(m, catCardRect(i))) {
        startGame(CATEGORIES[i], !recognitionSupported);
        return;
      }
    }
    // 마이크 없이 연습 (랜덤 카테고리)
    if (hitRect(m, BTN_PRACTICE)) {
      const cat = CATEGORIES[Math.floor(Math.random() * CATEGORIES.length)];
      startGame(cat, true);
    }
    return;
  }

  if (state === 'listen' || state === 'success') {
    if (hitRect(m, BTN_HOME)) {
      goHome();
      return;
    }
  }

  if (state === 'listen') {
    if (hitRect(m, BTN_MIC)) {
      if (micBlocked) {
        // 다시 마이크 권한 시도
        micBlocked = false;
        errorMsg = '';
        beginListening();
      } else if (wantListening) {
        wantListening = false;
        clearTimeout(restartTimer);
        try { recognition.stop(); } catch (e) {}
        statusMsg = '잠시 멈췄어요. 다시 눌러 이어서 말해보세요.';
      } else {
        beginListening();
      }
      return;
    }
    if (hitRect(m, BTN_SPEAK)) {
      playWord(currentItem().word);
      return;
    }
  }

  if (state === 'success') {
    if (millis() - successAt > 250 && hitRect(m, BTN_NEXT)) startDoorTransition();
    return;
  }

  if (state === 'done') {
    if (hitRect(m, BTN_RESTART)) goHome();
  }
}

function keyPressed() {
  // 문 전환 중에는 입력을 막는다
  if (door) return false;

  // 입력창 포커스 방지용
  if (key === 't' || key === 'T') {
    if (state === 'listen') handleSuccess();
  }
  if (key === 'r' || key === 'R') goHome();

  if ((keyCode === ENTER || key === ' ') && state === 'success' && millis() - successAt > 250) {
    startDoorTransition();
  }
  return false;
}

// ---------- 효과음 (Web Audio) ----------
let audioCtx = null;
function ac() {
  if (!audioCtx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (AC) audioCtx = new AC();
  }
  if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
  return audioCtx;
}

function tone(freq, start, dur, vol = 0.12, type = 'sine') {
  const ctx = ac();
  if (!ctx) return;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(0.0001, ctx.currentTime + start);
  gain.gain.exponentialRampToValueAtTime(vol, ctx.currentTime + start + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + start + dur);
  osc.connect(gain).connect(ctx.destination);
  osc.start(ctx.currentTime + start);
  osc.stop(ctx.currentTime + start + dur + 0.02);
}

function playChime() {
  tone(784, 0, 0.18);
  tone(988, 0.09, 0.18);
  tone(1319, 0.18, 0.35);
}

function playFanfare() {
  const notes = [523, 659, 784, 1047];
  notes.forEach((f, i) => tone(f, i * 0.13, 0.35, 0.1, 'triangle'));
}

// 문이 닫히는 "스윽" 소리
function playWhoosh() {
  const ctx = ac();
  if (!ctx) return;
  const dur = 0.5;
  const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) {
    data[i] = (Math.random() * 2 - 1) * 0.4;
  }
  const src = ctx.createBufferSource();
  src.buffer = buffer;

  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.Q.value = 1.1;
  filter.frequency.setValueAtTime(280, ctx.currentTime);
  filter.frequency.exponentialRampToValueAtTime(1700, ctx.currentTime + 0.24);
  filter.frequency.exponentialRampToValueAtTime(420, ctx.currentTime + dur);

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.10, ctx.currentTime + 0.09);
  gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);

  src.connect(filter).connect(gain).connect(ctx.destination);
  src.start();
  src.stop(ctx.currentTime + dur + 0.02);
}

// 문이 열리며 다음 단계로 들어가는 소리
function playDoorOpen() {
  tone(196, 0, 0.22, 0.07, 'sine');
  tone(392, 0.10, 0.22, 0.06, 'triangle');
  tone(587, 0.20, 0.30, 0.05, 'sine');
}

// 단어를 음성으로 들려주기
function playWord(word) {
  if (!window.speechSynthesis) return;
  // 말하는 동안 마이크가 자기 목소리를 듣지 않도록 잠시 끈다.
  const wasListening = wantListening;
  stopListening();
  const u = new SpeechSynthesisUtterance(word);
  u.lang = 'ko-KR';
  u.rate = 0.8;
  u.onend = () => {
    if (state === 'listen' && wasListening) beginListening();
  };
  window.speechSynthesis.cancel();
  window.speechSynthesis.speak(u);
}

// ---------- 색상 유틸 ----------
function hexToRgb(hex) {
  const h = hex.replace('#', '');
  return [
    parseInt(h.substring(0, 2), 16),
    parseInt(h.substring(2, 4), 16),
    parseInt(h.substring(4, 6), 16)
  ];
}

// ---------- 파티클 ----------
function spawnConfetti() {
  const colors = ['#FF8A5B', '#F2B705', '#4CC38A', '#8B5CF6', '#EF4444', '#38BDF8'];
  for (let i = 0; i < 90; i++) {
    confetti.push({
      x: random(180, 720),
      y: random(200, 380),
      vx: random(-3, 3),
      vy: random(-9, -3),
      size: random(6, 14),
      rot: random(TWO_PI),
      vr: random(-0.2, 0.2),
      c: random(colors),
      life: 1
    });
  }
}

function updateConfetti() {
  for (let i = confetti.length - 1; i >= 0; i--) {
    const p = confetti[i];
    p.x += p.vx;
    p.y += p.vy;
    p.vy += 0.22;
    p.vx *= 0.995;
    p.rot += p.vr;
    p.life -= 0.006;
    if (p.life <= 0 || p.y > DH + 60) confetti.splice(i, 1);
  }
}

function drawConfetti() {
  for (const p of confetti) {
    push();
    translate(p.x, p.y);
    rotate(p.rot);
    noStroke();
    const c = color(p.c);
    c.setAlpha(255 * p.life);
    fill(c);
    rect(-p.size / 2, -p.size / 2, p.size, p.size * 0.6, 2);
    pop();
  }
}

function updateSparkles() {
  for (let i = sparkles.length - 1; i >= 0; i--) {
    const s = sparkles[i];
    s.x += s.vx;
    s.y += s.vy;
    s.vy += 0.12;
    s.vx *= 0.98;
    s.life -= 4;
    if (s.life <= 0) sparkles.splice(i, 1);
  }
}

function drawSparkles() {
  noStroke();
  for (const s of sparkles) {
    fill(255, 200, 80, s.life);
    circle(s.x, s.y, s.r * 2);
  }
}
