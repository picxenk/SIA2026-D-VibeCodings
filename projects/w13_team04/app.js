const PROMPTS = [
  { title: "가장 편한 얼굴", hint: "힘을 빼고, 카메라를 봐주세요." },
  { title: "웃기 직전", hint: "웃음을 참아보세요. 터지기 직전이 좋아요." },
  { title: "눈을 감은 순간", hint: "3, 2, 1에 맞춰 천천히 눈을 감아보세요." },
  { title: "누군가를 생각하는 얼굴", hint: "떠오르는 사람 한 명을 생각해보세요." },
];

const ARCHIVE_KEY = "delete-booth-archive-v1";
const HOLD_MS = 2000;

const state = {
  screen: "intro",
  stream: null,
  cameraReady: false,
  deviceId: null,
  demo: false,
  busy: false,
  shots: [],
  selected: 0,
  deleted: null,
  suggestion: null,
  archiveNo: null,
  description: null,
  sessionDate: null,
  holdRaf: null,
  holdStart: 0,
  audio: null,
};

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
  els.progressFill = document.getElementById("progress-fill");
  els.thumbGrid = document.getElementById("thumb-grid");
  els.suggestion = document.getElementById("suggestion");
  els.btnDelete = document.getElementById("btn-delete");
  els.holdFill = document.getElementById("hold-fill");
  els.btnPrint = document.getElementById("btn-print");
  els.btnRetake = document.getElementById("btn-retake");
  els.btnStart = document.getElementById("btn-start");
  els.btnDemo = document.getElementById("btn-demo");
  els.btnArchive = document.getElementById("btn-archive");
  els.btnReset = document.getElementById("btn-reset");
  els.btnArchiveBack = document.getElementById("btn-archive-back");
  els.archiveList = document.getElementById("archive-list");
  els.toast = document.getElementById("toast");
  els.cameraStatus = document.getElementById("camera-status");
  els.printImage = document.getElementById("print-image");
  els.cameraPanel = document.getElementById("camera-panel");
  els.cameraPanelTitle = document.getElementById("camera-panel-title");
  els.cameraPanelBody = document.getElementById("camera-panel-body");
  els.cameraPanelList = document.getElementById("camera-panel-list");
  els.btnCameraRetry = document.getElementById("btn-camera-retry");
  els.cameraRow = document.getElementById("camera-row");
  els.cameraSelect = document.getElementById("camera-select");

  bindEvents();
  checkCameraSupport();

  if (!navigator.mediaDevices?.getUserMedia) {
    els.cameraStatus.textContent =
      "이 브라우저에서는 카메라를 사용할 수 없습니다. ‘카메라 없이 데모’로 진행하세요.";
  }

  if (new URLSearchParams(location.search).get("demo") === "1") {
    beginSession(true);
  }
}

function bindEvents() {
  els.btnStart.addEventListener("click", () => beginSession(false));
  els.btnDemo.addEventListener("click", () => beginSession(true));
  els.btnArchive.addEventListener("click", showArchive);
  els.btnReset.addEventListener("click", showIntro);
  els.btnArchiveBack.addEventListener("click", showIntro);
  els.btnRetake.addEventListener("click", () => beginSession(state.demo));
  els.btnPrint.addEventListener("click", printStrip);

  els.btnCameraRetry.addEventListener("click", retryCamera);
  els.cameraSelect.addEventListener("change", () => {
    state.deviceId = els.cameraSelect.value || null;
    stopCamera();
    retryCamera();
  });
  navigator.mediaDevices?.addEventListener?.("devicechange", refreshCameraDevices);

  els.btnDelete.addEventListener("pointerdown", (event) => {
    event.preventDefault();
    startDeleteHold();
  });
  ["pointerup", "pointercancel", "pointerleave"].forEach((name) => {
    els.btnDelete.addEventListener(name, cancelDeleteHold);
  });

  document.addEventListener("keydown", onKeyDown);
  document.addEventListener("keyup", onKeyUp);

  document.addEventListener("pointerdown", (event) => {
    if (state.screen !== "review") return;
    if (event.target.closest(".thumb")) return;
    if (event.target.closest("#btn-delete")) return;
    if (event.target.closest("button")) return;
    startDeleteHold();
  });
  document.addEventListener("pointerup", cancelDeleteHold);
  document.addEventListener("pointercancel", cancelDeleteHold);
  window.addEventListener("blur", cancelDeleteHold);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) cancelDeleteHold();
  });
  window.addEventListener("beforeunload", stopCamera);
}

