// 참고용 필름. 그림 위에 겹쳐 씌우는 투명 오버레이로, 문서 데이터에는 들어가지 않는다.
// 흑백 픽셀만 쓰기 위해 CSS 그라데이션 대신 작은 타일 이미지를 만들어 반복한다.

function tile(size, cells) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#000';
  for (const [x, y, w = 1, h = 1] of cells) ctx.fillRect(x, y, w, h);
  return canvas.toDataURL();
}

export const FILMS = [
  {
    id: 'grid',
    label: '격자 (Grid)',
    size: 16,
    url: tile(16, [
      [0, 0, 16, 1],
      [0, 0, 1, 16],
    ]),
  },
  {
    id: 'ruled',
    label: '줄 (Ruled)',
    size: 16,
    url: tile(16, [[0, 15, 16, 1]]),
  },
  {
    id: 'dots',
    label: '점 (Dots)',
    size: 16,
    url: tile(16, [[0, 0, 2, 2]]),
  },
  {
    id: 'paper',
    label: '종이 질감 (Paper)',
    size: 16,
    url: tile(16, [
      [0, 3],
      [5, 11],
      [11, 5],
      [13, 13],
    ]),
  },
];

// el 안에 필름 한 장씩 div를 만들고, 켜진 필름만 .on으로 보이게 한다.
export function createFilms(el, films) {
  const layers = films.map((film) => {
    const layer = document.createElement('div');
    layer.className = 'film';
    layer.style.backgroundImage = `url(${film.url})`;
    layer.style.backgroundSize = `${film.size}px ${film.size}px`;
    el.append(layer);
    return layer;
  });

  return {
    update(enabled) {
      films.forEach((film, i) => layers[i].classList.toggle('on', enabled.includes(film.id)));
    },
  };
}
