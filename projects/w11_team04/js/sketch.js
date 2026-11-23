/**
 * sketch.js
 * ------------------------------------------------------------
 * p5.js 스케치
 *  1) 웹캠을 직접 getUserMedia 로 열어 오류를 정확히 처리
 *  2) ml5.handPose 모델 로드
 *  3) detectStart() 로 실시간 감지 (또는 데모 이미지 1회 분석)
 *  4) draw() 에서 웹캠(거울 모드) 위에 랜드마크/제스처 그리기
 *
 * 손 데이터 형태:
 *   hands[0].keypoints    → [{x, y, name}, ...] 21개
 *   hands[0].keypoints3D  → [{x, y, z}, ...]
 *   hands[0].thumb_tip 등 → {x, y, x3D, y3D, z3D} (이름으로 바로 접근)
 *   hands[0].handedness   → "Left" | "Right"
 *   hands[0].confidence   → 0 ~ 1
 */

let handPose = null;
let modelLoadPromise = null;
let video = null;
let cameraStream = null;
let cameraReady = false;
let cameraStartedAt = 0;

let hands = [];
let connections = [];
let latestHands = [];
let latestAnalyses = [];

let captureCanvas = null;
let captureCtx = null;
let loopRunning = false;
let loopPromise = null;

let source = "camera"; // "camera" | "demo"
let demoImage = null;
let detectionActive = false;

/** 화면 토글 상태 */
const view = {
  skeleton: true,
  keypoints: true,
  labels: true,
};

let lastHudUpdate = 0;
let lastFpsUpdate = 0;

/** 손가락별 관절 인덱스 → 색상 조회용 테이블 */
const fingerOfIndex = [];

/* ------------------------------------------------------------------ */
/* 시작                                                                */
/* ------------------------------------------------------------------ */

function setup() {
  HUD.init(CONFIG.model.maxHands);
  Magic.init();
  HUD.setStatus("loading", "화면을 준비하는 중…");

  const canvas = createCanvas(CONFIG.canvas.width, CONFIG.canvas.height);
  canvas.parent("canvas-holder");
  canvas.elt.setAttribute("aria-label", "웹캠과 손 랜드마크가 표시되는 캔버스");

  buildFingerIndexTable();
  updateModeText();
  bindUi();
  Game.init();
  frameRate(60);

  // draw() 는 바로 돌고, 카메라/모델은 백그라운드에서 준비합니다.
  init();
}

async function init() {
  // 카메라와 모델을 동시에 준비
  const [cameraOk, model] = await Promise.all([startCamera(), ensureModel()]);

  if (cameraOk && model) {
    startDetection();
    HUD.setStatus("live", "손을 추적하는 중");
  }
}

/* ------------------------------------------------------------------ */
/* 카메라                                                              */
/* ------------------------------------------------------------------ */

async function startCamera() {
  if (cameraReady && isVideoReady()) return true;

  HUD.setStatus("loading", "카메라 권한을 확인하는 중…");

  if (!window.isSecureContext) {
    if (location.protocol === "file:") {
      HUD.showCameraError({
        title: "파일로 열면 카메라를 쓸 수 없어요",
        message:
          "브라우저 보안 정책상 file:// 에서는 웹캠이 차단됩니다. 마우스·키보드로 게임을 즐기거나 로컬 서버로 열어 주세요.",
        steps: [
          "아래 '🎮 마우스로 게임하기' 버튼을 누르면 바로 플레이할 수 있어요.",
          "캔버스를 마우스로 움직여 조종하고, 클릭(또는 Space)으로 폭탄을 쏘세요.",
          "웹캠으로 하려면 터미널에서 python3 -m http.server 8000 실행 후 http://localhost:8000 접속",
        ],
      });
      HUD.setStatus("error", "마우스·키보드로 플레이할 수 있어요");
      return false;
    }

    HUD.showCameraError({
      title: "보안 연결이 아니에요",
      message: "브라우저는 https 또는 localhost 에서만 카메라를 허용합니다.",
      steps: [
        "터미널에서 python3 -m http.server 8000 실행",
        "http://localhost:8000 으로 다시 접속해 주세요.",
      ],
    });
    return false;
  }

  if (!navigator.mediaDevices?.getUserMedia) {
    HUD.showCameraError({
      title: "이 브라우저는 카메라를 지원하지 않아요",
      message: "Chrome, Edge, Safari 최신 버전에서 열어 주세요.",
      steps: ["Chrome 또는 Safari를 최신 버전으로 업데이트", "다른 브라우저에서 주소를 다시 열기"],
    });
    return false;
  }

  try {
    cameraStream = await navigator.mediaDevices.getUserMedia(CONFIG.camera);

    video = document.createElement("video");
    video.playsInline = true;
    video.autoplay = true;
    video.muted = true;
    video.srcObject = cameraStream;
    video.style.cssText =
      "position:fixed;left:-10px;bottom:-10px;width:2px;height:2px;opacity:0;pointer-events:none;";
    document.body.appendChild(video);

    await video.play().catch(() => {});
    await waitForVideo(video, 8000);

    if (!isVideoReady()) {
      const error = new Error("카메라에서 영상 신호가 오지 않았어요.");
      error.name = "TimeoutError";
      throw error;
    }

    cameraReady = true;
    cameraStartedAt = millis();
    HUD.hideCameraError();
    HUD.setStatus("loading", "카메라 준비 완료 · 모델을 기다리는 중…");
    return true;
  } catch (error) {
    console.error("[camera]", error);
    stopCamera();
    HUD.showCameraError(cameraErrorInfo(error));
    return false;
  }
}

