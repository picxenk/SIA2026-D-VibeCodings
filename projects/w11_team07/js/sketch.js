/**
 * HandPose Instruments
 * ---------------------------------
 * ml5.js HandPose로 손끝을 추적해 가상 악기를 연주합니다.
 *
 * - 기타 모드(기본): 왼손으로 코드를 고르고, 오른손으로 현을 쓸어 연주
 * - 피아노 모드: 손끝으로 건반을 눌러 연주
 * - 1/2 키로 모드 전환, ←/→ 키로 옥타브 이동
 */

const CONFIG = {
  width: 640,
  height: 480,
  maxHands: 2,
  flipHorizontal: true, // 거울 모드 (웹캠 + 관절 좌표를 함께 반전)
  keyboard: {
    height: 158,
    octaves: 2,
    startNote: 60, // C4
  },
};

const HAND_COLORS = [
  [124, 156, 255], // 파랑
  [255, 138, 180], // 분홍
];

const FINGERTIPS = [4, 8, 12, 16, 20];

// ---------------------------------------------------------------- 상태
let handPose;
let video;
let hands = [];
let connections = [];

let keyboard;
let guitar;
let game;
let mode = "guitar"; // guitar | piano

const synth = new PianoSynth();
const heldNotes = new Map(); // "handIndex:fingerIndex" -> { note, voiceId }

let showSkeleton = true;
let showKeypoints = true;
let showHUD = true;

let status = "loading"; // loading | ready | error
let statusMessage = "";

// ---------------------------------------------------------------- p5
async function setup() {
  const canvas = createCanvas(CONFIG.width, CONFIG.height);
  canvas.parent("canvas-wrap");
  pixelDensity(1);
  frameRate(60);

  const keyboardHeight = CONFIG.keyboard.height;
  keyboard = new PianoKeyboard({
    x: 0,
    y: height - keyboardHeight,
    width: width,
    height: keyboardHeight,
    startNote: CONFIG.keyboard.startNote,
    octaves: CONFIG.keyboard.octaves,
  });

  guitar = new AirGuitar({ synth });
  game = new SpaceRadioGame({ synth, guitar });
  guitar.onPluck = (stringIndex, velocity) =>
    game.onPluck(stringIndex, velocity);

  bindStartOverlay();
  window.addEventListener("keydown", handleKeyDown);

  try {
    // 1) 모델 로드
    handPose = await ml5.handPose({
      maxHands: CONFIG.maxHands,
      flipHorizontal: CONFIG.flipHorizontal,
    });

    // 2) 손가락 뼈대 연결 정보 가져오기
    connections = handPose.getConnections();

    // 3) 웹캠 준비
    video = createCapture(VIDEO);
    video.size(CONFIG.width, CONFIG.height);
    video.hide();
    watchCameraPermission();

    // 4) 감지 시작 (결과는 gotHands 콜백으로 전달)
    handPose.detectStart(video, gotHands);

    status = "ready";
    removeLoadingMessage();
  } catch (error) {
    console.error(error);
    status = "error";
    statusMessage = "모델 또는 카메라를 불러오지 못했습니다.";
    removeLoadingMessage();
  }
}

function draw() {
  background(11, 13, 18);

  const videoReady = video && video.elt && video.elt.readyState >= 2;

  if (videoReady) {
    drawMirroredVideo();
  }

  // 카메라 준비 여부와 무관하게 악기는 항상 표시합니다.
  if (mode === "guitar") {
    guitar.update(hands);
    game.update();
    guitar.draw();
    drawHands();
    if (showHUD) drawHUD();
    game.draw();
  } else {
    updatePiano();
    keyboard.draw();
    drawHands();
    if (showHUD) drawHUD();
    drawActiveNotes();
  }

  if (status === "error" && !videoReady) {
    drawStatusMessage(statusMessage);
  } else if (status === "loading" || !videoReady) {
    drawStatusMessage("카메라를 준비하는 중…");
  }
}

// ---------------------------------------------------------------- 피아노
/**
 * 각 손끝이 어느 건반 위에 있는지 확인하고,
 * 건반이 바뀌면 이전 음을 끄고 새 음을 켭니다.
 */
