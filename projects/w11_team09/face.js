"use strict";

/*
  FACE CONTROL — 페이스 메쉬로 복싱 게임 조작
  - ml5.faceMesh로 얼굴 랜드마크를 읽습니다.
  - 고개를 좌/우로 움직이면 좌/우 회피, 뒤로 빼면(얼굴이 작아짐) 뒤로 회피.
  - 카메라 권한/모델 로딩/인식 멈춤을 스스로 감지해서 다시 시도합니다.
  - 키보드/버튼 조작은 그대로 사용할 수 있습니다.
*/

(() => {
  const video = document.getElementById("faceVideo");
  const photo = document.getElementById("facePhoto");
  const view = document.getElementById("faceView");
  const canvas = document.getElementById("faceCanvas");
  const ctx = canvas.getContext("2d");

  // 감지용 작업 캔버스 (영상 → 캔버스로 한 번 옮겨서 감지: GPU/영상 입력 문제 회피)
  const work = document.createElement("canvas");
  const wctx = work.getContext("2d");
  const statusEl = document.getElementById("faceStatus");
  const dot = document.getElementById("faceDot");
  const toggleBtn = document.getElementById("faceToggle");
  const retryBtn = document.getElementById("faceRetry");
  const card = document.getElementById("facecard");
  const dirEls = Array.from(document.querySelectorAll(".facecard-dirs [data-dir]"));

  const TAU = Math.PI * 2;

  // ml5 옵션 (flipHorizontal=false: 원본 좌표 → 카드에서 CSS로 반전)
  const FACE_OPTIONS = {
    maxFaces: 1,
    refineLandmarks: false,
    flipHorizontal: false,
  };

  const TUNE = {
    // 좌우: 얼굴 폭 대비 머리 이동 비율. 작을수록 예민.
    xRel: 0.26,
    // 뒤로: 얼굴 높이(세로)가 줄어든 비율. 작을수록 예민.
    z: 0.07,
    hold: 0.05,      // 제스처 유지 시간(초)
    smooth: 0.65,    // 감지값 평활화
    neutral: 0.06,   // 기준점 자동 보정 속도
    mirrorX: true,   // 카메라 화면이 좌우 반전되어 있음
    maxRestarts: 4,  // 인식이 멈췄을 때 자동 재시작 횟수
  };

  const state = {
    enabled: true,
    ready: false,
    starting: false,
    detecting: false,
    mode: "loading", // loading | requesting | camera | sample | failed
    hasFace: false,
    face: null,
    frameW: 640,
    frameH: 480,
    srcW: 640,
    srcH: 480,
    hasMetrics: false,
    cx: 0,
    cy: 0,
    size: 0,
    widthNorm: 0.2,
    neutralX: 0,
    neutralSize: 0,
    calibrated: false,
    candidate: null,
    candidateT: 0,
    gesture: null,
    used: false,
    lastDir: null,
    lastPhase: "ready",
    lastTime: 0,
    lastStatusAt: 0,
    lastDetectAt: 0,
    lostAt: 0,
    fps: 0,
    frames: 0,
    fpsAt: 0,
    errors: [],
    lastError: "",
    sampleReason: "",
    restarts: 0,
    modelSince: 0,
    modelElapsed: 0,
    mesh: null,
    stream: null,
  };

  function logError(text) {
    state.lastError = text;
    state.errors.push(text);
    if (state.errors.length > 6) state.errors.shift();
    console.warn("[face]", text);
  }

  // ------------------------------------------------------------
  // 초기화
  // ------------------------------------------------------------
  async function init() {
    state.modelSince = performance.now();
    updateStatus(true);

    if (typeof ml5 === "undefined") {
      logError("ml5 스크립트를 불러오지 못했습니다 (CDN 차단/오프라인)");
      fail("ml5 로드 실패 · 인터넷 확인 후 새로고침", "reload");
      return;
    }

    try {
      state.mesh = await ml5.faceMesh(FACE_OPTIONS);
    } catch (err) {
      logError("faceMesh 모델 로드 실패: " + (err?.message || err));
      fail("얼굴 모델을 못 불러왔어요", "reload");
      return;
    }

    state.ready = true;
    state.modelElapsed = (performance.now() - state.modelSince) / 1000;
    startCamera();
  }

  // ------------------------------------------------------------
  // 카메라
  // ------------------------------------------------------------
  async function startCamera({ auto = false } = {}) {
    if (!state.ready || state.starting) return;
    if (!navigator.mediaDevices?.getUserMedia) {
      logError("이 브라우저/주소에서는 카메라를 쓸 수 없습니다 (https 또는 localhost 필요)");
      fail("카메라 미지원 · 키보드로 플레이", null);
      return;
    }

    state.starting = true;
    state.mode = "requesting";
    state.lastError = "";
    hideRetry();
    updateStatus(true);

    if (!window.isSecureContext) {
      logError("보안 컨텍스트가 아니라 카메라를 쓸 수 없습니다 (localhost 또는 https 필요)");
      state.starting = false;
      await loadSample("localhost 또는 https로 열어 주세요");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: 640 },
          height: { ideal: 480 },
          facingMode: "user",
        },
        audio: false,
      });

      // 이전 스트림 정리
      if (state.stream && state.stream !== stream) {
        state.stream.getTracks().forEach((t) => t.stop());
      }
      state.stream = stream;

      video.srcObject = stream;
      video.muted = true;
      try {
        await video.play();
      } catch (e) {
        // 자동재생이 막혀도 메타데이터가 오면 진행합니다.
      }

      await waitForVideo(video);

      if (!video.videoWidth || !video.videoHeight) {
        throw new Error("카메라 영상이 비어 있습니다 (다른 앱이 사용 중일 수 있어요)");
      }

      state.frameW = video.videoWidth;
      state.frameH = video.videoHeight;
      state.mode = "camera";
      state.restarts = 0;
      state.hasMetrics = false;
      state.calibrated = false;
      state.sampleReason = "";
      hideRetry();

      view.classList.remove("empty", "photo");
      view.classList.add("camera");
      canvas.classList.add("mirrored");
      dot.classList.add("live");
      dot.classList.remove("warn");

      startDetect();
      updateStatus(true);
      console.log("[face] camera", state.frameW + "x" + state.frameH);
    } catch (err) {
      const name = err?.name || "";
      logError("웹캠 시작 실패: " + (name || "") + " " + (err?.message || err));

      if (name === "NotAllowedError" || name === "SecurityError") {
        dot.classList.remove("live");
        dot.classList.add("warn");
        await loadSample("권한 거부 · 주소창에서 카메라 허용");
        showRetry("카메라 다시 켜기");
        return;
      }

      if (name === "NotFoundError" || name === "OverconstrainedError") {
        // 640x480이 안 되는 카메라 → 기본 설정으로 한 번 더
        try {
          const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
          state.stream = stream;
          video.srcObject = stream;
          await video.play().catch(() => {});
          await waitForVideo(video);
          if (video.videoWidth) {
            state.frameW = video.videoWidth;
            state.frameH = video.videoHeight;
            state.mode = "camera";
            view.classList.remove("empty", "photo");
            view.classList.add("camera");
            canvas.classList.add("mirrored");
            dot.classList.add("live");
            dot.classList.remove("warn");
            startDetect();
            updateStatus(true);
            return;
          }
        } catch (e2) {
          logError("기본 카메라 설정도 실패: " + (e2?.name || "") + " " + (e2?.message || e2));
        }
        await loadSample("카메라를 찾지 못함 · 다시 시도");
        showRetry("카메라 다시 켜기");
        return;
      }

      // 그 외(다른 앱 점유 등)
      await loadSample("카메라를 열지 못함 · 다시 시도");
      showRetry("카메라 다시 켜기");
    } finally {
      state.starting = false;
    }
  }

  function waitForVideo(el) {
    return new Promise((resolve) => {
      const started = performance.now();
      const tick = () => {
        if (el.readyState >= 2 && el.videoWidth > 0) return resolve(true);
        if (performance.now() - started > 6000) return resolve(false);
        setTimeout(tick, 100);
      };
      tick();
    });
  }

  async function loadSample(reason = "") {
    stopDetect();
    state.mode = "sample";
    state.sampleReason = reason || "카메라 없음 · 샘플 사진";
    view.classList.add("photo", "empty");
    view.classList.remove("camera");
    canvas.classList.remove("mirrored");
    dot.classList.remove("live");
    dot.classList.add("warn");
    statusEl.textContent = "샘플 사진으로 메쉬만 확인 중...";

    photo.src = "../assets/face.png";
    await new Promise((resolve) => {
      if (photo.complete && photo.naturalWidth) return resolve();
      photo.addEventListener("load", resolve, { once: true });
      photo.addEventListener("error", resolve, { once: true });
      setTimeout(resolve, 3000);
    });

    if (!photo.naturalWidth || !state.mesh) {
      fail("샘플 사진도 불러오지 못했어요", null);
      return;
    }

    view.classList.remove("empty");
    state.frameW = photo.naturalWidth;
    state.frameH = photo.naturalHeight;
    state.srcW = photo.naturalWidth;
    state.srcH = photo.naturalHeight;
    statusEl.textContent = "샘플 얼굴을 찾는 중...";

    try {
      const results = await state.mesh.detect(photo);
      handleFaces(results, state.frameW, state.frameH, true);
    } catch (err) {
      logError("샘플 얼굴 감지 실패: " + (err?.message || err));
      fail("얼굴을 찾지 못했어요", null);
    }
  }

  function fail(message, retryKind) {
    stopDetect();
    state.mode = "failed";
    view.classList.add("empty");
    dot.classList.remove("live");
    dot.classList.add("warn");
    statusEl.textContent = message;
    if (retryKind) showRetry(retryKind === "reload" ? "새로고침" : "카메라 다시 켜기", retryKind);
    else hideRetry();
  }

  function showRetry(label, kind = "camera") {
    if (!retryBtn) return;
    retryBtn.textContent = label;
    retryBtn.dataset.kind = kind;
    retryBtn.hidden = false;
  }

  function hideRetry() {
    if (!retryBtn) return;
    retryBtn.hidden = true;
  }

  // ------------------------------------------------------------
  // 감지 (ml5 내부 루프 대신 직접 제어)
  // ------------------------------------------------------------
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  let loopToken = 0;

  function startDetect() {
    const token = ++loopToken;
    state.detecting = true;
    state.lastDetectAt = performance.now();
    detectLoop(token);
  }

  function stopDetect() {
    loopToken++;
    state.detecting = false;
  }

  async function detectLoop(token) {
    while (token === loopToken && state.mode === "camera" && state.mesh) {
      if (document.hidden || !video.srcObject) {
        await sleep(200);
        continue;
      }
      if (!video.videoWidth) {
        await sleep(150);
        continue;
      }

      try {
        const vw = video.videoWidth;
        const vh = video.videoHeight;
        if (!vw || !vh) {
          await sleep(150);
          continue;
        }

        // 영상 프레임을 작업 캔버스로 복사한 뒤 감지합니다.
        const targetW = 512;
        const targetH = Math.max(2, Math.round((targetW * vh) / vw));
        if (work.width !== targetW || work.height !== targetH) {
          work.width = targetW;
          work.height = targetH;
        }
        wctx.drawImage(video, 0, 0, work.width, work.height);

        state.frameW = vw;
        state.frameH = vh;
        state.srcW = work.width;
        state.srcH = work.height;

        const faces = await state.mesh.detect(work);
        if (token !== loopToken) break;
        onFaces(faces);
      } catch (err) {
        if (token !== loopToken) break;
        logError("감지 실패: " + (err?.message || err));
        await sleep(350);
      }

      await sleep(0);
    }
    if (token === loopToken) state.detecting = false;
  }

  function onFaces(faces) {
    const now = performance.now();
    state.lastDetectAt = now;
    state.restarts = 0;
    state.frames++;
    if (!state.fpsAt) state.fpsAt = now;
    if (now - state.fpsAt >= 1000) {
      state.fps = Math.round((state.frames * 1000) / (now - state.fpsAt));
      state.frames = 0;
      state.fpsAt = now;
    }

    const sw = state.srcW || work.width || 512;
    const sh = state.srcH || work.height || 384;
    handleFaces(faces, sw, sh, false);
  }

  function handleFaces(faces, frameW, frameH, isStatic) {
    const face = Array.isArray(faces) ? faces[0] : null;
    state.face = face || null;
    state.hasFace = !!face;

    if (!face) {
      if (state.hasMetrics) state.lostAt = performance.now();
      state.hasMetrics = false;
      state.candidate = null;
      state.candidateT = 0;
      state.gesture = null;
      setDir(null);
      drawPreview();
      updateStatus();
      return;
    }

    const kp = face.keypoints;
    if (!kp || kp.length < 468) {
      state.hasMetrics = false;
      drawPreview();
      return;
    }

    const dist = (a, b) => Math.hypot(kp[a].x - kp[b].x, kp[a].y - kp[b].y);
    const widthPx = dist(234, 454);      // 볼 사이 (고개를 돌리면 줄어듦)
    const heightPx = dist(10, 152);      // 이마~턱 (거리 판정용, 회전에 강함)

    const rawCx = ((kp[234].x + kp[454].x) / 2) / Math.max(1, frameW);
    const rawCy = ((kp[10].y + kp[152].y) / 2) / Math.max(1, frameH);
    const rawSize = heightPx / Math.max(1, frameH);
    const rawWidth = widthPx / Math.max(1, frameW);

    const now = performance.now();
    const dt = state.lastTime ? Math.min(0.12, (now - state.lastTime) / 1000) : 1 / 30;
    state.lastTime = now;

    if (!state.hasMetrics) {
      state.cx = rawCx;
      state.cy = rawCy;
      state.size = rawSize;
      state.widthNorm = rawWidth || 0.2;
      state.hasMetrics = true;

      // 1초 이상 얼굴을 놓쳤다 돌아오면 그 위치를 새 기준으로 잡습니다.
      if (now - state.lostAt > 1000) {
        state.calibrated = false;
        state.lastDir = null;
        state.used = false;
      }
    } else {
      state.cx += (rawCx - state.cx) * TUNE.smooth;
      state.cy += (rawCy - state.cy) * TUNE.smooth;
      state.size += (rawSize - state.size) * TUNE.smooth;
      state.widthNorm += (rawWidth - state.widthNorm) * TUNE.smooth;
    }

    if (!state.calibrated) {
      state.neutralX = state.cx;
      state.neutralSize = state.size;
      state.calibrated = true;
    }

    if (!isStatic) updateGesture(dt);
    drawPreview();
    updateStatus(now);
  }

  // ------------------------------------------------------------
  // 제스처 → 회피
  // ------------------------------------------------------------
  function updateGesture(dt) {
    const game = window.boxing?.game;

    if (game) {
      const phase = game.phase;
      if (phase !== state.lastPhase) {
        if (phase === "telegraph") {
          state.used = false;
          state.lastDir = null;
          state.candidate = null;
          state.candidateT = 0;
          state.gesture = null;
        }
        state.lastPhase = phase;
      }
    }

    if (!state.hasMetrics || !state.enabled) {
      setDir(null);
      return;
    }

    const active = !!game && game.phase === "telegraph";

    if (!active) {
      // 공격 사이에는 지금 위치를 기준점으로 서서히 맞춥니다.
      state.neutralX += (state.cx - state.neutralX) * TUNE.neutral;
      state.neutralSize += (state.size - state.neutralSize) * TUNE.neutral;
    }

    const dx = (state.cx - state.neutralX) * (TUNE.mirrorX ? -1 : 1);
    const dxRel = dx / Math.max(0.05, state.widthNorm); // 얼굴 폭 대비 이동
    const ratio = state.size / Math.max(0.0001, state.neutralSize);
    const xScore = Math.abs(dxRel) / TUNE.xRel;
    const zScore = (1 - ratio) / TUNE.z;

    let cand = null;
    // 얼굴 크기가 갑자기 튀는 감지 오류에도 좌우 판정은 계속 동작해야 합니다.
    if (Math.abs(dxRel) < 6 && xScore >= 1 && xScore * 1.3 >= zScore) {
      cand = dx > 0 ? "right" : "left";
    } else if (ratio > 0.55 && ratio < 1.9 && zScore >= 1) {
      cand = "back";
    }

    if (cand !== state.candidate) {
      state.candidate = cand;
      state.candidateT = 0;
    }
    if (cand) state.candidateT += dt;

    if (active) {
      const mayFire = !state.used || cand !== state.lastDir;
      if (cand && mayFire && state.candidateT >= TUNE.hold && game.wrongLock <= 0) {
        state.used = true;
        state.lastDir = cand;
        state.gesture = cand;
        window.boxing.dodgeInput(cand);
      }
    }

    setDir(cand);
  }

  function setDir(dir) {
    for (const el of dirEls) {
      el.classList.toggle("on", el.dataset.dir === dir);
    }
  }

  // ------------------------------------------------------------
  // 미리보기 (object-fit: cover 와 동일한 좌표 변환)
  // ------------------------------------------------------------
  function drawPreview() {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (!w || !h) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cw = Math.round(w * dpr);
    const ch = Math.round(h * dpr);
    if (canvas.width !== cw || canvas.height !== ch) {
      canvas.width = cw;
      canvas.height = ch;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    const face = state.face;
    if (!face || !face.keypoints) {
      // 얼굴이 안 잡힐 때 위치 가이드
      if (state.mode === "camera") {
        ctx.save();
        ctx.strokeStyle = "rgba(150, 220, 255, 0.35)";
        ctx.setLineDash([5, 5]);
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.ellipse(w / 2, h / 2, w * 0.26, h * 0.34, 0, 0, TAU);
        ctx.stroke();
        ctx.restore();
      }
      return;
    }

    const fw = state.srcW || work.width || 640;
    const fh = state.srcH || work.height || 480;
    // 전체 프레임이 보이도록 (contain) 맞춥니다.
    const scale = Math.min(w / fw, h / fh);
    const ox = (w - fw * scale) / 2;
    const oy = (h - fh * scale) / 2;
    const pt = (p) => [ox + p.x * scale, oy + p.y * scale];

    // 영상 위에 어두운 막을 깔아 네온 포인트를 또렷하게
    ctx.fillStyle = "rgba(3, 9, 18, 0.3)";
    ctx.fillRect(0, 0, w, h);

    // 전체 포인트
    ctx.fillStyle = "rgba(125, 245, 255, 0.92)";
    for (let i = 0; i < face.keypoints.length; i += 3) {
      const [x, y] = pt(face.keypoints[i]);
      ctx.beginPath();
      ctx.arc(x, y, 1.6, 0, TAU);
      ctx.fill();
    }

    // 이목구비 라인
    const line = (part, color, width, closed) => strokePart(part, color, width, pt, closed);
    line(face.faceOval, "rgba(125, 255, 207, 0.95)", 2, true);
    line(face.leftEye, "rgba(125, 255, 207, 1)", 1.8, true);
    line(face.rightEye, "rgba(125, 255, 207, 1)", 1.8, true);
    line(face.lips, "rgba(255, 140, 200, 1)", 1.8, true);
    line(face.leftEyebrow, "rgba(178, 140, 255, 0.9)", 1.5, false);
    line(face.rightEyebrow, "rgba(178, 140, 255, 0.9)", 1.5, false);

    // 기준점 + 문턱 표시
    if (state.calibrated) {
      const now = performance.now();
      const nx = ox + state.neutralX * fw * scale;
      const halfBand = TUNE.xRel * Math.max(0.05, state.widthNorm) * fw * scale;

      ctx.save();
      // 좌우 문턱 밴드
      ctx.strokeStyle = "rgba(150, 220, 255, 0.16)";
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 4]);
      ctx.beginPath();
      ctx.moveTo(nx - halfBand, 0);
      ctx.lineTo(nx - halfBand, h);
      ctx.moveTo(nx + halfBand, 0);
      ctx.lineTo(nx + halfBand, h);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.strokeStyle = "rgba(150, 220, 255, 0.3)";
      ctx.beginPath();
      ctx.moveTo(nx, 0);
      ctx.lineTo(nx, h);
      ctx.stroke();
      ctx.restore();

      // 지금 얼굴 중심
      const fx = ox + state.cx * fw * scale;
      const fy = oy + state.cy * fh * scale;
      const pulse = 0.5 + 0.5 * Math.sin(now / 240);
      ctx.strokeStyle = "rgba(125, 255, 207, " + (0.4 + pulse * 0.4) + ")";
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(fx, fy, 4 + pulse * 1.5, 0, TAU);
      ctx.stroke();
    }
  }

  function strokePart(part, color, width, pt, closed) {
    if (!Array.isArray(part) || !part.length) return;
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    part.forEach((p, i) => {
      const [x, y] = pt(p);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    if (closed) ctx.closePath();
    ctx.stroke();
    ctx.restore();
  }

  // ------------------------------------------------------------
  // 상태 표시
  // ------------------------------------------------------------
  function updateStatus(force = false) {
    const now = performance.now();
    if (!force && now - state.lastStatusAt < 240) return;
    state.lastStatusAt = now;

    const game = window.boxing?.game;
    let text;

    if (!state.enabled) {
      text = "꺼짐 · 키보드로 플레이";
    } else if (state.mode === "loading") {
      const sec = state.modelSince ? Math.floor((now - state.modelSince) / 1000) : 0;
      text = sec > 0 ? "얼굴 모델 불러오는 중… " + sec + "초" : "얼굴 모델 불러오는 중…";
    } else if (state.mode === "requesting") {
      text = "카메라 권한 확인 중…";
    } else if (state.mode === "sample") {
      text = state.sampleReason || "카메라 없음 · 샘플 사진";
    } else if (state.mode === "failed") {
      text = state.lastError ? short(state.lastError) : "얼굴 인식 불가";
    } else if (!state.hasFace) {
      const alive = now - state.lastDetectAt < 2500;
      text = alive ? state.fps + "fps · 얼굴 없음" : "감지 응답 없음 · 다시 시도";
    } else if (game && game.phase === "telegraph") {
      text = "지금! 고개를 움직이세요";
    } else {
      const s = signal();
      text = state.fps + "fps · x " + s.rawX.toFixed(2) + " z " + s.rawZ.toFixed(2);
    }

    if (statusEl.textContent !== text) statusEl.textContent = text;
    card.classList.toggle("live", state.mode === "camera" && state.hasFace);
  }

  function short(s) {
    return s.length > 26 ? s.slice(0, 26) + "…" : s;
  }

  // ------------------------------------------------------------
  // 켜기 / 끄기
  // ------------------------------------------------------------
  function toggle() {
    state.enabled = !state.enabled;
    card.classList.toggle("off", !state.enabled);
    toggleBtn.textContent = state.enabled ? "ON" : "OFF";
    if (!state.enabled) {
      setDir(null);
      state.used = true;
    } else {
      state.used = false;
      state.lastDir = null;
    }
    updateStatus(true);
  }

  toggleBtn.addEventListener("click", (e) => {
    e.preventDefault();
    toggleBtn.blur();
    toggle();
  });

  if (retryBtn) {
    retryBtn.addEventListener("click", (e) => {
      e.preventDefault();
      retryBtn.blur();
      if (retryBtn.dataset.kind === "reload") location.reload();
      else startCamera();
    });
  }

  // 카메라 화면을 눌러도 다시 시도
  view.addEventListener("click", () => {
    if (state.mode === "failed" || state.mode === "sample") startCamera();
  });

  // 게임 시작 버튼(사용자 제스처)에서도 카메라를 다시 요청합니다.
  const startBtn = document.getElementById("ovButton");
  if (startBtn) {
    startBtn.addEventListener("click", () => {
      if (state.mode === "failed" || state.mode === "sample") startCamera();
    });
  }

  window.addEventListener("keydown", (e) => {
    if (e.code !== "KeyC" || e.repeat) return;
    toggle();
  });

  // ------------------------------------------------------------
  // 감시: 인식이 멈추면 자동 재시작
  // ------------------------------------------------------------
  setInterval(() => {
    if (!state.ready || !state.enabled || state.mode !== "camera") return;
    if (document.hidden) return;
    if (!video.srcObject) return;

    const quiet = performance.now() - state.lastDetectAt;
    if (quiet < 2500) return;

    if (state.restarts >= TUNE.maxRestarts) {
      logError("얼굴 인식이 응답하지 않습니다");
      statusEl.textContent = "인식 중단 · 새로고침해 주세요";
      showRetry("새로고침", "reload");
      return;
    }

    state.restarts++;
    logError("인식 루프 재시작 " + state.restarts + "회");
    startDetect();
  }, 1500);

  // ------------------------------------------------------------
  // 실시간 신호 (캐릭터가 고개를 따라가도록)
  // ------------------------------------------------------------
  function signal() {
    if (!state.enabled || !state.hasMetrics || !state.calibrated) {
      return { on: false, x: 0, z: 0, rawX: 0, rawZ: 0, fps: state.fps };
    }
    const dx = (state.cx - state.neutralX) * (TUNE.mirrorX ? -1 : 1);
    const dxRel = dx / Math.max(0.05, state.widthNorm);
    const ratio = state.size / Math.max(0.0001, state.neutralSize);
    const rawZ = 1 - ratio;
    return {
      on: state.mode === "camera",
      x: clamp(dxRel / 0.7, -1, 1),
      z: clamp(rawZ / 0.12, -1, 1),
      rawX: dxRel,
      rawZ,
      fps: state.fps,
    };
  }

  function clamp(v, a, b) {
    return v < a ? a : v > b ? b : v;
  }

  // ------------------------------------------------------------
  // 테스트용 핸들 (카메라 없이 제스처 로직 확인)
  // ------------------------------------------------------------
  window.faceControl = {
    state,
    toggle,
    startCamera,
    loadSample,
    signal,
    // 테스트용
    startDetect,
    stopDetect,
    simulate(cx, cy, size, dt = 1 / 30, width = 0.2) {
      state.hasMetrics = true;
      state.cx = cx;
      state.cy = cy;
      state.size = size;
      state.widthNorm = width;
      if (!state.calibrated) {
        state.neutralX = cx;
        state.neutralSize = size;
        state.calibrated = true;
      }
      updateGesture(dt);
      drawPreview();
    },
  };

  init();
})();