/** 카메라 스트림 정리 */
function stopCamera() {
  cameraReady = false;
  detectionActive = false;
  loopRunning = false;

  if (cameraStream) {
    cameraStream.getTracks().forEach((track) => track.stop());
    cameraStream = null;
  }
  if (video) {
    video.srcObject = null;
    video.remove();
    video = null;
  }
}

/** "다시 시도" 버튼 */
async function retryCamera() {
  HUD.hideCameraError();
  HUD.setStatus("loading", "카메라를 다시 연결하는 중…");
  stopCamera();

  const cameraOk = await startCamera();
  if (!cameraOk) return;

  const model = await ensureModel();
  if (!model) return;

  source = "camera";
  demoImage = null;
  updateDemoButton();
  startDetection();
  HUD.setStatus("live", "손을 추적하는 중");
}

/** 웹캠에 실제 첫 프레임이 들어왔는지 확인 */
function isVideoReady() {
  return Boolean(video && video.readyState >= 2 && video.videoWidth > 0);
}

function waitForVideo(element, timeoutMs) {
  return new Promise((resolve) => {
    if (element.readyState >= 2 && element.videoWidth > 0) {
      resolve();
      return;
    }
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      element.removeEventListener("loadeddata", finish);
      resolve();
    };
    element.addEventListener("loadeddata", finish);
    setTimeout(finish, timeoutMs);
  });
}

/** getUserMedia 오류를 사용자에게 설명 */
function cameraErrorInfo(error) {
  const name = error?.name || "";

  if (name === "NotAllowedError" || name === "SecurityError") {
    // file:// 로 더블클릭해서 연 경우: 브라우저가 웹캠을 차단합니다.
    if (location.protocol === "file:") {
      return {
        title: "파일로 열면 카메라를 쓸 수 없어요",
        message:
          "브라우저 보안 정책상 file:// 에서는 웹캠이 차단됩니다. 마우스·키보드로 게임을 즐기거나, 로컬 서버로 열어 주세요.",
        steps: [
          "아래 '마우스로 게임하기' 버튼을 누르면 바로 플레이할 수 있어요.",
          "웹캠으로 하려면 터미널에서 python3 -m http.server 8000 실행",
          "http://localhost:8000 으로 접속한 뒤 카메라를 허용",
        ],
      };
    }

    return {
      title: "카메라 권한이 차단되어 있어요",
      message:
        "브라우저 또는 앱이 카메라 사용을 막았습니다. 권한을 허용한 뒤 다시 시도해 주세요.",
      steps: [
        "주소창 왼쪽의 자물쇠/카메라 아이콘을 눌러 '카메라 허용'으로 변경",
        "페이지를 새로고침하거나 아래 '다시 시도' 버튼 클릭",
        "OpenCode 미리보기 창에서는 카메라가 차단될 수 있어요. Chrome/Safari에서 http://localhost:8000 을 열어 주세요.",
      ],
    };
  }

  if (name === "NotFoundError" || name === "OverconstrainedError") {
    return {
      title: "카메라 장치를 찾을 수 없어요",
      message: "웹캠이 연결되어 있는지 확인해 주세요.",
      steps: [
        "USB 웹캠이라면 연결을 다시 확인",
        "노트북 덮개/카메라 셔터가 닫혀 있지 않은지 확인",
        "다른 화상회의 앱(Zoom 등)을 종료한 뒤 다시 시도",
      ],
    };
  }

  if (name === "NotReadableError" || name === "AbortError") {
    return {
      title: "다른 앱이 카메라를 사용 중이에요",
      message: "Zoom, Meet, 카메라 앱 등 카메라를 쓰는 프로그램을 종료해 주세요.",
      steps: [
        "화상회의/녹화 앱을 모두 종료",
        "아래 '다시 시도' 버튼 클릭",
        "그래도 안 되면 브라우저를 완전히 종료 후 다시 실행",
      ],
    };
  }

  if (name === "TimeoutError") {
    return {
      title: "카메라 신호가 오지 않아요",
      message: "권한은 허용됐지만 영상이 들어오지 않습니다.",
      steps: [
        "다른 앱이 카메라를 점유하고 있는지 확인",
        "USB를 뺐다가 다시 연결",
        "브라우저 새로고침 후 다시 시도",
      ],
    };
  }

  return {
    title: "카메라를 열지 못했어요",
    message: error?.message || "알 수 없는 오류가 발생했습니다.",
    steps: [
      "브라우저를 새로고침하고 다시 시도",
      "Chrome 또는 Safari 최신 버전 사용",
      "카메라 없이 확인하려면 '데모 이미지로 보기'를 눌러 주세요.",
    ],
  };
}

