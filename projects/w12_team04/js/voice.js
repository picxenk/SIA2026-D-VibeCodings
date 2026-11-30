// Web Speech API로 "지워" 같은 음성 명령을 듣는다.
// 브라우저가 지원하지 않거나 마이크 권한이 없으면 supported=false 또는 오류 상태가 된다.
// Chrome/Edge는 한국어 인식에 인터넷 연결이 필요할 수 있다.

import { FIGURE_PATTERNS } from './figures.js';

const ERASE_WORDS = [
  '지워', '지우', '지우개', '삭제', '없애', '클리어',
  'clear', 'erase', 'delete', 'wipe',
];

// "그리고"와 헷갈리지 않도록 '그리'가 아니라 '그려'만 그리기 명령으로 본다.
const DRAW_WORDS = ['그려', '그리기', '만들어', 'draw', 'create'];
const HELP_WORDS = ['도움말', '명령어', '사용법', 'help'];

// "모두/전체/다"가 있으면 같은 종류의 도형을 전부 지운다.
const ALL_MARKERS = ['전체', '전부', '모두', '싹', '다지워', '다지우', 'all'];

// 둥근 사각형을 사각형보다 먼저 확인해야 "둥근 사각형"이 네모로 처리되지 않는다.
// 그림 도형(별·사람·나무 등)은 기본 도형보다 먼저 확인한다.
const SHAPE_PATTERNS = [
  ...FIGURE_PATTERNS,
  ['rrect', /(둥근사각형|둥근네모|둥근박스|roundedrect|roundrect|rrect)/],
  ['oval', /(동그라미|타원|원|circle|oval|ellipse)/],
  ['rect', /(네모|사각형|사각|박스|직사각형|rectangle|square|box)/],
  ['line', /(직선|선(?!택)|라인|line)/],
];

function normalize(text) {
  return text.toLowerCase().replace(/[\s.,!?~'"“”‘’]/g, '');
}

function findShape(text) {
  for (const [kind, pattern] of SHAPE_PATTERNS) {
    if (pattern.test(text)) return kind;
  }
  return null;
}

// 위치: "왼쪽 상단" → { h: 'left', v: 'top' }, 지정이 없으면 가운데.
function findAnchor(text) {
  let h = 'center';
  let v = 'center';
  if (/(왼쪽|좌측|left)/.test(text)) h = 'left';
  else if (/(오른쪽|우측|right)/.test(text)) h = 'right';

  if (/(상단|위쪽|맨위|위에|top|upper)/.test(text)) v = 'top';
  else if (/(하단|아래쪽|아래|맨아래|밑|bottom|lower)/.test(text)) v = 'bottom';
  return { h, v };
}

function findSize(text) {
  if (/(아주큰|아주크게|매우큰|huge)/.test(text)) return 'large';
  if (/(큰|크게|large|big)/.test(text)) return 'large';
  if (/(작은|작게|조그만|small|tiny)/.test(text)) return 'small';
  return 'medium';
}

function findDirection(text) {
  if (/(세로|수직|vertical)/.test(text)) return 'vertical';
  if (/(대각|사선|diagonal)/.test(text)) return 'diagonal';
  return 'horizontal';
}

// { action, shape, ... }을 돌려준다. action: 'draw' | 'erase' | 'help'
export function matchCommand(text) {
  const t = normalize(text);
  if (HELP_WORDS.some((word) => t.includes(word))) return { action: 'help' };

  const draw = DRAW_WORDS.some((word) => t.includes(word));
  const erase = ERASE_WORDS.some((word) => t.includes(word));

  if (draw && erase) return { action: 'both' };
  if (!draw && !erase) return null;

  const shape = findShape(t);
  if (draw) {
    return {
      action: 'draw',
      shape,
      filled: /(채운|채워|속이찬|꽉찬|filled|solid)/.test(t),
      anchor: findAnchor(t),
      size: findSize(t),
      direction: findDirection(t),
    };
  }

  return {
    action: 'erase',
    shape,
    all: ALL_MARKERS.some((word) => t.includes(word)),
  };
}

export function createVoiceControl({ onCommand, onStatus } = {}) {
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;

  if (!SpeechRecognition) {
    onStatus?.({ supported: false, listening: false });
    return {
      supported: false,
      isListening: () => false,
      start() {},
      stop() {},
      toggle() {},
    };
  }

  const rec = new SpeechRecognition();
  rec.lang = 'ko-KR';
  rec.continuous = true;
  rec.interimResults = true;
  rec.maxAlternatives = 1;

  let listening = false; // 사용자가 켜 둔 상태
  let running = false; // 인식 엔진이 실제로 듣고 있는 상태
  let blocked = false; // 권한 거부 등, 다시 시작해도 소용없는 오류
  let restartTimer = null;

  const emit = (detail) => onStatus?.({ supported: true, listening, running, detail });

  function scheduleRestart() {
    clearTimeout(restartTimer);
    restartTimer = setTimeout(() => {
      if (!listening || blocked || running) return;
      try {
        rec.start();
      } catch {
        // 다음 onend에서 다시 시도한다.
      }
    }, 300);
  }

  function start() {
    if (listening) return;
    blocked = false;
    listening = true;
    try {
      rec.start();
    } catch {
      listening = false;
    }
    emit();
  }

  function stop() {
    listening = false;
    clearTimeout(restartTimer);
    if (running) {
      try {
        rec.stop();
      } catch {
        // 이미 멈춘 경우
      }
    }
    emit();
  }

  rec.onstart = () => {
    running = true;
    emit();
  };

  rec.onend = () => {
    running = false;
    emit();
    // continuous 모드에서도 침묵하면 끝나므로 계속 이어서 듣는다.
    if (listening && !blocked) scheduleRestart();
  };

  rec.onerror = (event) => {
    // no-speech, aborted는 잠시 멈춘 것뿐이므로 계속 듣는다.
    if (event.error === 'no-speech' || event.error === 'aborted') return;
    if (event.error === 'not-allowed' || event.error === 'service-not-allowed' || event.error === 'audio-capture') {
      blocked = true;
      listening = false;
      running = false;
    }
    emit(event.error);
  };

  rec.onresult = (event) => {
    for (let i = event.resultIndex; i < event.results.length; i++) {
      const result = event.results[i];
      if (!result.isFinal) continue;
      const transcript = result[0].transcript.trim();
      const command = matchCommand(transcript);
      if (command) onCommand?.(command, transcript);
    }
  };

  return {
    supported: true,
    isListening: () => listening,
    start,
    stop,
    toggle: () => (listening ? stop() : start()),
  };
}