function showScreen(name) {
  state.screen = name;
  els.screens.forEach((screen) => {
    screen.hidden = screen.id !== `screen-${name}`;
  });
}

async function beginSession(forceDemo = false) {
  if (state.busy) return;

  state.busy = true;
  resetSession();
  ensureAudio();

  let demo = forceDemo;

  if (!demo) {
    els.cameraStatus.textContent = "카메라를 준비하는 중입니다...";
    const cameraReady = await ensureCamera();
    if (!cameraReady) {
      state.busy = false;
      els.cameraStatus.textContent =
        "카메라를 열지 못했습니다. 아래 안내를 확인하거나 ‘카메라 없이 데모’로 진행하세요.";
      return;
    }
  }

  state.demo = demo;
  setDemoMode(demo);
  showScreen("booth");
  updateShotUI(0);

  await runShootSequence();
}

function resetSession() {
  cancelDeleteHold();
  state.shots = [];
  state.selected = 0;
  state.deleted = null;
  state.suggestion = null;
  state.archiveNo = null;
  state.description = null;
  state.sessionDate = new Date();
  state.holdStart = 0;
  els.holdFill.style.width = "0%";
  els.btnDelete.classList.remove("holding");
  els.thumbGrid.innerHTML = "";
  els.progressFill.style.width = "0%";
  els.suggestion.textContent = "기계의 제안을 계산하는 중...";
  els.btnPrint.disabled = true;
}

