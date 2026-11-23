/**
 * hud.js
 * ------------------------------------------------------------
 * 캔버스 옆 "실시간 분석" 패널(HTML)을 갱신합니다.
 * p5 의 draw() 안에서 매 프레임 호출되므로,
 * 카드 DOM 을 미리 만들어 두고 값만 바꾸는 방식으로 처리합니다.
 */

const HUD = (() => {
  const els = {};
  const cards = [];
  let currentMode = "";

  const HAND_NAMES = {
    Left: "왼손",
    Right: "오른손",
  };

  /** 상태 배지: loading | live | error | idle */
  function setStatus(state, text) {
    if (!els.status) return;
    els.status.dataset.state = state;
    els.statusText.textContent = text;
  }

  /** HUD 초기화 (한 번만 호출) */
  function init(maxHands) {
    els.status = document.getElementById("status");
    els.statusText = document.getElementById("status-text");
    els.panel = document.getElementById("hands-panel");
    els.empty = document.getElementById("hands-empty");
    els.badge = document.getElementById("model-badge");
    els.fps = document.getElementById("stat-fps");
    els.handCount = document.getElementById("stat-hands");
    els.mode = document.getElementById("stat-mode");

    els.badge.textContent = [
      CONFIG.model.runtime,
      CONFIG.model.modelType,
      `max ${maxHands}`,
    ].join(" · ");

    for (let i = 0; i < maxHands; i += 1) {
      cards.push(createCard(i));
    }
  }

  /** 손 하나를 표시하는 카드 DOM 생성 */
  function createCard(index) {
    const root = document.createElement("article");
    root.className = "hand-card";
    root.hidden = true;
    root.dataset.gesture = "none";

    root.innerHTML = `
      <header class="hand-card__head">
        <span class="hand-card__name">손 ${index + 1}</span>
        <span class="hand-card__confidence">–</span>
      </header>
      <div class="hand-card__gesture">
        <span class="hand-card__emoji">🖐️</span>
        <span class="hand-card__label">감지 중…</span>
      </div>
      <p class="hand-card__hint">손 모양을 분석하고 있어요</p>
      <div class="fingers">
        ${FINGER_ORDER.map(
          (key) => `
          <span class="finger" data-finger="${key}" style="--finger-color:${CONFIG.fingers[key].color}">
            <i class="finger__dot"></i>${CONFIG.fingers[key].label}
          </span>`
        ).join("")}
      </div>
      <div class="meter">
        <div class="meter__head">
          <span>핀치 거리</span>
          <span class="meter__value">–</span>
        </div>
        <div class="meter__track">
          <div class="meter__fill"></div>
        </div>
      </div>
    `;

    els.panel.appendChild(root);

    return {
      root,
      name: root.querySelector(".hand-card__name"),
      confidence: root.querySelector(".hand-card__confidence"),
      emoji: root.querySelector(".hand-card__emoji"),
      label: root.querySelector(".hand-card__label"),
      hint: root.querySelector(".hand-card__hint"),
      fingers: root.querySelectorAll(".finger"),
      meterValue: root.querySelector(".meter__value"),
      meterFill: root.querySelector(".meter__fill"),
    };
  }

  /** 매 프레임 호출: 손 목록 + 분석 결과 반영 */
  function update(hands, analyses) {
    els.handCount.textContent = String(hands.length);
    els.empty.hidden = hands.length > 0;

    cards.forEach((card, index) => {
      const hand = hands[index];
      if (!hand) {
        card.root.hidden = true;
        return;
      }

      const analysis = analyses[index];
      if (!analysis) {
        card.root.hidden = true;
        return;
      }

      const isPinching = analysis.isPinching;

      card.root.hidden = false;
      card.root.dataset.gesture = analysis.gesture.id;
      card.root.classList.toggle("is-pinching", isPinching);

      const name = HAND_NAMES[hand.handedness] || `손 ${index + 1}`;
      card.name.textContent = name;
      card.confidence.textContent =
        typeof hand.confidence === "number"
          ? `${Math.round(hand.confidence * 100)}%`
          : "–";

      card.emoji.textContent = analysis.gesture.emoji;
      card.label.textContent = analysis.gesture.label;
      card.hint.textContent = HandAnalyzer.hintFor(analysis.gesture);

      card.fingers.forEach((chip) => {
        const key = chip.dataset.finger;
        chip.classList.toggle("is-up", Boolean(analysis.fingers[key]));
      });

      card.meterValue.textContent = analysis.pinch.toFixed(2);
      const ratio = HandMath.clamp(analysis.pinch / 1.5);
      card.meterFill.style.width = `${Math.round(ratio * 100)}%`;
    });
  }

  /** FPS 표시 (초당 1~2회만 갱신) */
  function setFps(fps) {
    els.fps.textContent = String(Math.round(fps));
  }

  /** 현재 그리기 모드 표시 */
  function setMode(text) {
    if (text === currentMode) return;
    currentMode = text;
    els.mode.textContent = text;
  }

  /** 카메라 첫 프레임이 준비되면 안내 문구 숨김 */
  function hideCanvasHint() {
    const hint = document.getElementById("canvas-hint");
    if (hint) hint.classList.add("is-hidden");
  }

  /** 카메라 오류 안내 카드 표시 */
  function showCameraError(info) {
    const box = document.getElementById("camera-error");
    if (!box) return;

    document.getElementById("camera-error-title").textContent =
      info.title || "카메라를 사용할 수 없어요";
    document.getElementById("camera-error-message").textContent =
      info.message || "";

    const list = document.getElementById("camera-error-steps");
    list.innerHTML = "";
    (info.steps || []).forEach((step) => {
      const li = document.createElement("li");
      li.textContent = step;
      list.appendChild(li);
    });

    box.hidden = false;
    hideCanvasHint();
    setStatus("error", info.title || "카메라 오류");
  }

  function hideCameraError() {
    const box = document.getElementById("camera-error");
    if (box) box.hidden = true;
  }

  return {
    init,
    update,
    setStatus,
    setFps,
    setMode,
    hideCanvasHint,
    showCameraError,
    hideCameraError,
  };
})();
