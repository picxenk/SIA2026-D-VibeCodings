const PROMPTS = [
  { title: "가장 편한 얼굴", hint: "가면은 편안해야 하니까. 힘을 빼고 카메라를 봐주세요." },
  { title: "웃기 직전", hint: "웃음을 참아보세요. 웃음은 통제되지 않을 때 진짜가 됩니다." },
  { title: "눈을 감은 순간", hint: "보이지 않아도 찍히는 얼굴입니다. 3, 2, 1에 맞춰 천천히 감아보세요." },
  { title: "누군가를 생각하는 얼굴", hint: "이 방에 없는 사람 한 명을 떠올려보세요." },
];

const ARCHIVE_KEY = "delete-booth-archive-v1";
const HOLD_MS = 2000;
const COUNT_MS = 650;

const state = {
  screen: "intro",
  busy: false,
  shooting: false,
  stream: null,
  cameraReady: false,
  deviceId: null,
  demo: false,
  shots: [],
  selected: 0,
  deleted: null,
  suggestion: null,
  archiveNo: null,
  description: null,
  sessionDate: null,
  printed: false,
  stripDataUrl: null,
  audio: null,
};

const press = { active: false, start: 0, raf: null, consumed: false };
const els = {};

document.addEventListener("DOMContentLoaded", init);

function init() {
  els.screens = Array.from(document.querySelectorAll(".screen"));
  els.video = document.getElementById("video");
  els.cameraFrame = document.getElementById("camera-frame");
  els.demoLabel = document.getElementById("demo-label");
  els.flash = document.getElementById("flash");
  els.countdown = document.getElementById("countdown");
  els.shotNumber = document.getElementById("shot-number");
  els.prompt = document.getElementById("prompt");
  els.boothHint = document.getElementById("booth-hint");
  els.boothState = document.getElementById("booth-state");
  els.shotDots = document.getElementById("shot-dots");
  els.thumbGrid = document.getElementById("thumb-grid");
  els.reviewStatus = document.getElementById("review-status");
  els.stripPreview = document.getElementById("strip-preview");
  els.doneArchive = document.getElementById("done-archive");
  els.doneDesc = document.getElementById("done-desc");
  els.doneHint = document.getElementById("done-hint");
  els.archiveList = document.getElementById("archive-list");
  els.holdbar = document.getElementById("holdbar");
  els.holdfill = document.getElementById("holdfill");
  els.holdtext = document.getElementById("holdtext");
  els.toast = document.getElementById("toast");
  els.cameraStatus = document.getElementById("camera-status");
  els.cameraPanel = document.getElementById("camera-panel");
  els.cameraPanelTitle = document.getElementById("camera-panel-title");
  els.cameraPanelBody = document.getElementById("camera-panel-body");
  els.cameraPanelList = document.getElementById("camera-panel-list");
  els.cameraRow = document.getElementById("camera-row");
  els.cameraSelect = document.getElementById("camera-select");
  els.printImage = document.getElementById("print-image");
  els.btnDemo = document.getElementById("btn-demo");
  els.btnArchive = document.getElementById("btn-archive");
  els.btnReset = document.getElementById("btn-reset");
  els.btnCameraRetry = document.getElementById("btn-camera-retry");

  bindEvents();
  checkCameraSupport();

  if (new URLSearchParams(location.search).get("demo") === "1") {
    beginSession(true);
  }
}

function bindEvents() {
  window.addEventListener("pointerdown", (event) => {
    if (event.button !== undefined && event.button !== 0) return;
    if (isUi(event.target)) return;
    onPressStart("POINTER");
  });

  window.addEventListener("pointerup", onPressEnd);
  window.addEventListener("pointercancel", onPressEnd);
  window.addEventListener("blur", cancelPress);

  window.addEventListener("keydown", onKeyDown);
  window.addEventListener("keyup", onKeyUp);

  document.addEventListener("contextmenu", (event) => event.preventDefault());
  document.addEventListener("dragstart", (event) => event.preventDefault());
  window.addEventListener("beforeunload", stopCamera);

  els.btnDemo.addEventListener("click", () => {
    els.btnDemo.blur();
    beginSession(true);
  });
  els.btnArchive.addEventListener("click", () => {
    els.btnArchive.blur();
    showArchive();
  });
  els.btnReset.addEventListener("click", () => {
    els.btnReset.blur();
    resetToIntro();
  });
  els.btnCameraRetry.addEventListener("click", () => {
    els.btnCameraRetry.blur();
    retryCamera();
  });
  els.cameraSelect.addEventListener("change", () => {
    state.deviceId = els.cameraSelect.value || null;
    stopCamera();
    retryCamera();
  });

  navigator.mediaDevices?.addEventListener?.("devicechange", refreshCameraDevices);
}