function updatePiano() {
  const seenFingers = new Set();
  const pressedNotes = new Set();

  for (let handIndex = 0; handIndex < hands.length; handIndex++) {
    const hand = hands[handIndex];

    for (let fingerIndex = 0; fingerIndex < FINGERTIPS.length; fingerIndex++) {
      const keypoint = hand.keypoints[FINGERTIPS[fingerIndex]];
      if (!keypoint) continue;

      const note = keyboard.noteAt(keypoint.x, keypoint.y);
      if (note === null) continue;

      const fingerKey = `${handIndex}:${fingerIndex}`;
      seenFingers.add(fingerKey);
      pressedNotes.add(note);

      const held = heldNotes.get(fingerKey);
      if (held && held.note === note) continue;

      // 손끝이 다른 건반으로 이동했으면 이전 음을 먼저 끕니다.
      if (held) synth.noteOff(held.voiceId);

      const voiceId = synth.ready ? synth.noteOn(note) : null;
      heldNotes.set(fingerKey, { note, voiceId });
    }
  }

  // 화면에서 사라졌거나 건반 밖으로 나간 손끝은 릴리즈
  for (const [fingerKey, held] of heldNotes) {
    if (!seenFingers.has(fingerKey)) {
      synth.noteOff(held.voiceId);
      heldNotes.delete(fingerKey);
    }
  }

  keyboard.setPressed(pressedNotes);
}

function releaseAllNotes() {
  synth.allNotesOff();
  heldNotes.clear();
}

function setMode(nextMode) {
  if (nextMode === mode) return;
  releaseAllNotes();
  guitar.reset();
  mode = nextMode;
}

// ---------------------------------------------------------------- 그리기
function drawMirroredVideo() {
  push();
  translate(width, 0);
  scale(-1, 1);
  image(video, 0, 0, width, height);
  pop();
}

function drawHands() {
  for (let i = 0; i < hands.length; i++) {
    const hand = hands[i];
    const color = HAND_COLORS[i % HAND_COLORS.length];

    if (showSkeleton) drawSkeleton(hand, color);
    if (showKeypoints) drawKeypoints(hand, color);
    drawHandLabel(hand, color);
  }
}

function drawSkeleton(hand, color) {
  const [r, g, b] = color;

  for (const [a, bIndex] of connections) {
    const pointA = hand.keypoints[a];
    const pointB = hand.keypoints[bIndex];
    if (!pointA || !pointB) continue;

    stroke(r, g, b, 150);
    strokeWeight(2.5);
    line(pointA.x, pointA.y, pointB.x, pointB.y);
  }
}

function drawKeypoints(hand, color) {
  const [r, g, b] = color;

  noStroke();
  for (let i = 0; i < hand.keypoints.length; i++) {
    const keypoint = hand.keypoints[i];
    const isFingertip = FINGERTIPS.includes(i);

    if (isFingertip) {
      fill(r, g, b, 45);
      circle(keypoint.x, keypoint.y, 24);
    }

    fill(r, g, b, isFingertip ? 255 : 190);
    circle(keypoint.x, keypoint.y, isFingertip ? 11 : 7);
  }
}

function drawHandLabel(hand, color) {
  // 손목(keypoint 0) 위쪽에 손 이름과 신뢰도 표시
  const wrist = hand.keypoints[0];
  if (!wrist) return;

  const [r, g, b] = color;
  const label = `${hand.handedness ?? "Hand"} ${(
    (hand.confidence ?? 0) * 100
  ).toFixed(0)}%`;

  textSize(12);
  const labelWidth = textWidth(label) + 16;

  noStroke();
  fill(0, 0, 0, 140);
  rect(wrist.x - 4, wrist.y - 34, labelWidth, 22, 6);

  fill(r, g, b);
  textAlign(LEFT, CENTER);
  text(label, wrist.x + 4, wrist.y - 23);
}