/* ------------------------------------------------------------------ */
/* 모델 / 감지                                                         */
/* ------------------------------------------------------------------ */

async function ensureModel() {
  if (handPose?.model) return handPose;
  if (modelLoadPromise) return modelLoadPromise;

  if (typeof ml5 === "undefined") {
    HUD.showCameraError({
      title: "ml5.js를 불러오지 못했어요",
      message: "인터넷 연결을 확인한 뒤 페이지를 새로고침해 주세요.",
      steps: [
        "인터넷 연결 확인 (모델을 CDN에서 내려받습니다)",
        "광고 차단/방화벽 확장 프로그램 잠시 끄기",
        "Ctrl/Cmd + Shift + R 로 강력 새로고침",
      ],
    });
    return null;
  }

  HUD.setStatus("loading", "손 인식 모델을 불러오는 중…");

  modelLoadPromise = (async () => {
    try {
      // ml5.handPose() 는 인스턴스를 바로 돌려주고,
      // 실제 모델 로딩 완료는 instance.ready 로 기다려야 합니다.
      const instance = ml5.handPose(CONFIG.model);
      await instance.ready;

      handPose = instance;
      connections = instance.getConnections();
      return instance;
    } catch (error) {
      console.error("[model]", error);
      modelLoadPromise = null; // 다음 시도에서 다시 로드
      HUD.showCameraError({
        title: "손 인식 모델을 불러오지 못했어요",
        message: error?.message || "모델 다운로드에 실패했습니다.",
        steps: [
          "인터넷 연결을 확인해 주세요",
          "잠시 후 새로고침 (모델 파일이 큽니다)",
          "사내망/학교망이라면 방화벽 정책 확인",
        ],
      });
      return null;
    }
  })();

  return modelLoadPromise;
}

function startDetection() {
  if (!handPose || !cameraReady || source !== "camera" || loopRunning) return;
  loopPromise = runDetectionLoop();
}

/**
 * 실시간 감지 루프.
 * ml5 의 detectStart(video) 도 가능하지만, 브라우저/환경에 따라
 * <video> 엘리먼트 프레임이 비어 보이는 경우가 있어
 * "현재 화면 프레임을 캔버스로 캡처 → detect(canvas)" 방식으로 돌립니다.
 * (ml5 공식 API 인 detect() 를 그대로 사용합니다)
 */
async function runDetectionLoop() {
  loopRunning = true;
  detectionActive = true;

  while (loopRunning && source === "camera" && cameraReady) {
    if (captureVideoFrame()) {
      try {
        hands = await handPose.detect(captureCanvas);
      } catch (error) {
        console.error("[detect]", error);
        await delay(300);
      }
    }
    await nextFrame();
  }

  loopRunning = false;
  detectionActive = false;
}