function isUi(target) {
  return Boolean(target?.closest?.("[data-ui]"));
}

/* ---------------- press handling ---------------- */

function onPressStart() {
  if (press.active) return;
  if (state.busy) return;
  if (state.screen === "booth" && state.shooting) return;

  press.active = true;
  press.start = performance.now();
  press.consumed = false;

  if (canHoldDelete()) startHoldMeter();
}

function onPressEnd() {
  if (!press.active) return;

  const held = performance.now() - press.start;
  press.active = false;
  stopHoldMeter();

  if (press.consumed) {
    press.consumed = false;
    return;
  }

  if (state.screen === "review" && held > 650) {
    toast("2초를 채워야 삭제됩니다.");
    return;
  }

  handlePress();
}

function cancelPress() {
  if (!press.active) return;
  press.active = false;
  press.consumed = false;
  stopHoldMeter();
}

function handlePress() {
  switch (state.screen) {
    case "intro":
      beginSession(false);
      break;
    case "booth":
      takeShot();
      break;
    case "review":
      moveSelection(1);
      break;
    case "done":
      handleDonePress();
      break;
    case "archive":
      resetToIntro();
      break;
    default:
      break;
  }
}

function canHoldDelete() {
  return state.screen === "review" && state.deleted === null && state.shots.length > 0;
}

function startHoldMeter() {
  els.holdbar.hidden = false;
  els.holdfill.style.width = "0%";
  const startedAt = performance.now();

  const tick = (now) => {
    if (!press.active || press.consumed) return;
    const elapsed = now - startedAt;
    const progress = Math.min(elapsed / HOLD_MS, 1);

    els.holdfill.style.width = `${progress * 100}%`;
    els.holdtext.textContent =
      progress >= 1 ? "삭제 중..." : `삭제까지 ${((HOLD_MS - elapsed) / 1000).toFixed(1)}초`;

    if (progress >= 1) {
      press.consumed = true;
      stopHoldMeter();
      completeDelete();
      return;
    }

    press.raf = requestAnimationFrame(tick);
  };

  press.raf = requestAnimationFrame(tick);
}

function stopHoldMeter() {
  if (press.raf) cancelAnimationFrame(press.raf);
  press.raf = null;
  if (els.holdbar) els.holdbar.hidden = true;
  if (els.holdfill) els.holdfill.style.width = "0%";
}

/* ---------------- screens ---------------- */

function showScreen(name) {
  state.screen = name;
  els.screens.forEach((screen) => {
    screen.hidden = screen.id !== `screen-${name}`;
  });
}

function resetSession() {
  cancelPress();
  state.shots = [];
  state.selected = 0;
  state.deleted = null;
  state.suggestion = null;
  state.archiveNo = null;
  state.description = null;
  state.printed = false;
  state.stripDataUrl = null;
  state.sessionDate = new Date();
  state.shooting = false;
  els.thumbGrid.innerHTML = "";
  els.reviewStatus.textContent = "";
  els.doneDesc.textContent = "";
  els.doneArchive.textContent = "ARCHIVE ----";
  els.doneHint.textContent = "짧게 눌러 출력";
  els.stripPreview.removeAttribute("src");
}

function beginSession(forceDemo = false) {
  if (state.busy) return;
  state.busy = true;
  resetSession();
  ensureAudio();

  let demo = forceDemo;

  if (!demo) {
    els.cameraStatus.textContent = "카메라를 준비하는 중입니다...";
    const ready = ensureCamera();
    if (!ready) {
      state.busy = false;
      els.cameraStatus.textContent =
        "카메라를 열지 못했습니다. 아래 안내를 확인하거나 오른쪽 위 ‘데모’로 진행하세요.";
      return;
    }
  }

  state.demo = demo;
  setDemoMode(demo);
  state.busy = false;
  showScreen("booth");
  updateBoothUI();
  toast(demo ? "데모 모드 · 눌러서 촬영" : "패드를 눌러 셔터를 여세요");
}

