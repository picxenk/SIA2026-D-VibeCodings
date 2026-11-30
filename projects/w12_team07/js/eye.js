// 눈 깜박임 드로잉 — 웹캠 + MediaPipe FaceLandmarker.
//
// 조작
//   고개 움직임                     → 커서 (거울처럼 좌우 반전)
//   두 눈을 0.55초 이상 감았다 뜨기  → 펜 내리기 / 올리기
//   펜이 내려간 동안 고개를 움직이면  → 현재 도구로 그려진다
//
// 웹캠이 없어도 ?eye=sim 으로 확인할 수 있다.
//   방향키 = 고개, 스페이스 길게 = 눈 감기, C = 중심, G = 끄기

const VISION_URL = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14';
const MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';

const TUNE = {
  holdMs: 550, // 이만큼 감았다 뜨면 펜 전환
  closeScore: 0.58, // 이 이상이면 감은 것
  openScore: 0.4, // 이 아래면 뜬 것 (히스테리시스)
  openFrames: 2, // 뜨기 확인 프레임
  range: 0.16, // 중심에서 화면 끝까지 필요한 정규화 이동량
  smooth: 0.34, // 커서 부드럽게
  centerFrames: 10, // 시작할 때 중심을 잡는 프레임 수
  simSpeed: 2.4, // 시뮬레이션 커서 속도 (px/frame)
  previewMs: 80,
};

// MediaPipe FaceMesh 눈 둘레 (블렌드셰이프가 없을 때 EAR 계산용)
const EYE_POINTS = {
  left: [33, 160, 158, 133, 153, 144],
  right: [362, 385, 387, 263, 373, 380],
};

const clamp = (v, min, max) => Math.max(min, Math.min(max, v));

function buildPanel() {
  const panel = document.createElement('section');
  panel.id = 'eye-panel';
  panel.hidden = true;
  panel.innerHTML = `
    <div class="eye-title"><span>EYE DRAW</span><span class="eye-led" data-led></span></div>
    <canvas class="eye-cam" width="160" height="120" data-cam></canvas>
    <div class="eye-meter"><span data-meter></span></div>
    <div class="eye-status" data-status>준비 중…</div>
    <div class="eye-hint">눈 0.55초 감기 = 펜 전환<br>고개 = 커서 · C 중심 · G 끄기</div>`;
  document.body.append(panel);
  return panel;
}