/** 웹캠의 현재 프레임을 캡처용 캔버스에 복사 */
function captureVideoFrame() {
  const width_ = video?.videoWidth;
  const height_ = video?.videoHeight;
  if (!width_ || !height_) return false;

  if (!captureCanvas) {
    captureCanvas = document.createElement("canvas");
    captureCtx = captureCanvas.getContext("2d");
  }
  if (captureCanvas.width !== width_ || captureCanvas.height !== height_) {
    captureCanvas.width = width_;
    captureCanvas.height = height_;
  }

  captureCtx.drawImage(video, 0, 0, width_, height_);
  return true;
}

function nextFrame() {
  return new Promise((resolve) => requestAnimationFrame(() => resolve()));
}

async function stopDetection() {
  loopRunning = false;
  if (loopPromise) {
    // 탭이 숨겨져 rAF 가 멈춘 경우에도 무한 대기하지 않도록 제한
    await Promise.race([loopPromise, delay(1500)]);
    loopPromise = null;
  }
  detectionActive = false;
  hands = [];
}

/** ml5 콜백 (데모 이미지 등 단발 감지에서 사용) */
function gotHands(results) {
  hands = results;
}

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/* ------------------------------------------------------------------ */
/* 데모 이미지 (카메라 없이 모델 확인)                                 */
/* ------------------------------------------------------------------ */

async function showDemo() {
  HUD.hideCameraError();

  const model = await ensureModel();
  if (!model) return;

  await stopDetection();
  source = "demo";
  demoImage = null;
  hands = [];
  HUD.setStatus("loading", "데모 이미지를 분석하는 중…");

  try {
    demoImage = await loadImageElement(CONFIG.demo.imageUrl);
    const results = await handPose.detect(demoImage);
    hands = results;
    HUD.setStatus(
      results.length ? "live" : "error",
      results.length
        ? `데모 이미지 · 손 ${results.length}개`
        : "데모 이미지에서 손을 찾지 못했어요"
    );
    HUD.hideCanvasHint();
  } catch (error) {
    console.error("[demo]", error);
    source = "camera";
    HUD.setStatus("error", "데모 이미지를 불러오지 못했어요");
  }

  updateDemoButton();
}

async function backToCamera() {
  source = "camera";
  demoImage = null;
  hands = [];
  updateDemoButton();

  if (cameraReady && handPose) {
    startDetection();
    HUD.setStatus("live", "손을 추적하는 중");
    return;
  }

  const cameraOk = await startCamera();
  if (!cameraOk) return;

  const model = await ensureModel();
  if (!model) return;

  startDetection();
  HUD.setStatus("live", "손을 추적하는 중");
}

function updateDemoButton() {
  const button = document.getElementById("demo-btn");
  if (!button) return;
  button.textContent = source === "demo" ? "카메라로 돌아가기" : "데모 이미지";
  button.classList.toggle("is-active", source === "demo");
}

function loadImageElement(url) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("이미지를 불러오지 못했습니다."));
    img.src = url;
  });
}

/* ------------------------------------------------------------------ */
/* 그리기                                                              */
/* ------------------------------------------------------------------ */

function draw() {
  background(...CONFIG.style.background);

  // 마법 이펙트/게임은 초 단위 시간으로 움직입니다.
  const deltaSeconds = Math.min((deltaTime || 16) / 1000, 0.05);
  // 게임 중에는 손가락 마법(자유 연사) 입력을 잠시 막고,
  // 폭발 파티클만 계속 갱신되도록 빈 배열을 넘깁니다.
  const magicHands = Game.isActive() ? [] : latestHands;
  const magicAnalyses = Game.isActive() ? [] : latestAnalyses;

  if (source === "demo") {
    if (!demoImage) {
      latestHands = [];
      latestAnalyses = [];
      drawPlaceholder();
      Game.drawBackdrop();
      Game.update(deltaSeconds, [], []);
      Game.draw();
      Magic.update(deltaSeconds, [], []);
      Magic.draw();
      tickStats();
      return;
    }
    HUD.hideCanvasHint();
    const transform = getTransform();
    drawMirroredSource(demoImage, transform);
    Game.drawBackdrop();
    renderHands(transform);
    Game.update(deltaSeconds, latestHands, latestAnalyses);
    Game.draw();
    Magic.update(deltaSeconds, magicHands, magicAnalyses);
    Magic.draw();
    tickStats();
    return;
  }

  if (!cameraReady || !isVideoReady()) {
    latestHands = [];
    latestAnalyses = [];
    drawPlaceholder();
    Game.drawBackdrop();
    Game.update(deltaSeconds, [], []);
    Game.draw();
    Magic.update(deltaSeconds, [], []);
    Magic.draw();
    tickStats();
    return;
  }

  HUD.hideCanvasHint();
  const transform = getTransform();
  drawMirroredSource(video, transform);
  Game.drawBackdrop();
  renderHands(transform);
  drawNoHandsHint();
  Game.update(deltaSeconds, latestHands, latestAnalyses);
  Game.draw();
  Magic.update(deltaSeconds, magicHands, magicAnalyses);
  Magic.draw();
  tickStats();
}

