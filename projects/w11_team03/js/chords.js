/**
 * 라디오헤드 "Creep" 코드 진행과 손가락 개수 → 코드 매핑.
 *
 * Creep의 반복 진행은 G → B → C → Cm 입니다.
 * 손가락을 1개, 2개, 3개, 4개 펴면 이 순서대로 코드가 바뀝니다.
 */
(function (App) {
  "use strict";

  const A4 = 440;
  const SEMITONES = {
    C: 0, "C#": 1, Db: 1,
    D: 2, "D#": 3, Eb: 3,
    E: 4, F: 5, "F#": 6, Gb: 6,
    G: 7, "G#": 8, Ab: 8,
    A: 9, "A#": 10, Bb: 10,
    B: 11,
  };

  /** "G2", "D#3" 같은 음이름을 주파수(Hz)로 변환 */
  function frequency(note) {
    const match = /^([A-G](?:#|b)?)(-?\d)$/.exec(note);
    if (!match) return 0;
    const semitone = SEMITONES[match[1]];
    const octave = Number(match[2]);
    if (semitone === undefined) return 0;
    const distance = (octave - 4) * 12 + (semitone - 9);
    return A4 * Math.pow(2, distance / 12);
  }

  /**
   * 코드별 구성음. 기타 코드처럼 낮은 근음 + 높은 구성음을 섞었습니다.
   * notes 배열 순서대로 살짝씩 늦게(스트럼) 연주됩니다.
   */
  const CHORDS = {
    G: { symbol: "G", name: "G Major", notes: ["G2", "B2", "D3", "G3", "B3"] },
    B: { symbol: "B", name: "B Major", notes: ["B2", "D#3", "F#3", "B3", "D#4"] },
    C: { symbol: "C", name: "C Major", notes: ["C3", "E3", "G3", "C4", "E4"] },
    Cm: { symbol: "Cm", name: "C Minor", notes: ["C3", "D#3", "G3", "C4", "D#4"] },
    // 손가락 5개(보자기)는 G를 한 음 더 넓게
    G5: { symbol: "G", name: "G Major (Full)", notes: ["G2", "B2", "D3", "G3", "B3", "D4"] },
  };

  /** 손가락 개수 → 코드 (Creep 진행 순서) */
  const FINGER_MAP = {
    1: "G",
    2: "B",
    3: "C",
    4: "Cm",
    5: "G5",
  };

  const PROGRESSION = ["G", "B", "C", "Cm"];

  /** @returns {{symbol: string, name: string, notes: string[]} | null} */
  function forFingers(count) {
    const key = FINGER_MAP[count];
    return key ? CHORDS[key] : null;
  }

  App.chords = {
    CHORDS,
    FINGER_MAP,
    PROGRESSION,
    frequency,
    forFingers,
  };
})(window.HandPoseApp = window.HandPoseApp || {});
