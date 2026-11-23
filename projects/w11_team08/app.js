/**
 * ml5.js HandPose 키포인트 기본 구조
 * ------------------------------------------------------------
 * 1. 웹캠 열기 (getUserMedia)
 * 2. ml5.handPose 모델 로드 (WebGL 백엔드)
 * 3. handPose.detectStart(detectCanvas, callback) 로 연속 감지
 * 4. callback 으로 받은 21개 키포인트를 캔버스에 그리기
 *
 * 키포인트 = 손의 관절 좌표 { x, y, name } 의 배열 (총 21개)
 * 결과 객체 = { keypoints, keypoints3D, handedness, confidence }
 */

// ── DOM ─────────────────────────────────────────────────────
const els = {
  stage: document.getElementById("stage"),
  video: document.getElementById("video"),
  canvas: document.getElementById("canvas"),
  placeholder: document.getElementById("placeholder"),
  placeholderError: document.getElementById("placeholderError"),
  notice: document.getElementById("notice"),
  startBtn: document.getElementById("startBtn"),
  stopBtn: document.getElementById("stopBtn"),
  status: document.getElementById("status"),
  statusText: document.getElementById("statusText"),
  fps: document.getElementById("fps"),
  handCount: document.getElementById("handCount"),
  infoHandedness: document.getElementById("infoHandedness"),
  infoConfidence: document.getElementById("infoConfidence"),
  infoKeypoints: document.getElementById("infoKeypoints"),
  infoResolution: document.getElementById("infoResolution"),
  keypointBody: document.getElementById("keypointBody"),
  playerCard1: document.getElementById("playerCard1"),
  playerCard2: document.getElementById("playerCard2"),
  p1Gesture: document.getElementById("p1Gesture"),
  p2Gesture: document.getElementById("p2Gesture"),
  p1Score: document.getElementById("p1Score"),
  p2Score: document.getElementById("p2Score"),
  roundLabel: document.getElementById("roundLabel"),
  gameState: document.getElementById("gameState"),
  gameBtn: document.getElementById("gameBtn"),
  countdown: document.getElementById("countdown"),
  resultBanner: document.getElementById("resultBanner"),
  resultTitle: document.getElementById("resultTitle"),
  resultDetail: document.getElementById("resultDetail"),
  toggleSkeleton: document.getElementById("toggleSkeleton"),
  togglePoints: document.getElementById("togglePoints"),
  toggleLabels: document.getElementById("toggleLabels"),
  audioBtn: document.getElementById("audioBtn"),
  speedBtns: Array.from(document.querySelectorAll("[data-speed]")),
};

const ctx = els.canvas.getContext("2d");

// ── 상수 ────────────────────────────────────────────────────
const KEYPOINT_COUNT = 21;

// MediaPipe Hands 의 21개 키포인트 이름 (표시용 기본값)
const KEYPOINT_NAMES = [
  "wrist",
  "thumb_cmc",
  "thumb_mcp",
  "thumb_ip",
  "thumb_tip",
  "index_finger_mcp",
  "index_finger_pip",
  "index_finger_dip",
  "index_finger_tip",
  "middle_finger_mcp",
  "middle_finger_pip",
  "middle_finger_dip",
  "middle_finger_tip",
  "ring_finger_mcp",
  "ring_finger_pip",
  "ring_finger_dip",
  "ring_finger_tip",
  "pinky_mcp",
  "pinky_pip",
  "pinky_dip",
  "pinky_tip",
];

// 모델에서 getConnections() 를 제공하지만, 혹시 실패할 경우를 대비한 기본값
const FALLBACK_CONNECTIONS = [
  [0, 1], [1, 2], [2, 3], [3, 4],          // 엄지
  [0, 5], [5, 6], [6, 7], [7, 8],          // 검지
  [5, 9], [9, 10], [10, 11], [11, 12],     // 중지
  [9, 13], [13, 14], [14, 15], [15, 16],   // 약지
  [13, 17], [17, 18], [18, 19], [19, 20],  // 새끼
  [0, 17],                                 // 손바닥 아래 연결
];

// 게임 모드: index.html(가위바위보) / mukjjippa.html(묵찌빠)
const GAME_MODE =
  document.body.dataset.game === "mukjjippa" ? "mukjjippa" : "rps";

const FINGERTIPS = new Set([4, 8, 12, 16, 20]);
const HAND_COLORS = ["#7cffb2", "#7cc7ff"];
const CAPTURE_MS = 900;         // 0 이후 손 모양을 잡아내는 판정 유예 시간
const ZERO_FLASH_MS = 420;      // "0"을 보여주는 시간
const RESULT_SAMPLE_MS = 600;   // 판정에 사용할 최근 표본 구간

// 카운트다운 3단계 속도 (숫자 하나당 시간)
const SPEEDS = {
  fast: { step: 450 },    // 3 → 2 → 1 = 약 1.35초
  normal: { step: 1000 }, // 약 3초
  slow: { step: 1500 },   // 약 4.5초
};
const SPEED_STORAGE_KEY = "handpose-game-speed";

