(function () {
  var KEY = 'coliving.theme';
  var pref = 'system';
  try { pref = localStorage.getItem(KEY) || 'system'; } catch (e) { }
  var mq = window.matchMedia('(prefers-color-scheme: dark)');
  function apply() {
    var dark = pref === 'dark' || (pref === 'system' && mq.matches);
    document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light');
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', dark ? '#16161d' : '#f6f3ee');
  }
  window.__themePref = function () { return pref; };
  window.__setTheme = function (p) {
    pref = p;
    try { localStorage.setItem(KEY, p); } catch (e) { }
    apply();
    window.dispatchEvent(new Event('themechange'));
  };
  apply();
  var onSys = function () { if (pref === 'system') { apply(); window.dispatchEvent(new Event('themechange')); } };
  if (mq.addEventListener) mq.addEventListener('change', onSys); else if (mq.addListener) mq.addListener(onSys);
})();

(function () {
  var ua = navigator.userAgent || '';
  var ios = /iP(hone|od|ad)/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  if (!ios) return;
  var meta = document.querySelector('meta[name="viewport"]');
  if (meta && !/maximum-scale/.test(meta.content)) meta.setAttribute('content', meta.content + ', maximum-scale=1');
})();
