// 하단 팔레트: PATTERNS / MIDI 탭. 기존 패턴 팔레트를 그대로 첫 탭에 두고,
// 두 번째 탭에 그림 → MIDI 변환 패널을 붙인다.

import { element } from './dom.js';
import { createPatternPalette } from './patterns.js';
import { createMidiPalette } from './midi.js';

export function createBottomPalette(el, { patterns, onSelectPattern, getBitmap }) {
  const tabs = element('div', 'bottom-tabs');
  const patternsTab = element('div', 'bottom-tab selected', 'PATTERNS');
  const midiTab = element('div', 'bottom-tab', 'MIDI');
  patternsTab.title = '패턴 팔레트';
  midiTab.title = '그림을 MIDI로 바꿔 Ableton Live에서 연주';
  const hint = element('div', 'bottom-hint', 'PAINT → MIDI → LIVE');
  tabs.append(patternsTab, midiTab, hint);

  const pages = element('div', 'bottom-pages');
  const patternsPage = element('div', 'bottom-page');
  patternsPage.id = 'page-patterns';
  const midiPage = element('div', 'bottom-page');
  midiPage.id = 'page-midi';
  midiPage.hidden = true;
  pages.append(patternsPage, midiPage);
  el.append(tabs, pages);

  const patternPalette = createPatternPalette(patternsPage, patterns, {
    onSelect: onSelectPattern,
  });
  const midiPalette = createMidiPalette(midiPage, { getBitmap });

  let active = 'patterns';

  function activate(name) {
    active = name;
    patternsTab.classList.toggle('selected', name === 'patterns');
    midiTab.classList.toggle('selected', name === 'midi');
    patternsPage.hidden = name !== 'patterns';
    midiPage.hidden = name !== 'midi';
    if (name === 'midi') midiPalette.refresh();
    else midiPalette.stop();
  }

  patternsTab.addEventListener('pointerdown', () => activate('patterns'));
  midiTab.addEventListener('pointerdown', () => activate('midi'));

  // #midi 로 바로 열 수 있다 (스크린샷/공유용).
  if (location.hash === '#midi') activate('midi');

  return {
    patternPalette,
    midiPalette,
    activate,
    isMidiActive: () => active === 'midi',
  };
}
