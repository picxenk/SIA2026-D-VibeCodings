/**
 * HTML 오버레이(상태 pill, 손 카드) 업데이트.
 * 캔버스와 분리해서 UI 텍스트는 DOM으로 관리합니다.
 */
(function (App) {
  "use strict";

  const { FINGERS, handednessLabel, palmLength } = App.keypoints;

  class Hud {
    constructor({
      maxHands,
      statusEl,
      fpsEl,
      handsEl,
      emptyEl,
      countEl,
      noticeEl,
      noticeTextEl,
      chordEl,
      chordSymbolEl,
      chordNameEl,
      chordNotesEl,
      chordFingersEl,
      bendEl,
      bendFillEl,
      bendValueEl,
    }) {
      this.maxHands = maxHands;
      this.statusEl = statusEl;
      this.statusTextEl = statusEl.querySelector(".status__text");
      this.fpsEl = fpsEl;
      this.handsEl = handsEl;
      this.emptyEl = emptyEl;
      this.countEl = countEl;
      this.noticeEl = noticeEl;
      this.noticeTextEl = noticeTextEl;
      this.chordEl = chordEl;
      this.chordSymbolEl = chordSymbolEl;
      this.chordNameEl = chordNameEl;
      this.chordNotesEl = chordNotesEl;
      this.chordFingersEl = chordFingersEl;
      this.bendEl = bendEl;
      this.bendFillEl = bendFillEl;
      this.bendValueEl = bendValueEl;
      this.cards = [];
    }

    setChord(chord, fingers = 0) {
      const active = Boolean(chord);
      this.chordEl.dataset.active = active ? "true" : "false";
      this.chordSymbolEl.textContent = active ? chord.symbol : "—";
      this.chordNameEl.textContent = active
        ? chord.name
        : "1 G · 2 B · 3 C · 4 Cm";
      this.chordNotesEl.textContent = active
        ? chord.notes.join(" · ")
        : "손가락을 펼치면 코드가 바뀝니다";
      this.chordFingersEl.textContent = `${fingers} 손가락`;
    }

    setStatus(text, state = "loading") {
      this.statusEl.dataset.state = state;
      this.statusTextEl.textContent = text;
    }

    setFps(fps) {
      this.fpsEl.textContent = `${fps} fps`;
    }

    /**
     * 원근 피치 벤드 표시.
     * @param {number} cents -200 ~ +200
     * @param {number} depth -1(뒤) ~ +1(앞)
     * @param {boolean} calibrated 기준점이 잡혔는지
     */
    setExpression(cents = 0, depth = 0, calibrated = true) {
      const value = Math.max(-1, Math.min(1, depth));
      const half = Math.abs(value) * 50;

      this.bendFillEl.style.left = value >= 0 ? "50%" : `${50 - half}%`;
      this.bendFillEl.style.width = `${half}%`;
      this.bendEl.dataset.direction = value < 0 ? "down" : "up";
      this.bendEl.dataset.active =
        calibrated && Math.abs(value) > 0.03 ? "true" : "false";

      if (!calibrated) {
        this.bendValueEl.textContent = "기준점…";
        return;
      }

      const rounded = Math.round(cents);
      const sign = rounded > 0 ? "+" : "";
      this.bendValueEl.textContent = `${sign}${rounded} ¢`;
    }

    showNotice(message) {
      this.noticeTextEl.textContent = message;
      this.noticeEl.hidden = false;
    }

    hideNotice() {
      this.noticeEl.hidden = true;
    }

    ensureCards(count) {
      while (this.cards.length < count) {
        this.cards.push(this.createCard(this.cards.length));
      }
    }

    setHands(hands, analyses) {
      const count = hands.length;
      this.countEl.textContent = `${count} / ${this.maxHands}`;
      this.emptyEl.hidden = count > 0;

      this.ensureCards(this.maxHands);

      this.cards.forEach((card, index) => {
        const hand = hands[index];
        card.root.hidden = !hand;
        if (!hand) return;

        const analysis = analyses[index];
        const confidence = Math.round(
          (hand.confidence ?? hand.score ?? 0) * 100
        );

        card.title.textContent = `손 ${index + 1}`;
        card.side.textContent = handednessLabel(hand);
        card.conf.textContent = `${confidence}%`;
        card.gesture.textContent = analysis?.gesture?.label ?? "—";
        card.gestureEn.textContent = analysis?.gesture?.en ?? "";

        card.fingers.forEach((chip, fingerIndex) => {
          const finger = FINGERS[fingerIndex];
          chip.classList.toggle("is-on", Boolean(analysis?.fingers[finger.id]));
        });

        card.meta.textContent = `${hand.keypoints.length} keypoints · palm ${Math.round(
          palmLength(hand.keypoints)
        )}px`;
      });
    }

    createCard(index) {
      const root = document.createElement("article");
      root.className = "hand-card";
      root.style.setProperty("--hand-color", index === 0 ? "#5ef2c4" : "#7db4ff");
      root.hidden = true;

      const head = document.createElement("div");
      head.className = "hand-card__head";

      const title = document.createElement("span");
      title.className = "hand-card__title";

      const side = document.createElement("span");
      side.className = "hand-card__side";

      const conf = document.createElement("span");
      conf.className = "hand-card__conf";

      head.append(title, side, conf);

      const gestureWrap = document.createElement("div");
      gestureWrap.className = "hand-card__gesture";

      const gesture = document.createElement("strong");
      const gestureEn = document.createElement("span");

      gestureWrap.append(gesture, gestureEn);

      const fingers = document.createElement("div");
      fingers.className = "hand-card__fingers";

      const chips = FINGERS.map((finger) => {
        const chip = document.createElement("span");
        chip.className = "finger-chip";
        chip.textContent = finger.label;
        fingers.append(chip);
        return chip;
      });

      const meta = document.createElement("div");
      meta.className = "hand-card__meta";

      root.append(head, gestureWrap, fingers, meta);
      this.handsEl.append(root);

      return { root, title, side, conf, gesture, gestureEn, fingers: chips, meta };
    }
  }

  App.Hud = Hud;
})(window.HandPoseApp = window.HandPoseApp || {});