// ── 상태 ────────────────────────────────────────────────────
const state = {
  pose: null,          // ml5.handPose 인스턴스
  stream: null,        // MediaStream
  detectCanvas: null,  // 모델 입력용 캔버스 (video → canvas 복사)
  detectCtx: null,
  hands: [],           // 최신 감지 결과
  connections: FALLBACK_CONNECTIONS,
  running: false,
  starting: false,
  backendReady: false,
  showSkeleton: true,
  showPoints: true,
  showLabels: false,
  fps: 0,
  frames: 0,
  fpsTime: performance.now(),
  tableTime: 0,
  noHandSince: 0,
  game: {
    phase: "idle",      // idle | countdown | capture | result
    round: 1,
    scores: [0, 0],
    countdownStart: 0,
    captureStart: 0,
    attacker: null,     // 묵찌빠 공격자 (0 | 1 | null)
    stage: "rps",       // 묵찌빠 모드의 현재 판: rps(공격자 결정) | muk
    matchOver: false,
    speed: "normal",    // fast | normal | slow
    countdownStep: SPEEDS.normal.step,
    result: null,
    resultAt: 0,
    samples: [],
  },
};

// 표의 셀을 반복 생성하지 않도록 캐시
let tableRows = [];

// ── 초기화 ──────────────────────────────────────────────────
function init() {
  buildKeypointTable();
  els.canvas.width = 640;
  els.canvas.height = 480;

  els.startBtn.addEventListener("click", start);
  els.stopBtn.addEventListener("click", stop);
  els.gameBtn.addEventListener("click", startRound);

  initSpeedControls();
  initAudioControls();

  els.toggleSkeleton.addEventListener("change", (e) => {
    state.showSkeleton = e.target.checked;
  });
  els.togglePoints.addEventListener("change", (e) => {
    state.showPoints = e.target.checked;
  });
  els.toggleLabels.addEventListener("change", (e) => {
    state.showLabels = e.target.checked;
  });

  window.addEventListener("beforeunload", stopStream);
  updateGameHud(performance.now());
  requestAnimationFrame(render);
}

// ── 카운트다운 속도 (빠르게 / 중간 / 느리게) ────────────────
function initSpeedControls() {
  let saved = null;
  try {
    saved = localStorage.getItem(SPEED_STORAGE_KEY);
  } catch (error) {
    saved = null;
  }

  setSpeed(SPEEDS[saved] ? saved : "normal", false);

  els.speedBtns.forEach((btn) => {
    btn.addEventListener("click", () => setSpeed(btn.dataset.speed));
  });
}

function setSpeed(speed, persist = true) {
  if (!SPEEDS[speed]) return;

  state.game.speed = speed;

  els.speedBtns.forEach((btn) => {
    const active = btn.dataset.speed === speed;
    btn.classList.toggle("is-active", active);
    btn.setAttribute("aria-pressed", String(active));
  });

  if (!persist) return;
  try {
    localStorage.setItem(SPEED_STORAGE_KEY, speed);
  } catch (error) {
    /* localStorage를 쓸 수 없는 환경은 무시 */
  }
}

// ── 배경 음악 (audio.js) ────────────────────────────────────
function initAudioControls() {
  if (!els.audioBtn) return;

  if (!GameAudio.isSupported()) {
    els.audioBtn.disabled = true;
    els.audioBtn.textContent = "🔇 음악 미지원";
    els.audioBtn.title = "이 브라우저는 Web Audio를 지원하지 않습니다";
    return;
  }

  updateAudioButton();
  els.audioBtn.addEventListener("click", () => {
    GameAudio.unlock();
    GameAudio.setMuted(!GameAudio.isMuted());
    updateAudioButton();

    if (!GameAudio.isMuted() && state.running) {
      GameAudio.startAmbient();
    }
  });
}

function updateAudioButton() {
  if (!els.audioBtn) return;
  const muted = GameAudio.isMuted();
  els.audioBtn.setAttribute("aria-pressed", String(!muted));
  els.audioBtn.textContent = muted ? "🔇 음악 꺼짐" : "🔊 음악 켜짐";
  els.audioBtn.title = muted ? "긴장감 배경 음악 켜기" : "긴장감 배경 음악 끄기";
}

// ── 카메라 + 모델 시작 ──────────────────────────────────────
async function start() {
  if (state.running || state.starting) return;

  state.starting = true;
  els.startBtn.disabled = true;
  els.placeholderError.hidden = true;
  els.startBtn.textContent = "시작하는 중…";

  // 사용자 제스처(버튼 클릭)에서 오디오 잠금을 먼저 해제한다.
  GameAudio.unlock();

  try {
    setStatus("loading", "카메라 권한 요청 중…");
    await openCamera();
    resizeCanvasToVideo();
    setupDetectCanvas();
    els.infoResolution.textContent = `${els.video.videoWidth}×${els.video.videoHeight}`;

    if (!state.pose) {
      setStatus("loading", "HandPose 모델 불러오는 중…");

      // ml5 v1.4+는 WebGPU를 우선 사용하지만, 일부 브라우저/영상 입력에서
      // webcam video 텍스처 로딩에 실패해 감지가 멈출 수 있다.
      // 호환성이 가장 좋은 WebGL 백엔드로 고정한다.
      if (!state.backendReady) {
        if (typeof ml5.setBackend === "function") ml5.setBackend("webgl");
        if (ml5.tf && typeof ml5.tf.ready === "function") await ml5.tf.ready();
        state.backendReady = true;
      }

      state.pose = await ml5.handPose({ maxHands: 2, modelType: "lite" });
      state.connections = getConnections(state.pose);
      setStatus("loading", "모델 준비 완료 · 추적 시작 중…");
    }

    // 웹캠을 연속 감지 모드로 연결
    // video 요소를 직접 넣으면 브라우저/GPU 조합에 따라 좌표가 NaN이 되는
    // 경우가 있어, 프레임을 캔버스에 복사한 뒤 그 캔버스를 입력으로 사용한다.
    state.pose.detectStart(state.detectCanvas, gotHands);

    state.running = true;
    state.frames = 0;
    state.fps = 0;
    state.fpsTime = performance.now();
    state.noHandSince = 0;
    els.notice.hidden = true;
    els.fps.textContent = "0";
    els.placeholder.classList.add("is-hidden");
    els.stage.classList.add("is-running");
    els.stopBtn.disabled = false;
    els.startBtn.textContent = "카메라 시작";
    resetGame();
    if (!GameAudio.isMuted()) GameAudio.startAmbient();
    setStatus("running", "손을 추적하는 중");
  } catch (error) {
    console.error("[HandPose]", error);
    stopStream();
    state.hands = [];
    const message = describeError(error);
    els.placeholderError.textContent = message;
    els.placeholderError.hidden = false;
    els.startBtn.textContent = "다시 시도";
    setStatus("error", "오류 발생");
  } finally {
    state.starting = false;
    els.startBtn.disabled = false;
  }
}