export function createEyeDraw({ width, height, onDown, onMove, onUp, onChange, onError }) {
  const panel = buildPanel();
  const cam = panel.querySelector('[data-cam]');
  const camCtx = cam.getContext('2d');
  const meterFill = panel.querySelector('[data-meter]');
  const statusEl = panel.querySelector('[data-status]');
  const ledEl = panel.querySelector('[data-led]');

  // main.js가 읽는 상태
  const api = { active: false, mode: 'idle', point: null, penDown: false };
  // 콘솔/테스트용 훅: __eye
  window.__eye = api;

  let video = null;
  let stream = null;
  let landmarker = null;
  let modelPromise = null;
  let raf = 0;
  let lastVideoTime = -1;
  let lastFrame = 0;
  let lastPreview = 0;
  let lastHud = 0;
  let lastResult = null;

  let center = null; // 고개 중심 (정규화)
  let centerSamples = [];
  let point = null; // 부드러운 커서 (문서 좌표, 실수)
  let blinkScore = 0;

  // 깜박임 상태 머신
  let eyesClosed = false;
  let closeSince = 0;
  let longBlink = false;
  let openCount = 0;
  let lostFrames = 0;

  let audio = null;
  let statusText = '';
  let session = 0;

  const sim = { keys: new Set(), x: width / 2, y: height / 2 };

  // ---------- 패널 ----------

  function setStatus(text) {
    if (text === statusText) return;
    statusText = text;
    statusEl.textContent = text;
  }

  function setBlink(score) {
    blinkScore = score;
    meterFill.style.transform = `scaleX(${clamp(score, 0, 1)})`;
  }

  function updateHud(force = false) {
    const now = performance.now();
    if (!force && now - lastHud < 100) return;
    lastHud = now;
    ledEl.classList.toggle('on', api.penDown);
    if (api.mode === 'sim') {
      setStatus(`시뮬레이션 · 펜 ${api.penDown ? 'DOWN' : 'UP'}`);
    } else if (!api.point) {
      setStatus(`${center ? '얼굴을 찾는 중…' : '중심을 잡는 중…'} · 펜 ${api.penDown ? 'DOWN' : 'UP'}`);
    } else if (api.penDown) {
      setStatus('펜 DOWN · 고개를 움직여 그리세요');
    } else {
      setStatus('펜 UP · 눈을 0.55초 감으면 펜');
    }
  }

  function drawCameraPreview(res, now) {
    if (!video || now - lastPreview < TUNE.previewMs) return;
    lastPreview = now;
    camCtx.save();
    camCtx.translate(cam.width, 0);
    camCtx.scale(-1, 1);
    if (video.readyState >= 2) camCtx.drawImage(video, 0, 0, cam.width, cam.height);
    else camCtx.fillRect(0, 0, cam.width, cam.height);
    camCtx.restore();

    const face = res?.faceLandmarks?.[0];
    if (face) {
      const anchor = face[168] || face[1];
      const x = (1 - anchor.x) * cam.width;
      const y = anchor.y * cam.height;
      camCtx.fillStyle = '#000';
      camCtx.fillRect(x - 3, y - 3, 7, 7);
      camCtx.fillStyle = '#fff';
      camCtx.fillRect(x - 2, y - 2, 5, 5);
      camCtx.fillStyle = '#000';
      camCtx.fillRect(x, y, 1, 1);
    } else {
      camCtx.fillStyle = '#fff';
      camCtx.font = 'bold 9px monospace';
      camCtx.fillText('NO FACE', 4, cam.height - 5);
    }
  }

  function drawSimPreview() {
    camCtx.fillStyle = '#000';
    camCtx.fillRect(0, 0, cam.width, cam.height);
    camCtx.fillStyle = '#fff';
    camCtx.font = 'bold 9px monospace';
    camCtx.fillText('SIM', 4, 11);
    if (!api.point) return;
    const x = (api.point.x / (width - 1)) * (cam.width - 1);
    const y = (api.point.y / (height - 1)) * (cam.height - 1);
    camCtx.fillRect(x - 5, y, 11, 1);
    camCtx.fillRect(x, y - 5, 1, 11);
    if (api.penDown) camCtx.fillRect(x - 2, y - 2, 5, 5);
  }

  // ---------- 소리 ----------

  function initAudio() {
    try {
      audio ??= new (window.AudioContext || window.webkitAudioContext)();
      audio.resume?.();
    } catch {
      audio = null;
    }
  }

  function beep(freq) {
    if (!audio || audio.state !== 'running') return;
    try {
      const osc = audio.createOscillator();
      const gain = audio.createGain();
      osc.type = 'square';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.035, audio.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + 0.09);
      osc.connect(gain).connect(audio.destination);
      osc.start();
      osc.stop(audio.currentTime + 0.1);
    } catch {
      /* 소리는 실패해도 괜찮다 */
    }
  }

  // ---------- 커서 / 펜 ----------

  function setPen(down) {
    if (down === api.penDown) return;
    api.penDown = down;
    const p = api.point ? { ...api.point } : { x: Math.round(width / 2), y: Math.round(height / 2) };
    if (down) onDown(p);
    else onUp(p);
    beep(down ? 880 : 523);
    updateHud(true);
    onChange();
  }

  function moveTo(tx, ty) {
    if (!point) {
      point = { x: tx, y: ty };
    } else {
      point.x += (tx - point.x) * TUNE.smooth;
      point.y += (ty - point.y) * TUNE.smooth;
    }
    api.point = { x: Math.round(point.x), y: Math.round(point.y) };
    if (api.penDown) onMove(api.point);
    onChange();
  }

  function facePoint(rawX, rawY) {
    if (!center) {
      centerSamples.push({ x: rawX, y: rawY });
      if (centerSamples.length >= TUNE.centerFrames) {
        const sum = centerSamples.reduce((a, p) => ({ x: a.x + p.x, y: a.y + p.y }), { x: 0, y: 0 });
        center = { x: sum.x / centerSamples.length, y: sum.y / centerSamples.length };
        centerSamples = [];
      }
      return;
    }
    // 중심에서 벗어난 만큼 화면 전체로 확대 (gain = 1 / (2 * range))
    const nx = 0.5 + (rawX - center.x) / (2 * TUNE.range);
    const ny = 0.5 + (rawY - center.y) / (2 * TUNE.range);
    moveTo(clamp(nx, 0, 1) * (width - 1), clamp(ny, 0, 1) * (height - 1));
  }

  function resetBlink() {
    eyesClosed = false;
    longBlink = false;
    openCount = 0;
    setBlink(0);
  }

  function updateBlink(score, now) {
    setBlink(score);
    if (!eyesClosed) {
      openCount = 0;
      if (score >= TUNE.closeScore) {
        eyesClosed = true;
        closeSince = now;
        longBlink = false;
      }
      return;
    }
    if (score <= TUNE.openScore) {
      openCount++;
      if (openCount >= TUNE.openFrames) {
        eyesClosed = false;
        openCount = 0;
        if (longBlink) {
          longBlink = false;
          setPen(!api.penDown); // 눈을 뜬 순간 펜을 전환한다
        }
      }
    } else {
      openCount = 0;
      if (!longBlink && now - closeSince >= TUNE.holdMs) longBlink = true;
    }
  }

  // ---------- 얼굴 -> 깜박임 ----------

  function ear(points, idx) {
    const p = idx.map((i) => points[i]);
    const d = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
    return (d(p[1], p[5]) + d(p[2], p[4])) / (2 * d(p[0], p[3]));
  }

  let blinkCategories = null;

  function blinkScoreOf(res, facePoints) {
    const categories = res.faceBlendshapes?.[0]?.categories;
    if (categories?.length) {
      if (!blinkCategories) {
        const l = categories.findIndex((c) => c.categoryName === 'eyeBlinkLeft');
        const r = categories.findIndex((c) => c.categoryName === 'eyeBlinkRight');
        if (l >= 0 && r >= 0) blinkCategories = [l, r];
      }
      if (blinkCategories) {
        return (categories[blinkCategories[0]].score + categories[blinkCategories[1]].score) / 2;
      }
    }
    // 블렌드셰이프가 없으면 눈 모양(EAR)으로 추정한다.
    const earValue = (ear(facePoints, EYE_POINTS.left) + ear(facePoints, EYE_POINTS.right)) / 2;
    return clamp((0.26 - earValue) / 0.13, 0, 1);
  }

  function handleResult(res, now) {
    lastResult = res;
    const face = res.faceLandmarks?.[0];
    if (!face) {
      lostFrames++;
      if (lostFrames === 1) setStatus('얼굴을 찾는 중…');
      // 잠깐 놓친 것은 참고, 계속 없으면 펜을 들고 커서를 숨긴다.
      if (lostFrames > 8 && api.penDown) setPen(false);
      if (lostFrames > 8 && api.point) {
        api.point = null;
        onChange();
      }
      if (lostFrames > 8) resetBlink();
      return;
    }
    lostFrames = 0;
    const anchor = face[168] || face[1];
    // 카메라는 거울이 아니므로 좌우를 뒤집어야 고개 방향과 커서가 일치한다.
    facePoint(1 - anchor.x, anchor.y);
    updateBlink(blinkScoreOf(res, face), now);
    updateHud();
  }

  // ---------- 루프 ----------

  function startLoop() {
    cancelAnimationFrame(raf);
    lastFrame = performance.now();
    lastVideoTime = -1;
    raf = requestAnimationFrame(loop);
  }

  function loop(now) {
    if (!api.active) return;
    raf = requestAnimationFrame(loop);
    if (api.mode === 'sim') stepSim(now);
    else stepCamera(now);
  }

  function stepCamera(now) {
    drawCameraPreview(lastResult, now);
    if (!landmarker || !video || video.readyState < 2) return;
    // 같은 비디오 프레임을 두 번 추론하지 않는다.
    if (video.currentTime === lastVideoTime) return;
    lastVideoTime = video.currentTime;
    let result;
    try {
      result = landmarker.detectForVideo(video, now);
    } catch {
      return;
    }
    handleResult(result, now);
    drawCameraPreview(result, now);
  }

  function stepSim(now) {
    const dt = Math.min(0.05, (now - lastFrame) / 1000) || 0.016;
    lastFrame = now;
    const keys = sim.keys;
    const dx = (keys.has('ArrowRight') ? 1 : 0) - (keys.has('ArrowLeft') ? 1 : 0);
    const dy = (keys.has('ArrowDown') ? 1 : 0) - (keys.has('ArrowUp') ? 1 : 0);
    if (dx || dy) {
      const speed = TUNE.simSpeed * 60 * dt * (keys.has('Shift') ? 2.5 : 1);
      sim.x = clamp(sim.x + dx * speed, 0, width - 1);
      sim.y = clamp(sim.y + dy * speed, 0, height - 1);
      point = { x: sim.x, y: sim.y };
      api.point = { x: Math.round(sim.x), y: Math.round(sim.y) };
      if (api.penDown) onMove(api.point);
      onChange();
    }
    updateBlink(keys.has('Space') ? 1 : 0, now);
    drawSimPreview();
    updateHud();
  }

  // ---------- 시작 / 정지 ----------

  async function createLandmarker() {
    const mod = await import(`${VISION_URL}/vision_bundle.mjs`);
    const fileset = await mod.FilesetResolver.forVisionTasks(`${VISION_URL}/wasm`);
    const options = {
      baseOptions: { modelAssetPath: MODEL_URL },
      runningMode: 'VIDEO',
      numFaces: 1,
      outputFaceBlendshapes: true,
    };
    try {
      return await mod.FaceLandmarker.createFromOptions(fileset, {
        ...options,
        baseOptions: { ...options.baseOptions, delegate: 'GPU' },
      });
    } catch {
      return await mod.FaceLandmarker.createFromOptions(fileset, {
        ...options,
        baseOptions: { ...options.baseOptions, delegate: 'CPU' },
      });
    }
  }

  async function openCamera(token) {
    if (!navigator.mediaDevices?.getUserMedia) throw new Error('이 브라우저에서는 카메라를 쓸 수 없습니다.');
    setStatus('카메라 권한을 요청하는 중…');
    const camera = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
    });
    if (token !== session || !api.active) {
      for (const track of camera.getTracks()) track.stop();
      return;
    }
    stream = camera;

    video = document.createElement('video');
    video.muted = true;
    video.autoplay = true;
    video.playsInline = true;
    video.srcObject = stream;
    video.style.cssText = 'position:fixed;left:0;top:0;width:1px;height:1px;opacity:0;pointer-events:none;';
    document.body.append(video);
    await video.play();
    if (token !== session || !api.active) return;

    setStatus('얼굴 인식 모델을 불러오는 중…');
    modelPromise ??= createLandmarker().catch((error) => {
      modelPromise = null; // 다음 시도에서 다시 받는다
      throw error;
    });
    landmarker = await modelPromise;
    if (token !== session || !api.active) return;

    resetTracking();
    setStatus('중심을 잡는 중…');
    startLoop();
    drawCameraPreview(null, performance.now());
  }

  async function start() {
    if (api.active) return;
    const token = ++session;
    const simMode = new URLSearchParams(location.search).get('eye') === 'sim';
    api.active = true;
    api.mode = simMode ? 'sim' : 'camera';
    api.point = null;
    api.penDown = false;
    point = null;
    lostFrames = 0;
    panel.hidden = false;
    initAudio();
    resetTracking();
    onChange();

    if (simMode) {
      sim.x = width / 2;
      sim.y = height / 2;
      sim.keys.clear();
      point = { x: sim.x, y: sim.y };
      api.point = { x: Math.round(sim.x), y: Math.round(sim.y) };
      setStatus('시뮬레이션 · 방향키 / 스페이스');
      drawSimPreview();
      startLoop();
      return;
    }

    try {
      await openCamera(token);
    } catch (error) {
      if (token !== session) return; // 사용자가 중간에 껐다
      console.error('[eye]', error);
      stop();
      onError?.(
        '카메라나 얼굴 인식 모델을 불러오지 못했습니다.\n' +
          '주소 뒤에 ?eye=sim 을 붙여 방향키 시뮬레이션으로 확인할 수 있습니다.',
      );
    }
  }

  function stop() {
    if (!api.active) return;
    session++;
    if (api.penDown) {
      api.penDown = false;
      onUp(api.point || { x: Math.round(width / 2), y: Math.round(height / 2) });
    }
    api.active = false;
    api.mode = 'idle';
    api.point = null;
    point = null;
    cancelAnimationFrame(raf);
    raf = 0;
    if (stream) {
      for (const track of stream.getTracks()) track.stop();
      stream = null;
    }
    if (video) {
      video.srcObject = null;
      video.remove();
      video = null;
    }
    panel.hidden = true;
    resetBlink();
    resetTracking();
    updateHud(true);
    onChange();
  }

  function resetTracking() {
    center = null;
    centerSamples = [];
    resetBlink();
    lastResult = null;
  }

  function recenter() {
    center = null;
    centerSamples = [];
    setStatus('중심을 잡는 중…');
  }

  // ---------- 시뮬레이션 키 ----------

  const SIM_KEYS = new Set(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space']);
  document.addEventListener('keydown', (e) => {
    if (!api.active || api.mode !== 'sim') return;
    if (SIM_KEYS.has(e.code)) {
      e.preventDefault();
      sim.keys.add(e.code);
    }
  });
  document.addEventListener('keyup', (e) => {
    if (SIM_KEYS.has(e.code)) sim.keys.delete(e.code);
  });
  window.addEventListener('blur', () => sim.keys.clear());

  // ?eye=sim 이면 자동으로 시뮬레이션을 켠다 (테스트용).
  if (new URLSearchParams(location.search).get('eye') === 'sim') setTimeout(start, 0);

  return {
    get active() {
      return api.active;
    },
    get mode() {
      return api.mode;
    },
    get point() {
      return api.point;
    },
    get penDown() {
      return api.penDown;
    },
    start,
    stop,
    recenter,
    toggle() {
      if (api.active) stop();
      else start();
    },
  };
}
