import { element } from './dom.js';
import { claimDialog, releaseDialog } from './dialog.js';

const STORAGE_KEY = 'picopaint.ai';

export const DEFAULT_MODELS = {
  openai: 'gpt-4o-mini',
  gemini: 'gemini-2.0-flash',
};

export function loadAISettings() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
    return {
      provider: saved.provider === 'gemini' ? 'gemini' : 'openai',
      key: typeof saved.key === 'string' ? saved.key : '',
      model: typeof saved.model === 'string' ? saved.model : '',
    };
  } catch {
    return { provider: 'openai', key: '', model: '' };
  }
}

// AI 제공자와 API 키를 입력받는 설정 상자.
export function showAISettings(container, onSave) {
  const settings = loadAISettings();
  const overlay = element('div', 'overlay');
  if (!claimDialog(overlay)) return;

  const dialog = element('div', 'dialog');
  const body = element('div', 'dialog-body settings');
  body.append(
    element('h1', '', 'AI 설정'),
    element(
      'p',
      'hint',
      '그림은 음악 분석과 이모지 변환에만 쓰이며 선택한 AI 제공자에게만 전송됩니다. 키는 이 브라우저(localStorage)에 저장됩니다. 공용 PC에서는 사용하지 마세요.',
    ),
  );

  const provider = document.createElement('select');
  for (const [value, label] of [
    ['openai', 'OpenAI'],
    ['gemini', 'Google Gemini'],
  ]) {
    const option = document.createElement('option');
    option.value = value;
    option.textContent = label;
    provider.append(option);
  }
  provider.value = settings.provider;

  const keyInput = document.createElement('input');
  keyInput.type = 'password';
  keyInput.value = settings.key;
  keyInput.placeholder = 'API 키';
  keyInput.autocomplete = 'off';
  keyInput.spellcheck = false;

  const modelInput = document.createElement('input');
  modelInput.type = 'text';
  modelInput.value = settings.model;
  modelInput.placeholder = DEFAULT_MODELS[settings.provider];

  function syncPlaceholder() {
    modelInput.placeholder = DEFAULT_MODELS[provider.value];
  }
  provider.addEventListener('change', syncPlaceholder);

  body.append(
    field('제공자', provider),
    field('API 키', keyInput),
    field('모델 (선택)', modelInput),
    element('p', 'hint', '키가 비어 있으면 음악은 로컬 분석으로, 이모지는 로컬 도식 비교로 처리합니다.'),
  );

  const actions = element('div', 'settings-actions');
  const save = element('button', 'button', '저장');
  const cancel = element('button', 'button', '취소');
  save.type = 'button';
  cancel.type = 'button';
  actions.append(save, cancel);
  body.append(actions);
  dialog.append(body);
  overlay.append(dialog);
  container.append(overlay);

  function close() {
    overlay.remove();
    document.removeEventListener('keydown', onKey, true);
    releaseDialog(overlay);
  }

  function saveSettings() {
    const value = {
      provider: provider.value,
      key: keyInput.value.trim(),
      model: modelInput.value.trim(),
    };
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(value));
    } catch {
      // 저장 공간을 쓸 수 없어도 이번 세션에서는 저장된 것으로 본다.
    }
    close();
    if (onSave) onSave(value);
  }

  function onKey(e) {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      close();
    } else if (e.key === 'Enter' && e.target.tagName === 'INPUT') {
      e.preventDefault();
      saveSettings();
    }
  }

  save.addEventListener('click', saveSettings);
  cancel.addEventListener('click', close);
  document.addEventListener('keydown', onKey, true);
  keyInput.focus();
}

function field(labelText, control) {
  const label = element('label', 'field');
  label.append(element('span', '', labelText), control);
  return label;
}
