/**
 * 수화 "사랑해" = I → L → Y 시퀀스.
 *
 * fingerspelling 패턴은 엄지→새끼 순서의 0/1 문자열입니다.
 *   I : 00001  (새끼만)
 *   L : 11000  (엄지 + 검지)
 *   Y : 10001  (엄지 + 새끼)
 *   🤟 : 10011 (엄지 + 검지 + 새끼, 보너스)
 */
(function (App) {
  "use strict";

  const { FINGERS } = App.keypoints;

  const STEPS = [
    {
      letter: "I",
      ko: "나",
      en: "I",
      pattern: "00001",
      chord: "A",
      image: "assets/sign-i.svg",
      hint: "새끼손가락만 세우고 나머지는 접기",
    },
    {
      letter: "L",
      ko: "사랑",
      en: "Love",
      pattern: "11000",
      chord: "Aaug",
      image: "assets/sign-l.svg",
      hint: "엄지와 검지로 L 모양 만들기",
    },
    {
      letter: "Y",
      ko: "너",
      en: "You",
      pattern: "10001",
      chord: "Dmaj7",
      image: "assets/sign-y.svg",
      hint: "엄지와 새끼손가락만 펴기",
    },
  ];

  const ILY = {
    letter: "🤟",
    ko: "I LOVE YOU",
    en: "I Love You",
    pattern: "10011",
  };

  /** analyzeHand() 결과에서 0/1 패턴 문자열을 만듭니다. */
  function patternOf(analysis) {
    if (!analysis?.fingers) return null;
    return FINGERS.map((finger) => (analysis.fingers[finger.id] ? "1" : "0")).join(
      ""
    );
  }

  /** 패턴 → 단계(I/L/Y) 또는 보너스 🤟 */
  function identify(pattern) {
    if (!pattern) return null;
    if (pattern === ILY.pattern) return ILY;
    return STEPS.find((step) => step.pattern === pattern) ?? null;
  }

  /** "11000" → "엄지 · 검지" 같은 사람이 읽는 설명 */
  function describe(pattern) {
    if (!pattern) return "손 없음";
    const names = FINGERS.filter((_, index) => pattern[index] === "1").map(
      (finger) => finger.label
    );
    return names.length ? names.join(" · ") : "주먹";
  }

  App.signs = { STEPS, ILY, patternOf, identify, describe };
})(window.HandPoseApp = window.HandPoseApp || {});
