(function () {
  'use strict';

  var root = document.documentElement;
  var media = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)');
  var switchFrame;

  function preference() {
    return root.dataset.themePreference || 'system';
  }

  function syncGiscus() {
    var theme = root.dataset.theme;
    var script = document.querySelector('script[src="https://giscus.app/client.js"]');
    if (script) script.dataset.theme = theme;
    document.querySelectorAll('iframe.giscus-frame').forEach(function (frame) {
      if (frame.contentWindow) {
        frame.contentWindow.postMessage({ giscus: { setConfig: { theme: theme } } }, 'https://giscus.app');
      }
    });
  }

  function apply(value, save) {
    var chosen = value === 'light' || value === 'dark' ? value : 'system';
    var resolved = chosen === 'system' ? (media && media.matches ? 'dark' : 'light') : chosen;
    // Paint text and surfaces together before reenabling hover transitions.
    if (root.dataset.theme !== resolved) {
      root.classList.add('switching-theme');
      cancelAnimationFrame(switchFrame);
      switchFrame = requestAnimationFrame(function () {
        switchFrame = requestAnimationFrame(function () {
          root.classList.remove('switching-theme');
        });
      });
    }
    root.dataset.themePreference = chosen;
    root.dataset.theme = resolved;
    document.querySelectorAll('[data-theme-toggle]').forEach(function (button) {
      var currentName = chosen === 'system' ? button.dataset.themeSystem :
        chosen === 'dark' ? button.dataset.themeDark : button.dataset.themeLight;
      var nextName = resolved === 'dark' ? button.dataset.themeLight : button.dataset.themeDark;
      var label = button.dataset.themeLabel + ': ' + currentName + ' · ' + button.dataset.themeAction + ' ' + nextName;
      button.setAttribute('aria-label', label);
      button.title = label;
    });
    if (save) {
      try {
        if (chosen === 'system') localStorage.removeItem('site-theme');
        else localStorage.setItem('site-theme', chosen);
      } catch (_) {}
    }
    syncGiscus();
  }

  document.querySelectorAll('[data-theme-toggle]').forEach(function (button) {
    button.addEventListener('click', function () {
      apply(root.dataset.theme === 'dark' ? 'light' : 'dark', true);
    });
  });
  apply(preference(), false);

  var header = document.querySelector('.wrapper > .header');
  if (header) {
    function syncHeader() {
      // Leave a small gap between thresholds so trackpad jitter cannot flicker the glass.
      var y = window.scrollY;
      if (y <= 2 || y > 8) header.classList.toggle('is-scrolled', y > 8);
    }
    syncHeader();
    window.addEventListener('scroll', syncHeader, { passive: true });
    window.addEventListener('pageshow', syncHeader);
  }

  if (media) {
    var onSystemChange = function () {
      if (preference() === 'system') apply('system', false);
    };
    if (media.addEventListener) media.addEventListener('change', onSystemChange);
    else if (media.addListener) media.addListener(onSystemChange);
  }

  var comments = document.getElementById('giscus-comments');
  if (comments && window.MutationObserver) {
    new MutationObserver(syncGiscus).observe(comments, { childList: true, subtree: true });
  }
}());
