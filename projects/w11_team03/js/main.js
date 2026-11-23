/**
 * ml5.js handPose 키포인트 스타터 — 메인 스케치.
 *
 * 흐름
 *  1) 웹캠 + 모델을 병렬로 준비
 *  2) handPose.detectStart(video, callback)으로 연속 추론
 *  3) draw()에서 스무딩 → 제스처 분석 → 캔버스/HUD 렌더링
 *
 * 카메라를 쓸 수 없는 환경(예: file:// 로 연 경우)에서는
 * 데모 이미지로 같은 키포인트/제스처 파이프라인을 확인할 수 있습니다.
 */
(function (App) {
  "use strict";

  const { CONFIG, Hud, HandRenderer, createSmoother } = App;
  const { analyzeHand } = App.gestures;
  const { KEYPOINT_NAMES } = App.keypoints;
  const SIZE = CONFIG.canvas;

  // file:// 로 더블클릭해서 연 경우: 카메라는 브라우저 정책상 막히므로
  // 모델을 불러온 뒤 데모 이미지로 바로 시작합니다.
  const isFileProtocol = window.location.protocol === "file:";

  const state = {
    video: null,
    handPose: null,
    hands: [],
    tracking: false,
    error: null,
    mode: "camera", // "camera" | "image"
    media: null, // 캔버스에 그릴 대상 (비디오 엘리먼트 또는 p5.Image)
    mediaWidth: SIZE.width,
    mediaHeight: SIZE.height,
    mirror: CONFIG.mirror,
  };

  const show = { ...CONFIG.render };
  const smoothHands = createSmoother(CONFIG.smoothing);
  const synth = new App.ChordSynth();
  const depthTracker = new App.DepthTracker(CONFIG.expression);

  let lastFrameTime = 0;

  const hud = new Hud({
    maxHands: CONFIG.handPose.maxHands,
    statusEl: document.querySelector("#status"),
    fpsEl: document.querySelector("#fps"),
    handsEl: document.querySelector("#hands"),
    emptyEl: document.querySelector("#hands-empty"),
    countEl: document.querySelector("#hand-count"),
    noticeEl: document.querySelector("#notice"),
    noticeTextEl: document.querySelector("#notice-text"),
    chordEl: document.querySelector("#chord"),
    chordSymbolEl: document.querySelector("#chord-symbol"),
    chordNameEl: document.querySelector("#chord-name"),
    chordNotesEl: document.querySelector("#chord-notes"),
    chordFingersEl: document.querySelector("#chord-fingers"),
    bendEl: document.querySelector("#bend"),
    bendFillEl: document.querySelector("#bend-fill"),
    bendValueEl: document.querySelector("#bend-value"),
  });

  // ---------- 코드 연주 ----------

  const chordState = { active: -1, candidate: -1, since: 0 };

  /**
   * 손가락 개수가 잠깐 유지될 때만 코드를 바꿉니다.
   * 관절 판정이 프레임마다 흔들려서 코드가 깜빡이는 것을 막습니다.
   */
  function updateChord(hands, analyses) {
    const now = performance.now();
    const count = hands.length > 0 ? analyses[0]?.count ?? 0 : 0;

    if (count !== chordState.candidate) {
      chordState.candidate = count;
      chordState.since = now;
    }

    if (now - chordState.since < 140 || chordState.active === count) return;
    chordState.active = count;

    const chord = count > 0 ? App.chords.forFingers(count) : null;
    hud.setChord(chord, count);

    if (chord) synth.play(chord);
    else synth.mute();
  }

  const soundButton = document.querySelector("#sound-button");

  function refreshSoundButton() {
    soundButton.textContent = synth.enabled
      ? "🔊 사운드 켜짐"
      : "🔇 사운드 켜기";
    soundButton.classList.toggle("is-on", synth.enabled);
  }

  async function toggleSound() {
    const wasEnabled = synth.enabled;
    const enabled = await synth.toggle();
    refreshSoundButton();

    // 켠 직후 현재 손가락 상태의 코드를 바로 한 번 울리도록 재평가
    if (!wasEnabled && enabled) {
      chordState.active = -1;
      chordState.since = 0;
    }
  }

  if (!synth.supported) {
    soundButton.disabled = true;
    soundButton.textContent = "🔇 이 브라우저는 오디오를 지원하지 않습니다";
  } else {
    soundButton.addEventListener("click", toggleSound);
  }

  // 참고용 키포인트 인덱스 목록 (details 안)
  document.querySelector("#keypoint-list").innerHTML = KEYPOINT_NAMES.map(
    (name, index) => `<li><span>${index}</span>${name}</li>`
  ).join("");

  let sketch = null;
  let renderer = null;
  let modelPromise = null;
  let lastHudUpdate = 0;

  function currentView() {
    return {
      width: SIZE.width,
      height: SIZE.height,
      sourceWidth: state.mediaWidth,
      sourceHeight: state.mediaHeight,
      mirror: state.mirror,
    };
  }

  function fail(error) {
    if (state.error) return;
    state.error = error;
    console.error(error);
    if (state.mode === "image") return; // 데모를 보는 중에는 방해하지 않음

    hud.setStatus("카메라 오류", "error");
    hud.showNotice(
      error?.message ||
        "웹캠을 시작하지 못했습니다. 브라우저의 카메라 권한을 확인해 주세요."
    );
  }

  /** 권한이 이미 차단된 경우 사용자 제스처를 기다리지 않고 바로 안내 */
  async function isCameraBlocked() {
    try {
      if (!navigator.permissions?.query) return false;
      const status = await navigator.permissions.query({ name: "camera" });
      return status.state === "denied";
    } catch {
      return false;
    }
  }

  /**
   * p5 2.x 환경에서는 ml5 메서드가 Promise를 반환하고,
   * p5 1.x 환경에서는 인스턴스(.ready)를 반환합니다. 둘 다 지원합니다.
   */
  async function loadHandPose() {
    const created = ml5.handPose(CONFIG.handPose);
    if (created && typeof created.then === "function") return created;
    if (created?.ready) await created.ready;
    return created;
  }

  function ensureModel() {
    if (state.handPose) return Promise.resolve(state.handPose);
    if (!modelPromise) {
      modelPromise = Promise.resolve(loadHandPose()).then((model) => {
        state.handPose = model;
        return model;
      });
    }
    return modelPromise;
  }

  /**
   * 이미지 로더.
   * p5.loadImage는 file:// 에서 로컬 경로를 fetch로 읽다 실패할 수 있어,
   * 실패하면 네이티브 Image로 한 번 더 시도합니다. (data URI / blob 대응)
   */
  function loadImage(src) {
    return new Promise((resolve, reject) => {
      let settled = false;

      function finish(img) {
        if (settled) return;
        settled = true;
        if (img) resolve(img);
        else reject(new Error("이미지를 불러오지 못했습니다."));
      }

      function nativeLoad() {
        const img = new Image();
        img.onload = () => finish(img);
        img.onerror = () => finish(null);
        img.src = src;
      }

      try {
        const result = sketch.loadImage(
          src,
          (img) => finish(img),
          () => {
            if (!settled) nativeLoad();
          }
        );
        if (result && typeof result.then === "function") {
          result.then((img) => finish(img)).catch(() => {
            if (!settled) nativeLoad();
          });
        }
      } catch (error) {
        nativeLoad();
      }

      // 응답이 아예 없을 때를 대비한 안전장치
      setTimeout(() => {
        if (!settled) nativeLoad();
      }, 10000);

      setTimeout(() => {
        if (!settled) finish(null);
      }, 20000);
    });
  }

  /** 웹캠의 첫 프레임이 준비될 때까지 대기 (권한 거부/장치 없음 감지) */
  function waitForVideo(videoEl, timeout = 8000) {
    return new Promise((resolve) => {
      if (!videoEl) return resolve(false);

      const startedAt = performance.now();
      const check = () => {
        if (videoEl.readyState >= 2 && videoEl.videoWidth > 0) return resolve(true);
        if (performance.now() - startedAt > timeout) return resolve(false);
        window.setTimeout(check, 120);
      };

      check();
    });
  }

  async function createCamera(p) {
    if (!window.isSecureContext) {
      fail(new Error("카메라는 HTTPS 또는 localhost에서만 사용할 수 있습니다."));
      return false;
    }

    if (await isCameraBlocked()) {
      fail(
        new Error(
          "브라우저에서 카메라 권한이 차단되어 있습니다. 주소창의 카메라 아이콘에서 허용으로 바꾸거나, 아래 데모 이미지를 사용해 보세요."
        )
      );
      return false;
    }

    try {
      state.video = p.createCapture({
        video: {
          width: SIZE.width,
          height: SIZE.height,
          facingMode: CONFIG.camera.facingMode,
        },
        audio: false,
      });
      state.video.size(SIZE.width, SIZE.height);
      state.video.hide();
      return true;
    } catch (error) {
      fail(error);
      state.video = null;
      return false;
    }
  }

  function startTracking() {
    if (!state.video || !state.handPose || state.error || state.tracking) return;

    state.mode = "camera";
    state.media = state.video;
    state.mediaWidth = SIZE.width;
    state.mediaHeight = SIZE.height;
    state.mirror = CONFIG.mirror;

    hud.setStatus("손을 찾는 중…", "loading");
    hud.hideNotice();

    state.handPose.detectStart(state.video, (results) => {
      state.hands = results;
      // 첫 콜백이 오면 추론 루프가 정상 동작 중이라는 뜻
      if (!state.tracking) {
        state.tracking = true;
        hud.setStatus("손을 추적하는 중", "live");
      }
    });
  }

  /** 카메라/연속 추론을 멈추고 장치도 해제 (데모 모드로 전환할 때) */
  function stopLiveInput() {
    if (state.handPose && state.tracking) {
      state.handPose.detectStop();
      state.tracking = false;
    }

    const element = state.video?.elt;
    if (element?.srcObject) {
      element.srcObject.getTracks().forEach((track) => track.stop());
      element.srcObject = null;
    }
    state.video = null;
  }

  /** 이미지 한 장으로 키포인트/제스처 파이프라인 확인 */
  async function showImageDemo(src) {
    hud.setStatus("모델을 불러오는 중…", "loading");

    try {
      await ensureModel();
    } catch (error) {
      fail(new Error("모델을 불러오지 못했습니다. 인터넷 연결을 확인해 주세요."));
      return;
    }

    hud.setStatus("이미지 분석 중…", "loading");

    let image;
    try {
      image = await loadImage(src);
    } catch (error) {
      fail(error);
      return;
    }

    stopLiveInput();

    state.mode = "image";
    state.media = image;
    state.mediaWidth = image.width;
    state.mediaHeight = image.height;
    state.mirror = false;

    try {
      state.hands = await state.handPose.detect(image);
    } catch (error) {
      fail(error);
      return;
    }

    hud.hideNotice();
    hud.setStatus(
      state.hands.length
        ? `이미지 데모 · 손 ${state.hands.length}개`
        : "이미지 데모 · 손을 찾지 못함",
      "live"
    );
  }

  // ---------- 데모 이미지 UI ----------

  const demoButton = document.querySelector("#demo-button");
  const noticeDemoButton = document.querySelector("#notice-demo");
  const uploadButton = document.querySelector("#upload-button");
  const noticeUploadButton = document.querySelector("#notice-upload");
  const fileInput = document.querySelector("#demo-file");

  function readFileAsDataUrl(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(new Error("이미지 파일을 읽지 못했습니다."));
      reader.readAsDataURL(file);
    });
  }

  const runDemo = () =>
    showImageDemo(App.DEMO_IMAGE || "assets/hand.jpg");
  demoButton?.addEventListener("click", runDemo);
  noticeDemoButton?.addEventListener("click", runDemo);

  const pickFile = () => fileInput?.click();
  uploadButton?.addEventListener("click", pickFile);
  noticeUploadButton?.addEventListener("click", pickFile);
  fileInput?.addEventListener("change", async () => {
    const file = fileInput.files?.[0];
    fileInput.value = "";
    if (!file) return;

    // file:// 환경에서도 안전하도록 blob 대신 data URI로 읽습니다.
    try {
      const dataUrl = await readFileAsDataUrl(file);
      showImageDemo(dataUrl);
    } catch (error) {
      fail(error);
    }
  });

  // ---------- p5 스케치 ----------

  new p5((p) => {
    sketch = p;

    p.setup = async () => {
      const canvas = p.createCanvas(SIZE.width, SIZE.height);
      canvas.parent(document.querySelector("#canvas-wrap"));
      canvas.addClass("stage-canvas");
      p.frameRate(60);

      renderer = new HandRenderer(p, CONFIG);

      // 카메라 준비와 모델 로딩은 서로 기다리지 않고 병렬로 진행
      const setLoading = (text) => {
        if (!state.error) hud.setStatus(text, "loading");
      };

      // file:// 로 열면 카메라 권한이 없으므로 데모 이미지로 바로 시작
      if (isFileProtocol) {
        setLoading("모델을 불러오는 중…");
        try {
          await ensureModel();
        } catch (error) {
          fail(
            new Error(
              "모델을 불러오지 못했습니다. 인터넷 연결을 확인하거나 로컬 서버로 실행해 주세요."
            )
          );
          return;
        }
        showImageDemo(App.DEMO_IMAGE || "assets/hand.jpg");
        return;
      }

      const camera = createCamera(p);
      const cameraReady = camera.then(async (started) => {
        if (!started || state.mode === "image") return false;
        return waitForVideo(state.video.elt).then((ok) => {
          if (!ok && !state.error) {
            fail(
              new Error(
                "카메라 영상을 받을 수 없습니다. 권한과 장치 연결을 확인해 주세요."
              )
            );
          }
          return ok;
        });
      });

      setLoading("모델을 불러오는 중…");

      try {
        await ensureModel();
      } catch (error) {
        fail(error);
        return;
      }

      setLoading("카메라를 기다리는 중…");

      if ((await cameraReady) && !state.error) startTracking();
    };

    p.draw = () => {
      const now = performance.now();
      const dt = lastFrameTime ? Math.min(80, now - lastFrameTime) : 16.7;
      lastFrameTime = now;

      const hands = smoothHands(state.hands);
      const analyses = hands.map(analyzeHand);

      // 첫 번째 손의 원근을 피치 벤드로 사용
      let expression = { depth: 0, cents: 0, calibrated: false };
      if (hands.length > 0) {
        expression = depthTracker.update(
          hands[0],
          state.mediaHeight,
          now,
          dt
        );
      } else {
        depthTracker.idle(now);
      }
      synth.setBend(expression.cents);

      renderer.drawScene(state.media, hands, analyses, currentView(), show);
      updateChord(hands, analyses);

      if (now - lastHudUpdate > 120) {
        lastHudUpdate = now;
        hud.setHands(hands, analyses);
        hud.setExpression(
          expression.cents,
          expression.depth,
          expression.calibrated
        );
        hud.setFps(Math.round(p.frameRate()));
      }
    };

    // 레이어 토글 단축키
    const TOGGLES = {
      s: "skeleton",
      k: "points",
      l: "labels",
      b: "box",
      g: "gesture",
    };

    p.keyPressed = () => {
      const key = (p.key || "").toLowerCase();

      if (key === "m") {
        toggleSound();
        return false;
      }

      if (key === "r") {
        depthTracker.reset();
        hud.setExpression(0, 0, false);
        return false;
      }

      const target = TOGGLES[key];
      if (!target) return true;
      show[target] = !show[target];
      return false;
    };
  });
})(window.HandPoseApp = window.HandPoseApp || {});
