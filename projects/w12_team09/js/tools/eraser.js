import { WHITE } from '../bitmap.js';
import { line } from '../raster.js';

let last = null;

// 선 두께 팔레트에서 고른 크기(기본 16)의 정사각형으로 지운다.
function erase(app, x, y) {
  const size = app.state.lineWidth;
  const offset = (size - 1) >> 1;
  app.doc.fillRect(x - offset, y - offset, size, size, WHITE);
}

export const eraser = {
  name: 'eraser',
  cursor: 'none', // 커서 대신 지우개 사각형을 화면에 그린다 (main.js)

  onDown(app, p) {
    app.pushUndo();
    erase(app, p.x, p.y);
    last = p;
  },

  onMove(app, p) {
    if (!last) return;
    line(last.x, last.y, p.x, p.y, (x, y) => erase(app, x, y));
    last = p;
  },

  onUp() {
    last = null;
  },
};
