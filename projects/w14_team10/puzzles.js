/* 꽃이 지기 전에 — 게임과 길잡이 노트가 함께 쓰는 골목 표식 데이터 */
window.GAME_DATA = (function () {
  "use strict";

  function svg(inner) {
    return (
      '<svg viewBox="0 0 48 48" aria-hidden="true" focusable="false" fill="none" ' +
      'stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round">' +
      inner +
      "</svg>"
    );
  }

  const SYMBOLS = {
    moon: {
      name: "달",
      svg: svg(
        '<path d="M30 6.5a17.5 17.5 0 1 0 10.8 31.2A18.5 18.5 0 0 1 30 6.5Z"/>' +
          '<path d="M36.5 11.5v5M34 14h5"/>'
      ),
    },
    eye: {
      name: "눈",
      svg: svg(
        '<path d="M6 24c6-8 12-12 18-12s12 4 18 12c-6 8-12 12-18 12S12 32 6 24Z"/>' +
          '<circle cx="24" cy="24" r="6"/>' +
          '<circle cx="24" cy="24" r="2.2" fill="currentColor" stroke="none"/>' +
          '<path d="M24 4v4M24 40v4"/>'
      ),
    },
    crow: {
      name: "까마귀",
      svg: svg(
        '<path d="M10 40c1-8 6-12 13-13l6-9c2-3 7-4 10-1l3 3-4 1 4 3c4 3 2 8-3 9l-7 2-5 9-4-2 3-7c-6 1-11 3-14 8Z"/>' +
          '<circle cx="39" cy="21" r="1.5" fill="currentColor" stroke="none"/>' +
          '<path d="M22 42l-1 4M28 40l2 4"/>'
      ),
    },
    doll: {
      name: "인형",
      svg: svg(
        '<circle cx="24" cy="19" r="11"/>' +
          '<path d="M24 30v8M16 38h16M19 42v4M29 42v4"/>' +
          '<circle cx="20" cy="17" r="1.8" fill="currentColor" stroke="none"/>' +
          '<circle cx="28" cy="17" r="1.8" fill="currentColor" stroke="none"/>' +
          '<path d="M20 24c2 2 6 2 8 0M39 30l5 5M44 30l-5 5"/>'
      ),
    },
    key: {
      name: "열쇠",
      svg: svg(
        '<circle cx="16" cy="24" r="8"/>' +
          '<circle cx="16" cy="24" r="3"/>' +
          '<path d="M24 24h18M36 24v7M42 24v5"/>'
      ),
    },
    door: {
      name: "문",
      svg: svg(
        '<path d="M12 40V20c0-8 5-13 12-13s12 5 12 13v20Z"/>' +
          '<path d="M8 40h32"/>' +
          '<circle cx="30" cy="27" r="1.8" fill="currentColor" stroke="none"/>' +
          '<path d="M18 40v-9h12v9"/>'
      ),
    },
    candle: {
      name: "촛불",
      svg: svg(
        '<path d="M18 42V22h12v20"/>' +
          '<path d="M24 22v-4"/>' +
          '<path d="M24 16c-4-3-4-8 0-12 4 4 4 9 0 12Z"/>' +
          '<path d="M14 42h20"/>'
      ),
    },
    mirror: {
      name: "거울",
      svg: svg(
        '<ellipse cx="24" cy="22" rx="12" ry="16"/>' +
          '<path d="M24 8v14l9 12M24 22l-9 13M18 44h12"/>'
      ),
    },
    spider: {
      name: "거미",
      svg: svg(
        '<circle cx="24" cy="28" r="5"/>' +
          '<circle cx="24" cy="20" r="3"/>' +
          '<path d="M19 24L8 16M19 27L6 26M20 31L9 40M29 24l11-8M29 27l12-1M28 31l11 9M24 33v9"/>'
      ),
    },
    hand: {
      name: "손",
      svg: svg(
        '<path d="M15 38V22c0-2 3-2 3 0v-6c0-2 3-2 3 0v6-8c0-2 3-2 3 0v8-6c0-2 3-2 3 0v7-4c0-2 3-2 3 0v11c0 7-4 12-10 12h-2c-3 0-5-2-6-4l-4-7c-1-2 2-4 3-2l4 5Z"/>'
      ),
    },
  };

  /* 왼쪽·가운데·오른쪽 골목: 안전한 길은 조합마다 하나뿐입니다. */
  const LANES = ["왼쪽 골목", "가운데 골목", "오른쪽 골목"];

  /* 골목의 방해물을 막는 도구: 게임 화면과 노트가 같은 데이터를 씁니다. */
  const TOOLS = {
    match: {
      name: "성냥",
      svg: svg(
        '<path d="M24 42V20"/><path d="M18 42h12"/>' +
          '<path d="M24 20c-5-5-5-12 0-16 5 4 5 11 0 16Z"/>' +
          '<path d="M20 8l-3-3M28 8l3-3"/>'
      ),
    },
    bell: {
      name: "방울",
      svg: svg(
        '<path d="M24 8c-7.5 0-11.5 5.5-11.5 12.5V28l-4 5.5h31l-4-5.5v-7.5C35.5 13.5 31.5 8 24 8Z"/>' +
          '<path d="M20 38a4 4 0 0 0 8 0M24 8V4.5"/>'
      ),
    },
    chain: {
      name: "사슬",
      svg: svg(
        '<path d="M18 30l12-12"/>' +
          '<path d="M13 27a7 7 0 0 1 0-10l4-4a7 7 0 0 1 10 0"/>' +
          '<path d="M35 21a7 7 0 0 1 0 10l-4 4a7 7 0 0 1-10 0"/>'
      ),
    },
  };

  /* 방해물의 표식 하나 → 써야 할 도구 하나 */
  const TOOL_BY_SYMBOL = {
    moon: "bell",
    eye: "chain",
    crow: "bell",
    doll: "chain",
    key: "chain",
    door: "chain",
    candle: "match",
    mirror: "bell",
    spider: "match",
    hand: "match",
  };

  const HAZARDS = [
    {
      title: "벽 속의 문이 부서지려 한다",
      sub: "문틈에서 손톱이 긁히는 소리가 난다. 곧 열릴 것 같다.",
    },
    {
      title: "바닥 아래에서 무언가 기어 다닌다",
      sub: "발밑 판자가 들썩인다. 무언가 올라오려 한다.",
    },
    {
      title: "천장에서 발소리가 멈췄다",
      sub: "위에서 무언가 천천히 내려오고 있다.",
    },
  ];

  /* 길잡이 노트와 게임 화면이 이 배열 하나를 함께 사용합니다. */
  const PUZZLES = [
    { id: 1, symbols: ["eye", "key", "moon"], answer: 1 },
    { id: 2, symbols: ["crow", "door", "candle"], answer: 0 },
    { id: 3, symbols: ["doll", "mirror", "spider"], answer: 2 },
    { id: 4, symbols: ["hand", "moon", "candle"], answer: 2 },
    { id: 5, symbols: ["key", "spider", "crow"], answer: 1 },
    { id: 6, symbols: ["door", "eye", "doll"], answer: 0 },
    { id: 7, symbols: ["mirror", "hand", "key"], answer: 2 },
    { id: 8, symbols: ["candle", "doll", "moon"], answer: 0 },
    { id: 9, symbols: ["spider", "door", "hand"], answer: 1 },
    { id: 10, symbols: ["moon", "crow", "mirror"], answer: 1 },
  ];

  return Object.freeze({
    SYMBOLS,
    LANES,
    PUZZLES,
    TOOLS,
    TOOL_BY_SYMBOL,
    HAZARDS,
  });
})();