function resetToIntro() {
  stopCamera();
  state.busy = false;
  state.demo = false;
  resetSession();
  setDemoMode(false);
  showScreen("intro");
}

/* ---------------- booth ---------------- */

function updateBoothUI() {
  const index = Math.min(state.shots.length, PROMPTS.length - 1);
  const prompt = PROMPTS[index];

  els.shotNumber.textContent = String(Math.min(state.shots.length + 1, 4));
  els.prompt.textContent = prompt.title;
  els.boothHint.textContent = prompt.hint;
  els.boothState.textContent = "셔터 대기 · 짧게 누르기";

  els.shotDots.innerHTML = "";
  PROMPTS.forEach((_, i) => {
    const dot = document.createElement("span");
    if (i < state.shots.length) dot.classList.add("on");
    els.shotDots.appendChild(dot);
  });
}

async function takeShot() {
  if (state.shooting) return;
  if (state.shots.length >= PROMPTS.length) return;

  state.shooting = true;
  const index = state.shots.length;

  els.boothState.textContent = "카운트다운";
  await countdown(3);

  captureShot(index);
  fireFlash();
  shutterSound();

  state.shooting = false;

  if (state.shots.length >= PROMPTS.length) {
    showReview();
  } else {
    updateBoothUI();
    toast(`${state.shots.length}컷 완료 · 다음 컷을 눌러주세요`);
  }
}

function countdown(from) {
  return new Promise((resolve) => {
    let n = from;
    els.countdown.classList.add("visible");

    const step = () => {
      if (n <= 0) {
        els.countdown.classList.remove("visible");
        els.countdown.textContent = "";
        resolve();
        return;
      }
      els.countdown.textContent = String(n);
      beep(760, 0.055, "square", 0.035);
      n -= 1;
      setTimeout(step, COUNT_MS);
    };

    step();
  });
}

function captureShot(index) {
  if (state.demo || !state.stream) {
    state.shots.push(demoShot(index));
    return;
  }

  const video = els.video;
  const width = video.videoWidth || 1280;
  const height = video.videoHeight || 1280;
  const size = Math.min(width, height);
  const sx = (width - size) / 2;
  const sy = (height - size) / 2;

  const canvas = document.createElement("canvas");
  canvas.width = 900;
  canvas.height = 900;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });

  ctx.save();
  ctx.translate(canvas.width, 0);
  ctx.scale(-1, 1);
  ctx.drawImage(video, sx, sy, size, size, 0, 0, canvas.width, canvas.height);
  ctx.restore();

  const stats = analyzeCanvas(canvas);
  state.shots.push({
    dataUrl: canvas.toDataURL("image/jpeg", 0.9),
    prompt: PROMPTS[index].title,
    ...stats,
  });
}

function demoShot(index) {
  const canvas = document.createElement("canvas");
  canvas.width = 900;
  canvas.height = 900;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });

  const palettes = [
    ["#2b2d42", "#ef233c"],
    ["#1b263b", "#778da9"],
    ["#3d405b", "#f4a261"],
    ["#22223b", "#c9ada7"],
  ];
  const [from, to] = palettes[index % palettes.length];
  const gradient = ctx.createLinearGradient(0, 0, 900, 900);
  gradient.addColorStop(0, from);
  gradient.addColorStop(1, to);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 900, 900);

  ctx.fillStyle = "rgba(0, 0, 0, 0.22)";
  ctx.beginPath();
  ctx.arc(450, 430, 230, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "rgba(255, 255, 255, 0.92)";
  ctx.font = '600 34px "SF Mono", monospace';
  ctx.fillText(`CUT 0${index + 1}`, 54, 86);

  ctx.font = '500 62px "Apple SD Gothic Neo", sans-serif';
  wrapText(ctx, PROMPTS[index].title, 54, 710, 790, 76);

  ctx.fillStyle = "rgba(255, 255, 255, 0.62)";
  ctx.font = '400 22px "SF Mono", monospace';
  ctx.fillText("DEMO / NO CAMERA", 54, 840);

  const stats = analyzeCanvas(canvas);
  return {
    dataUrl: canvas.toDataURL("image/jpeg", 0.92),
    prompt: PROMPTS[index].title,
    ...stats,
  };
}