function drawHUD() {
  if (mode === "guitar") {
    // 게임 콘솔과 겹치지 않도록 하단에 한 줄로 표시
    fill(140, 150, 170, 170);
    textSize(9);
    textAlign(LEFT, BOTTOM);
    text(
      `기타 · ${synth.effectName} · 코드 ${guitar.chordName} · FPS ${frameRate().toFixed(0)}`,
      16,
      height - 6
    );
    return;
  }

  const lines = [
    `모드: ${mode === "guitar" ? "기타" : "피아노"}`,
    `효과: ${synth.effectName}`,
    mode === "guitar"
      ? `코드: ${guitar.chordName} (${guitar.autoChord ? "자동" : "고정"})`
      : `옥타브: ${keyboard.rangeLabel}`,
    `FPS: ${frameRate().toFixed(0)}`,
  ];

  const boxWidth = 190;
  const padding = 12;

  noStroke();
  fill(10, 12, 18, 180);
  rect(12, 12, boxWidth, padding * 2 + lines.length * 18, 10);

  fill(230, 233, 240);
  textSize(12);
  textAlign(LEFT, TOP);
  lines.forEach((line, i) => {
    text(line, 12 + padding, 12 + padding + i * 18);
  });
}

function drawActiveNotes() {
  const notes = [...new Set([...heldNotes.values()].map((item) => item.note))];
  if (notes.length === 0) return;

  const label = notes
    .sort((a, b) => a - b)
    .map((note) => midiToName(note))
    .join("  ");

  textSize(14);
  textAlign(RIGHT, TOP);
  const labelWidth = textWidth(label) + 24;

  noStroke();
  fill(10, 12, 18, 180);
  rect(width - labelWidth - 12, 12, labelWidth, 36, 10);

  fill(170, 195, 255);
  text(label, width - 24, 21);
}

function drawStatusMessage(message) {
  if (!message) return;

  const lines = message.split("\n");
  textSize(12);
  const maxLineWidth = Math.max(...lines.map((line) => textWidth(line)));
  const boxWidth = maxLineWidth + 28;
  const boxHeight = lines.length * 16 + 16;
  const centerX = width / 2;
  const centerY = 62;

  noStroke();
  fill(10, 12, 18, 225);
  rect(
    centerX - boxWidth / 2,
    centerY - boxHeight / 2,
    boxWidth,
    boxHeight,
    10
  );

  fill(175, 185, 205);
  textAlign(CENTER, TOP);
  lines.forEach((line, index) => {
    text(line, centerX, centerY - boxHeight / 2 + 8 + index * 16);
  });
}

function removeLoadingMessage() {
  const el = document.querySelector(".app__loading");
  if (el) el.remove();
}

// ---------------------------------------------------------------- 시작/카메라
function bindStartOverlay() {
  const overlay = document.getElementById("start-overlay");
  const button = overlay?.querySelector(".start-overlay__button");
  if (!overlay || !button) return;

  button.addEventListener("click", async () => {
    await synth.start();
    game.begin();
    overlay.classList.add("is-hidden");
    setTimeout(() => overlay.remove(), 250);
  });
}

/**
 * createCapture() 실패는 조용히 넘어가므로,
 * 일정 시간 안에 스트림이 붙지 않으면 권한 안내를 표시합니다.
 */
function watchCameraPermission() {
  const timeoutId = setTimeout(() => {
    if (!video.elt.srcObject) {
      status = "error";
      statusMessage =
        "카메라 권한이 필요합니다.\n브라우저에서 허용해 주세요.";
      releaseAllNotes();
    }
  }, 15000);

  video.elt.addEventListener(
    "loadeddata",
    () => {
      clearTimeout(timeoutId);
      if (status !== "ready") {
        status = "ready";
        removeLoadingMessage();
      }
    },
    { once: true }
  );
}

// ---------------------------------------------------------------- 콜백
function gotHands(results) {
  hands = results;
}

// ---------------------------------------------------------------- 입력
function handleKeyDown(event) {
  const pressed = event.key.toLowerCase();

  if (pressed === "s") showSkeleton = !showSkeleton;
  if (pressed === "p") showKeypoints = !showKeypoints;
  if (pressed === "h") showHUD = !showHUD;

  if (pressed === "m") {
    setMode(mode === "guitar" ? "piano" : "guitar");
  }

  if (pressed === "c" && mode === "guitar") {
    guitar.setAutoChord(!guitar.autoChord);
  }

  if (pressed === "r" && mode === "guitar") {
    game.begin();
  }

  if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
    event.preventDefault();
    releaseAllNotes();
    const direction = event.key === "ArrowLeft" ? -12 : 12;

    if (mode === "guitar") {
      guitar.setTranspose(guitar.transpose + direction);
    } else {
      keyboard.setTranspose(keyboard.transpose + direction);
    }
  }
}