/** 화면(캔버스) 좌표계 변환 정보 */
function getTransform() {
  const element = source === "demo" ? demoImage : video;
  const sourceWidth =
    element?.videoWidth || element?.naturalWidth || CONFIG.canvas.width;
  const sourceHeight =
    element?.videoHeight || element?.naturalHeight || CONFIG.canvas.height;

  // 카메라는 화면을 꽉 채우고(cover), 데모 이미지는 전체가 보이도록(contain)
  const fit = source === "demo" ? Math.min : Math.max;
  const scale = sourceWidth && sourceHeight ? fit(width / sourceWidth, height / sourceHeight) : 1;

  return {
    scale,
    dx: (width - sourceWidth * scale) / 2,
    dy: (height - sourceHeight * scale) / 2,
  };
}

/** 영상/이미지를 거울처럼 좌우 반전해서 그리기 */
function drawMirroredSource(element, transform) {
  const sourceWidth = element.videoWidth || element.naturalWidth;
  const sourceHeight = element.videoHeight || element.naturalHeight;
  const drawWidth = sourceWidth * transform.scale;
  const drawHeight = sourceHeight * transform.scale;
  const dx = (width - drawWidth) / 2;
  const dy = (height - drawHeight) / 2;

  push();
  translate(width, 0);
  scale(-1, 1);
  drawingContext.drawImage(element, dx, dy, drawWidth, drawHeight);
  pop();

  // 살짝 어둡게 + 비네팅 느낌
  noStroke();
  fill(6, 8, 14, 38);
  rect(0, 0, width, height);
}

/** 손 랜드마크 좌표를 캔버스 좌표로 변환 */
function mapHand(hand, transform) {
  const keypoints = hand.keypoints.map((point) => ({
    name: point.name,
    x: transform.dx + point.x * transform.scale,
    y: transform.dy + point.y * transform.scale,
  }));

  const mapped = {
    handedness: hand.handedness,
    confidence: hand.confidence,
    keypoints,
  };

  // 이름으로 접근하는 keypoint (thumb_tip 등)
  for (const keypoint of keypoints) {
    mapped[keypoint.name] = { x: keypoint.x, y: keypoint.y };
  }

  return mapped;
}

function renderHands(transform) {
  latestHands = hands.map((hand) => mapHand(hand, transform));
  latestAnalyses = latestHands.map((hand) => HandAnalyzer.analyze(hand));
  latestHands.forEach((hand, index) => drawHand(hand, latestAnalyses[index]));
}

/** HUD/FPS 갱신 (DOM 비용을 줄이기 위해 8fps 정도로 제한) */
function tickStats() {
  if (millis() - lastHudUpdate > 120) {
    lastHudUpdate = millis();
    HUD.update(latestHands, latestAnalyses);
  }
  if (millis() - lastFpsUpdate > 500) {
    lastFpsUpdate = millis();
    HUD.setFps(frameRate());
  }
}

/** 손 하나: 뼈대 → 관절점 → 손끝 → 핀치 */
function drawHand(hand, analysis) {
  if (view.skeleton) drawSkeleton(hand);
  if (view.keypoints) drawKeypoints(hand);
  drawFingertips(hand);
  if (analysis.isPinching) drawPinch(hand, analysis);
  drawWristTag(hand, analysis);
}

function drawSkeleton(hand) {
  strokeWeight(3);
  strokeCap(ROUND);

  for (const [aIndex, bIndex] of connections) {
    const a = hand.keypoints[aIndex];
    const b = hand.keypoints[bIndex];
    if (!a || !b) continue;

    const fingerKey = fingerOfIndex[aIndex] || fingerOfIndex[bIndex];
    const base = fingerKey ? CONFIG.fingers[fingerKey].color : "#7fe9ff";

    const boneColor = color(base);
    boneColor.setAlpha(CONFIG.style.skeletonAlpha);
    stroke(boneColor);
    line(a.x, a.y, b.x, b.y);
  }
}

