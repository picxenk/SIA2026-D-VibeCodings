/**
 * 이펙트 프리셋
 * 손가락 개수 1~5에 순서대로 대응합니다.
 */
const EFFECT_PRESETS = [
  { name: "CLEAN", dry: 1, dist: 0, drive: 0.1, delay: 0, reverb: 0.05 },
  { name: "DRIVE", dry: 0.8, dist: 1.3, drive: 18, delay: 0.03, reverb: 0.07 },
  { name: "DISTORTION", dry: 0.15, dist: 2.2, drive: 80, delay: 0, reverb: 0.05 },
  { name: "DELAY", dry: 0.9, dist: 0.0, drive: 0.1, delay: 0.55, reverb: 0.12 },
  { name: "REVERB", dry: 0.7, dist: 0.0, drive: 0.1, delay: 0.08, reverb: 0.9 },
];

function makeDistortionCurve(amount) {
  const k = Math.max(0, amount);
  const samples = 2048;
  const curve = new Float32Array(samples);
  const deg = Math.PI / 180;

  for (let i = 0; i < samples; i++) {
    const x = (i * 2) / samples - 1;
    curve[i] = ((3 + k) * x * 20 * deg) / (Math.PI + k * Math.abs(x));
  }

  return curve;
}

/**
 * PianoSynth
 * ----------------------------
 * Tone.js 같은 라이브러리 없이 Web Audio API만으로
 * 폴리포니(화음) 피아노 느낌의 신스를 만듭니다.
 *
 * 출력 체인: master → (dry / distortion / delay / reverb) → compressor → speaker
 */
