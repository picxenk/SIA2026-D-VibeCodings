// 미리듣기 전용 아주 작은 신스. 그림에서 뽑은 노트를 Web Audio로 연주한다.
// Ableton Live로 넘기는 것이 목적이라 음색은 단순하게 둔다.

let audio = null;

function context() {
  if (!audio) {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    audio = new Ctx();
  }
  return audio;
}

/**
 * 노트들을 한 번 재생한다. 노트의 start/end는 16분음표 단위.
 * @returns {{ durationMs:number, stop:() => void }}
 */
export function playNotes(notes, { bpm = 120, steps = 64 } = {}) {
  const ctx = context();
  if (ctx.state === 'suspended') ctx.resume();

  const stepSec = 60 / bpm / 4; // 16분음표 길이(초)
  const startAt = ctx.currentTime + 0.08;
  const sources = [];

  const master = ctx.createGain();
  master.gain.value = 0.45;
  const compressor = ctx.createDynamicsCompressor();
  compressor.threshold.value = -18;
  compressor.ratio.value = 4;
  master.connect(compressor).connect(ctx.destination);

  for (const note of notes) {
    const when = startAt + note.start * stepSec;
    const length = Math.max(0.08, (note.end - note.start) * stepSec * 0.9);
    const freq = 440 * 2 ** ((note.pitch - 69) / 12);
    const level = (note.velocity / 127) * 0.14;

    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.value = freq;

    // 살짝 어두운 톤: 1-bit 화면과 어울리게 배음을 깎는다.
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 1400 + note.velocity * 12;
    filter.Q.value = 0.6;

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, when);
    env.gain.linearRampToValueAtTime(level, when + 0.012);
    env.gain.exponentialRampToValueAtTime(0.0001, when + length);

    osc.connect(filter).connect(env).connect(master);
    osc.start(when);
    osc.stop(when + length + 0.03);
    sources.push(osc);
  }

  const durationMs = steps * stepSec * 1000;
  let stopped = false;
  const finish = setTimeout(() => {
    if (stopped) return;
    stopped = true;
    master.disconnect();
  }, durationMs + 300);

  return {
    durationMs,
    stop() {
      if (stopped) return;
      stopped = true;
      clearTimeout(finish);
      for (const osc of sources) {
        try {
          osc.stop();
        } catch {
          // 이미 멈춘 소리는 무시한다.
        }
      }
      master.disconnect();
    },
  };
}
