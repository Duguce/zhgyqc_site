// The page is read-only. Only the pet receives a transient cue. Scroll geometry
// is sampled once after settling, never by the animation loop.
export function observePage(dialog, signal, prepare) {
  const root = document.documentElement;
  let pending, settled, dwell, hiddenAt, target;
  let lastY = scrollY, lastTime = performance.now(), speed = 0;
  const cooldown = new Map();
  const enabled = () => !document.hidden && !signal.aborted && !dialog.hasAttribute('data-still');
  function pause() {
    clearTimeout(settled);
    clearTimeout(dwell);
    pending = target = null;
    speed = 0;
    lastY = scrollY;
  }
  const busy = () => dialog.classList.contains('choosing') ||
    ['drag','fly','sleep','yawn','wake','pet','feed','shy','tumble'].includes(dialog.dataset.action);
  function offer(name, rank, seconds, x = -1, y = -.65) {
    const now = performance.now();
    if (!enabled() || busy() || now < (cooldown.get(name) || 0) ||
        (pending && pending.rank > rank && pending.until > now)) return;
    pending = { name, rank, seconds, x, y, until: now + 1250, after: now + (rank === 4 ? 100 : 0) };
    prepare();
  }
  function cue(s) {
    if (!pending) return;
    const event = pending;
    if (busy() || performance.now() > event.until || s.source === 'direct' || s.source === 'pointer') {
      pending = null;
      return;
    }
    if (dialog.dataset.greeting || !prepare()) return;
    if (performance.now() < event.after) return;
    pending = null;
    if (s.source === 'page' && event.rank < 3 && s.action !== 'breeze') {
      if (s.action === 'study' && event.name === 'glance') s.pageAim = [event.x * (s.mirror ? -1 : 1), event.y];
      return;
    }
    cooldown.set(event.name, performance.now() + event.seconds * 1000);
    s.pageAim = [event.x * (s.mirror ? -1 : 1), event.y];
    return event.name;
  }
  function aim(el, name, rank, seconds) {
    const box = el.getBoundingClientRect();
    if (box.bottom <= 0 || box.top >= innerHeight) return;
    const pet = dialog.getBoundingClientRect();
    const dx = box.left + box.width / 2 - pet.left;
    const dy = box.top + box.height / 2 - pet.top + dialog.querySelector('#messenger').offsetHeight / 2;
    const scale = 1.55 / Math.max(100, Math.hypot(dx, dy));
    offer(name, rank, seconds, dx * scale, dy * scale);
  }
  function section() {
    if (!enabled() || busy()) return;
    if (scrollY > 0 && scrollY + innerHeight >= root.scrollHeight - 12) {
      offer('farewell', 3, 45);
      return;
    }
    if (scrollY < 12) return;
    const midpoint = innerHeight * .5;
    for (const [selector, name] of [['.timeline', 'notice'], ['.pub-list', 'study']]) {
      const el = document.querySelector('main ' + selector);
      if (!el) continue;
      const rect = el.getBoundingClientRect();
      if (rect.top <= midpoint && rect.bottom >= midpoint - 28) {
        const row = [...el.children].find(item => item.getBoundingClientRect().bottom >= midpoint);
        aim(row || el, name, 2, 50);
        return;
      }
    }
  }
  function scroll() {
    if (!enabled()) return;
    if (pending && pending.rank < 4 && pending.name !== 'breeze') pending = null;
    const now = performance.now(), distance = scrollY - lastY;
    const elapsed = Math.max(12, now - lastTime);
    speed = Math.abs(distance) / Math.min(90, elapsed) + (elapsed < 90 ? speed * .46 : 0);
    if (speed > 2.6 && Math.abs(distance) > 18) offer('breeze', 1, 6, 0, Math.sign(distance));
    lastTime = now;
    lastY = scrollY;
    clearTimeout(settled);
    settled = setTimeout(section, 310);
  }
  function watch(event) {
    if (event.pointerType && event.pointerType !== 'mouse') return;
    if (!enabled()) return;
    const item = event.target.closest?.('.pub-item');
    if (item === target) return;
    clearTimeout(dwell);
    target = item;
    if (item) dwell = setTimeout(() => aim(item, 'glance', 1, 9), 720);
  }
  function leave() {
    clearTimeout(dwell);
    target = null;
  }
  const theme = new MutationObserver(() => {
    if (pending?.rank === 4) pending = null;
    if (root.dataset.theme === 'dark') offer('dim', 4, 0);
    else offer('shield', 4, 0);
  });
  theme.observe(root, { attributes: true, attributeFilter: ['data-theme'] });
  window.addEventListener('scroll', scroll, { signal, passive: true });
  document.addEventListener('pointerover', watch, { signal });
  document.addEventListener('focusin', watch, { signal });
  document.addEventListener('focusout', leave, { signal });
  root.addEventListener('pointerleave', leave, { signal });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      hiddenAt = performance.now();
      pause();
    } else if (performance.now() - hiddenAt > 12000) offer('return', 3, 40);
  }, { signal });
  signal.addEventListener('abort', () => { pause(); theme.disconnect(); });
  return { cue, pause };
}