function drawKeypoints(hand) {
  noStroke();
  for (const keypoint of hand.keypoints) {
    // 바깥쪽 부드러운 빛
    fill(255, 255, 255, 45);
    circle(keypoint.x, keypoint.y, CONFIG.style.jointSize + 8);
    // 안쪽 점
    fill(255);
    circle(keypoint.x, keypoint.y, CONFIG.style.jointSize * 0.55);
  }
}

function drawFingertips(hand) {
  noFill();

  for (const key of FINGER_ORDER) {
    const { color: hex, tipIndex, label } = CONFIG.fingers[key];
    const tip = hand.keypoints[tipIndex];
    if (!tip) continue;

    stroke(hex);
    strokeWeight(2);
    circle(tip.x, tip.y, CONFIG.style.tipSize);

    fill(hex);
    noStroke();
    circle(tip.x, tip.y, 4);

    // 손끝 라벨
    if (view.labels && key !== "middle") {
      textSize(CONFIG.style.labelSize);
      textAlign(LEFT, CENTER);
      fill(hex);
      text(label, tip.x + 12, tip.y - 10);
    }
  }
}

function drawPinch(hand, analysis) {
  const thumb = hand.thumb_tip;
  const indexFinger = hand.index_finger_tip;
  const cx = (thumb.x + indexFinger.x) / 2;
  const cy = (thumb.y + indexFinger.y) / 2;
  const diameter = analysis.pinch * analysis.scale;

  noFill();
  stroke(255, 214, 102, 220);
  strokeWeight(2);
  circle(cx, cy, diameter + 18);

  stroke(255, 214, 102, 110);
  strokeWeight(1);
  line(thumb.x, thumb.y, indexFinger.x, indexFinger.y);

  noStroke();
  fill(255, 214, 102, 40);
  circle(cx, cy, diameter + 34);
}

function drawWristTag(hand, analysis) {
  const wrist = hand.wrist;
  if (!wrist) return;

  const textValue = `${analysis.gesture.label} · ${analysis.extendedCount}/5`;
  textSize(13);
  const tagWidth = textWidth(textValue) + 20;

  // 라벨 배경
  noStroke();
  fill(9, 12, 20, 175);
  rect(wrist.x - tagWidth / 2, wrist.y + 18, tagWidth, 26, 13);

  fill(255);
  textAlign(CENTER, CENTER);
  text(textValue, wrist.x, wrist.y + 31.5);
}

/** 카메라는 켜졌는데 손이 한동안 안 잡힐 때 도움말 */
function drawNoHandsHint() {
  if (hands.length > 0 || !cameraReady) return;
  if (millis() - cameraStartedAt < 2500) return;

  const message = "손이 잘 안 보이나요? 밝은 곳에서 손바닥을 펴 보세요";
  push();
  textSize(13);
  const boxWidth = textWidth(message) + 28;

  noStroke();
  fill(9, 12, 20, 175);
  rect(width / 2 - boxWidth / 2, height - 56, boxWidth, 30, 15);

  fill(255, 255, 255, 200);
  textAlign(CENTER, CENTER);
  text(message, width / 2, height - 41);
  pop();
}

/** 모델/카메라 준비 전 화면 */
function drawPlaceholder() {
  push();
  // 은은한 스캔 라인 느낌 (안내 문구는 HTML 오버레이가 담당)
  noStroke();
  fill(255, 255, 255, 10);
  for (let y = (frameCount * 2) % 24; y < height; y += 24) {
    rect(0, y, width, 1);
  }
  pop();
}

/** 관절 인덱스 → 손가락 키 매핑 */
function buildFingerIndexTable() {
  for (const key of FINGER_ORDER) {
    for (const index of CONFIG.fingers[key].range) {
      fingerOfIndex[index] = key;
    }
  }
}

/* ------------------------------------------------------------------ */
/* UI 바인딩 / 키보드                                                  */
/* ------------------------------------------------------------------ */