/* ---------------- review ---------------- */

function analyzeCanvas(canvas) {
  const small = document.createElement("canvas");
  small.width = 64;
  small.height = 64;
  const sctx = small.getContext("2d", { willReadFrequently: true });
  sctx.drawImage(canvas, 0, 0, 64, 64);

  const data = sctx.getImageData(0, 0, 64, 64).data;
  const gray = new Uint8ClampedArray(64 * 64);
  let sum = 0;

  for (let i = 0, j = 0; i < data.length; i += 4, j += 1) {
    const value = Math.round(data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114);
    gray[j] = value;
    sum += value;
  }

  return { gray, brightness: sum / gray.length, motion: 0 };
}

function analyzeShots() {
  let bestIndex = 0;
  let bestMotion = -1;

  state.shots.forEach((shot, index) => {
    let motion = 0;
    if (index > 0) {
      const previous = state.shots[index - 1].gray;
      for (let i = 0; i < shot.gray.length; i += 1) {
        motion += Math.abs(shot.gray[i] - previous[i]);
      }
      motion /= shot.gray.length;
    }
    shot.motion = motion;
    if (motion > bestMotion) {
      bestMotion = motion;
      bestIndex = index;
    }
  });

  state.suggestion = {
    index: bestIndex,
    reason: bestMotion < 1.2 ? "가장 늦게 찍힌 컷" : "가장 흔들린 컷",
  };
}

function showReview() {
  analyzeShots();
  state.selected = state.suggestion?.index ?? 0;
  renderReview();
  showScreen("review");
}

function renderReview() {
  els.thumbGrid.innerHTML = "";

  state.shots.forEach((shot, index) => {
    const cell = document.createElement("div");
    cell.className = "thumb";
    if (index === state.selected) cell.classList.add("selected");

    const img = document.createElement("img");
    img.src = shot.dataUrl;
    img.alt = `${index + 1}번째 컷`;
    cell.appendChild(img);

    const label = document.createElement("span");
    label.className = "thumb-label";
    label.textContent = `CUT 0${index + 1}`;
    cell.appendChild(label);

    els.thumbGrid.appendChild(cell);
  });

  if (state.suggestion) {
    els.reviewStatus.textContent =
      `기계의 제안: ${state.suggestion.index + 1}번째 컷 — ${state.suggestion.reason}. ` +
      `지금 선택된 컷은 ${state.selected + 1}번입니다.`;
  }
}

function moveSelection(delta) {
  if (!state.shots.length) return;
  state.selected = (state.selected + delta + state.shots.length) % state.shots.length;
  renderReview();
}

async function completeDelete() {
  if (state.deleted !== null) return;

  const index = state.selected;
  const shot = state.shots[index];
  const now = new Date();
  const archiveNo = `A-${String(Date.now() % 10000).padStart(4, "0")}`;

  state.deleted = index;
  state.archiveNo = archiveNo;
  state.description = makeDescription(shot, index, now);

  saveArchiveRecord({
    id: archiveNo,
    date: now.toISOString(),
    frame: index + 1,
    prompt: shot.prompt,
    description: state.description,
    reason: state.suggestion?.reason || "선택",
  });
  saveDeletedImage(archiveNo, shot.dataUrl);

  deletionSound();
  toast(`기록되었습니다. ${archiveNo}`);

  state.printed = false;
  state.stripDataUrl = await composeStrip();
  showDone();
}

/* ---------------- done ---------------- */

function showDone() {
  els.doneArchive.textContent = `ARCHIVE ${state.archiveNo}`;
  els.doneDesc.textContent = state.description;
  els.doneHint.textContent = "짧게 눌러 출력";
  els.stripPreview.src = state.stripDataUrl;
  showScreen("done");
}

function handleDonePress() {
  if (!state.printed) {
    printStrip();
  } else {
    resetToIntro();
  }
}