async function openCamera() {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    throw new Error("CAMERA_UNSUPPORTED");
  }

  const constraints = {
    audio: false,
    video: {
      facingMode: "user",
      width: { ideal: 640 },
      height: { ideal: 480 },
    },
  };

  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia(constraints);
  } catch (error) {
    // 일부 카메라는 1280×720 요청을 거부 → 기본 설정으로 재시도
    if (error.name === "OverconstrainedError") {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: "user" },
      });
    } else {
      throw error;
    }
  }

  state.stream = stream;
  els.video.srcObject = stream;
  await els.video.play();

  if (!els.video.videoWidth) {
    await new Promise((resolve) => {
      els.video.addEventListener("loadedmetadata", resolve, { once: true });
    });
  }
}

function stop() {
  if (state.pose) state.pose.detectStop();
  GameAudio.stopAll();
  stopStream();
  state.running = false;
  state.hands = [];
  state.noHandSince = 0;
  els.notice.hidden = true;
  els.stopBtn.disabled = true;
  els.stage.classList.remove("is-running");
  els.placeholder.classList.remove("is-hidden");
  els.startBtn.textContent = "카메라 시작";
  els.infoHandedness.textContent = "—";
  els.infoConfidence.textContent = "—";
  els.infoKeypoints.textContent = "—";
  els.infoResolution.textContent = "—";
  els.handCount.textContent = "0";
  els.fps.textContent = "0";
  updateTable(null);
  clearCanvas();
  resetGame();
  setStatus("idle", "대기 중");
}

function stopStream() {
  if (state.stream) {
    state.stream.getTracks().forEach((track) => track.stop());
    state.stream = null;
  }
  els.video.srcObject = null;
}

// ── ml5.js 결과 콜백 ────────────────────────────────────────
// hands: 손마다 { keypoints, keypoints3D, handedness, confidence } 를 담은 배열
function gotHands(hands) {
  state.hands = Array.isArray(hands) ? hands : [];

  // 0이 된 뒤의 판정 유예 시간에만 표본을 모은다.
  // (카운트다운 중에 미리 낸 손은 결과에 반영하지 않는다.)
  if (state.game.phase === "capture") {
    const now = performance.now();
    const gestures = getPlayerHands().map((hand) =>
      hand ? RPS.classify(hand.keypoints) : "unknown",
    );
    state.game.samples.push({ t: now, gestures });
    if (state.game.samples.length > 90) state.game.samples.shift();
  }
}

// ── 렌더 루프 ───────────────────────────────────────────────
function render(now) {
  requestAnimationFrame(render);

  // FPS는 추적 중일 때만 계산 (대기 중 rAF 수치가 표시되지 않도록)
  if (state.running) {
    state.frames += 1;
    if (now - state.fpsTime >= 500) {
      state.fps = Math.round((state.frames * 1000) / (now - state.fpsTime));
      state.frames = 0;
      state.fpsTime = now;
      els.fps.textContent = String(state.fps);
    }
  }

  els.handCount.textContent = String(state.hands.length);

  if (state.running) updateNotice(now);
  if (state.running) updateGame(now);

  if (els.video.readyState >= 2) {
    if (state.running) updateDetectCanvas();
    clearCanvas();
    drawHands(now);
    updateReadouts(now);
  }
}

function updateNotice(now) {
  if (state.hands.length > 0) {
    state.noHandSince = 0;
    els.notice.hidden = true;
    return;
  }

  if (!state.noHandSince) state.noHandSince = now;
  els.notice.hidden = now - state.noHandSince < 4000;
}

function drawHands(now) {
  const { width, height } = els.canvas;
  if (!width || !height) return;

  const slots = getPlayerHands();

  slots.forEach((hand, handIndex) => {
    if (!hand) return;
    const color = HAND_COLORS[handIndex % HAND_COLORS.length];
    const points = hand.keypoints.map((kp) => {
      const point = toCanvasPoint(kp);
      return Number.isFinite(point.x) && Number.isFinite(point.y) ? point : null;
    });

    if (state.showSkeleton) drawSkeleton(points, color);
    if (state.showPoints) drawPoints(points, color, handIndex);
    if (state.showLabels) drawLabels(hand.keypoints, points, color);
    drawHandEmoji(points, handIndex, now);
  });
}

