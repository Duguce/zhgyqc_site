// Keep a block and a fraction, not a pixel offset that depends on screen width.
(function () {
  const article = document.querySelector('[data-reading-version]');
  const body = article?.querySelector('.scholar-body__content');
  const end = body?.querySelector('.scholar-lastupdate');
  const header = document.querySelector('.wrapper > .header');
  if (!end || !header) return;
  const blocks = Array.from(body.children);
  const endIndex = blocks.indexOf(end);
  if (endIndex < 1) return;
  const version = article.dataset.readingVersion;
  const key = 'qinglan.reading:' + location.pathname;
  const lifetime = 30 * 24 * 60 * 60 * 1000;
  const offset = () => header.offsetHeight + 20;
  const longEnough = () => end.getBoundingClientRect().top - body.getBoundingClientRect().top >= 2 * innerHeight;
  let storage;
  try { storage = window.localStorage; } catch (_) { return; }

  function forget() {
    try { storage.removeItem(key); } catch (_) {}
  }

  let timer, quoting = false;
  function save() {
    if (!timer) return;
    clearTimeout(timer);
    timer = 0;
    if (!longEnough()) return;
    if (quoting && end.getBoundingClientRect().top <= innerHeight + 1) return;
    quoting = false;
    // Returning to the introduction or finishing the text clears the bookmark.
    const at = offset();
    if (body.getBoundingClientRect().top >= at || end.getBoundingClientRect().top <= innerHeight + 1) {
      forget();
      return;
    }
    let index = 0;
    while (index + 1 < endIndex && blocks[index + 1].getBoundingClientRect().top <= at) index++;
    const top = blocks[index].getBoundingClientRect().top;
    const span = blocks[index + 1].getBoundingClientRect().top - top;
    if (span <= 0) return;
    const fraction = Math.max(0, (at - top) / span);
    try {
      storage.setItem(key, JSON.stringify({ version, index, fraction, saved: Date.now() }));
    } catch (_) { /* Storage restrictions should never interrupt reading. */ }
  }

  let restoring;
  let restoredHeight;
  let anchored = !!location.hash || body.hasAttribute('data-search-visit');
  function stop() {
    restoring?.disconnect();
    restoring = null;
  }
  function interact() {
    stop();
    anchored = false;
  }
  // Jumping to a composer is a detour, not the end of a long article.
  window.addEventListener('qinglan:quoting', () => {
    stop();
    save();
    quoting = true;
    anchored = true;
  });
  for (const event of ['wheel', 'touchstart', 'pointerdown', 'keydown']) {
    window.addEventListener(event, interact, { passive: true });
  }
  window.addEventListener('hashchange', () => {
    stop();
    anchored = !!location.hash && location.hash !== '#top';
    if (anchored) {
      clearTimeout(timer);
      timer = 0;
    }
  });
  window.addEventListener('scroll', () => {
    if (anchored) return;
    // Native scroll anchoring can run before ResizeObserver on a font swap.
    if (restoring && (body.offsetHeight !== restoredHeight || Math.abs(distance()) <= 1)) return;
    stop();
    clearTimeout(timer);
    timer = setTimeout(save, 500);
  }, { passive: true });
  window.addEventListener('pagehide', () => { stop(); save(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });

  // Leave fragment links, reloads and history traversal to the browser.
  const navigation = performance.getEntriesByType('navigation')[0];
  if (anchored || scrollY || (navigation && navigation.type !== 'navigate')) return;
  let mark;
  try { mark = JSON.parse(storage.getItem(key)); } catch (_) { forget(); return; }
  if (!mark) return;
  const { index, fraction, saved } = mark;
  const age = Date.now() - saved;
  if (mark.version !== version || !Number.isInteger(index) || index < 0 || index >= endIndex ||
      !Number.isFinite(fraction) || fraction < 0 || fraction >= 1 || !(age >= 0 && age < lifetime)) {
    forget();
    return;
  }

  function distance() {
    const top = blocks[index].getBoundingClientRect().top;
    const span = blocks[index + 1].getBoundingClientRect().top - top;
    return span > 0 ? top + fraction * span - offset() : 0;
  }
  function resume() {
    restoredHeight = body.offsetHeight;
    if (!longEnough()) return;
    const delta = Math.round(distance());
    if (delta) window.scrollBy({ top: delta, behavior: 'instant' });
  }
  // Re-align when fonts, formulas and images settle, only until the first input.
  if (window.ResizeObserver) {
    restoring = new ResizeObserver(resume);
    restoring.observe(body);
    restoring.observe(header);
    setTimeout(stop, 2500);
  }
  resume();
})();