class PianoSynth {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.voices = new Map();
    this.nextVoiceId = 1;
    this.effectIndex = 0;
  }

  get ready() {
    return !!this.ctx && this.ctx.state === "running";
  }

  get effectName() {
    return EFFECT_PRESETS[this.effectIndex]?.name ?? "CLEAN";
  }

  /** 사용자 제스처(버튼 클릭) 안에서 호출해야 소리가 허용됩니다. */
  async start() {
    if (!this.ctx) {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AudioContextClass();
      this.setupEffects();
    }

    if (this.ctx.state !== "running") {
      await this.ctx.resume();
    }
    return this;
  }

  /** 이펙트용 병렬 출력 체인을 구성합니다. */
  setupEffects() {
    const ctx = this.ctx;

    // 여러 음이 겹칠 때 찢어지지 않도록 마지막에 컴프레서를 거칩니다.
    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -18;
    compressor.knee.value = 24;
    compressor.ratio.value = 8;
    compressor.attack.value = 0.003;
    compressor.release.value = 0.25;
    compressor.connect(ctx.destination);

    // 1) 드라이 (원음)
    this.dryGain = ctx.createGain();
    this.dryGain.gain.value = 1;
    this.dryGain.connect(compressor);

    // 2) 디스토션
    this.shaper = ctx.createWaveShaper();
    this.shaper.oversample = "4x";
    this.shaper.curve = makeDistortionCurve(0.1);
    this.distGain = ctx.createGain();
    this.distGain.gain.value = 0;
    this.shaper.connect(this.distGain);
    this.distGain.connect(compressor);

    // 3) 딜레이 (피드백 포함)
    this.delay = ctx.createDelay(1.0);
    this.delay.delayTime.value = 0.26;

    this.delayDamp = ctx.createBiquadFilter();
    this.delayDamp.type = "lowpass";
    this.delayDamp.frequency.value = 2800;

    this.delayFeedback = ctx.createGain();
    this.delayFeedback.gain.value = 0.38;

    this.delay.connect(this.delayDamp);
    this.delayDamp.connect(this.delayFeedback);
    this.delayFeedback.connect(this.delay);

    this.delayWet = ctx.createGain();
    this.delayWet.gain.value = 0;
    this.delay.connect(this.delayWet);
    this.delayWet.connect(compressor);

    // 4) 리버브
    this.reverb = ctx.createConvolver();
    this.reverb.buffer = this.createReverbImpulse(2.0, 2.6);
    this.reverbWet = ctx.createGain();
    this.reverbWet.gain.value = 0;
    this.reverb.connect(this.reverbWet);
    this.reverbWet.connect(compressor);

    // 입력 master
    this.master = ctx.createGain();
    this.master.gain.value = 0.7;
    this.master.connect(this.dryGain);
    this.master.connect(this.shaper);
    this.master.connect(this.delay);
    this.master.connect(this.reverb);

    this.applyEffect(this.effectIndex, true);
  }

  createReverbImpulse(seconds = 2, decay = 2.5) {
    const rate = this.ctx.sampleRate;
    const length = Math.floor(rate * seconds);
    const impulse = this.ctx.createBuffer(2, length, rate);

    for (let channel = 0; channel < 2; channel++) {
      const data = impulse.getChannelData(channel);
      for (let i = 0; i < length; i++) {
        data[i] =
          (Math.random() * 2 - 1) * Math.pow(1 - i / length, decay);
      }
    }

    return impulse;
  }

  /** 손가락 개수로 선택한 이펙트를 부드럽게 전환합니다. */
  setEffect(index) {
    this.effectIndex = Math.max(
      0,
      Math.min(EFFECT_PRESETS.length - 1, index)
    );
    if (this.ctx) this.applyEffect(this.effectIndex, false);
  }

  applyEffect(index, immediate = false) {
    const preset = EFFECT_PRESETS[index] ?? EFFECT_PRESETS[0];
    this.effectIndex = index;

    if (!this.ctx || !this.dryGain) return;

    const now = this.ctx.currentTime;
    const ramp = 0.06;

    const setGain = (param, value) => {
      param.cancelScheduledValues(now);
      if (immediate) {
        param.setValueAtTime(value, now);
      } else {
        param.setTargetAtTime(value, now, ramp);
      }
    };

    setGain(this.dryGain.gain, preset.dry);
    setGain(this.distGain.gain, preset.dist);
    setGain(this.delayWet.gain, preset.delay);
    setGain(this.reverbWet.gain, preset.reverb);
    this.shaper.curve = makeDistortionCurve(preset.drive);
  }

  /**
   * @param {number} midi MIDI 노트 번호 (60 = C4)
   * @param {number} velocity 0~1
   * @returns {number|null} voice id (noteOff에 사용)
   */
  noteOn(midi, velocity = 0.9) {
    if (!this.ctx || this.ctx.state !== "running") return null;

    const now = this.ctx.currentTime;
    const frequency = 440 * Math.pow(2, (midi - 69) / 12);
    const id = this.nextVoiceId++;

    const gain = this.ctx.createGain();
    const filter = this.ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = Math.min(6000, frequency * 8);
    filter.Q.value = 0.6;

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.16 * velocity, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.07 * velocity, now + 0.25);

    // 기본 음 + 살짝 어긋난 배음을 더해 두께를 줍니다.
    const fundamental = this.ctx.createOscillator();
    fundamental.type = "sine";
    fundamental.frequency.value = frequency;

    const overtone = this.ctx.createOscillator();
    overtone.type = "triangle";
    overtone.frequency.value = frequency;
    overtone.detune.value = 4;

    const overtoneGain = this.ctx.createGain();
    overtoneGain.gain.value = 0.35;

    fundamental.connect(gain);
    overtone.connect(overtoneGain);
    overtoneGain.connect(gain);
    gain.connect(filter);
    filter.connect(this.master);

    fundamental.start(now);
    overtone.start(now);

    // 자연스럽게 감쇠한 뒤 정지
    const stopAt = now + 2.4;
    gain.gain.setTargetAtTime(0.0001, now + 0.6, 0.45);
    fundamental.stop(stopAt);
    overtone.stop(stopAt);

    const voice = { id, gain, oscillators: [fundamental, overtone], released: false };
    this.voices.set(id, voice);
    return id;
  }

  /** 손끝이 건반에서 떨어지면 짧게 릴리즈합니다. */
  noteOff(id) {
    const voice = this.voices.get(id);
    if (!voice || voice.released) return;

    const now = this.ctx.currentTime;
    voice.released = true;
    voice.gain.gain.cancelScheduledValues(now);
    voice.gain.gain.setValueAtTime(
      Math.max(voice.gain.gain.value, 0.0001),
      now
    );
    voice.gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);

    voice.oscillators.forEach((oscillator) => {
      try {
        oscillator.stop(now + 0.3);
      } catch (error) {
        // 이미 정지된 경우 무시
      }
    });

    this.voices.delete(id);
  }

  allNotesOff() {
    [...this.voices.keys()].forEach((id) => this.noteOff(id));
  }

  /** 짧은 UI용 삑 소리 (잠금 해제 클릭 등) */
  blip(frequency = 1400, duration = 0.1, volume = 0.12) {
    if (!this.ctx || this.ctx.state !== "running" || !this.master) return;

    const now = this.ctx.currentTime;
    const oscillator = this.ctx.createOscillator();
    oscillator.type = "sine";
    oscillator.frequency.setValueAtTime(frequency, now);
    oscillator.frequency.exponentialRampToValueAtTime(
      frequency * 1.15,
      now + duration
    );

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(volume, now + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    oscillator.connect(gain);
    gain.connect(this.master);
    oscillator.start(now);
    oscillator.stop(now + duration + 0.02);
  }

  lockClick() {
    this.blip(1320, 0.08, 0.16);
    setTimeout(() => this.blip(1760, 0.12, 0.12), 70);
  }

  /** 잠금 실패 시 나는 정전기 노이즈 */
  staticBurst(duration = 0.28) {
    if (!this.ctx || this.ctx.state !== "running" || !this.master) return;

    const now = this.ctx.currentTime;
    const length = Math.floor(this.ctx.sampleRate * duration);
    const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);

    for (let i = 0; i < length; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, 0.8);
    }

    const source = this.ctx.createBufferSource();
    source.buffer = buffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = 1100;
    filter.Q.value = 0.7;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    source.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    source.start(now);
    source.stop(now + duration);
  }

  /**
   * 기타 현을 튕기는 소리.
   * 짧은 노이즈 어택 + 감쇠하는 톤으로 플럭(pluck) 느낌을 냅니다.
   * @param {number} midi MIDI 노트 번호
   * @param {number} velocity 0~1
   */
  pluck(midi, velocity = 0.9) {
    if (!this.ctx || this.ctx.state !== "running") return null;

    const now = this.ctx.currentTime;
    const frequency = 440 * Math.pow(2, (midi - 69) / 12);
    const id = this.nextVoiceId++;

    const gain = this.ctx.createGain();
    const filter = this.ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(
      Math.min(6000, frequency * 12),
      now
    );
    filter.frequency.exponentialRampToValueAtTime(500, now + 0.9);
    filter.Q.value = 0.8;

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.2 * velocity, now + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.4);

    const fundamental = this.ctx.createOscillator();
    fundamental.type = "triangle";
    fundamental.frequency.value = frequency;

    const overtone = this.ctx.createOscillator();
    overtone.type = "sawtooth";
    overtone.frequency.value = frequency;
    overtone.detune.value = -4;

    const overtoneGain = this.ctx.createGain();
    overtoneGain.gain.value = 0.22;

    fundamental.connect(gain);
    overtone.connect(overtoneGain);
    overtoneGain.connect(gain);
    gain.connect(filter);
    filter.connect(this.master);

    // 줄을 튕길 때의 짧은 노이즈 어택
    const noiseLength = Math.floor(this.ctx.sampleRate * 0.03);
    const noiseBuffer = this.ctx.createBuffer(
      1,
      noiseLength,
      this.ctx.sampleRate
    );
    const noiseData = noiseBuffer.getChannelData(0);
    for (let i = 0; i < noiseLength; i++) {
      noiseData[i] = (Math.random() * 2 - 1) * (1 - i / noiseLength);
    }

    const noise = this.ctx.createBufferSource();
    noise.buffer = noiseBuffer;

    const noiseFilter = this.ctx.createBiquadFilter();
    noiseFilter.type = "bandpass";
    noiseFilter.frequency.value = Math.min(8000, frequency * 4);
    noiseFilter.Q.value = 1.2;

    const noiseGain = this.ctx.createGain();
    noiseGain.gain.setValueAtTime(0.14 * velocity, now);
    noiseGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.06);

    noise.connect(noiseFilter);
    noiseFilter.connect(noiseGain);
    noiseGain.connect(this.master);

    fundamental.start(now);
    overtone.start(now);
    noise.start(now);

    const stopAt = now + 1.5;
    fundamental.stop(stopAt);
    overtone.stop(stopAt);

    const voice = {
      id,
      gain,
      oscillators: [fundamental, overtone],
      released: false,
    };
    this.voices.set(id, voice);
    fundamental.onended = () => this.voices.delete(id);

    return id;
  }
}
