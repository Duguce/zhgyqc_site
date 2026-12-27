// Keep the reader independent of GitHub until a discussion is opened.
(function () {
  const mount = document.getElementById('giscus-comments');
  if (!mount) return;
  const panel = mount.closest('details');
  const loading = panel.querySelector('[data-loading-message]');
  const error = panel.querySelector('[data-error-message]');
  const origin = 'https://giscus.app';
  const frame = () => mount.querySelector('iframe.giscus-frame');
  const theme = () => document.documentElement.dataset.theme || 'preferred_color_scheme';
  let client, timer, state;

  function syncTheme() {
    client.dataset.theme = theme();
    if (state === 'ready') {
      frame()?.contentWindow?.postMessage({ giscus: { setConfig: { theme: theme() } } }, origin);
    }
  }

  function show(next) {
    clearTimeout(timer);
    state = next;
    loading.hidden = next !== 'loading';
    error.hidden = next !== 'error';
    mount.hidden = next === 'error';
    if (next === 'loading') timer = setTimeout(() => show('error'), 12000);
  }

  function load() {
    show('loading');
    // A blocked frame can be reloaded without registering the client twice.
    const existing = frame();
    if (existing) {
      existing.src = existing.src;
      return;
    }
    client?.remove();
    const script = document.createElement('script');
    client = script;
    Object.assign(script.dataset, mount.dataset, { theme: theme() });
    script.src = origin + '/client.js';
    script.async = true;
    script.crossOrigin = 'anonymous';
    script.onerror = script.onload = () => {
      if (client === script && !frame()) show('error');
    };
    panel.append(script);
  }

  function toggle() {
    // A lazy frame is allowed to pause while the discussion is collapsed.
    if (!panel.open) return clearTimeout(timer);
    if (client) {
      if (state === 'loading') show('loading');
      return;
    }
    // Cross-origin iframes also fire "load" on network errors. Wait for
    // Giscus to report a real layout before revealing a successful load.
    window.addEventListener('message', event => {
      if (state === 'ready' || event.origin !== origin || event.source !== frame()?.contentWindow ||
          !(event.data?.giscus?.resizeHeight > 0)) return;
      show('ready');
      syncTheme();
    });
    new MutationObserver(syncTheme).observe(document.documentElement, { attributeFilter: ['data-theme'] });
    load();
  }

  error.querySelector('button').addEventListener('click', () => {
    panel.querySelector('summary').focus({ preventScroll: true });
    load();
  });
  panel.addEventListener('toggle', toggle);
  // The empty mount has no layout box for native fragment scrolling. Bring
  // the discussion into view so its lazy iframe can load on sign-in return.
  if (location.hash === '#giscus-comments' || new URLSearchParams(location.search).has('giscus')) {
    panel.open = true;
    panel.scrollIntoView({ block: 'center', behavior: 'instant' });
  }
  if (panel.open) toggle();
}());