/** 화면 위치 기준으로 [PLAYER 1 손, PLAYER 2 손] 슬롯을 반환 (없으면 null) */
function getPlayerHands() {
  const vw = els.video.videoWidth || els.canvas.width || 1;

  const hands = state.hands
    .filter((hand) => hand.keypoints && hand.keypoints.length >= KEYPOINT_COUNT)
    .map((hand) => {
      const wrist = hand.keypoints[0];
      const screenX = Number.isFinite(wrist.x) ? 1 - wrist.x / vw : 0;
      return { hand, screenX };
    })
    .sort((a, b) => a.screenX - b.screenX);

  if (hands.length >= 2) {
    return [hands[0].hand, hands[1].hand];
  }

  if (hands.length === 1) {
    // 한 손만 보이면 화면의 왼쪽 절반이면 PLAYER 1, 오른쪽 절반이면 PLAYER 2
    return hands[0].screenX < 0.5 ? [hands[0].hand, null] : [null, hands[0].hand];
  }

  return [null, null];
}

/** 비디오 픽셀 좌표 → 캔버스 좌표 (좌우 반전 포함) */
function toCanvasPoint(keypoint) {
  const vw = els.video.videoWidth || els.canvas.width;
  const vh = els.video.videoHeight || els.canvas.height;
  return {
    x: (1 - keypoint.x / vw) * els.canvas.width,
    y: (keypoint.y / vh) * els.canvas.height,
  };
}

function drawSkeleton(points, color) {
  const scale = els.canvas.width / 960;
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  // 은은한 글로우
  ctx.strokeStyle = hexToRgba(color, 0.22);
  ctx.lineWidth = Math.max(6, 12 * scale);
  strokeConnections(points);

  // 본선
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(1.6, 2.4 * scale);
  strokeConnections(points);

  ctx.restore();
}

function strokeConnections(points) {
  ctx.beginPath();
  state.connections.forEach(([a, b]) => {
    const p1 = points[a];
    const p2 = points[b];
    if (!p1 || !p2) return;
    ctx.moveTo(p1.x, p1.y);
    ctx.lineTo(p2.x, p2.y);
  });
  ctx.stroke();
}

