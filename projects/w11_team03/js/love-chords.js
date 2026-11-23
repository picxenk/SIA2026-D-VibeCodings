/**
 * wave to earth - Love. (사랑으로) 코드 진행.
 *
 * 원곡 인트로/벌스의 A → Aaug → Dmaj7 → Dm 흐름을 MVP용으로 사용합니다.
 * I / L / Y 수화를 하나씩 완성할 때마다 한 코드씩 울리고,
 * 마지막 Dm에서 "사랑해"가 완성됩니다.
 */
(function (App) {
  "use strict";

  const CHORDS = {
    A: {
      symbol: "A",
      name: "A Major",
      notes: ["A2", "E3", "A3", "C#4", "E4"],
    },
    Aaug: {
      symbol: "Aaug",
      name: "A Augmented",
      notes: ["A2", "E3", "A3", "C#4", "F4"],
    },
    Dmaj7: {
      symbol: "Dmaj7",
      name: "D Major 7",
      notes: ["D3", "F#3", "A3", "C#4", "E4"],
    },
    Dm: {
      symbol: "Dm",
      name: "D Minor",
      notes: ["D3", "F3", "A3", "D4", "F4"],
    },
  };

  /** 단계별 코드 → 마지막 완성 코드 */
  const PROGRESSION = ["A", "Aaug", "Dmaj7", "Dm"];
  const FINAL_KEY = "Dm";

  App.loveChords = { CHORDS, PROGRESSION, FINAL_KEY };
})(window.HandPoseApp = window.HandPoseApp || {});