async function ensureCamera() {
  if (state.stream) return true;

  if (!window.isSecureContext) {
    showCameraPanel({
      title: "카메라를 쓸 수 없는 주소입니다",
      body: "브라우저는 localhost 또는 https에서만 카메라를 허용합니다.",
      items: [
        "주소가 file:// 이라면 터미널에서 `python3 -m http.server 8765` 실행 후 http://localhost:8765 로 접속하세요.",
        "휴대폰이나 다른 PC에서 접속할 때는 localhost 대신 https 주소가 필요합니다.",
      ],
    });
    return false;
  }

  if (!navigator.mediaDevices?.getUserMedia) {
    showCameraPanel({
      title: "이 브라우저는 카메라를 지원하지 않습니다",
      body: "getUserMedia를 사용할 수 없는 브라우저입니다.",
      items: ["최신 Safari 또는 Chrome에서 http://localhost:8765 를 열어주세요."],
    });
    return false;
  }

  const base = [
    {
      audio: false,
      video: {
        facingMode: "user",
        width: { ideal: 1280 },
        height: { ideal: 1280 },
      },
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
      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      state.stream = stream;
      state.cameraReady = true;
      els.video.srcObject = stream;
      els.video.style.display = "block";
      els.video.play().catch(() => {});

      els.cameraStatus.textContent = "카메라 준비 완료.";
      showCameraPanel({
        ok: true,
        title: "카메라 연결됨",
        body: "촬영을 시작하면 4컷이 자동으로 찍힙니다.",
        items: [],
      });
      refreshCameraDevices();
      return true;
    } catch (error) {
      lastError = error;
      if (error.name === "NotAllowedError" || error.name === "SecurityError") break;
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
        "주소창 왼쪽의 자물쇠·설정 아이콘 → 카메라 → ‘허용’으로 변경",
        "macOS 시스템 설정 → 개인정보 보호 및 보안 → 카메라 → 사용하는 브라우저를 켜기",
        "OpenCode 같은 앱 내부 미리보기 창은 카메라를 막는 경우가 있습니다. Safari나 Chrome에서 http://localhost:8765 를 직접 열어보세요.",
        "권한을 바꾼 뒤에는 페이지를 새로고침해야 적용됩니다.",
      ],
    });
    els.cameraStatus.textContent = "카메라 권한이 거부되었습니다.";
  } else if (name === "NotFoundError" || name === "OverconstrainedError") {
    showCameraPanel({
      title: "카메라를 찾지 못했습니다",
      body: "사용 가능한 카메라 장치가 없습니다.",
      items: [
        "USB 웹캠이나 내장 카메라 연결을 확인하세요.",
        "가상 카메라(예: OBS)만 있을 경우 브라우저가 인식하지 못할 수 있습니다.",
      ],
    });
    els.cameraStatus.textContent = "카메라 장치를 찾지 못했습니다.";
  } else if (name === "NotReadableError" || name === "TrackStartError") {
    showCameraPanel({
      title: "카메라를 읽을 수 없습니다",
      body: "다른 앱이 카메라를 사용 중일 가능성이 큽니다.",
      items: [
        "포토부스 앱, Zoom, FaceTime, OBS 등 카메라를 쓰는 앱을 종료하세요.",
        "그다음 ‘다시 시도’를 누르세요.",
      ],
    });
    els.cameraStatus.textContent = "카메라가 다른 앱에서 사용 중입니다.";
  } else {
    showCameraPanel({
      title: "카메라를 열지 못했습니다",
      body: `오류: ${name}`,
      items: [
        error?.message || "페이지를 새로고침한 뒤 다시 시도하세요.",
        "계속 실패하면 ‘카메라 없이 데모’로 전체 흐름을 확인할 수 있습니다.",
      ],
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
  if (state.busy) return;
  els.cameraStatus.textContent = "카메라를 다시 여는 중입니다...";
  ensureAudio();
  const ok = await ensureCamera();
  if (ok) toast("카메라가 연결되었습니다. 촬영을 시작하세요.");
  else els.cameraStatus.textContent = "카메라 연결에 실패했습니다.";
}

async function checkCameraSupport() {
  if (!window.isSecureContext) {
    showCameraPanel({
      title: "카메라를 쓸 수 없는 주소입니다",
      body: "브라우저는 localhost 또는 https에서만 카메라를 허용합니다.",
      items: [
        "터미널에서 `python3 -m http.server 8765` 를 실행한 뒤 http://localhost:8765 로 접속하세요.",
      ],
    });
    return;
  }

  if (!navigator.mediaDevices?.getUserMedia) return;

  try {
    const permission = await navigator.permissions.query({ name: "camera" });
    if (permission.state === "denied") {
      handleCameraError({ name: "NotAllowedError" });
    }
  } catch (error) {
    /* permissions API not supported: wait for actual request */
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

    const current = state.deviceId || cameras[0].deviceId;
    els.cameraSelect.innerHTML = "";
    cameras.forEach((camera, index) => {
      const option = document.createElement("option");
      option.value = camera.deviceId;
      option.textContent = camera.label || `카메라 ${index + 1}`;
      els.cameraSelect.appendChild(option);
    });
    els.cameraSelect.value = current;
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

  if (!demo && !state.stream) {
    els.demoLabel.hidden = false;
    els.demoLabel.textContent = "CAMERA OFF";
    els.video.style.display = "none";
  } else if (!demo) {
    els.demoLabel.textContent = "DEMO MODE";
  }
}

function updateShotUI(index) {
  const prompt = PROMPTS[index] || PROMPTS[PROMPTS.length - 1];
  els.shotNumber.textContent = String(index + 1);
  els.prompt.textContent = prompt.title;
  els.boothHint.textContent = prompt.hint;
  els.progressFill.style.width = `${(index / PROMPTS.length) * 100}%`;
}

async function runShootSequence() {
  state.busy = true;

  for (let i = 0; i < PROMPTS.length; i += 1) {
    updateShotUI(i);
    await countdown(3);
    await captureShot(i);
    fireFlash();
    shutterSound();
    els.progressFill.style.width = `${((i + 1) / PROMPTS.length) * 100}%`;
    await sleep(720);
  }

  state.busy = false;
  analyzeShots();
  showReview();
}

async function countdown(from) {
  els.countdown.classList.add("visible");
  for (let n = from; n >= 1; n -= 1) {
    els.countdown.textContent = String(n);
    beep(760, 0.055, "square", 0.035);
    await sleep(1000);
  }
  els.countdown.textContent = "!";
  beep(1040, 0.08, "square", 0.04);
  await sleep(180);
  els.countdown.classList.remove("visible");
  els.countdown.textContent = "";
}

async function captureShot(index) {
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
  let bestIndex = PROMPTS.length - 1;
  let bestMotion = 0;

  for (let i = 0; i < state.shots.length; i += 1) {
    const shot = state.shots[i];
    let motion = 0;

    if (i > 0) {
      const previous = state.shots[i - 1].gray;
      for (let j = 0; j < shot.gray.length; j += 1) {
        motion += Math.abs(shot.gray[j] - previous[j]);
      }
      motion /= shot.gray.length;
    }

    shot.motion = motion;
    if (motion > bestMotion) {
      bestMotion = motion;
      bestIndex = i;
    }
  }

  const reason = bestMotion < 1.2 ? "가장 늦게 찍힌 컷" : "가장 흔들린 컷";
  state.suggestion = { index: bestIndex, reason, motion: bestMotion };
}

function showReview() {
  state.selected = state.suggestion?.index ?? 0;
  renderThumbs();
  updateReviewUI();
  showScreen("review");
}

function renderThumbs() {
  els.thumbGrid.innerHTML = "";

  state.shots.forEach((shot, index) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "thumb";
    button.dataset.index = String(index);

    if (index === state.deleted) button.classList.add("deleted");
    if (index === state.selected) button.classList.add("selected");

    if (index !== state.deleted) {
      const img = document.createElement("img");
      img.src = shot.dataUrl;
      img.alt = `${index + 1}번째 컷`;
      button.appendChild(img);
    }

    const label = document.createElement("span");
    label.className = "thumb-label";
    label.textContent = `CUT 0${index + 1}`;
    button.appendChild(label);

    button.addEventListener("click", () => {
      if (state.screen !== "review") return;
      state.selected = index;
      updateReviewUI();
    });

    els.thumbGrid.appendChild(button);
  });
}

function updateReviewUI() {
  const thumbs = Array.from(els.thumbGrid.querySelectorAll(".thumb"));
  thumbs.forEach((thumb) => {
    const index = Number(thumb.dataset.index);
    thumb.classList.toggle("selected", index === state.selected);
  });

  const isDeleted = state.deleted !== null;
  els.btnDelete.disabled = isDeleted;
  els.btnPrint.disabled = !isDeleted;

  if (isDeleted) {
    els.btnDelete.querySelector(".hold-label").textContent =
      `삭제 완료 · ${state.archiveNo}`;
    els.suggestion.textContent = `봉인됨: ${state.description}`;
  } else if (state.suggestion) {
    els.btnDelete.querySelector(".hold-label").textContent = "선택한 컷 삭제 · 2초";
    els.suggestion.textContent =
      `기계의 제안: ${state.suggestion.index + 1}번째 컷 — ${state.suggestion.reason}`;
  }
}

function selectRelative(delta) {
  if (!state.shots.length) return;
  state.selected =
    (state.selected + delta + state.shots.length) % state.shots.length;
  updateReviewUI();
}

function startDeleteHold() {
  if (state.screen !== "review") return;
  if (state.deleted !== null || state.holdRaf) return;

  state.holdStart = performance.now();
  els.btnDelete.classList.add("holding");
  els.holdFill.style.width = "0%";

  const step = (now) => {
    const elapsed = now - state.holdStart;
    const progress = Math.min(elapsed / HOLD_MS, 1);
    els.holdFill.style.width = `${progress * 100}%`;

    if (progress >= 1) {
      state.holdRaf = null;
      completeDelete();
      return;
    }

    state.holdRaf = requestAnimationFrame(step);
  };

  state.holdRaf = requestAnimationFrame(step);
}

function cancelDeleteHold() {
  if (!state.holdRaf) {
    els.btnDelete?.classList.remove("holding");
    if (els.holdFill) els.holdFill.style.width = "0%";
    return;
  }

  cancelAnimationFrame(state.holdRaf);
  state.holdRaf = null;
  els.btnDelete.classList.remove("holding");
  els.holdFill.style.width = "0%";
}

async function completeDelete() {
  if (state.deleted !== null) return;

  const shot = state.shots[state.selected];
  const index = state.selected;
  const now = new Date();
  const archiveNo = `A-${String(Date.now() % 10000).padStart(4, "0")}`;

  state.deleted = index;
  state.archiveNo = archiveNo;
  state.description = makeDescription(shot, index, now);

  const record = {
    id: archiveNo,
    date: now.toISOString(),
    frame: index + 1,
    prompt: shot.prompt,
    description: state.description,
    reason: state.suggestion?.reason || "선택",
  };

  saveArchiveRecord(record);
  saveDeletedImage(archiveNo, shot.dataUrl);

  els.btnDelete.classList.remove("holding");
  els.holdFill.style.width = "0%";
  els.btnDelete.disabled = true;

  renderThumbs();
  updateReviewUI();
  deletionSound();
  toast("한 컷이 삭제되었습니다. 이제 스트립을 출력할 수 있습니다.");
}

function makeDescription(shot, index, date) {
  const time = formatTime(date);
  const motionLabel =
    shot.motion > 7 ? "흔들림 높음" : shot.motion > 2.5 ? "흔들림 중간" : "흔들림 낮음";
  const brightnessLabel =
    shot.brightness > 160 ? "밝음" : shot.brightness > 80 ? "보통" : "어두움";

  return `${time} · ${index + 1}번째 컷 · ${shot.prompt} · ${motionLabel} · ${brightnessLabel}`;
}

function saveArchiveRecord(record) {
  try {
    const list = JSON.parse(localStorage.getItem(ARCHIVE_KEY) || "[]");
    list.unshift(record);
    localStorage.setItem(ARCHIVE_KEY, JSON.stringify(list.slice(0, 60)));
  } catch (error) {
    console.warn("Could not save archive record:", error);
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
    const transaction = db.transaction("deleted", "readwrite");
    transaction.objectStore("deleted").put({
      id,
      dataUrl,
      createdAt: new Date().toISOString(),
    });
  } catch (error) {
    console.warn("Could not seal deleted image:", error);
  }
}

async function printStrip() {
  if (state.deleted === null) {
    toast("먼저 한 컷을 삭제해야 합니다.");
    return;
  }

  const dataUrl = await composeStrip();
  els.printImage.onload = () => {
    setTimeout(() => window.print(), 100);
  };
  els.printImage.src = dataUrl;
  toast("인쇄 대화상자를 엽니다.");
}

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

  const images = await Promise.all(
    state.shots.map((shot) => loadImage(shot.dataUrl))
  );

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
  ctx.fillText("DELETE BOOTH / 04", margin, textY);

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

  ctx.fillStyle = "#080808";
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

function showArchive() {
  if (state.busy) {
    toast("촬영이 끝난 뒤에 열람할 수 있습니다.");
    return;
  }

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
    empty.textContent = "아직 봉인된 컷이 없습니다. 첫 번째 컷을 삭제해보세요.";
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

function showIntro() {
  stopCamera();
  state.busy = false;
  state.demo = false;
  resetSession();
  setDemoMode(false);
  showScreen("intro");
}

function onKeyDown(event) {
  const key = event.key;
  const controlled = [" ", "Backspace", "ArrowLeft", "ArrowRight", "Enter"];

  if (controlled.includes(key)) {
    event.preventDefault();
  }

  if (event.repeat) return;

  if (key === "Escape") {
    showIntro();
    return;
  }

  if (state.screen === "intro") {
    if (key === " " || key === "Enter") beginSession(false);
    if (key.toLowerCase() === "a") showArchive();
    return;
  }

  if (state.screen === "review") {
    const lower = key.toLowerCase();
    const fromNumber = /^[1-4]$/.test(key) ? Number(key) - 1 : -1;
    const fromLetter = { w: 0, a: 1, s: 2, d: 3 }[lower];
    const cut = fromLetter ?? fromNumber;

    if (cut >= 0) {
      if (cut < state.shots.length) {
        state.selected = cut;
        updateReviewUI();
      }
      return;
    }

    if (key === "ArrowLeft") selectRelative(-1);
    if (key === "ArrowRight") selectRelative(1);

    if (key === "Backspace" || lower === "f") {
      startDeleteHold();
    }

    if (key === "Enter" || lower === "g") {
      printStrip();
    }

    if (lower === "r") {
      beginSession(state.demo);
    }
    return;
  }

  if (state.screen === "archive") {
    if (key === "Enter" || key === "Backspace") showIntro();
  }
}

function onKeyUp(event) {
  if (event.key === "Backspace" || event.key.toLowerCase() === "f") {
    cancelDeleteHold();
  }
}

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
  toast.timer = setTimeout(() => els.toast.classList.remove("show"), 2800);
}

function wrapText(ctx, text, x, y, maxWidth, lineHeight) {
  const words = text.split(" ");
  let line = "";
  let cursorY = y;

  for (let i = 0; i < words.length; i += 1) {
    const testLine = line ? `${line} ${words[i]}` : words[i];
    const metrics = ctx.measureText(testLine);
    if (metrics.width > maxWidth && line) {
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

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
