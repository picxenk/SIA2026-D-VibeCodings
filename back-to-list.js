/* 프로젝트 페이지 좌측 상단에 "← 목록" 버튼을 붙인다. */
(function () {
  var scriptEl = document.currentScript;
  var scriptSrc = scriptEl && scriptEl.src ? scriptEl.src : '';

  function listUrl() {
    var url = new URL('index.html', scriptSrc || location.href);
    var m = location.pathname.match(/\/projects\/(w\d+)_/i);
    if (m) url.hash = m[1].toUpperCase();
    return url;
  }

  function cameFromList() {
    try {
      var ref = new URL(document.referrer);
      var root = listUrl();
      if (ref.origin !== location.origin) return false;
      var rootPath = root.pathname;
      return ref.pathname === rootPath || ref.pathname === rootPath.replace(/index\.html$/, '');
    } catch (e) {
      return false;
    }
  }

  function init() {
    if (!document.body || document.getElementById('back-to-list')) return;

    var style = document.createElement('style');
    style.textContent = [
      '#back-to-list {',
      '  position: fixed !important;',
      '  top: calc(10px + env(safe-area-inset-top, 0px)) !important;',
      '  left: calc(10px + env(safe-area-inset-left, 0px)) !important;',
      '  z-index: 2147483647 !important;',
      '  display: inline-flex !important;',
      '  align-items: center !important;',
      '  margin: 0 !important;',
      '  padding: 7px 10px !important;',
      '  border: 2px solid #000 !important;',
      '  border-radius: 0 !important;',
      '  background: #fff !important;',
      '  color: #000 !important;',
      '  box-shadow: 3px 3px 0 rgba(0,0,0,.55) !important;',
      '  font: 700 12px/1 -apple-system, BlinkMacSystemFont, "Apple SD Gothic Neo", "Malgun Gothic", sans-serif !important;',
      '  letter-spacing: .02em !important;',
      '  cursor: pointer !important;',
      '  opacity: .9 !important;',
      '  transition: background .12s, color .12s, opacity .12s, transform .12s !important;',
      '  -webkit-appearance: none !important;',
      '  appearance: none !important;',
      '}',
      '#back-to-list:hover, #back-to-list:focus-visible {',
      '  background: #000 !important;',
      '  color: #fff !important;',
      '  opacity: 1 !important;',
      '  outline: none !important;',
      '}',
      '#back-to-list:active {',
      '  transform: translate(1px, 1px) !important;',
      '  box-shadow: 2px 2px 0 rgba(0,0,0,.55) !important;',
      '}'
    ].join('\n');
    document.head.appendChild(style);

    var btn = document.createElement('button');
    btn.id = 'back-to-list';
    btn.type = 'button';
    btn.textContent = '← 목록';
    btn.title = '프로젝트 목록으로 돌아가기';
    btn.setAttribute('aria-label', '프로젝트 목록으로 돌아가기');
    btn.addEventListener('click', function () {
      if (cameFromList() && history.length > 1) history.back();
      else location.assign(listUrl().href);
    });
    document.body.appendChild(btn);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
