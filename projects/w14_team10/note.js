/* 꽃이 지기 전에 — 길잡이 노트 렌더링 (게임과 같은 퍼즐 데이터 사용) */
(function () {
  "use strict";

  const DATA = window.GAME_DATA;
  if (!DATA) {
    console.error("퍼즐 데이터를 찾지 못했어요.");
    return;
  }

  const SYMBOLS = DATA.SYMBOLS;
  const PUZZLES = DATA.PUZZLES;
  const LANES = DATA.LANES;
  const TOOLS = DATA.TOOLS;
  const TOOL_BY_SYMBOL = DATA.TOOL_BY_SYMBOL;

  const legend = document.getElementById("legend");
  const noteRows = document.getElementById("noteRows");
  const printButton = document.getElementById("btnPrint");

  function symbolMarkup(key) {
    const symbol = SYMBOLS[key];
    if (!symbol) return "";
    return (
      '<span class="note-symbol"><span aria-hidden="true">' +
      symbol.svg +
      "</span>" +
      symbol.name +
      "</span>"
    );
  }

  /* 표식 이름과 방해물에 쓸 도구 */
  Object.keys(SYMBOLS).forEach(function (key) {
    const item = document.createElement("li");
    const tool = TOOLS[TOOL_BY_SYMBOL[key]];
    item.innerHTML =
      '<span aria-hidden="true">' +
      SYMBOLS[key].svg +
      "</span>" +
      '<span class="legend-name">' +
      SYMBOLS[key].name +
      "</span>" +
      '<span class="legend-tool">→ ' +
      (tool ? tool.name : "?") +
      "</span>";
    legend.appendChild(item);
  });

  /* 기호 조합과 정답: puzzles.js의 PUZZLES를 그대로 사용 */
  PUZZLES.forEach(function (puzzle, index) {
    const row = document.createElement("tr");
    const sequence = puzzle.symbols
      .map(function (key) {
        return symbolMarkup(key);
      })
      .join('<span class="note-arrow" aria-hidden="true">→</span>');
    const answer = LANES[puzzle.answer];

    row.innerHTML =
      '<td class="note-num">' +
      String(index + 1).padStart(2, "0") +
      "</td>" +
      '<td class="note-seq">' +
      sequence +
      "</td>" +
      '<td class="note-answer"><span>' +
      answer +
      "</span></td>";
    noteRows.appendChild(row);
  });

  if (printButton) {
    printButton.addEventListener("click", function () {
      window.print();
    });
  }
})();