function printStrip() {
  if (!state.stripDataUrl) return;
  els.printImage.onload = () => setTimeout(() => window.print(), 150);
  els.printImage.src = state.stripDataUrl;
  state.printed = true;
  els.doneHint.textContent = "짧게 눌러 처음으로";
  toast("인쇄 대화상자를 엽니다.");
}

/* ---------------- archive ---------------- */

function showArchive() {
  let list = [];
  try {
    list = JSON.parse(localStorage.getItem(ARCHIVE_KEY) || "[]");
  } catch (error) {
    list = [];
  }

  els.archiveList.innerHTML = "";

  if (!list.length) {
    const empty = document.createElement("div");
    empty.className = "archive-empty";
    empty.textContent = "아직 이 방을 지나간 사람이 없습니다.";
    els.archiveList.appendChild(empty);
  } else {
    list.forEach((record) => {
      const card = document.createElement("article");
      card.className = "archive-card";

      const id = document.createElement("div");
      id.className = "archive-id";
      id.textContent = record.id;

      const desc = document.createElement("div");
      desc.className = "archive-desc";
      desc.textContent = record.description;

      card.append(id, desc);
      els.archiveList.appendChild(card);
    });
  }

  showScreen("archive");
}

/* ---------------- strip composition ---------------- */

async function composeStrip() {
  const width = 1200;
  const height = 1500;
  const margin = 64;
  const gap = 24;
  const panel = (width - margin * 2 - gap) / 2;

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");

  ctx.fillStyle = "#f2eee4";
  ctx.fillRect(0, 0, width, height);

  const images = await Promise.all(state.shots.map((shot) => loadImage(shot.dataUrl)));

  state.shots.forEach((shot, index) => {
    const col = index % 2;
    const row = Math.floor(index / 2);
    const x = margin + col * (panel + gap);
    const y = margin + row * (panel + gap);

    if (index === state.deleted) {
      ctx.fillStyle = "#050505";
      ctx.fillRect(x, y, panel, panel);

      ctx.strokeStyle = "#ff3b2f";
      ctx.lineWidth = 2;
      ctx.strokeRect(x + 18, y + 18, panel - 36, panel - 36);

      ctx.fillStyle = "#ff3b2f";
      ctx.font = '600 22px "SF Mono", monospace';
      ctx.fillText("DELETED", x + 38, y + 62);

      ctx.fillStyle = "#f2eee4";
      ctx.font = '500 18px "SF Mono", monospace';
      ctx.fillText(`CUT 0${index + 1}`, x + 38, y + 96);

      ctx.font = '400 15px "Apple SD Gothic Neo", sans-serif';
      wrapText(ctx, state.description, x + 38, y + 150, panel - 76, 24);

      ctx.fillStyle = "rgba(242, 238, 228, 0.48)";
      ctx.font = '400 12px "SF Mono", monospace';
      ctx.fillText(state.archiveNo, x + 38, y + panel - 38);
    } else {
      drawImageCover(ctx, images[index], x, y, panel, panel);
      ctx.strokeStyle = "rgba(8, 8, 8, 0.18)";
      ctx.lineWidth = 1;
      ctx.strokeRect(x, y, panel, panel);

      ctx.fillStyle = "rgba(242, 238, 228, 0.9)";
      ctx.fillRect(x + 16, y + panel - 42, 76, 26);
      ctx.fillStyle = "#080808";
      ctx.font = '600 13px "SF Mono", monospace';
      ctx.fillText(`CUT 0${index + 1}`, x + 27, y + panel - 24);
    }
  });

  const textY = margin + panel * 2 + gap + 66;

  ctx.fillStyle = "#080808";
  ctx.font = '600 20px "SF Mono", monospace';
  ctx.fillText("DELETE BOOTH / CLICK", margin, textY);

  ctx.font = '400 15px "SF Mono", monospace';
  ctx.fillText(
    `${formatDate(state.sessionDate)}  ${formatTime(state.sessionDate)}`,
    margin,
    textY + 28
  );

  ctx.textAlign = "right";
  ctx.font = '600 18px "SF Mono", monospace';
  ctx.fillText(`ARCHIVE ${state.archiveNo}`, width - margin, textY);
  ctx.textAlign = "left";

  ctx.font = '500 28px "Apple SD Gothic Neo", sans-serif';
  ctx.fillText("한 컷은 지워졌습니다.", margin, textY + 88);

  ctx.fillStyle = "rgba(8, 8, 8, 0.68)";
  ctx.font = '400 15px "Apple SD Gothic Neo", sans-serif';
  wrapText(ctx, state.description, margin, textY + 122, width - margin * 2, 24);

  ctx.fillStyle = "rgba(8, 8, 8, 0.4)";
  ctx.font = '400 11px "SF Mono", monospace';
  ctx.fillText(
    "이 번호로 다음 사람은 설명만 열람할 수 있습니다.",
    margin,
    height - 34
  );

  return canvas.toDataURL("image/png");
}

