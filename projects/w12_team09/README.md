# PicoPaint
MacPaint를 오마주한 간단한 교육용 드로잉 웹앱

접속 : https://metakits.cc/PicoPaint/

- 메뉴 바 오른쪽 **웃는 얼굴 아이콘**을 누르면 그림을 인식해 해당 이모지의 흑백 픽셀 그림으로 바꿉니다. 선택 영역이 있으면 그 부분만 바뀝니다.
- 메뉴 바 오른쪽 **음표 아이콘**을 누르면 그림을 분석해 어울리는 칩튠을 만들어 재생합니다.
- ♥ → **AI 설정…** 에서 OpenAI 또는 Google Gemini API 키를 넣으면 비전 AI가 그림을 분석합니다. 키가 없으면 이모지는 로컬 도식 비교로, 음악은 로컬 픽셀 분석으로 대신합니다. 키는 브라우저(localStorage)에만 저장됩니다.

![PicoPaint Screenshot](./PicoPaint.png)