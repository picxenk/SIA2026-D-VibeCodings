/* 꽃이 지기 전에 — 게임 로직 */
(function () {
  "use strict";

  const DATA = window.GAME_DATA;
  if (!DATA) {
    console.error("퍼즐 데이터를 찾지 못했어요.");
    return;
  }

  const SYMBOLS = DATA.SYMBOLS;
  const LANES = DATA.LANES;
  const PUZZLES = DATA.PUZZLES;
  const TOOLS = DATA.TOOLS;
  const TOOL_BY_SYMBOL = DATA.TOOL_BY_SYMBOL;
  const HAZARDS = DATA.HAZARDS;
  const TOOL_KEYS = Object.keys(TOOLS);

  const MAX_HEARTS = 3;
  const CHECKPOINTS = [25, 55, 85];
  const HAZARD_POINTS = [12, 42, 72];
  const STEP = 5;
  const WARN_LEAD = 520;
  const LANE_SHORT = ["왼쪽", "가운데", "오른쪽"];
  const SCARE_MS = 720;
  const FINAL_SCARE_MS = 1200;
  const INTRO_ROLE_SECONDS = 8;
  const INTRO_TURN_SECONDS = 3;
  const INTRO_PHOTO_SECONDS = 32;
  const INTRO_PAGE_SWITCH = 16;

  const lightIcons = {
    on:
      '<svg viewBox="0 0 48 48" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round">' +
      '<path d="M24 4v7"/><path d="M18 22a6 6 0 1 1 12 0c0 4-3 5-3 8h-6c0-3-3-4-3-8Z"/>' +
      '<path d="M21 36h6M22 40h4"/><path d="M8 20h5M35 20h5M11 8l4 4M37 8l-4 4"/></svg>',
    off: SYMBOLS.eye.svg,
    pause:
      '<svg viewBox="0 0 48 48" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round">' +
      '<path d="M6 24c6-8 12-12 18-12s12 4 18 12c-6 8-12 12-18 12S12 32 6 24Z"/>' +
      '<circle cx="24" cy="24" r="5"/><path d="M10 8l28 32"/></svg>',
  };

  const markSvg =
    '<svg viewBox="0 0 48 48" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round">' +
    '<path d="M13 8l22 32M35 8L13 40M9 24h30"/></svg>';

  const childSvg =
    '<svg viewBox="0 0 48 58" aria-hidden="true" focusable="false" fill="none" stroke-linecap="round" stroke-linejoin="round">' +
    '<ellipse cx="24" cy="53" rx="13" ry="3" fill="#000" opacity=".55" stroke="none"/>' +
    '<path d="M18 49l3-13M30 49l-3-13" stroke="#c2b3a2" stroke-width="3"/>' +
    '<path d="M15 35c0-9 4-14 9-14s9 5 9 14l-2 11H17Z" fill="#201820" stroke="#5b3b3c" stroke-width="2"/>' +
    '<path d="M16 31c5-3 11-3 16 0" stroke="#a92125" stroke-width="4"/>' +
    '<circle cx="24" cy="15" r="9" fill="#cdbba8" stroke="#3b2a2a" stroke-width="2"/>' +
    '<path d="M15 14c0-7 4-11 9-11s9 4 9 11" fill="#151014" stroke="none"/>' +
    '<circle cx="21" cy="15" r="1.3" fill="#1a1012" stroke="none"/>' +
    '<circle cx="27" cy="15" r="1.3" fill="#1a1012" stroke="none"/>' +
    '<path d="M20 35l-4 8M28 35l4 8" stroke="#201820" stroke-width="3"/></svg>';

  const resultIcons = {
    success:
      '<svg viewBox="0 0 64 64" width="56" height="56" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '<path d="M24 56V24c0-8 5-14 12-14"/><path d="M14 56h38"/><path d="M38 56V42H24v14"/>' +
      '<circle cx="43" cy="35" r="1.8" fill="currentColor" stroke="none"/>' +
      '<path d="M12 26l6 3M10 36l7 1M54 18l-6 4"/></svg>',
    fail:
      '<svg viewBox="0 0 64 64" width="56" height="56" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '<path d="M32 55S9 42 9 26a13 13 0 0 1 23-8 13 13 0 0 1 23 8c0 16-23 29-23 29Z"/>' +
      '<path d="M32 18l-6 11 10 5-7 13"/></svg>',
  };

  const ui = {
    app: document.getElementById("app"),
    screens: {
      start: document.getElementById("screen-start"),
      play: document.getElementById("screen-play"),
      result: document.getElementById("screen-result"),
    },
    startBtn: document.getElementById("btnStart"),
    introAgainBtn: document.getElementById("btnIntroAgain"),
    quitBtn: document.getElementById("btnQuit"),
    soundBtn: document.getElementById("btnSound"),
    helpBtn: document.getElementById("btnHelp"),
    helpOverlay: document.getElementById("helpOverlay"),
    helpCloseBtn: document.getElementById("btnHelpClose"),
    helpCloseBtn2: document.getElementById("btnHelpClose2"),
    helpSoundBtn: document.getElementById("btnHelpSound"),
    introOverlay: document.getElementById("introOverlay"),
    introRoleStep: document.getElementById("introRoleStep"),
    introTurnStep: document.getElementById("introTurnStep"),
    introPhotoStep: document.getElementById("introPhotoStep"),
    introStepLabel: document.getElementById("introStepLabel"),
    roleCountdown: document.getElementById("roleCountdown"),
    turnCountdown: document.getElementById("turnCountdown"),
    roleDoneBtn: document.getElementById("btnRoleDone"),
    photoCountdown: document.getElementById("photoCountdown"),
    photoPageLabel: document.getElementById("photoPageLabel"),
    photoSheet: document.getElementById("photoSheet"),
    photoDots: document.getElementById("photoDots"),
    photoDoneBtn: document.getElementById("btnPhotoDone"),
    photoPauseBtn: document.getElementById("btnPhotoPause"),
    hearts: document.getElementById("hearts"),
    timer: document.getElementById("timer"),
    progressLabel: document.getElementById("progressLabel"),
    lightBanner: document.getElementById("lightBanner"),
    lightIcon: document.getElementById("lightIcon"),
    lightTitle: document.getElementById("lightTitle"),
    lightSub: document.getElementById("lightSub"),
    lightWarn: document.getElementById("lightWarn"),
    chaser: document.getElementById("chaser"),
    chaserCaption: document.getElementById("chaserCaption"),
    scene: document.getElementById("scene"),
    trackInner: document.getElementById("trackInner"),
    feedback: document.getElementById("feedback"),
    checkpointPanel: document.getElementById("checkpointPanel"),
    cpKicker: document.getElementById("cpKicker"),
    clueRow: document.getElementById("clueRow"),
    laneRow: document.getElementById("laneRow"),
    hazardPanel: document.getElementById("hazardPanel"),
    hzKicker: document.getElementById("hzKicker"),
    hzTitle: document.getElementById("hzTitle"),
    hzSub: document.getElementById("hzSub"),
    hazardObject: document.getElementById("hazardObject"),
    hzClueIcon: document.getElementById("hzClueIcon"),
    hzClueName: document.getElementById("hzClueName"),
    toolRow: document.getElementById("toolRow"),
    scareOverlay: document.getElementById("scareOverlay"),
    scareText: document.getElementById("scareText"),
    btnLeft: document.getElementById("btnLeft"),
    btnForward: document.getElementById("btnForward"),
    btnRight: document.getElementById("btnRight"),
    controls: document.querySelector(".controls"),
    controlHint: document.getElementById("controlHint"),
    btnConfirmLane: document.getElementById("btnConfirmLane"),
    resultCard: document.getElementById("resultCard"),
    resultEmblem: document.getElementById("resultEmblem"),
    resultKicker: document.getElementById("resultKicker"),
    resultTitle: document.getElementById("resultTitle"),
    resultMessage: document.getElementById("resultMessage"),
    resultTime: document.getElementById("resultTime"),
    resultHearts: document.getElementById("resultHearts"),
    resultGates: document.getElementById("resultGates"),
    retryBtn: document.getElementById("btnRetry"),
    homeBtn: document.getElementById("btnHome"),
  };

  ui.laneButtons = Array.prototype.slice.call(ui.laneRow.querySelectorAll(".lane"));

  const state = {
    screen: "start",
    phase: "idle", // idle | moving | checkpoint | hazard | result
    light: "green",
    warn: null, // null | toRed | toGreen
    progress: 0,
    checkpointIndex: 0,
    hazardIndex: 0,
    hazards: [],
    hearts: MAX_HEARTS,
    puzzles: [],
    selectedLane: 1,
    selectedTool: null,
    answerLocked: false,
    redPenaltyGiven: false,
    startedAt: 0,
    elapsed: 0,
    cycleToken: 0,
    phaseTimers: new Set(),
    clockTimer: null,
    feedbackTimer: null,
    scareTimer: null,
    scareActive: false,
    soundOn: true,
    audioCtx: null,
    introOpen: true,
    introInterval: null,
    introPage: 1,
    introPaused: false,
    helpOpen: false,
    helpStart: 0,
    helpPausedMoving: false,
    runner: null,
  };

  /* ───────── 타이머 ───────── */

  function clearPhaseTimers() {
    state.phaseTimers.forEach(function (id) {
      window.clearTimeout(id);
    });
    state.phaseTimers.clear();
    state.cycleToken += 1;
  }

  function later(fn, ms) {
    const token = state.cycleToken;
    const id = window.setTimeout(function () {
      state.phaseTimers.delete(id);
      if (token !== state.cycleToken) return;
      fn();
    }, ms);
    state.phaseTimers.add(id);
    return id;
  }

  function stopClock() {
    if (state.clockTimer !== null) {
      window.clearInterval(state.clockTimer);
      state.clockTimer = null;
    }
  }

  function clearAllTimers() {
    clearPhaseTimers();
    stopClock();
    if (state.feedbackTimer !== null) {
      window.clearTimeout(state.feedbackTimer);
      state.feedbackTimer = null;
    }
    if (state.scareTimer !== null) {
      window.clearTimeout(state.scareTimer);
      state.scareTimer = null;
    }
    state.scareActive = false;
    ui.scareOverlay.hidden = true;
    ui.scareOverlay.classList.remove("is-visible");
    ui.screens.play.inert = false;
  }

  /* ───────── 화면 전환 ───────── */

  function showScreen(name) {
    state.screen = name;
    Object.keys(ui.screens).forEach(function (key) {
      ui.screens[key].hidden = key !== name;
    });
    window.scrollTo(0, 0);
    ui.screens[name].focus({ preventScroll: true });
  }

  /* ───────── 발표용 인트로 ───────── */

  function clearIntroTimer() {
    if (state.introInterval !== null) {
      window.clearInterval(state.introInterval);
      state.introInterval = null;
    }
  }

  function photoSymbolMarkup(key) {
    const symbol = SYMBOLS[key];
    return (
      '<span class="photo-symbol"><span class="photo-symbol-icon" aria-hidden="true">' +
      symbol.svg +
      "</span><b>" +
      symbol.name +
      "</b></span>"
    );
  }

  function renderPhotoPage(page) {
    state.introPage = page;
    if (page === 1) {
      const items = Object.keys(SYMBOLS)
        .map(function (key) {
          const tool = TOOLS[TOOL_BY_SYMBOL[key]];
          return (
            "<li>" +
            photoSymbolMarkup(key) +
            '<span class="photo-tool">→ ' +
            (tool ? tool.name : "?") +
            "</span></li>"
          );
        })
        .join("");
      ui.photoSheet.innerHTML =
        '<header class="photo-sheet-head">' +
        '<p class="photo-kicker">길잡이 쪽지 · 촬영용 · 1 / 2</p>' +
        "<h2>표식 → 도구</h2>" +
        "<p>방해물에는 표식 옆의 도구를 쓰세요. 표식 이름을 듣고 찾으면 됩니다.</p>" +
        "</header>" +
        '<ul class="photo-tool-grid">' +
        items +
        "</ul>";
    } else {
      const rows = PUZZLES.map(function (puzzle, index) {
        const sequence = puzzle.symbols
          .map(function (key) {
            return photoSymbolMarkup(key);
          })
          .join('<span class="photo-arrow" aria-hidden="true">→</span>');
        return (
          "<tr><td>" +
          String(index + 1).padStart(2, "0") +
          '</td><td class="photo-seq">' +
          sequence +
          '</td><td class="photo-lane">' +
          LANES[puzzle.answer] +
          "</td></tr>"
        );
      }).join("");
      ui.photoSheet.innerHTML =
        '<header class="photo-sheet-head">' +
        '<p class="photo-kicker">길잡이 쪽지 · 촬영용 · 2 / 2</p>' +
        "<h2>표식 세 개 → 안전한 골목</h2>" +
        "<p>표식은 왼쪽부터 순서대로 찾으세요. 맞는 골목은 하나뿐입니다.</p>" +
        "</header>" +
        '<table class="photo-table"><thead><tr><th>번호</th><th>표식 순서</th><th>안전한 골목</th></tr></thead><tbody>' +
        rows +
        "</tbody></table>";
    }

    ui.photoPageLabel.textContent = page + " / 2";
    const dots = ui.photoDots.querySelectorAll("i");
    Array.prototype.forEach.call(dots, function (dot, index) {
      dot.classList.toggle("is-on", index === page - 1);
    });
  }

  function showIntro() {
    clearIntroTimer();
    state.introOpen = true;
    state.introPage = 1;
    state.introInterval = null;
    state.introPaused = false;
    ui.app.inert = true;
    ui.introOverlay.hidden = false;
    ui.introOverlay.setAttribute("aria-labelledby", "introTitle");
    ui.introRoleStep.hidden = false;
    ui.introTurnStep.hidden = true;
    ui.introPhotoStep.hidden = true;
    ui.introStepLabel.textContent = "안내 1 / 3";

    let remaining = INTRO_ROLE_SECONDS;
    ui.roleCountdown.textContent = String(remaining);
    ui.roleDoneBtn.focus({ preventScroll: true });

    state.introInterval = window.setInterval(function () {
      remaining -= 1;
      if (remaining <= 0) {
        gotoIntroTurn();
        return;
      }
      ui.roleCountdown.textContent = String(remaining);
    }, 1000);
  }

  function gotoIntroTurn() {
    clearIntroTimer();
    if (!state.introOpen || !ui.introTurnStep.hidden) return;

    ui.introRoleStep.hidden = true;
    ui.introTurnStep.hidden = false;
    ui.introPhotoStep.hidden = true;
    ui.introOverlay.setAttribute("aria-labelledby", "turnTitle");
    ui.introStepLabel.textContent = "안내 2 / 3";

    let remaining = INTRO_TURN_SECONDS;
    ui.turnCountdown.textContent = String(remaining);
    ui.introTurnStep.focus({ preventScroll: true });

    state.introInterval = window.setInterval(function () {
      remaining -= 1;
      if (remaining <= 0) {
        gotoIntroPhoto();
        return;
      }
      ui.turnCountdown.textContent = String(remaining);
    }, 1000);
  }

  function gotoIntroPhoto() {
    clearIntroTimer();
    if (!state.introOpen || !ui.introPhotoStep.hidden) return;

    ui.introRoleStep.hidden = true;
    ui.introTurnStep.hidden = true;
    ui.introPhotoStep.hidden = false;
    ui.introOverlay.setAttribute("aria-labelledby", "photoTitle");
    ui.introStepLabel.textContent = "안내 3 / 3";
    renderPhotoPage(1);

    let remaining = INTRO_PHOTO_SECONDS;
    state.introPaused = false;
    ui.photoPauseBtn.textContent = "잠시 멈춤";
    ui.photoPauseBtn.setAttribute("aria-pressed", "false");
    ui.photoCountdown.textContent = String(remaining);
    ui.photoDoneBtn.focus({ preventScroll: true });

    state.introInterval = window.setInterval(function () {
      if (state.introPaused) return;
      remaining -= 1;
      if (state.introPage === 1 && remaining <= INTRO_PAGE_SWITCH) {
        renderPhotoPage(2);
      }
      if (remaining <= 0) {
        finishIntro(true);
        return;
      }
      ui.photoCountdown.textContent = String(remaining);
    }, 1000);
  }

  function toggleIntroPause() {
    if (!state.introOpen || ui.introPhotoStep.hidden) return;
    state.introPaused = !state.introPaused;
    ui.photoPauseBtn.textContent = state.introPaused ? "계속하기" : "잠시 멈춤";
    ui.photoPauseBtn.setAttribute("aria-pressed", state.introPaused ? "true" : "false");
  }

  function finishIntro(shouldStart) {
    if (!state.introOpen) return;
    state.introOpen = false;
    clearIntroTimer();
    ui.introOverlay.hidden = true;
    ui.app.inert = false;
    if (shouldStart) {
      startGame();
    } else {
      showScreen("start");
    }
  }

  /* ───────── STOP 설명서 ───────── */

  function openHelp() {
    if (state.screen !== "play" || state.helpOpen || state.scareActive) return;
    state.helpOpen = true;
    state.helpStart = performance.now();
    state.helpPausedMoving = state.phase === "moving";
    stopClock();
    if (state.phase === "moving") clearPhaseTimers();
    ui.helpOverlay.hidden = false;
    ui.app.inert = true;
    renderSoundButton();
    ui.helpCloseBtn.focus({ preventScroll: true });
  }

  function closeHelp() {
    if (!state.helpOpen) return;
    const pausedMs = performance.now() - state.helpStart;
    state.startedAt += pausedMs;
    state.helpStart = 0;
    state.helpOpen = false;
    ui.helpOverlay.hidden = true;
    ui.app.inert = false;
    if (state.screen === "play" && !state.scareActive) {
      if (state.phase === "moving") beginGreen();
      startClock();
      ui.helpBtn.focus({ preventScroll: true });
    }
  }

  function startGame() {
    clearAllTimers();
    if (state.helpOpen) {
      state.helpOpen = false;
      ui.helpOverlay.hidden = true;
    }
    ui.app.inert = false;

    state.phase = "moving";
    state.light = "green";
    state.warn = null;
    state.progress = 0;
    state.checkpointIndex = 0;
    state.hazardIndex = 0;
    state.hazards = pickHazardSymbols();
    state.hearts = MAX_HEARTS;
    state.puzzles = pickPuzzles();
    state.selectedLane = 1;
    state.selectedTool = null;
    state.answerLocked = false;
    state.redPenaltyGiven = false;
    state.elapsed = 0;
    state.startedAt = performance.now();

    ui.checkpointPanel.hidden = true;
    ui.checkpointPanel.classList.remove("is-correct");
    ui.hazardPanel.hidden = true;
    ui.hazardPanel.classList.remove("is-correct", "is-bad");
    ui.resultCard.className = "result-card success";
    ui.scene.classList.remove("is-bad");
    ui.timer.textContent = "00:00";

    ensureAudio();
    renderSoundButton();
    buildTrack();
    renderHearts();
    renderTrack();
    renderLanes();
    renderToolSelection();
    renderControls();
    renderLight();
    setFeedback("가로등이 켜진 동안만 움직여. 불이 꺼지면 숨을 멈춰.");

    showScreen("play");
    startClock();
    beginGreen();
  }

  function resetToStart() {
    clearAllTimers();
    if (state.helpOpen) {
      state.helpOpen = false;
      ui.helpOverlay.hidden = true;
    }
    ui.app.inert = false;
    state.phase = "idle";
    state.warn = null;
    state.answerLocked = true;
    ui.checkpointPanel.hidden = true;
    ui.checkpointPanel.classList.remove("is-correct");
    ui.hazardPanel.hidden = true;
    ui.hazardPanel.classList.remove("is-correct", "is-bad");
    ui.scene.classList.remove("is-bad");
    ui.feedback.className = "feedback";
    ui.feedback.textContent = "";
    showScreen("start");
  }

  /* ───────── 퍼즐 선택 ───────── */

  function pickPuzzles() {
    const pool = PUZZLES.slice();
    for (let i = pool.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = pool[i];
      pool[i] = pool[j];
      pool[j] = tmp;
    }
    return pool.slice(0, 3);
  }

  function pickHazardSymbols() {
    const pool = Object.keys(SYMBOLS);
    for (let i = pool.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = pool[i];
      pool[i] = pool[j];
      pool[j] = tmp;
    }
    return pool.slice(0, 3);
  }

  function validatePuzzleData() {
    const seen = new Set();
    PUZZLES.forEach(function (p) {
      const signature = p.symbols.join(">");
      if (
        !Array.isArray(p.symbols) ||
        p.symbols.length !== 3 ||
        seen.has(signature) ||
        p.symbols.some(function (key) {
          return !SYMBOLS[key];
        }) ||
        p.answer < 0 ||
        p.answer > 2
      ) {
        console.error("퍼즐 데이터가 올바르지 않아요:", p);
      }
      seen.add(signature);
    });

    Object.keys(SYMBOLS).forEach(function (key) {
      if (!TOOLS[TOOL_BY_SYMBOL[key]]) {
        console.error("표식에 연결된 도구가 없어요:", key);
      }
    });
    if (HAZARDS.length < 3) {
      console.error("방해물 데이터가 3개보다 적어요.");
    }
  }

  /* ───────── 그리기 ───────── */

  function renderHearts() {
    let html = "";
    for (let i = 0; i < MAX_HEARTS; i += 1) {
      const full = i < state.hearts;
      html +=
        '<span class="heart ' +
        (full ? "is-full" : "is-empty") +
        '" aria-hidden="true">' +
        (full ? "♥" : "♡") +
        "</span>";
    }
    html += '<span class="heart-count">' + state.hearts + " / " + MAX_HEARTS + "</span>";
    ui.hearts.innerHTML = html;
    ui.hearts.setAttribute("aria-label", "남은 심장 " + state.hearts + "개");
  }

  function buildTrack() {
    const flags = CHECKPOINTS.map(function (pos, i) {
      return (
        '<div class="track-flag" data-cp="' +
        i +
        '" style="left:' +
        pos +
        '%" aria-hidden="true">' +
        '<span class="flag-pin">' +
        markSvg +
        "</span>" +
        '<span class="flag-text">갈림길 ' +
        (i + 1) +
        "</span></div>"
      );
    }).join("");

    ui.trackInner.innerHTML =
      '<div class="rail" aria-hidden="true"></div>' +
      flags +
      '<div class="finish" style="left:100%" aria-hidden="true">' +
      '<span class="finish-pin">' +
      SYMBOLS.door.svg +
      '</span><span class="flag-text">집</span></div>' +
      '<div class="runner" id="runner" role="img" aria-label="골목을 지나는 아이의 현재 위치">' +
      childSvg +
      "</div>";

    state.runner = document.getElementById("runner");
  }

  function progressText() {
    if (state.phase === "hazard") return "방해 " + (state.hazardIndex + 1) + " / 3";
    if (state.phase === "checkpoint") return "갈림길 " + (state.checkpointIndex + 1) + " 도착";
    if (state.checkpointIndex >= 3) return "집이 보인다";
    if (state.checkpointIndex <= 0) {
      return state.progress <= 0 ? "골목 입구" : "갈림길 1 앞";
    }
    return "갈림길 " + state.checkpointIndex + " 통과";
  }

  function renderTrack() {
    if (!state.runner) return;
    state.runner.style.left = state.progress + "%";
    ui.progressLabel.textContent = progressText();
    ui.trackInner.setAttribute("aria-valuenow", String(state.progress));
    ui.trackInner.setAttribute("aria-valuetext", progressText());

    const flags = ui.trackInner.querySelectorAll(".track-flag");
    Array.prototype.forEach.call(flags, function (flag, i) {
      const passed = i < state.checkpointIndex;
      flag.classList.toggle("is-passed", passed);
      flag.classList.toggle("is-next", i === state.checkpointIndex && state.phase !== "result");
      flag.querySelector(".flag-text").textContent = passed
        ? "갈림길 " + (i + 1) + " ✓"
        : "갈림길 " + (i + 1);
    });
    const finish = ui.trackInner.querySelector(".finish");
    if (finish) finish.classList.toggle("is-active", state.checkpointIndex >= 3);
  }

  function setFeedback(text, tone) {
    if (state.feedbackTimer !== null) {
      window.clearTimeout(state.feedbackTimer);
      state.feedbackTimer = null;
    }
    ui.feedback.className = "feedback" + (tone ? " " + tone : "");
    ui.feedback.textContent = text;

    if (tone === "good" || tone === "bad") {
      state.feedbackTimer = window.setTimeout(function () {
        state.feedbackTimer = null;
        if (state.phase !== "moving") return;
        ui.feedback.className = "feedback";
        ui.feedback.textContent =
          state.light === "green"
            ? "가로등이 켜져 있어. 한 걸음씩, 조용히."
            : "가로등이 꺼졌어. 숨을 멈춰.";
      }, 2400);
    }
  }

  function renderLight() {
    const banner = ui.lightBanner;
    let icon = lightIcons.on;
    let title = "가로등이 켜졌다";
    let sub = "지금이야. 발소리를 죽이고 앞으로.";
    let warnText = "";
    let chaserLooking = false;
    let chaserCaption = "등을 돌린다";

    if (state.phase === "hazard") {
      banner.className = "light-banner is-paused";
      icon = lightIcons.pause;
      title = "골목이 멈췄다";
      sub = "표식을 말해. 맞는 도구를 찾을 때까지 숨을 죽여.";
      chaserCaption = "멈춰 있다";
    } else if (state.phase === "checkpoint") {
      banner.className = "light-banner is-paused";
      icon = lightIcons.pause;
      title = "숨을 죽여라";
      sub = "골목을 고르는 동안 가로등이 멈춰 있다.";
      chaserCaption = "멈춰 있다";
    } else if (state.light === "green") {
      banner.className = "light-banner is-green";
      icon = lightIcons.on;
      if (state.warn === "toRed") {
        banner.classList.add("is-warn");
        sub = "지금은 움직여도 되지만, 곧 불이 꺼져!";
        warnText = "곧 불이 꺼져! 숨을 멈춰!";
        chaserCaption = "곧 돌아본다";
      }
    } else {
      banner.className = "light-banner is-red";
      icon = lightIcons.off;
      title = "불이 꺼졌다";
      sub = "숨을 멈춰. 움직이면 그것이 본다.";
      chaserLooking = true;
      chaserCaption = "돌아봤다!";
      if (state.warn === "toGreen") {
        banner.classList.add("is-warn");
        sub = "아직 어두워. 곧 불이 켜져.";
        warnText = "아직 어두워... 곧 불이 켜져.";
        chaserCaption = "곧 불이 켜져";
      }
    }

    if (state.phase === "result") {
      banner.className = "light-banner is-paused";
      icon = lightIcons.pause;
      title = "골목이 잠잠해졌다";
      sub = "숨소리만 남았다.";
      chaserCaption = "사라졌다";
    }

    ui.lightIcon.innerHTML = icon;
    ui.lightTitle.textContent = title;
    ui.lightSub.textContent = sub;
    ui.lightWarn.textContent = warnText;
    ui.lightWarn.hidden = !warnText;
    ui.chaser.classList.toggle("is-looking", chaserLooking);
    ui.chaserCaption.textContent = chaserCaption;
    ui.scene.classList.toggle("is-lit", state.phase === "moving" && state.light === "green");
    ui.scene.classList.toggle("is-unlit", state.phase === "moving" && state.light === "red");
  }

  function renderLaneSelection() {
    ui.laneButtons.forEach(function (button, i) {
      const selected = i === state.selectedLane;
      button.classList.toggle("is-selected", selected);
      button.setAttribute("aria-pressed", selected ? "true" : "false");
      button.disabled = state.answerLocked || state.phase !== "checkpoint";
    });
  }

  function renderLanes() {
    renderLaneSelection();
    ui.btnLeft.disabled = true;
    ui.btnRight.disabled = true;
  }

  function renderControls() {
    const atCheckpoint = state.phase === "checkpoint";
    const paused = atCheckpoint || state.phase === "hazard";
    ui.btnLeft.disabled = !atCheckpoint || state.answerLocked;
    ui.btnRight.disabled = !atCheckpoint || state.answerLocked;
    ui.btnForward.disabled = atCheckpoint && state.answerLocked;
    ui.btnForward.innerHTML = atCheckpoint
      ? '이 골목으로 간다 <kbd>Space</kbd>'
      : '앞으로 <kbd>Space</kbd>';
    ui.controls.hidden = paused;
    ui.controlHint.hidden = paused;
    ui.btnConfirmLane.disabled = state.answerLocked;
    ui.controlHint.textContent = "Space나 ↑를 한 번씩 눌러 한 걸음씩 움직여요.";
    renderLaneSelection();
  }

  function renderClue() {
    const puzzle = state.puzzles[state.checkpointIndex];
    if (!puzzle) return;
    ui.cpKicker.textContent = "갈림길 " + (state.checkpointIndex + 1) + " / 3 · 세 갈래 골목";
    ui.clueRow.innerHTML = puzzle.symbols
      .map(function (key, i) {
        const symbol = SYMBOLS[key];
        return (
          '<div class="clue" data-symbol="' +
          key +
          '">' +
          '<span class="clue-order" aria-hidden="true">' +
          (i + 1) +
          "</span>" +
          '<span class="clue-icon" aria-hidden="true">' +
          symbol.svg +
          "</span>" +
          '<span class="clue-name">' +
          symbol.name +
          "</span></div>"
        );
      })
      .join("");
  }

  /* ───────── 골목의 방해물 ───────── */

  function buildToolButtons() {
    ui.toolButtons = [];
    TOOL_KEYS.forEach(function (key, index) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "tool";
      button.dataset.tool = key;
      button.setAttribute("aria-pressed", "false");
      button.innerHTML =
        '<span class="tool-icon" aria-hidden="true">' +
        TOOLS[key].svg +
        "</span>" +
        '<span class="tool-name">' +
        TOOLS[key].name +
        "</span>" +
        '<kbd aria-hidden="true">' +
        (index + 1) +
        "</kbd>";
      button.addEventListener("click", function () {
        selectTool(key);
      });
      ui.toolRow.appendChild(button);
      ui.toolButtons.push(button);
    });
  }

  function renderToolSelection() {
    if (!ui.toolButtons) return;
    const active = state.phase === "hazard" && !state.answerLocked && !state.scareActive;
    ui.toolButtons.forEach(function (button) {
      const selected = button.dataset.tool === state.selectedTool;
      button.classList.toggle("is-selected", selected);
      button.setAttribute("aria-pressed", selected ? "true" : "false");
      button.disabled = !active;
    });
    ui.hazardObject.disabled = !active;
  }

  function selectTool(key) {
    if (state.phase !== "hazard" || state.answerLocked || state.scareActive) return;
    state.selectedTool = key;
    renderToolSelection();
    setFeedback(TOOLS[key].name + "을(를) 골랐다. 이제 표식이 새겨진 곳을 클릭해.");
  }

  function enterHazard() {
    state.phase = "hazard";
    state.answerLocked = false;
    state.selectedTool = null;
    clearPhaseTimers();
    state.warn = null;

    const hazard = HAZARDS[state.hazardIndex];
    const symbolKey = state.hazards[state.hazardIndex];
    const symbol = SYMBOLS[symbolKey];

    if (!hazard || !symbol) {
      // 안전장치: 데이터가 없으면 그냥 통과시킨다.
      state.hazardIndex += 1;
      state.phase = "moving";
      beginGreen();
      return;
    }

    ui.hzKicker.textContent = "골목의 방해 " + (state.hazardIndex + 1) + " / 3";
    ui.hzTitle.textContent = hazard.title;
    ui.hzSub.textContent = hazard.sub;
    ui.hzClueIcon.innerHTML = symbol.svg;
    ui.hzClueName.textContent = symbol.name;
    ui.hazardObject.setAttribute(
      "aria-label",
      symbol.name + " 표식이 새겨진 문. 고른 도구를 사용합니다."
    );
    ui.hazardPanel.hidden = false;
    ui.hazardPanel.classList.remove("is-correct", "is-bad");
    ui.checkpointPanel.hidden = true;

    renderToolSelection();
    renderControls();
    renderLight();
    renderTrack();
    setFeedback("골목이 멈췄다. 벽의 표식을 길잡이에게 말해.");
    ui.hazardPanel.scrollIntoView({ block: "nearest" });
  }

  function useHazardTool() {
    if (state.phase !== "hazard" || state.answerLocked || state.scareActive) return;
    if (!state.selectedTool) {
      setFeedback("먼저 도구를 골라. 쪽지에서 맞는 도구를 찾아.");
      return;
    }

    const symbolKey = state.hazards[state.hazardIndex];
    const correct = TOOL_BY_SYMBOL[symbolKey] === state.selectedTool;
    state.answerLocked = true;
    renderToolSelection();

    if (correct) {
      ui.hazardPanel.classList.add("is-correct");
      setFeedback(TOOLS[state.selectedTool].name + "이 맞았다. 골목이 조용해진다.", "good");
      const solvedIndex = state.hazardIndex;

      later(function () {
        if (state.phase !== "hazard") return;
        ui.hazardPanel.hidden = true;
        ui.hazardPanel.classList.remove("is-correct", "is-bad");
        state.hazardIndex += 1;
        state.phase = "moving";
        state.answerLocked = false;
        state.selectedTool = null;
        renderToolSelection();
        renderControls();
        renderTrack();
        renderLight();
        setFeedback("방해 " + (solvedIndex + 1) + "을 지나쳤다. 아직 뒤가 조용하지 않다.", "good");
        ui.lightBanner.scrollIntoView({ block: "nearest" });
        beginGreen();
      }, 900);
      return;
    }

    const survived = loseHeart("도구가 맞지 않았다. 문이 열렸다.", "문이 열렸다.");
    if (!survived) return;
    ui.hazardPanel.classList.add("is-bad");
    setFeedback("도구가 맞지 않았다. 심장 하나가 멎었다. 같은 방해물이다.", "bad");
    later(function () {
      if (state.phase !== "hazard") return;
      ui.hazardPanel.classList.remove("is-bad");
      state.answerLocked = false;
      state.selectedTool = null;
      renderToolSelection();
      renderControls();
      setFeedback("표식을 다시 확인해. 맞는 도구를 찾아.");
    }, 1250);
  }

  /* ───────── 빛 신호 ───────── */

  function beginGreen() {
    if (state.phase !== "moving") return;
    clearPhaseTimers();
    state.light = "green";
    state.warn = null;
    state.redPenaltyGiven = false;
    renderLight();

    const total = 3200 + Math.random() * 1200;
    later(function () {
      if (state.phase !== "moving") return;
      state.warn = "toRed";
      renderLight();
    }, total - WARN_LEAD);
    later(function () {
      if (state.phase !== "moving") return;
      beginRed();
    }, total);
  }

  function beginRed() {
    if (state.phase !== "moving") return;
    clearPhaseTimers();
    state.light = "red";
    state.warn = null;
    state.redPenaltyGiven = false;
    renderLight();

    const total = 1900 + Math.random() * 900;
    later(function () {
      if (state.phase !== "moving") return;
      state.warn = "toGreen";
      renderLight();
    }, total - WARN_LEAD);
    later(function () {
      if (state.phase !== "moving") return;
      beginGreen();
    }, total);
  }

  /* ───────── 이동과 체크포인트 ───────── */

  function handleForward() {
    if (state.scareActive) return;
    if (state.phase === "checkpoint") {
      confirmLane();
      return;
    }
    if (state.phase !== "moving" || state.answerLocked) return;
    if (state.light === "red") {
      redPenalty();
      return;
    }
    stepForward();
  }

  function stepForward() {
    const next = Math.min(100, state.progress + STEP);
    const hazardPoint = HAZARD_POINTS[state.hazardIndex];
    const checkpoint = CHECKPOINTS[state.checkpointIndex];

    if (hazardPoint !== undefined && state.progress < hazardPoint && next >= hazardPoint) {
      state.progress = hazardPoint;
      renderTrack();
      enterHazard();
      return;
    }

    if (checkpoint !== undefined && state.progress < checkpoint && next >= checkpoint) {
      state.progress = checkpoint;
      renderTrack();
      enterCheckpoint();
      return;
    }

    state.progress = next;
    renderTrack();
    hopRunner();

    if (next >= 100) {
      endGame(true);
    }
  }

  function hopRunner() {
    if (!state.runner) return;
    state.runner.classList.remove("hop");
    void state.runner.offsetWidth;
    state.runner.classList.add("hop");
  }

  function enterCheckpoint() {
    state.phase = "checkpoint";
    state.answerLocked = false;
    state.selectedLane = 1;
    clearPhaseTimers();
    state.warn = null;

    renderClue();
    ui.checkpointPanel.hidden = false;
    ui.checkpointPanel.classList.remove("is-correct");
    ui.hazardPanel.hidden = true;
    renderLanes();
    renderControls();
    renderLight();
    renderTrack();
    setFeedback("갈림길이다. 벽의 표식 세 개를 길잡이에게 말해.");
    ui.checkpointPanel.scrollIntoView({ block: "nearest" });
  }

  function selectLane(index) {
    if (state.phase !== "checkpoint" || state.answerLocked || state.scareActive) return;
    state.selectedLane = index;
    renderLaneSelection();
    setFeedback(LANE_SHORT[index] + " 골목을 골랐어요. 맞는지 길잡이에게 확인하고 Space로 확정해.");
  }

  function confirmLane() {
    if (state.phase !== "checkpoint" || state.answerLocked || state.scareActive) return;
    const puzzle = state.puzzles[state.checkpointIndex];
    if (!puzzle) return;

    state.answerLocked = true;
    renderLaneSelection();
    renderControls();

    if (state.selectedLane === puzzle.answer) {
      setFeedback("표식이 맞았다. 안전한 골목이 열린다.", "good");
      ui.checkpointPanel.classList.add("is-correct");
      const solvedIndex = state.checkpointIndex;

      later(function () {
        if (state.phase !== "checkpoint") return;
        ui.checkpointPanel.hidden = true;
        ui.checkpointPanel.classList.remove("is-correct");
        state.checkpointIndex += 1;
        state.phase = "moving";
        state.answerLocked = false;
        renderControls();
        renderTrack();
        renderLight();
        setFeedback("갈림길 " + (solvedIndex + 1) + " 통과. 뒤에서 발소리가 들린다.", "good");
        ui.lightBanner.scrollIntoView({ block: "nearest" });
        beginGreen();
      }, 850);
      return;
    }

    const survived = loseHeart("골목 끝에서 무언가 웃었다.", "이 골목은 아니었다.");
    if (!survived) return;
    setFeedback("틀린 골목이야. 심장 하나를 잃고 같은 자리로 돌아왔어.", "bad");
    later(function () {
      if (state.phase !== "checkpoint") return;
      state.answerLocked = false;
      renderLaneSelection();
      renderControls();
      setFeedback("표식을 다시 확인해. 서두르면 잡힌다.");
    }, 1100);
  }

  function redPenalty() {
    if (state.redPenaltyGiven || state.scareActive) return;
    state.redPenaltyGiven = true;
    const survived = loseHeart("불이 꺼진 사이 움직였다.", "숨을 들켰다.");
    if (!survived) return;
    setFeedback("불이 꺼졌는데 움직였어! 심장 하나가 멎었어. 다음 불빛을 기다려.", "bad");
  }

  function flashScene() {
    ui.scene.classList.remove("is-bad");
    void ui.scene.offsetWidth;
    ui.scene.classList.add("is-bad");
  }

  function loseHeart(reason, scareMessage) {
    state.hearts = Math.max(0, state.hearts - 1);
    renderHearts();
    const final = state.hearts <= 0;
    triggerJumpScare(
      final,
      scareMessage || "숨을 들켰다.",
      final
        ? function () {
            endGame(false, reason);
          }
        : null
    );
    return !final;
  }

  /* ───────── 점프 스케어 ───────── */

  function triggerJumpScare(final, message, onDone) {
    if (state.scareTimer !== null) {
      window.clearTimeout(state.scareTimer);
      state.scareTimer = null;
    }

    const wasMoving = state.phase === "moving";
    if (wasMoving) clearPhaseTimers();

    state.scareActive = true;
    ui.scareText.textContent = final ? "골목이 너를 삼켰다." : message;
    ui.scareOverlay.hidden = false;
    ui.scareOverlay.classList.remove("is-visible");
    void ui.scareOverlay.offsetWidth;
    ui.scareOverlay.classList.add("is-visible");
    ui.screens.play.inert = true;
    playScareSound(final);
    flashScene();

    const duration = final ? FINAL_SCARE_MS : SCARE_MS;
    state.scareTimer = window.setTimeout(function () {
      state.scareTimer = null;
      ui.scareOverlay.classList.remove("is-visible");
      ui.scareOverlay.hidden = true;
      ui.screens.play.inert = false;
      state.scareActive = false;
      if (onDone) {
        onDone();
        return;
      }
      if (wasMoving && state.phase === "moving") beginGreen();
      renderToolSelection();
    }, duration);
  }

  function ensureAudio() {
    if (!state.soundOn) return null;
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    if (!state.audioCtx) {
      try {
        state.audioCtx = new Ctx();
      } catch (error) {
        state.audioCtx = null;
      }
    }
    if (!state.audioCtx) return null;
    if (state.audioCtx.state === "suspended") {
      state.audioCtx.resume();
    }
    return state.audioCtx;
  }

  function playScareSound(final) {
    if (!state.soundOn) return;
    const ctx = ensureAudio();
    if (!ctx) return;

    const now = ctx.currentTime;
    const duration = final ? 1.05 : 0.62;

    const master = ctx.createGain();
    master.gain.setValueAtTime(0.32, now);
    master.connect(ctx.destination);

    const length = Math.floor(ctx.sampleRate * duration);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) {
      const t = i / length;
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, 1.4);
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    const noiseFilter = ctx.createBiquadFilter();
    noiseFilter.type = "bandpass";
    noiseFilter.Q.value = 1.2;
    noiseFilter.frequency.setValueAtTime(2100, now);
    noiseFilter.frequency.exponentialRampToValueAtTime(380, now + duration);
    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.0001, now);
    noiseGain.gain.exponentialRampToValueAtTime(final ? 0.7 : 0.48, now + 0.02);
    noiseGain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    noise.connect(noiseFilter).connect(noiseGain).connect(master);
    noise.start(now);
    noise.stop(now + duration);

    const shriek = ctx.createOscillator();
    shriek.type = "sawtooth";
    shriek.frequency.setValueAtTime(final ? 1500 : 1050, now);
    shriek.frequency.exponentialRampToValueAtTime(final ? 160 : 230, now + duration);
    const shriekGain = ctx.createGain();
    shriekGain.gain.setValueAtTime(0.0001, now);
    shriekGain.gain.exponentialRampToValueAtTime(final ? 0.18 : 0.1, now + 0.03);
    shriekGain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    shriek.connect(shriekGain).connect(master);
    shriek.start(now);
    shriek.stop(now + duration);
  }

  function renderSoundButton() {
    const label = state.soundOn ? "소리 끄기" : "소리 켜기";
    const ariaLabel = state.soundOn
      ? "효과음 켜짐. 누르면 소리를 끕니다."
      : "효과음 꺼짐. 누르면 소리를 켭니다.";
    [ui.soundBtn, ui.helpSoundBtn].forEach(function (button) {
      if (!button) return;
      button.textContent = label;
      button.setAttribute("aria-pressed", state.soundOn ? "true" : "false");
      button.setAttribute("aria-label", ariaLabel);
    });
  }

  function toggleSound() {
    state.soundOn = !state.soundOn;
    renderSoundButton();
    if (state.soundOn) ensureAudio();
  }

  /* ───────── 시간과 결과 ───────── */

  function startClock() {
    stopClock();
    updateTimer();
    state.clockTimer = window.setInterval(updateTimer, 200);
  }

  function updateTimer() {
    const seconds = Math.max(0, Math.floor((performance.now() - state.startedAt) / 1000));
    ui.timer.textContent = formatTime(seconds);
  }

  function formatTime(totalSeconds) {
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    return String(minutes).padStart(2, "0") + ":" + String(seconds).padStart(2, "0");
  }

  function endGame(success, reason) {
    if (state.phase === "result") return;
    const now = performance.now();
    state.elapsed = Math.max(0, Math.floor((now - state.startedAt) / 1000));
    state.phase = "result";
    clearAllTimers();
    renderTrack();
    showResult(success, reason);
    showScreen("result");
  }

  function showResult(success, reason) {
    const gates = success ? 3 : state.checkpointIndex;
    const seconds = state.elapsed;

    ui.resultCard.className = "result-card " + (success ? "success" : "fail");
    ui.resultEmblem.innerHTML = success ? resultIcons.success : resultIcons.fail;
    ui.resultKicker.textContent = success ? "문이 열렸다" : "심장이 멈췄다";
    ui.resultTitle.textContent = success
      ? "집에 도착했다"
      : "골목이 너를 삼켰다";
    ui.resultTime.textContent = formatTime(seconds);
    ui.resultHearts.textContent = state.hearts + " / " + MAX_HEARTS;
    ui.resultGates.textContent = gates + " / 3";

    if (success) {
      ui.resultMessage.textContent =
        state.hearts === MAX_HEARTS
          ? "한 번도 심장을 잃지 않았다. 벽의 표식과 두 사람의 목소리가 완벽한 길을 만들었다. 문 뒤에서 따뜻한 불빛이 쏟아진다."
          : "심장 " +
            state.hearts +
            "개만 남은 채 빛나는 문 앞에 섰다. 떨리는 목소리로 서로를 믿은 덕분이다. 골목이 비명을 삼킨다.";
    } else {
      ui.resultMessage.textContent =
        (reason || "심장이 멈췄다.") +
        " 차가운 벽만 남았다. 하지만 아직 끝은 아니다. 이번엔 다른 목소리로 다시 불러 봐.";
    }
  }

  /* ───────── 입력 ───────── */

  function onKeyDown(event) {
    if (state.screen !== "play") return;
    if (state.helpOpen) {
      if (event.key === "Escape") {
        event.preventDefault();
        closeHelp();
      }
      return;
    }
    if (event.defaultPrevented) return;
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (state.scareActive) return;

    const key = event.key;

    if (state.phase === "hazard") {
      if (key === "1" || key === "2" || key === "3") {
        event.preventDefault();
        if (event.repeat) return;
        selectTool(TOOL_KEYS[Number(key) - 1]);
        return;
      }
      if (key === "ArrowLeft" || key === "ArrowRight") {
        event.preventDefault();
        if (event.repeat) return;
        const current = TOOL_KEYS.indexOf(state.selectedTool);
        const delta = key === "ArrowLeft" ? -1 : 1;
        const next =
          current === -1
            ? delta > 0
              ? 0
              : TOOL_KEYS.length - 1
            : (current + delta + TOOL_KEYS.length) % TOOL_KEYS.length;
        selectTool(TOOL_KEYS[next]);
      }
      return;
    }

    const isForward = key === " " || key === "Spacebar" || key === "ArrowUp";

    if (isForward) {
      if (document.activeElement && (document.activeElement.tagName === "TEXTAREA" || document.activeElement.tagName === "INPUT")) {
        return;
      }
      event.preventDefault();
      if (event.repeat) return;
      handleForward();
      return;
    }

    if (key === "ArrowLeft" || key === "ArrowRight") {
      event.preventDefault();
      if (event.repeat) return;
      if (state.phase === "checkpoint" && !state.answerLocked) {
        const delta = key === "ArrowLeft" ? -1 : 1;
        selectLane(Math.max(0, Math.min(2, state.selectedLane + delta)));
      }
    }
  }

  function attachEvents() {
    ui.startBtn.addEventListener("click", startGame);
    ui.retryBtn.addEventListener("click", startGame);
    ui.homeBtn.addEventListener("click", resetToStart);
    ui.quitBtn.addEventListener("click", resetToStart);
    ui.introAgainBtn.addEventListener("click", showIntro);
    ui.soundBtn.addEventListener("click", toggleSound);
    ui.helpBtn.addEventListener("click", openHelp);
    ui.helpCloseBtn.addEventListener("click", closeHelp);
    ui.helpCloseBtn2.addEventListener("click", closeHelp);
    ui.helpSoundBtn.addEventListener("click", toggleSound);
    ui.roleDoneBtn.addEventListener("click", gotoIntroTurn);
    ui.photoPauseBtn.addEventListener("click", toggleIntroPause);
    ui.photoDoneBtn.addEventListener("click", function () {
      finishIntro(true);
    });
    ui.hazardObject.addEventListener("click", useHazardTool);
    window.addEventListener("pointerdown", function () {
      if (state.screen === "play") ensureAudio();
    });
    window.addEventListener("keydown", function () {
      if (state.screen === "play") ensureAudio();
    });

    ui.btnForward.addEventListener("click", handleForward);
    ui.btnConfirmLane.addEventListener("click", confirmLane);
    ui.btnLeft.addEventListener("click", function () {
      if (state.phase === "checkpoint" && !state.answerLocked) {
        selectLane(Math.max(0, state.selectedLane - 1));
      }
    });
    ui.btnRight.addEventListener("click", function () {
      if (state.phase === "checkpoint" && !state.answerLocked) {
        selectLane(Math.min(2, state.selectedLane + 1));
      }
    });

    ui.laneButtons.forEach(function (button, index) {
      button.addEventListener("click", function () {
        selectLane(index);
      });
      button.addEventListener("focus", function () {
        selectLane(index);
      });
    });

    window.addEventListener("keydown", onKeyDown);
  }

  validatePuzzleData();
  buildToolButtons();
  renderSoundButton();
  attachEvents();
  showIntro();
})();