function drawPoints(points, color, handIndex) {
  const scale = els.canvas.width / 960;
  ctx.save();
  ctx.lineWidth = Math.max(1.2, 1.6 * scale);

  points.forEach((point, index) => {
    if (!point) return;
    const isTip = FINGERTIPS.has(index);
    const r = (isTip ? 6.5 : 4.2) * scale;

    // 바깥 링 (영상 배경과 구분되도록)
    ctx.beginPath();
    ctx.arc(point.x, point.y, r + 1.8 * scale, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(4, 10, 8, 0.65)";
    ctx.fill();

    ctx.beginPath();
    ctx.arc(point.x, point.y, r, 0, Math.PI * 2);
    ctx.fillStyle = isTip ? "#ffffff" : color;
    ctx.fill();
    ctx.strokeStyle = color;
    ctx.stroke();

    // 손목에 플레이어 표시
    if (index === 0) {
      ctx.font = `600 ${Math.round(11 * scale)}px ui-monospace, Menlo, monospace`;
      ctx.fillStyle = hexToRgba(color, 0.9);
      ctx.fillText(`PLAYER ${handIndex + 1}`, point.x + 10 * scale, point.y - 10 * scale);
    }
  });

  ctx.restore();
}

function drawLabels(keypoints, points, color) {
  const scale = els.canvas.width / 960;
  const fontSize = Math.max(10, 11 * scale);
  ctx.save();
  ctx.font = `${fontSize}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  ctx.textBaseline = "middle";
  ctx.lineJoin = "round";

  keypoints.forEach((kp, index) => {
    const point = points[index];
    if (!point) return;
    const label = kp.name || String(index);
    const x = point.x + 9 * scale;
    const y = point.y - 9 * scale;

    ctx.strokeStyle = "rgba(3, 8, 6, 0.85)";
    ctx.lineWidth = 3;
    ctx.strokeText(label, x, y);
    ctx.fillStyle = FINGERTIPS.has(index) ? "#ffffff" : hexToRgba(color, 0.95);
    ctx.fillText(label, x, y);
  });

  ctx.restore();
}

// ── 가위바위보 게임 ─────────────────────────────────────────
// 진행 순서: 대결 시작 → 3·2·1 카운트다운 → 0이 되는 순간부터 짧게
// 손 모양을 캡처(판정 유예) → 결과 표시
function startRound() {
  const game = state.game;
  if (!state.running) return;
  if (game.phase === "countdown" || game.phase === "capture") return;

  if (GAME_MODE === "mukjjippa" && game.matchOver) {
    // 끝난 경기에서 "새 게임" → 점수는 유지하고 공격자 결정부터 다시
    game.matchOver = false;
    game.attacker = null;
    game.stage = "rps";
    game.round = 1;
  } else if (game.phase === "result" && game.result && game.result.kind !== "invalid") {
    // 정상적으로 끝난 라운드 다음에만 라운드 번호 증가
    game.round += 1;
  }

  game.phase = "countdown";
  game.countdownStart = performance.now();
  game.countdownStep = SPEEDS[game.speed] ? SPEEDS[game.speed].step : SPEEDS.normal.step;
  game.captureStart = 0;
  game.samples = [];
  game.result = null;
  game.resultAt = 0;

  els.resultBanner.hidden = true;
  els.resultBanner.classList.remove("is-pop");

  els.countdown.textContent = "3";
  els.countdown.hidden = false;
  els.countdown.classList.remove("is-tick");
  void els.countdown.offsetWidth;
  els.countdown.classList.add("is-tick");

  // 대결 시작과 함께 긴장감 음악(박동 가속 + 상승 라이저)을 켠다.
  GameAudio.unlock();
  GameAudio.startCountdown((game.countdownStep / 1000) * 3);
  GameAudio.countdownTick(3);

  updateGameHud(performance.now());
}

function updateGame(now) {
  const game = state.game;

  if (game.phase === "countdown") {
    const step = game.countdownStep || SPEEDS.normal.step;
    const remaining = step * 3 - (now - game.countdownStart);
    if (remaining <= 0) {
      startCapture(now);
      return;
    }

    setCountdownText(String(Math.ceil(remaining / step)));
    return;
  }

  if (game.phase === "capture") {
    const elapsed = now - game.captureStart;
    if (elapsed >= CAPTURE_MS) {
      finishRound(now);
      return;
    }

    // "0"을 잠깐 보여준 뒤 화면을 비워 손 모양이 잘 보이게 한다.
    if (elapsed >= ZERO_FLASH_MS && !els.countdown.hidden) {
      els.countdown.hidden = true;
    }
  }
}

function setCountdownText(text) {
  els.countdown.hidden = false;
  if (els.countdown.textContent === text) return;

  els.countdown.textContent = text;
  els.countdown.classList.remove("is-tick");
  void els.countdown.offsetWidth;
  els.countdown.classList.add("is-tick");

  if (text === "3" || text === "2" || text === "1") {
    GameAudio.countdownTick(Number(text));
  }
}

/** 0이 된 순간: 이때부터 손 모양을 캡처한다. */
function startCapture(now) {
  const game = state.game;
  game.phase = "capture";
  game.captureStart = now;
  game.samples = [];

  setCountdownText("0");
  GameAudio.captureHit();

  updateGameHud(now);
}

function finishRound(now) {
  const game = state.game;
  const slots = getPlayerHands();
  const recent = game.samples.filter((sample) => now - sample.t <= RESULT_SAMPLE_MS);

  // 0 직후 프레임의 손 모양을 우선 사용하고,
  // 인식이 흔들리면 최근 표본의 다수결로 보완한다.
  const gestures = [0, 1].map((index) => {
    const current = slots[index] ? RPS.classify(slots[index].keypoints) : "unknown";
    if (current !== "unknown") return current;
    return majorityGesture(recent, index, current);
  });

  const handCount = slots.filter(Boolean).length;
  const stage = GAME_MODE === "mukjjippa" ? game.stage : "rps";
  const previousAttacker = game.attacker;

  let result;
  if (handCount < 2) {
    result = { kind: "invalid", reason: "hands", gestures, stage };
  } else if (gestures[0] === "unknown" || gestures[1] === "unknown") {
    result = { kind: "invalid", reason: "gesture", gestures, stage };
  } else if (
    GAME_MODE === "mukjjippa" &&
    stage === "muk" &&
    previousAttacker !== null
  ) {
    // 묵찌빠 판: 같은 모양이면 공격자 승리, 다르면 이긴 쪽이 공격권 획득
    const outcome = RPS.judgeMuk(gestures, previousAttacker);
    result = { ...outcome, gestures, stage, previousAttacker };
    if (outcome.kind === "match") {
      game.matchOver = true;
      if (outcome.winner !== null) game.scores[outcome.winner] += 1;
    } else if (outcome.kind === "pass") {
      game.attacker = outcome.nextAttacker;
    }
  } else {
    const outcome = RPS.compare(gestures[0], gestures[1]);
    result = { kind: outcome.kind, winner: outcome.winner, gestures, stage };

    if (GAME_MODE === "mukjjippa") {
      // 공격자 결정전: 이긴 사람이 공격자가 된다 (점수는 최종 승리 때만)
      if (outcome.kind === "win") {
        game.attacker = outcome.winner;
        game.stage = "muk";
      }
    } else if (outcome.winner !== null) {
      game.scores[outcome.winner] += 1;
    }
  }

  result.at = now;
  game.result = result;
  game.resultAt = now;
  game.phase = "result";
  game.samples = [];

  els.countdown.hidden = true;
  GameAudio.result(result.kind);
  showResult(result);
  updateGameHud(now);
}

function majorityGesture(samples, index, fallback) {
  const counts = new Map();

  samples.forEach((sample) => {
    const gesture = sample.gestures[index];
    if (gesture && gesture !== "unknown") {
      counts.set(gesture, (counts.get(gesture) || 0) + 1);
    }
  });

  let best = "unknown";
  let bestCount = 0;
  counts.forEach((count, gesture) => {
    if (count > bestCount) {
      best = gesture;
      bestCount = count;
    }
  });

  return best !== "unknown" ? best : fallback;
}

function showResult(result) {
  const gestureText = (gesture) => {
    const info = RPS.GESTURES[gesture] || RPS.GESTURES.unknown;
    return `${info.emoji} ${info.label}`;
  };

  const bannerKind =
    result.kind === "match" || result.kind === "pass" ? "win" : result.kind;

  els.resultBanner.hidden = false;
  els.resultBanner.dataset.kind = bannerKind;
  els.resultBanner.classList.remove("is-pop");
  void els.resultBanner.offsetWidth;
  els.resultBanner.classList.add("is-pop");

  if (GAME_MODE === "mukjjippa") {
    showMukResult(result, gestureText);
    return;
  }

  const [g1, g2] = result.gestures;

  if (result.kind === "win") {
    els.resultTitle.textContent = `PLAYER ${result.winner + 1} 승리! 😄`;
    els.resultDetail.textContent = `${gestureText(g1)} vs ${gestureText(g2)} · 진 쪽은 😭`;
  } else if (result.kind === "draw") {
    els.resultTitle.textContent = "무승부! 🤝";
    els.resultDetail.textContent = `${gestureText(g1)} vs ${gestureText(g2)}`;
  } else {
    els.resultTitle.textContent = "다시 시도!";
    els.resultDetail.textContent =
      result.reason === "hands"
        ? "두 손이 모두 보여야 판정할 수 있어요"
        : "손 모양을 인식하지 못했어요 · 다시 보여주세요";
  }
}

function showMukResult(result, gestureText) {
  const [g1, g2] = result.gestures;
  const player = (index) => `PLAYER ${index + 1}`;

  if (result.kind === "invalid") {
    els.resultTitle.textContent = "다시 시도!";
    els.resultDetail.textContent =
      result.reason === "hands"
        ? "두 손이 모두 보여야 판정할 수 있어요"
        : "손 모양을 인식하지 못했어요 · 다시 보여주세요";
    return;
  }

  // 묵찌빠에서 같은 모양 → 공격자 최종 승리
  if (result.kind === "match") {
    els.resultTitle.textContent = `${player(result.winner)} 최종 승리! 😄`;
    els.resultDetail.textContent = `같은 ${gestureText(g1)} · 묵찌빠 성공!`;
    return;
  }

  // 다른 모양 → 이긴 쪽이 공격권 획득
  if (result.kind === "pass") {
    const retained = result.nextAttacker === result.previousAttacker;
    els.resultTitle.textContent = `${player(result.nextAttacker)} 공격권 ${
      retained ? "유지" : "획득"
    }!`;
    els.resultDetail.textContent = `${gestureText(g1)} vs ${gestureText(
      g2,
    )} · 이제 ${player(result.nextAttacker)} 공격`;
    return;
  }

  // 공격자 결정전 (가위바위보)
  if (result.kind === "win") {
    els.resultTitle.textContent = `${player(result.winner)} 공격자 결정! 🎯`;
    els.resultDetail.textContent = `${gestureText(g1)} vs ${gestureText(
      g2,
    )} · 이제 묵찌빠!`;
  } else if (result.kind === "draw") {
    els.resultTitle.textContent = "무승부! 🤝";
    els.resultDetail.textContent = `${gestureText(g1)} vs ${gestureText(
      g2,
    )} · 공격자를 다시 정해요`;
  }
}

function updateGameHud(now) {
  const game = state.game;
  const slots = getPlayerHands();
  const locked = game.phase === "result" && game.result;
  const counting = game.phase === "countdown";
  const capturing = game.phase === "capture";

  const gestures = [0, 1].map((index) => {
    if (locked) return game.result.gestures[index] || "unknown";
    if (counting) return "unknown";
    return slots[index] ? RPS.classify(slots[index].keypoints) : "unknown";
  });

  [0, 1].forEach((index) => {
    const el = index === 0 ? els.p1Gesture : els.p2Gesture;

    if (counting) {
      el.textContent = "😤 준비!";
      return;
    }

    const info = RPS.GESTURES[gestures[index]] || RPS.GESTURES.unknown;
    el.textContent = `${info.emoji} ${info.label}`;
  });

  els.p1Score.textContent = String(game.scores[0]);
  els.p2Score.textContent = String(game.scores[1]);

  const muk = GAME_MODE === "mukjjippa";
  const attacker = muk ? game.attacker : null;
  els.playerCard1.classList.toggle("is-attacker", attacker === 0);
  els.playerCard2.classList.toggle("is-attacker", attacker === 1);

  if (muk) {
    if (game.matchOver) {
      els.roundLabel.textContent = "GAME OVER";
    } else if (game.attacker === null) {
      els.roundLabel.textContent = "공격자 결정";
    } else {
      els.roundLabel.textContent = `ROUND ${game.round}`;
    }
  } else {
    els.roundLabel.textContent = `ROUND ${game.round}`;
  }

  const result = game.phase === "result" ? game.result : null;
  const isWinKind =
    !!result &&
    (result.kind === "win" ||
      result.kind === "match" ||
      result.kind === "pass");
  const p1Won = isWinKind && result.winner === 0;
  const p2Won = isWinKind && result.winner === 1;
  els.playerCard1.classList.toggle("is-winner", p1Won);
  els.playerCard1.classList.toggle("is-loser", p2Won);
  els.playerCard2.classList.toggle("is-winner", p2Won);
  els.playerCard2.classList.toggle("is-loser", p1Won);

  if (!state.running) {
    els.gameState.textContent = "카메라를 시작하세요";
  } else if (counting) {
    els.gameState.textContent = "0이 되면 손을 보여주세요!";
  } else if (capturing) {
    els.gameState.textContent = "지금! 손 모양을 읽는 중…";
  } else if (result && result.kind === "invalid") {
    els.gameState.textContent = "다시 시도!";
  } else if (muk) {
    if (game.matchOver && result) {
      els.gameState.textContent = `PLAYER ${result.winner + 1} 최종 승리!`;
    } else if (result && result.kind === "win") {
      els.gameState.textContent = `PLAYER ${result.winner + 1} 공격자!`;
    } else if (result && result.kind === "pass") {
      els.gameState.textContent = `PLAYER ${result.nextAttacker + 1} 공격권 획득!`;
    } else if (result && result.kind === "draw") {
      els.gameState.textContent = "무승부! 공격자를 다시 정해요";
    } else if (game.attacker === null) {
      els.gameState.textContent = "가위바위보로 공격자를 정해요";
    } else {
      els.gameState.textContent = `PLAYER ${game.attacker + 1} 공격 · 묵찌빠!`;
    }
  } else if (result) {
    els.gameState.textContent =
      result.kind === "win"
        ? `PLAYER ${result.winner + 1} 승리!`
        : result.kind === "draw"
          ? "무승부!"
          : "다시 시도!";
  } else {
    els.gameState.textContent = "대결 시작을 눌러주세요";
  }

  const busy = counting || capturing;
  els.gameBtn.disabled = !state.running || busy;
  els.speedBtns.forEach((btn) => {
    btn.disabled = busy;
  });

  if (busy) {
    if (!muk) {
      els.gameBtn.textContent = "대결 중…";
    } else if (counting) {
      els.gameBtn.textContent =
        game.attacker === null ? "가위바위보 중…" : "묵찌빠 중…";
    } else {
      els.gameBtn.textContent = "판정 중…";
    }
  } else if (!state.running) {
    els.gameBtn.textContent = muk ? "가위바위보 시작" : "대결 시작";
  } else if (game.phase === "result") {
    if (!muk) {
      els.gameBtn.textContent = "다음 라운드";
    } else if (result && result.kind === "invalid") {
      els.gameBtn.textContent = "다시 시도";
    } else if (game.matchOver) {
      els.gameBtn.textContent = "새 게임";
    } else if (game.attacker === null) {
      els.gameBtn.textContent = "가위바위보 다시";
    } else if (result && result.kind === "win") {
      els.gameBtn.textContent = "묵찌빠 시작";
    } else {
      els.gameBtn.textContent = "묵찌빠";
    }
  } else {
    els.gameBtn.textContent = muk
      ? game.attacker === null
        ? "가위바위보 시작"
        : "묵찌빠 시작"
      : "대결 시작";
  }
}

function resetGame() {
  const game = state.game;
  game.phase = "idle";
  game.round = 1;
  game.scores = [0, 0];
  game.countdownStart = 0;
  game.captureStart = 0;
  game.attacker = null;
  game.stage = "rps";
  game.matchOver = false;
  game.result = null;
  game.resultAt = 0;
  game.samples = [];

  els.countdown.hidden = true;
  els.countdown.classList.remove("is-tick");
  els.resultBanner.hidden = true;
  els.resultBanner.classList.remove("is-pop");

  updateGameHud(performance.now());
}

/** 손 위에 띄울 얼굴 이모티콘 */
function emojiForPlayer(index) {
  const game = state.game;

  if (game.phase === "result" && game.result) {
    if (game.result.kind === "invalid") return "😵";
    if (game.result.kind === "draw") return "🤝";
    return game.result.winner === index ? "😄" : "😭";
  }

  if (game.phase === "countdown" || game.phase === "capture") return "😤";
  if (GAME_MODE === "mukjjippa" && game.attacker === index) return "😎";
  return "🙂";
}

function drawHandEmoji(points, playerIndex, now) {
  const valid = points.filter(Boolean);
  if (!valid.length) return;

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  for (const point of valid) {
    if (point.x < minX) minX = point.x;
    if (point.x > maxX) maxX = point.x;
    if (point.y < minY) minY = point.y;
  }

  const scaleFactor = els.canvas.width / 960;
  const size = clamp((maxX - minX) * 0.55, 26, 64) * scaleFactor;
  const cx = clamp((minX + maxX) / 2, size * 1.1, els.canvas.width - size * 1.1);
  const cy = Math.max(size * 1.05, minY - size * 0.95);
  const bob = Math.sin(now / 360 + playerIndex * 1.8) * 3.5;

  let pop = 1;
  if (state.game.phase === "result") {
    pop = easeOutBack(clamp((now - state.game.resultAt) / 420, 0, 1));
  }

  ctx.save();
  ctx.translate(cx, cy + bob);
  ctx.scale(pop, pop);

  // 말풍선
  ctx.beginPath();
  ctx.arc(0, 0, size * 0.78, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(6, 11, 16, 0.62)";
  ctx.fill();
  ctx.strokeStyle = "rgba(255, 255, 255, 0.2)";
  ctx.lineWidth = Math.max(1, size * 0.035);
  ctx.stroke();

  // 말풍선 꼬리
  ctx.beginPath();
  ctx.moveTo(-size * 0.16, size * 0.64);
  ctx.lineTo(size * 0.16, size * 0.64);
  ctx.lineTo(0, size * 0.95);
  ctx.closePath();
  ctx.fillStyle = "rgba(6, 11, 16, 0.62)";
  ctx.fill();

  // 이모지
  ctx.font = `${Math.round(size * 0.92)}px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(emojiForPlayer(playerIndex), 0, size * 0.03);

  ctx.restore();
}

// ── 정보 패널 ───────────────────────────────────────────────
function updateReadouts(now) {
  // DOM 갱신은 초당 ~10회로 제한
  if (now - state.tableTime < 100) return;
  state.tableTime = now;

  updateGameHud(now);

  const hand = state.hands[0];
  if (!hand) {
    els.infoHandedness.textContent = "—";
    els.infoConfidence.textContent = "—";
    els.infoKeypoints.textContent = state.running ? "0" : "—";
    updateTable(null);
    return;
  }

  els.infoHandedness.textContent = hand.handedness
    ? `${koreanHand(hand.handedness)} (${hand.handedness})`
    : "—";
  els.infoConfidence.textContent =
    typeof hand.confidence === "number" && Number.isFinite(hand.confidence)
      ? `${(hand.confidence * 100).toFixed(1)}%`
      : "—";
  els.infoKeypoints.textContent = String(hand.keypoints.length);

  updateTable(hand);
}

function updateTable(hand) {
  tableRows.forEach((row, index) => {
    if (!hand || !hand.keypoints[index]) {
      row.cells[0].textContent = String(index);
      row.cells[1].textContent = row.name;
      row.cells[2].textContent = "—";
      row.cells[3].textContent = "—";
      row.cells[4].textContent = "—";
      row.tr.classList.add("is-empty");
      return;
    }

    const kp = hand.keypoints[index];
    const kp3d = hand.keypoints3D ? hand.keypoints3D[index] : null;
    const hasXY = Number.isFinite(kp.x) && Number.isFinite(kp.y);

    row.cells[0].textContent = String(index);
    row.cells[1].textContent = kp.name || row.name;
    row.cells[2].textContent = hasXY ? Math.round(kp.x) : "—";
    row.cells[3].textContent = hasXY ? Math.round(kp.y) : "—";
    row.cells[4].textContent =
      kp3d && Number.isFinite(kp3d.z) ? kp3d.z.toFixed(3) : "—";
    row.tr.classList.remove("is-empty");
  });
}

function buildKeypointTable() {
  const fragment = document.createDocumentFragment();

  for (let i = 0; i < KEYPOINT_COUNT; i += 1) {
    const tr = document.createElement("tr");
    tr.className = "is-empty";

    const cells = [];
    for (let c = 0; c < 5; c += 1) {
      const td = document.createElement("td");
      td.textContent = "—";
      tr.appendChild(td);
      cells.push(td);
    }

    const name = KEYPOINT_NAMES[i] || String(i);
    cells[0].textContent = String(i);
    cells[1].textContent = name;
    fragment.appendChild(tr);
    tableRows.push({ tr, cells, name });
  }

  els.keypointBody.appendChild(fragment);
}

// ── 유틸 ────────────────────────────────────────────────────
function resizeCanvasToVideo() {
  const vw = els.video.videoWidth || 640;
  const vh = els.video.videoHeight || 480;

  els.canvas.width = vw;
  els.canvas.height = vh;
  els.stage.style.aspectRatio = `${vw} / ${vh}`;
}

/** 모델에 넣을 프레임을 담는 오프스크린 캔버스 준비 */
function setupDetectCanvas() {
  const vw = els.video.videoWidth || 640;
  const vh = els.video.videoHeight || 480;

  const canvas = document.createElement("canvas");
  canvas.width = vw;
  canvas.height = vh;

  state.detectCanvas = canvas;
  state.detectCtx = canvas.getContext("2d", { alpha: false });
  updateDetectCanvas();
}

/** 최신 웹캠 프레임을 감지용 캔버스로 복사 (좌우 반전 없음) */
function updateDetectCanvas() {
  const { detectCanvas, detectCtx } = state;
  const vw = els.video.videoWidth;
  const vh = els.video.videoHeight;
  if (!detectCanvas || !detectCtx || !vw || !vh) return;

  if (detectCanvas.width !== vw || detectCanvas.height !== vh) {
    detectCanvas.width = vw;
    detectCanvas.height = vh;
  }
  detectCtx.drawImage(els.video, 0, 0, vw, vh);
}

function clearCanvas() {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, els.canvas.width, els.canvas.height);
}

