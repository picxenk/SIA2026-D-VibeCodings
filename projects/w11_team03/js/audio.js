/**
 * Web Audio 기반 코드 신디사이저.
 *
 * 오디오 파일 없이 오실레이터로 기타 비슷한 "스트럼 + 서스테인"을 만듭니다.
 * 브라우저 정책상 사용자 제스처(버튼 클릭) 이후에만 소리가 납니다.
 */
(function (App) {
  "use strict";

  const AudioContextClass = window.AudioContext || window.webkitAudioContext;

  class ChordSynth {
    constructor() {
      this.ctx = null;
      this.master = null;
      this.delay = null;
      this.voices = [];
      this.current = null;
      this.enabled = false;
      this.volume = 0.3;
      this.bend = 0; // 손 원근에 따른 피치 벤드 (cents)
    }

    get supported() {
      return Boolean(AudioContextClass);
    }

    get state() {
      return this.ctx ? this.ctx.state : "none";
    }

    build() {
      const ctx = new AudioContextClass();
      this.ctx = ctx;

      const master = ctx.createGain();
      master.gain.value = this.volume;
      master.connect(ctx.destination);

      // 살짝 공간감을 주는 짧은 딜레이
      const delay = ctx.createDelay(1);
      delay.delayTime.value = 0.27;

      const feedback = ctx.createGain();
      feedback.gain.value = 0.2;

      const wet = ctx.createGain();
      wet.gain.value = 0.14;

      delay.connect(feedback);
      feedback.connect(delay);
      delay.connect(wet);
      wet.connect(master);

      this.master = master;
      this.delay = delay;
    }

    /** 오디오를 켭니다. (반드시 클릭/키 입력 같은 사용자 제스처 안에서 호출) */
    async enable() {
      if (!this.supported) return false;
      if (!this.ctx) this.build();
      if (this.ctx.state !== "running") {
        try {
          await this.ctx.resume();
        } catch {
          return false;
        }
      }
      this.enabled = this.ctx.state === "running";
      return this.enabled;
    }

    /** 끄기: 울리던 코드를 바로 정리 */
    disable() {
      this.enabled = false;
      this.mute();
    }

    async toggle() {
      if (this.enabled) {
        this.disable();
        return false;
      }
      return this.enable();
    }

    /** 같은 코드가 계속 유지되면 다시 트리거하지 않습니다. (force=true면 다시 울림) */
    play(chord, force = false) {
      if (!this.enabled || !chord) return;
      if (this.current === chord && !force) return;

      this.current = chord;
      this.releaseVoices(0.22);

      const notes = chord.notes;
      const perNote = 0.42 / Math.sqrt(notes.length);

      notes.forEach((note, index) => {
        const freq = App.chords.frequency(note);
        if (!freq) return;
        this.startVoice(freq, index * 0.035, perNote);
      });
    }

    /** 손이 사라졌거나 주먹을 쥐었을 때 */
    mute() {
      if (this.current === null) return;
      this.current = null;
      this.releaseVoices(0.45);
    }

    /**
     * 손 원근에서 계산한 피치 벤드를 모든 발성에 적용합니다.
     * @param {number} cents -200 ~ +200 같은 센트 단위
     */
    setBend(cents) {
      const next = Number.isFinite(cents) ? cents : 0;
      if (Math.abs(next - this.bend) < 0.5) return;

      this.bend = next;
      if (!this.ctx || this.voices.length === 0) return;

      const now = this.ctx.currentTime;
      for (const voice of this.voices) {
        for (const osc of voice.oscs) {
          osc.detune.setTargetAtTime(
            osc.__baseDetune + this.bend,
            now,
            0.03
          );
        }
      }
    }

    startVoice(freq, offset, peak) {
      const ctx = this.ctx;
      const startAt = ctx.currentTime + offset;

      // 음량 엔벨로프: 빠른 어택 → 살짝 줄어든 서스테인
      const out = ctx.createGain();
      out.gain.setValueAtTime(0.0001, startAt);
      out.gain.linearRampToValueAtTime(peak, startAt + 0.012);
      out.gain.exponentialRampToValueAtTime(peak * 0.55, startAt + 0.45);

      // 시간이 지날수록 어두워지는 로우패스 (기타 느낌)
      const filter = ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.setValueAtTime(3400, startAt);
      filter.frequency.exponentialRampToValueAtTime(1100, startAt + 0.9);
      filter.Q.value = 0.5;

      out.connect(filter);
      filter.connect(this.master);
      filter.connect(this.delay);

      const oscA = ctx.createOscillator();
      oscA.type = "triangle";
      oscA.frequency.value = freq;
      oscA.__baseDetune = -4;
      oscA.detune.value = oscA.__baseDetune + this.bend;

      const oscB = ctx.createOscillator();
      oscB.type = "sawtooth";
      oscB.frequency.value = freq;
      oscB.__baseDetune = 5;
      oscB.detune.value = oscB.__baseDetune + this.bend;

      const bGain = ctx.createGain();
      bGain.gain.value = 0.16;

      oscA.connect(out);
      oscB.connect(bGain);
      bGain.connect(out);

      oscA.start(startAt);
      oscB.start(startAt);

      this.voices.push({ oscs: [oscA, oscB], gain: out });
    }

    releaseVoices(seconds) {
      if (!this.ctx || this.voices.length === 0) return;

      const ctx = this.ctx;
      const now = ctx.currentTime;
      const stopAt = now + seconds + 0.08;

      for (const voice of this.voices) {
        const gain = voice.gain.gain;
        gain.cancelScheduledValues(now);
        gain.setValueAtTime(Math.max(gain.value, 0.0001), now);
        gain.exponentialRampToValueAtTime(0.0001, now + seconds);

        for (const osc of voice.oscs) {
          try {
            osc.stop(stopAt);
          } catch {
            /* 이미 정지된 경우 무시 */
          }
        }
      }

      this.voices = [];
    }
  }

  App.ChordSynth = ChordSynth;
})(window.HandPoseApp = window.HandPoseApp || {});