function drawImageCover(ctx, image, x, y, w, h) {
  const imageRatio = image.width / image.height;
  const targetRatio = w / h;
  let sx = 0;
  let sy = 0;
  let sw = image.width;
  let sh = image.height;

  if (imageRatio > targetRatio) {
    sw = image.height * targetRatio;
    sx = (image.width - sw) / 2;
  } else {
    sh = image.width / targetRatio;
    sy = (image.height - sh) / 2;
  }

  ctx.drawImage(image, sx, sy, sw, sh, x, y, w, h);
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = reject;
    image.src = src;
  });
}

/* ---------------- storage ---------------- */

function makeDescription(shot, index, date) {
  const motionLabel =
    shot.motion > 7 ? "흔들림 높음" : shot.motion > 2.5 ? "흔들림 중간" : "흔들림 낮음";
  const brightnessLabel =
    shot.brightness > 160 ? "밝음" : shot.brightness > 80 ? "보통" : "어두움";

  return `${formatTime(date)} · ${index + 1}번째 컷 · ${shot.prompt} · ${motionLabel} · ${brightnessLabel}`;
}

function saveArchiveRecord(record) {
  try {
    const list = JSON.parse(localStorage.getItem(ARCHIVE_KEY) || "[]");
    list.unshift(record);
    localStorage.setItem(ARCHIVE_KEY, JSON.stringify(list.slice(0, 60)));
  } catch (error) {
    console.warn("archive save failed", error);
  }
}

function openArchiveDB() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("delete-booth-sealed", 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains("deleted")) {
        request.result.createObjectStore("deleted", { keyPath: "id" });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function saveDeletedImage(id, dataUrl) {
  try {
    const db = await openArchiveDB();
    db.transaction("deleted", "readwrite")
      .objectStore("deleted")
      .put({ id, dataUrl, createdAt: new Date().toISOString() });
  } catch (error) {
    console.warn("sealed image save failed", error);
  }
}

/* ---------------- camera ---------------- */

function ensureCamera() {
  if (state.stream) return true;

  if (!window.isSecureContext) {
    showCameraPanel({
      title: "카메라를 쓸 수 없는 주소입니다",
      body: "브라우저는 localhost 또는 https에서만 카메라를 허용합니다.",
      items: [
        "터미널에서 `python3 -m http.server 8765` 실행 후 http://localhost:8765 접속",
        "OpenCode 미리보기 창에서는 카메라가 막힐 수 있습니다. Safari나 Chrome에서 여세요.",
      ],
    });
    return false;
  }

  if (!navigator.mediaDevices?.getUserMedia) {
    showCameraPanel({
      title: "이 브라우저는 카메라를 지원하지 않습니다",
      body: "getUserMedia를 사용할 수 없습니다.",
      items: ["최신 Safari 또는 Chrome에서 열어주세요."],
    });
    return false;
  }

  const base = [
    {
      audio: false,
      video: { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 1280 } },
    },
    { audio: false, video: { facingMode: "user" } },
    { audio: false, video: true },
  ];

  const chain = state.deviceId
    ? [{ audio: false, video: { deviceId: { exact: state.deviceId } } }, ...base]
    : base;

  let lastError = null;

  for (const constraints of chain) {
    try {
      const stream = navigator.mediaDevices.getUserMedia(constraints);
      if (!stream || typeof stream.then !== "function") return false;

      return stream
        .then((result) => {
          state.stream = result;
          state.cameraReady = true;
          els.video.srcObject = result;
          els.video.style.display = "block";
          els.video.play().catch(() => {});
          els.cameraStatus.textContent = "카메라 준비 완료.";
          hideCameraPanel();
          refreshCameraDevices();
          return true;
        })
        .catch((error) => {
          lastError = error;
          handleCameraError(error);
          return false;
        });
    } catch (error) {
      lastError = error;
      break;
    }
  }

  handleCameraError(lastError);
  return false;
}