function getConnections(pose) {
  try {
    const connections = pose.getConnections();
    return Array.isArray(connections) && connections.length
      ? connections
      : FALLBACK_CONNECTIONS;
  } catch (error) {
    console.warn("[HandPose] getConnections() 실패:", error);
    return FALLBACK_CONNECTIONS;
  }
}

function setStatus(stateName, text) {
  els.status.dataset.state = stateName;
  els.statusText.textContent = text;
}

function koreanHand(handedness) {
  const value = String(handedness).toLowerCase();
  if (value === "left") return "왼손";
  if (value === "right") return "오른손";
  return handedness;
}

function describeError(error) {
  if (error && error.message === "CAMERA_UNSUPPORTED") {
    return "이 브라우저는 카메라 API를 지원하지 않습니다. 최신 Chrome/Edge/Safari에서 localhost 또는 https 주소로 열어주세요.";
  }

  switch (error && error.name) {
    case "NotAllowedError":
    case "SecurityError":
      return "카메라 권한이 거부되었습니다. 주소창의 카메라 아이콘에서 권한을 허용한 뒤 다시 시도해 주세요.";
    case "NotFoundError":
    case "DevicesNotFoundError":
      return "카메라를 찾을 수 없습니다. 웹캠 연결을 확인해 주세요.";
    case "NotReadableError":
    case "TrackStartError":
      return "카메라를 사용할 수 없습니다. 다른 앱(Zoom, 카메라 등)이 웹캠을 사용 중인지 확인해 주세요.";
    case "OverconstrainedError":
      return "카메라가 요청한 해상도를 지원하지 않습니다. 다른 웹캠이나 브라우저로 시도해 주세요.";
    default:
      return "HandPose를 시작하지 못했습니다. 인터넷 연결(모델 다운로드)과 카메라 권한을 확인한 뒤 다시 시도해 주세요.";
  }
}

function hexToRgba(hex, alpha) {
  const value = hex.replace("#", "");
  const r = parseInt(value.slice(0, 2), 16);
  const g = parseInt(value.slice(2, 4), 16);
  const b = parseInt(value.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function easeOutBack(t) {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}

init();
