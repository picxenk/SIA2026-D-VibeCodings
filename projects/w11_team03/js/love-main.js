/**
 * 수화 "사랑해" MVP — I → L → Y 시퀀스 + wave to earth "Love." 코드.
 *
 * - 웹캠: 손가락 패턴을 인식해 I / L / Y 를 순서대로 완성
 * - file:// 또는 카메라 불가: 데모 재생으로 같은 흐름을 확인
 * - 각 단계마다 A → Aaug → Dmaj7, 완성 시 Dm 코드가 울립니다
 */
(function (App) {
  "use strict";

  const SIZE = App.CONFIG.canvas;
  const { STEPS } = App.signs;
  const { analyzeHand } = App.gestures;
  const { createSmoother } = App;
  const isFileProtocol = window.location.protocol === "file:";
  const HOLD_MS = 420;
  const DEMO_STEP_MS = 1600;

  const state = {
    video: null,
    handPose: null,
    hands: [],
    tracking: false,
    error: null,
    media: null,
    mediaWidth: SIZE.width,
    mediaHeight: SIZE.height,
  };

  const seq = {
    stepIndex: 0,
    holdLetter: null,
    holdSince: 0,
    completed: false,
    demo: false,
  };

  const smoothHands = createSmoother(App.CONFIG.smoothing);
  const synth = new App.ChordSynth();

  let sketch = null;
  let renderer = null;
  let modelPromise = null;
  let demoTimers = [];
  let lastHudUpdate = 0;

  const ui = {
    status: document.querySelector("#status"),
    fps: document.querySelector("#fps"),
    notice: document.querySelector("#notice"),
    noticeText: document.querySelector("#notice-text"),
    steps: [...document.querySelectorAll(".step-card")],
    letters: [...document.querySelectorAll(".love-word__letters span")],
    progress: document.querySelector("#love-progress"),
    detected: document.querySelector("#love-detected"),
    pattern: document.querySelector("#love-pattern"),
    hint: document.querySelector("#love-hint"),
    hold: document.querySelector("#hold-fill"),
    chord: document.querySelector("#love-chord"),
    chordSymbol: document.querySelector("#love-chord-symbol"),
    chordName: document.querySelector("#love-chord-name"),
    chordNotes: document.querySelector("#love-chord-notes"),
    chordStep: document.querySelector("#love-chord-step"),
    demoStage: document.querySelector("#love-demo-stage"),
    demoImg: document.querySelector("#love-demo-img"),
    demoLetter: document.querySelector("#love-demo-letter"),
    demoHint: document.querySelector("#love-demo-hint"),
    complete: document.querySelector("#love-complete"),
    soundButton: document.querySelector("#sound-button"),
    demoButton: document.querySelector("#love-demo"),
    resetButton: document.querySelector("#love-reset"),
    againOverlay: document.querySelector("#love-again-overlay"),
    noticeDemo: document.querySelector("#notice-demo"),
  };

  function setStatus(text, stateName = "live") {
    ui.status.dataset.state = stateName;
    ui.status.querySelector(".status__text").textContent = text;
  }

  function setHint(text) {
    if (ui.hint.textContent !== text) ui.hint.textContent = text;
  }

  function setHold(ratio) {
    ui.hold.style.width = `${Math.max(0, Math.min(1, ratio)) * 100}%`;
  }

  // ---------- 사운드 ----------

  function refreshSoundButton() {
    ui.soundButton.textContent = synth.enabled
      ? "🔊 사운드 켜짐"
      : "🔇 사운드 켜기";
    ui.soundButton.classList.toggle("is-on", synth.enabled);
  }

  async function enableSound() {
    if (synth.enabled) return true;
    const ok = await synth.enable();
    refreshSoundButton();
    return ok;
  }

  async function toggleSound() {
    if (synth.enabled) {
      synth.disable();
      refreshSoundButton();
      return;
    }
    await enableSound();
    if (synth.enabled && seq.stepIndex < STEPS.length) {
      playChord(STEPS[seq.stepIndex].chord);
    }
  }

  if (!synth.supported) {
    ui.soundButton.disabled = true;
    ui.soundButton.textContent = "🔇 오디오를 지원하지 않습니다";
  } else {
    ui.soundButton.addEventListener("click", toggleSound);
  }

  // ---------- 코드 / 단계 UI ----------

  function playChord(key) {
    const chord = App.loveChords.CHORDS[key];
    if (!chord) return;

    ui.chord.dataset.active = "true";
    ui.chordSymbol.textContent = chord.symbol;
    ui.chordName.textContent = chord.name;
    ui.chordNotes.textContent = chord.notes.join(" · ");
    synth.play(chord, true);
  }

  function paintSteps() {
    const doneCount = Math.min(seq.stepIndex, STEPS.length);
    ui.progress.textContent = `${doneCount} / ${STEPS.length}`;

    ui.steps.forEach((card, index) => {
      const done = index < seq.stepIndex || seq.completed;
      const active = !seq.completed && index === seq.stepIndex;
      card.dataset.state = done ? "done" : active ? "active" : "";
    });

    ui.letters.forEach((letter, index) => {
      letter.classList.toggle("is-done", index < seq.stepIndex || seq.completed);
      letter.classList.toggle(
        "is-active",
        !seq.completed && index === seq.stepIndex
      );
    });
  }

  function showDemoStep(step) {
    ui.demoStage.hidden = false;
    ui.demoImg.src = step.image;
    ui.demoImg.alt = `수화 ${step.letter} 손 모양`;
    ui.demoLetter.textContent = step.letter;
    ui.demoHint.textContent = step.hint;
  }

  function hideDemoStep() {
    ui.demoStage.hidden = true;
  }

  function showComplete() {
    ui.complete.hidden = false;
  }

  function hideComplete() {
    ui.complete.hidden = true;
  }

  /**
   * @param {number} index 0,1,2 = I/L/Y, 3 = 완성
   * @param {{play?: boolean, demo?: boolean}} options
   */
  function setStep(index, { play = true, demo = seq.demo } = {}) {
    seq.stepIndex = Math.min(index, STEPS.length);
    seq.holdLetter = null;
    seq.holdSince = 0;
    seq.completed = seq.stepIndex >= STEPS.length;
    setHold(0);
    paintSteps();

    if (seq.completed) {
      const chord = App.loveChords.CHORDS[App.loveChords.FINAL_KEY];
      if (play) playChord(App.loveChords.FINAL_KEY);
      else {
        ui.chord.dataset.active = "true";
        ui.chordSymbol.textContent = chord.symbol;
        ui.chordName.textContent = chord.name;
        ui.chordNotes.textContent = chord.notes.join(" · ");
      }
      ui.chordStep.textContent = "완성";
      hideDemoStep();
      ui.detected.textContent = "🤟 · I LOVE YOU";
      ui.pattern.textContent = "10011 · " + App.signs.describe("10011");
      ui.hold.style.width = "100%";
      showComplete();
      setStatus("완성! 사랑해 🤟", "live");
      setHint("I → L → Y 완성! 사랑해 🤟");
      return;
    }

    const step = STEPS[index];
    hideComplete();
    ui.chordStep.textContent = `${step.letter} · ${index + 1}/${STEPS.length}`;
    if (play) playChord(step.chord);
    if (demo) {
      showDemoStep(step);
      ui.detected.textContent = `${step.letter} · ${step.ko}`;
      ui.pattern.textContent = `${step.pattern} · ${App.signs.describe(step.pattern)}`;
    }
    setStatus(`${step.letter} 차례 · ${step.hint}`, "live");
    setHint(`${step.letter} 수화를 보여주고 잠시 유지하세요.`);
  }

  function cancelDemo() {
    demoTimers.forEach((id) => window.clearTimeout(id));
    demoTimers = [];
  }

  function playDemo() {
    cancelDemo();
    ui.notice.hidden = true;
    seq.demo = true;
    seq.completed = false;
    setStep(0);
    setStatus("데모 재생 중 · I", "live");

    for (let index = 1; index < STEPS.length; index += 1) {
      demoTimers.push(
        window.setTimeout(() => {
          setStep(index);
          setStatus(`데모 재생 중 · ${STEPS[index].letter}`, "live");
        }, index * DEMO_STEP_MS)
      );
    }

    demoTimers.push(
      window.setTimeout(() => {
        setStep(STEPS.length);
        seq.demo = false;
      }, STEPS.length * DEMO_STEP_MS)
    );
  }

  function resetSequence() {
    cancelDemo();
    seq.demo = false;
    seq.completed = false;
    hideComplete();
    hideDemoStep();
    ui.chord.dataset.active = "false";
    ui.chordSymbol.textContent = "—";
    ui.chordName.textContent = "A → Aaug → Dmaj7 → Dm";
    ui.chordNotes.textContent = "I → L → Y 순서로 코드가 울립니다";
    ui.chordStep.textContent = "대기";
    setDetected(null);

    // 카메라가 없으면 데모를 처음부터 다시 재생
    if (!state.tracking) {
      playDemo();
      return;
    }

    setStep(0, { play: false, demo: false });
    setStatus(`${STEPS[0].letter} 수화를 보여주세요`, "live");
  }

  ui.demoButton.addEventListener("click", async () => {
    await enableSound();
    playDemo();
  });
  ui.noticeDemo.addEventListener("click", async () => {
    await enableSound();
    playDemo();
  });
  ui.resetButton.addEventListener("click", resetSequence);
  ui.againOverlay.addEventListener("click", resetSequence);

  ui.steps.forEach((card) => {
    card.addEventListener("click", async () => {
      const index = Number(card.dataset.step);
      cancelDemo();
      ui.notice.hidden = true;
      seq.demo = true;
      seq.completed = false;
      hideComplete();
      await enableSound();
      setStep(index, { demo: true });
      setStatus(`미리보기 · ${STEPS[index].letter}`, "live");
    });
  });

  // ---------- 인식 UI ----------

  function setDetected(found, pattern) {
    if (!found && !pattern) {
      ui.detected.textContent = "손을 카메라 앞에 보여주세요";
      ui.pattern.textContent = "—";
      return;
    }

    if (found) {
      ui.detected.textContent = `${found.letter} · ${found.ko}`;
      ui.pattern.textContent = `${pattern} · ${App.signs.describe(pattern)}`;
      return;
    }

    ui.detected.textContent = `패턴 ${pattern}`;
    ui.pattern.textContent = App.signs.describe(pattern);
  }

  function updateSequence(analyses, now) {
    if (seq.demo || seq.completed) return;

    const analysis = analyses[0];
    const pattern = analysis ? App.signs.patternOf(analysis) : null;
    const found = App.signs.identify(pattern);
    const expected = STEPS[seq.stepIndex];
    if (!expected) return;

    if (found && found.letter === expected.letter) {
      if (seq.holdLetter !== found.letter) {
        seq.holdLetter = found.letter;
        seq.holdSince = now;
      }

      const held = now - seq.holdSince;
      setHold(held / HOLD_MS);
      if (held >= HOLD_MS) {
        setStep(seq.stepIndex + 1);
      } else {
        setHint(`좋아요! ${expected.letter} 유지 중…`);
      }
      return;
    }

    seq.holdLetter = null;
    seq.holdSince = 0;
    setHold(0);

    if (found) {
      setHint(`지금은 ${expected.letter} 차례예요 — ${expected.hint}`);
    } else if (pattern) {
      setHint(`${expected.letter} 수화를 보여주세요 · ${expected.hint}`);
    } else {
      setHint(`손을 보여주세요 · ${expected.hint}`);
    }
  }

  // ---------- 모델 / 카메라 ----------

  function fail(error) {
    if (state.error) return;
    state.error = error;
    console.error(error);
    setStatus("카메라 오류", "error");
    ui.noticeText.textContent =
      error?.message ||
      "웹캠을 시작하지 못했습니다. 브라우저의 카메라 권한을 확인해 주세요.";
    ui.notice.hidden = false;
  }

  async function isCameraBlocked() {
    try {
      if (!navigator.permissions?.query) return false;
      const status = await navigator.permissions.query({ name: "camera" });
      return status.state === "denied";
    } catch {
      return false;
    }
  }

  async function loadHandPose() {
    const created = window.ml5.handPose(App.CONFIG.handPose);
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
          "브라우저에서 카메라 권한이 차단되어 있습니다. 주소창의 카메라 아이콘에서 허용으로 바꾸거나 데모를 사용해 보세요."
        )
      );
      return false;
    }

    try {
      state.video = p.createCapture({
        video: {
          width: SIZE.width,
          height: SIZE.height,
          facingMode: App.CONFIG.camera.facingMode,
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

    state.media = state.video;
    state.mediaWidth = SIZE.width;
    state.mediaHeight = SIZE.height;

    state.handPose.detectStart(state.video, (results) => {
      state.hands = results;
      if (!state.tracking) {
        state.tracking = true;
        ui.notice.hidden = true;
        setStatus("손을 추적하는 중", "live");
      }
    });
  }

  function currentView() {
    return {
      width: SIZE.width,
      height: SIZE.height,
      sourceWidth: state.mediaWidth,
      sourceHeight: state.mediaHeight,
      mirror: true,
    };
  }

  // ---------- p5 ----------

  new p5((p) => {
    sketch = p;

    p.setup = async () => {
      const canvas = p.createCanvas(SIZE.width, SIZE.height);
      canvas.parent(document.querySelector("#canvas-wrap"));
      canvas.addClass("stage-canvas");
      p.frameRate(60);

      renderer = new App.HandRenderer(p, App.CONFIG);
      setStep(0, { play: false, demo: false });

      // file:// 더블클릭: 카메라 없이 바로 데모
      if (isFileProtocol) {
        hideDemoStep();
        setStatus("데모를 준비하는 중…", "loading");
        demoTimers.push(
          window.setTimeout(() => {
            playDemo();
          }, 450)
        );
        return;
      }

      setStatus("모델을 불러오는 중…", "loading");
      const camera = createCamera(p);
      const cameraReady = camera.then(async (started) => {
        if (!started) return false;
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

      try {
        await ensureModel();
      } catch (error) {
        fail(
          new Error(
            "수화 모델을 불러오지 못했습니다. 인터넷 연결을 확인해 주세요."
          )
        );
        return;
      }

      if (await cameraReady) startTracking();
    };

    p.draw = () => {
      const now = performance.now();
      const hands = smoothHands(state.hands);
      const analyses = hands.map(analyzeHand);

      // 캔버스 라벨을 수화 글자로 바꿔서 표시
      analyses.forEach((analysis) => {
        const pattern = App.signs.patternOf(analysis);
        const found = App.signs.identify(pattern);
        analysis.gesture = found
          ? { label: found.letter, en: found.ko, matched: true }
          : { label: pattern ?? "—", en: "pattern", matched: false };
      });

      renderer.drawScene(state.media, hands, analyses, currentView(), {
        skeleton: true,
        points: true,
        labels: false,
        box: true,
        gesture: true,
      });

      if (!seq.demo && !seq.completed) updateSequence(analyses, now);

      if (now - lastHudUpdate > 120) {
        lastHudUpdate = now;
        if (!seq.demo && !seq.completed) {
          const analysis = analyses[0];
          const pattern = analysis ? App.signs.patternOf(analysis) : null;
          setDetected(pattern ? App.signs.identify(pattern) : null, pattern);
        }
        ui.fps.textContent = `${Math.round(p.frameRate())} fps`;
      }
    };

    p.keyPressed = () => {
      const key = (p.key || "").toLowerCase();

      if (key === "m") {
        toggleSound();
        return false;
      }
      if (key === "d") {
        playDemo();
        return false;
      }
      if (key === "r") {
        resetSequence();
        return false;
      }
      if (["1", "2", "3"].includes(key)) {
        const index = Number(key) - 1;
        cancelDemo();
        seq.demo = true;
        setStep(index, { demo: true });
        setStatus(`미리보기 · ${STEPS[index].letter}`, "live");
        return false;
      }
      return true;
    };
  });

  // 초기 상태
  refreshSoundButton();
  paintSteps();
  setDetected(null);
})(window.HandPoseApp = window.HandPoseApp || {});