function handleCameraError(error) {
  const name = error?.name || "UnknownError";
  state.cameraReady = false;

  if (name === "NotAllowedError" || name === "SecurityError") {
    showCameraPanel({
      title: "카메라 권한이 차단되었습니다",
      body: "브라우저 또는 이 앱이 카메라 접근을 거부했습니다.",
      items: [
        "주소창 왼쪽 설정 → 카메라 → ‘허용’",
        "macOS 시스템 설정 → 개인정보 보호 및 보안 → 카메라 → 브라우저 켜기",
        "OpenCode 내부 미리보기는 카메라를 막습니다. Safari/Chrome에서 직접 여세요.",
        "권한 변경 후 페이지 새로고침",
      ],
    });
    els.cameraStatus.textContent = "카메라 권한이 거부되었습니다.";
  } else if (name === "NotFoundError" || name === "OverconstrainedError") {
    showCameraPanel({
      title: "카메라를 찾지 못했습니다",
      body: "사용 가능한 카메라 장치가 없습니다.",
      items: ["USB 웹캠 연결을 확인하세요."],
    });
    els.cameraStatus.textContent = "카메라 장치를 찾지 못했습니다.";
  } else if (name === "NotReadableError") {
    showCameraPanel({
      title: "카메라를 읽을 수 없습니다",
      body: "다른 앱이 카메라를 사용 중일 수 있습니다.",
      items: ["포토부스 앱, Zoom, FaceTime, OBS를 종료한 뒤 다시 시도하세요."],
    });
    els.cameraStatus.textContent = "카메라가 다른 앱에서 사용 중입니다.";
  } else {
    showCameraPanel({
      title: "카메라를 열지 못했습니다",
      body: `오류: ${name}`,
      items: [error?.message || "새로고침 후 다시 시도하세요."],
    });
    els.cameraStatus.textContent = "카메라를 열지 못했습니다.";
  }
}

function showCameraPanel({ ok = false, title, body, items = [] }) {
  els.cameraPanel.hidden = false;
  els.cameraPanel.classList.toggle("ok", ok);
  els.cameraPanelTitle.textContent = title;
  els.cameraPanelBody.textContent = body;
  els.cameraPanelList.innerHTML = "";

  items.forEach((text) => {
    const li = document.createElement("li");
    li.textContent = text;
    els.cameraPanelList.appendChild(li);
  });
}

function hideCameraPanel() {
  els.cameraPanel.hidden = true;
  els.cameraPanel.classList.remove("ok");
}

async function retryCamera() {
  els.cameraStatus.textContent = "카메라를 다시 여는 중입니다...";
  ensureAudio();
  const ok = await ensureCamera();
  els.cameraStatus.textContent = ok ? "카메라 준비 완료." : "카메라 연결에 실패했습니다.";
  if (ok) toast("카메라가 연결되었습니다.");
}

async function checkCameraSupport() {
  if (!window.isSecureContext) {
    showCameraPanel({
      title: "카메라를 쓸 수 없는 주소입니다",
      body: "브라우저는 localhost 또는 https에서만 카메라를 허용합니다.",
      items: ["`python3 -m http.server 8765` 실행 후 http://localhost:8765 로 접속하세요."],
    });
    return;
  }

  if (!navigator.mediaDevices?.getUserMedia) return;

  try {
    const permission = await navigator.permissions.query({ name: "camera" });
    if (permission.state === "denied") handleCameraError({ name: "NotAllowedError" });
  } catch (error) {
    /* not supported */
  }

  refreshCameraDevices();
}