function bindUi() {
  document
    .getElementById("retry-camera")
    ?.addEventListener("click", retryCamera);

  document.getElementById("use-demo")?.addEventListener("click", showDemo);

  // file:// 로 열어 카메라를 못 쓰는 사용자를 위한 바로 플레이 버튼
  document.getElementById("game-from-error")?.addEventListener("click", () => {
    HUD.hideCameraError();
    HUD.hideCanvasHint();
    Game.start();
  });

  document.getElementById("demo-btn")?.addEventListener("click", () => {
    if (source === "demo") {
      backToCamera();
    } else {
      showDemo();
    }
  });
}

/* ------------------------------------------------------------------ */
/* 마우스 / 터치                                                     */
/* ------------------------------------------------------------------ */

/** 캔버스 위에서 일어난 일인지 확인 (사이드 패널 클릭과 구분) */
function isOverCanvas(event) {
  const canvasEl = document.querySelector("canvas");
  if (canvasEl && event && typeof event.clientX === "number" && typeof event.clientY === "number") {
    const rect = canvasEl.getBoundingClientRect();
    return (
      event.clientX >= rect.left &&
      event.clientX <= rect.right &&
      event.clientY >= rect.top &&
      event.clientY <= rect.bottom
    );
  }
  return mouseX >= 0 && mouseX <= width && mouseY >= 0 && mouseY <= height;
}

function updatePointerFromMouse(event) {
  if (!isOverCanvas(event)) return;
  if (mouseX >= 0 && mouseX <= width && mouseY >= 0 && mouseY <= height) {
    Game.setPointer(mouseX, mouseY);
  }
}

function mouseMoved(event) {
  updatePointerFromMouse(event);
}

function mouseDragged(event) {
  updatePointerFromMouse(event);
}

function touchMoved(event) {
  updatePointerFromMouse(event);
  return false;
}

function mousePressed(event) {
  if (!isOverCanvas(event)) return true;

  // 대기 / 게임 오버 → 클릭으로 시작
  if (Game.state === "ready" || Game.state === "over") {
    updatePointerFromMouse(event);
    Game.start();
    return false;
  }

  // 플레이 중 클릭 → 폭탄
  if (Game.state === "playing") {
    Game.useBomb();
    return false;
  }

  return true;
}

function touchStarted(event) {
  return mousePressed(event);
}

function touchEnded() {
  return false;
}

function keyPressed(event) {
  const key = (event?.key || "").toLowerCase();
  const playing = Game.state === "playing";

  // 게임 중에는 이동키(WASD/S/K/L 등)와 겹치지 않도록 화면 토글을 잠급니다.
  if (key === "s" && !playing) {
    view.skeleton = !view.skeleton;
  } else if (key === "k" && !playing) {
    view.keypoints = !view.keypoints;
  } else if (key === "l" && !playing) {
    view.labels = !view.labels;
  } else if (key === "f") {
    toggleFullscreen();
    return false;
  } else if (key === "1") {
    Magic.setMode("fire");
    return false;
  } else if (key === "2") {
    Magic.setMode("ice");
    return false;
  } else if (key === "0") {
    Magic.setMode("off");
    return false;
  } else if (key === "c") {
    Magic.reset();
    return false;
  } else if (key === "enter") {
    if (Game.state === "paused") {
      Game.togglePause();
    } else if (Game.state !== "playing") {
      Game.start();
    }
    return false;
  } else if (key === " " || event?.code === "Space") {
    if (Game.state === "playing") {
      Game.useBomb(0);
    } else if (Game.state !== "paused") {
      Game.start();
    }
    return false;
  } else if (key === "b") {
    // P2 폭탄
    if (Game.state === "playing") Game.useBomb(1);
    return false;
  } else if (key === "p") {
    Game.togglePause();
    return false;
  } else if (key === "g") {
    Game.reset();
    return false;
  } else if (key.startsWith("arrow")) {
    // 방향키로 페이지가 스크롤되지 않도록
    return false;
  } else {
    return true;
  }

  updateModeText();
  return false;
}

function updateModeText() {
  const parts = [];
  if (view.skeleton) parts.push("뼈대");
  if (view.keypoints) parts.push("관절");
  if (view.labels) parts.push("라벨");
  HUD.setMode(parts.length ? parts.join(" + ") : "숨김");
}

function toggleFullscreen() {
  const isFull = document.fullscreenElement;
  if (isFull) {
    document.exitFullscreen?.();
  } else {
    document.documentElement.requestFullscreen?.();
  }
}
