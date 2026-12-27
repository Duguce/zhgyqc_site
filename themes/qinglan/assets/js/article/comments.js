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
  const legacyLogin = new URLSearchParams(location.search).has('giscus');
  const returning = location.hash === '#giscus-comments' || legacyLogin;
  const alignment = new AbortController();
  let client, timer, state, started = false;

  // Fonts and lazy article images can change the anchor position while the
  // login return is loading. Stop following it on the first user gesture.
  function position() {
    if (!returning || !panel.open || alignment.signal.aborted) return;
    const draft = panel.querySelector('form.is-open');
    (draft || panel).scrollIntoView({ block: draft ? 'center' : 'start', behavior: 'instant' });
  }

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
    if (next === 'loading' && panel.open) timer = setTimeout(() => show('error'), 12000);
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

  function useGiscus() {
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
    position();
  }

  // Keep the extra bundle, stylesheet and API off the critical reading path.
  // Only fall back before mounting. Never replay an uncertain write in Giscus.
  async function start() {
    if (!panel.dataset.discussion || legacyLogin) return useGiscus();
    loading.hidden = false;
    const style = document.createElement('link');
    style.rel = 'stylesheet';
    style.href = panel.dataset.stylesheet;
    const ready = new Promise((resolve, reject) => {
      style.onload = resolve;
      style.onerror = reject;
      document.head.append(style);
    });
    const timeout = new Promise((_, reject) => { timer = setTimeout(reject, 10500); });
    try {
      const [init] = await Promise.race([Promise.all([
        import(panel.dataset.discussion).then(mod => mod.prepare(panel)), ready
      ]), timeout]);
      clearTimeout(timer);
      init();
      loading.hidden = true;
      position();
    } catch {
      style.remove();
      useGiscus();
    }
  }

  function toggle() {
    if (!panel.open) {
      if (client) clearTimeout(timer);
      return;
    }
    if (!started) {
      started = true;
      start();
    } else if (client && state === 'loading') show('loading');
  }

  error.querySelector('button').addEventListener('click', () => {
    panel.querySelector('summary').focus({ preventScroll: true });
    load();
  });
  panel.addEventListener('toggle', toggle);
  // The empty mount has no layout box for native fragment scrolling. Bring
  // the discussion into view so its lazy iframe can load on sign-in return.
  if (returning) {
    for (const name of ['pointerdown', 'wheel', 'keydown', 'touchstart']) {
      window.addEventListener(name, () => alignment.abort(), { passive: true, signal: alignment.signal });
    }
    window.addEventListener('load', position, { once: true, signal: alignment.signal });
    panel.open = true;
    position();
  }
  if (panel.open) toggle();
}());