async function refreshCameraDevices() {
  if (!navigator.mediaDevices?.enumerateDevices) return;

  try {
    const devices = await navigator.mediaDevices.enumerateDevices();
    const cameras = devices.filter((device) => device.kind === "videoinput");

    if (cameras.length <= 1) {
      els.cameraRow.hidden = true;
      return;
    }

    els.cameraSelect.innerHTML = "";
    cameras.forEach((camera, index) => {
      const option = document.createElement("option");
      option.value = camera.deviceId;
      option.textContent = camera.label || `카메라 ${index + 1}`;
      els.cameraSelect.appendChild(option);
    });
    els.cameraSelect.value = state.deviceId || cameras[0].deviceId;
    els.cameraRow.hidden = false;
  } catch (error) {
    /* ignore */
  }
}

function stopCamera() {
  if (!state.stream) return;
  state.stream.getTracks().forEach((track) => track.stop());
  state.stream = null;
  state.cameraReady = false;
  els.video.srcObject = null;
}

function setDemoMode(demo) {
  if (demo) hideCameraPanel();
  els.cameraFrame.classList.toggle("demo", demo);
  els.demoLabel.hidden = !demo;
  els.video.style.display = demo ? "none" : "block";
}

/* ---------------- keyboard ---------------- */

function onKeyDown(event) {
  const key = event.key;

  if ([" ", "Enter", "Backspace", "ArrowLeft", "ArrowRight"].includes(key)) {
    event.preventDefault();
  }

  if (event.repeat) return;

  if (key === "Escape") {
    resetToIntro();
    return;
  }

  if (state.screen === "archive") {
    resetToIntro();
    return;
  }

  if (key === "a" && state.screen === "intro") {
    showArchive();
    return;
  }

  if (key === " " || key === "Enter") {
    onPressStart("KEY");
  }
}

function onKeyUp(event) {
  if (event.key === " " || event.key === "Enter") {
    onPressEnd();
  }
}

/* ---------------- audio & ui ---------------- */

function ensureAudio() {
  if (state.audio) {
    if (state.audio.state === "suspended") state.audio.resume();
    return;
  }

  const AudioContext = window.AudioContext || window.webkitAudioContext;
  if (!AudioContext) return;
  state.audio = new AudioContext();
}

function beep(frequency = 440, duration = 0.06, type = "square", gain = 0.04) {
  if (!state.audio) return;
  const now = state.audio.currentTime;
  const oscillator = state.audio.createOscillator();
  const volume = state.audio.createGain();

  oscillator.type = type;
  oscillator.frequency.setValueAtTime(frequency, now);
  volume.gain.setValueAtTime(gain, now);
  volume.gain.exponentialRampToValueAtTime(0.0001, now + duration);

  oscillator.connect(volume);
  volume.connect(state.audio.destination);
  oscillator.start(now);
  oscillator.stop(now + duration + 0.02);
}

function shutterSound() {
  beep(180, 0.035, "square", 0.06);
  setTimeout(() => beep(90, 0.06, "square", 0.04), 36);
}

function deletionSound() {
  beep(220, 0.12, "sawtooth", 0.035);
  setTimeout(() => beep(110, 0.18, "sawtooth", 0.025), 100);
}

function fireFlash() {
  els.flash.classList.remove("fire");
  void els.flash.offsetWidth;
  els.flash.classList.add("fire");
}

function toast(message) {
  els.toast.textContent = message;
  els.toast.classList.add("show");
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => els.toast.classList.remove("show"), 2600);
}

/* ---------------- helpers ---------------- */

function wrapText(ctx, text, x, y, maxWidth, lineHeight) {
  const words = String(text).split(" ");
  let line = "";
  let cursorY = y;

  for (let i = 0; i < words.length; i += 1) {
    const testLine = line ? `${line} ${words[i]}` : words[i];
    if (ctx.measureText(testLine).width > maxWidth && line) {
      ctx.fillText(line, x, cursorY);
      line = words[i];
      cursorY += lineHeight;
    } else {
      line = testLine;
    }
  }

  if (line) ctx.fillText(line, x, cursorY);
}

function formatTime(date) {
  if (!date) return "--:--:--";
  return [date.getHours(), date.getMinutes(), date.getSeconds()]
    .map((value) => String(value).padStart(2, "0"))
    .join(":");
}

function formatDate(date) {
  if (!date) return "----.--.--";
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join(".");
}
