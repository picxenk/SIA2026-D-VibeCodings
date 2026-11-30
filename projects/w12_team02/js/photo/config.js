// 포토부스 설정. 이 파일의 숫자와 문자열만 바꾸면 사진 크기·느낌이 달라진다.

export const PHOTO_CONFIG = {
  WIDTH: 160, // 카메라에서 잘라낼 사진 크기 (px)
  HEIGHT: 120,
  CONTRAST: 1.18, // 흑백 대비
  BRIGHTNESS: 0.04, // 전체 밝기 (-1 ~ 1)
  MIRROR: true, // 거울 모드 (셀카처럼 좌우 반전)

  MARGIN: 3, // 사진 둘레의 흰 여백
  BORDER: 1, // 검정 테두리 두께
  CAPTION: 'PICO', // 사진 아래에 인쇄할 문구 (''이면 생략)
  CAPTION_HEIGHT: 8,

  COUNTDOWN_STEP: 650, // 3 → 2 → 1 간격 (ms)
  FLASH_MS: 320, // 셔터 플래시 길이 (ms)
};
