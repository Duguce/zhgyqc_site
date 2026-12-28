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
  const isCommentLink = () => /^#comment-[a-zA-Z0-9_+/=:-]{1,200}$/.test(location.hash);
  const returning = location.hash === '#giscus-comments' || legacyLogin || isCommentLink();
  const alignment = new AbortController();
  let client, timer, state, started = false;
  let insert, pendingQuote;
  const zh = panel.closest('article')?.dataset.language === 'zh';

  function deliverQuote() {
    if (!panel.open || !pendingQuote || (!insert && !client)) return;
    const markdown = pendingQuote;
    pendingQuote = '';
    if (insert?.(markdown)) return;
    // A locked thread or a cross-origin Giscus frame cannot receive input.
    // Leave a selectable copy without replacing the reader's existing draft.
    let copy = panel.querySelector('.scholar-quote-copy');
    if (!copy) {
      copy = document.createElement('label');
      copy.className = 'scholar-quote-copy';
      copy.textContent = zh ? '无法直接插入，请复制引用' : 'Copy this quote to use it later';
      const field = document.createElement('textarea');
      field.readOnly = true;
      copy.append(field);
      loading.parentElement.after(copy);
    }
    copy.lastChild.value = markdown;
    copy.lastChild.select();
    copy.scrollIntoView({ block: 'center' });
  }

  if (panel.dataset.commentQuote && !legacyLogin) {
    const body = panel.closest('.scholar-body__content');
    const watch = new AbortController();
    let importing = false;
    function enableQuotes() {
      const selection = getSelection();
      if (importing || (!location.hash.startsWith('#quote-') &&
          (selection?.isCollapsed || !body?.contains(selection?.anchorNode)))) return;
      importing = true;
      import(panel.dataset.commentQuote).then(mod => {
        mod.attach(body, panel, zh, markdown => {
          alignment.abort();
          pendingQuote = pendingQuote ? pendingQuote + '\n\n' + markdown : markdown;
          panel.open = true;
          panel.scrollIntoView({ block: 'start' });
          deliverQuote();
        });
        watch.abort();
      }).catch(() => { importing = false; });
    }
    document.addEventListener('selectionchange', enableQuotes, { signal: watch.signal });
    // Rendered equations can consist entirely of CSS glyphs. Keyboard users
    // can focus one and quote its TeX even without a native text selection.
    document.addEventListener('keydown', event => {
      if (event.altKey && event.code === 'KeyQ' && !event.isComposing && getSelection()?.isCollapsed &&
          body?.contains(event.target) && event.target.closest?.('mjx-container:not(.qc *)')) {
        event.preventDefault();
        const range = document.createRange();
        range.selectNodeContents(event.target.closest('mjx-container'));
        getSelection().removeAllRanges();
        getSelection().addRange(range);
      }
    });
    window.addEventListener('hashchange', enableQuotes, { signal: watch.signal });
    panel.addEventListener('click', event => {
      const link = event.target.closest('a.qc-source');
      if (!link || event.defaultPrevented || event.button || event.metaKey || event.ctrlKey ||
          event.shiftKey || event.altKey || link.hash === location.hash) return;
      event.preventDefault();
      location.hash = link.hash;
    });
    enableQuotes();
  }

  // Fonts and lazy article images can change the anchor position while the
  // login return is loading. Stop following it on the first user gesture.
  function position() {
    if (!returning || !panel.open || alignment.signal.aborted) return;
    const target = panel.querySelector('.qc-target') || panel.querySelector('form.is-open');
    (target || panel).scrollIntoView({ block: target ? 'center' : 'start', behavior: 'instant' });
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
    deliverQuote();
    position();
  }

  // Reuse the article lightbox. Text-only articles don't load the viewer until
  // a reader chooses a comment image. Leave the regular link usable on failure.
  function enableImages() {
    if (!panel.dataset.commentViewer || !window.HTMLDialogElement?.prototype.showModal) return;
    panel.addEventListener('click', async event => {
      const link = event.target.closest('.qc a[data-qc-image]');
      if (!link || event.button || event.defaultPrevented || event.metaKey || event.ctrlKey ||
          event.shiftKey || event.altKey || !link.querySelector('img')?.naturalWidth) return;
      event.preventDefault();
      try {
        if (!document.querySelector('.scholar-lightbox')) await import(panel.dataset.commentViewer);
        if (link.isConnected) link.dispatchEvent(new CustomEvent('qinglan:preview', { bubbles: true }));
      } catch {
        link.removeAttribute('data-qc-image');
        link.focus();
      }
    });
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
    const controller = new AbortController();
    const original = loading.textContent;
    const slow = setTimeout(() => {
      loading.textContent = zh ? '加载较慢，仍在连接讨论…' : 'Still connecting to the discussion…';
    }, 2400);
    const timeout = new Promise((_, reject) => { timer = setTimeout(reject, 10500); });
    try {
      // Fetch the thread, controls and styles together. Rich text stays optional.
      const query = new URLSearchParams({ path: panel.dataset.path });
      const first = fetch('/api/comments?' + query, {
        signal: controller.signal, cache: 'no-store', mode: 'same-origin', redirect: 'error'
      }).then(response => {
        if (!response.ok) throw new Error('Discussion unavailable');
        return response.json();
      });
      const [mod, data] = await Promise.race([Promise.all([
        import(panel.dataset.discussion), first, ready
      ]), timeout]);
      clearTimeout(timer);
      if (!Array.isArray(data?.comments)) throw new Error('Invalid discussion');
      insert = mod.mount(panel, data);
      enableImages();
      loading.hidden = true;
      position();
      deliverQuote();
    } catch {
      clearTimeout(timer);
      controller.abort();
      panel.querySelector('.qc')?.remove();
      style.remove();
      useGiscus();
    } finally {
      clearTimeout(slow);
      loading.textContent = original;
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
    deliverQuote();
  }

  error.querySelector('button').addEventListener('click', () => {
    panel.querySelector('summary').focus({ preventScroll: true });
    load();
  });
  panel.addEventListener('toggle', toggle);
  window.addEventListener('hashchange', () => {
    if (location.hash === '#giscus-comments' || isCommentLink()) panel.open = true;
  });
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
