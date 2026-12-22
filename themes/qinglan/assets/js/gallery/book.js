import { createArchive } from './archive.js';

// A print has one permanent anchor. Turning a page or changing the layout
// never replaces it, so the viewer, the Nest and Back all use the same ID.
export function createBook(wall, tiles, dialog, motion) {
  const grid = wall.querySelector('.photo-wall__grid');
  const pages = [...grid.querySelectorAll('.spread')];
  const tabs = [...wall.querySelectorAll('button[data-mode]')];
  const archive = createArchive(wall, grid, tiles);
  const counter = wall.querySelector('.series-paging span');
  const selected = () => wall.dataset.mode === 'selected';
  const originalSizes = new Map(tiles.map(a => [a, a.firstElementChild.sizes]));
  const digits = n => String(n).padStart(2, '0');
  let active = 0;
  let pending = 0;
  let token = 0;
  const sharedTiles = pages.map(page => [...page.querySelectorAll('a')]);

  function mark(next) {
    pages[active].querySelectorAll('img').forEach(img => { img.loading = 'lazy'; });
    pages[active].classList.remove('is-active');
    active = pending = next;
    pages[active].classList.add('is-active');
    pages[active].querySelectorAll('img').forEach(img => { img.loading = 'eager'; });
    if (counter) {
      counter.querySelector('b').textContent = digits(active + 1);
      counter.setAttribute('aria-label', pages[active].querySelector('h2').textContent
        + ', ' + (active + 1) + ' of ' + pages.length);
    }
  }

  function mode(name) {
    token++;
    pending = active;
    wall.dataset.mode = name;
    for (const button of tabs) button.setAttribute('aria-pressed', button.dataset.mode === name);
    if (selected()) {
      archive.close();
      for (const [tile, sizes] of originalSizes) tile.firstElementChild.sizes = sizes;
      adjustTime();
    } else archive.open();
  }

  function arrive(direction) {
    if (!motion.matches || !selected() || dialog.open || !grid.animate) return;
    const page = pages[active];
    const strip = page.querySelector('.print-scroll');
    if (strip && strip.scrollWidth <= strip.clientWidth) {
      strip.getAnimations().forEach(animation => animation.cancel());
      strip.animate([{ clipPath: direction < 0 ? 'inset(0 0 0 86%)' : 'inset(0 86% 0 0)' },
        { clipPath: 'inset(0)' }], { duration: 650, easing: 'cubic-bezier(.25,.7,.25,1)' });
    }
    const start = direction ? 'translateX(' + 14 * direction + 'px)' : 'scale(.989)';
    for (const [i, el] of [...page.querySelectorAll('a, .spread-copy')].entries()) {
      el.getAnimations().forEach(animation => animation.cancel());
      el.animate([{ opacity: direction ? .55 : .2, transform: start }, { opacity: 1, transform: 'none' }], {
        easing: 'cubic-bezier(.2,.75,.25,1)', duration: direction ? 310 : 475,
        delay: direction ? 0 : (el.matches('a') ? i - 1 : 2) * 70, fill: 'backwards'
      });
    }
  }

  async function turn(next, direction) {
    if (!selected() || dialog.open || next === pending) return;
    pending = next;
    const ticket = ++token;
    const ready = [...pages[next].querySelectorAll('img')].map(image => {
      image.loading = 'eager';
      return image.decode().catch(() => {});
    });
    // Preserve the outgoing spread during decode, but never lock navigation
    // behind a stalled image or allow a late request to win.
    await Promise.race([Promise.all(ready), new Promise(resolve => setTimeout(resolve, 450))]);
    if (ticket !== token || dialog.open) return;
    mark(next);
    arrive(direction);
  }

  function step(delta) {
    if (pages.length > 1) turn((pending + delta + pages.length) % pages.length, delta);
  }
  tabs.forEach(button => button.addEventListener('click', () => {
    if (wall.dataset.mode === button.dataset.mode) return;
    const shared = motion.matches && grid.animate ? sharedTiles[active] : [];
    const before = shared.map(tile => tile.getBoundingClientRect());
    mode(button.dataset.mode);
    const after = shared.map(tile => tile.getBoundingClientRect());
    shared.forEach((tile, i) => {
      const a = before[i], b = after[i];
      if (a.bottom < 0 || a.top > innerHeight || b.bottom < 0 || b.top > innerHeight || !a.width || !b.width) return;
      const x = a.left - b.left + (a.width - b.width) / 2;
      const y = a.top - b.top + (a.height - b.height) / 2;
      tile.animate([{ transform: 'translate(' + x + 'px,' + y + 'px) scale(' + Math.min(a.width / b.width, a.height / b.height) + ')' },
        { transform: 'none' }], { duration: 370, easing: 'cubic-bezier(.2,.75,.25,1)' });
    });
  }));
  wall.querySelectorAll('[data-turn]').forEach(button =>
    button.addEventListener('click', () => step(Number(button.dataset.turn))));
  window.addEventListener('keydown', event => {
    if (dialog.open || !selected() || event.altKey || event.metaKey || event.ctrlKey || event.shiftKey) return;
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    step(event.key === 'ArrowRight' ? 1 : -1);
  });

  // The two focal lengths do not register. Exchange whole prints rather
  // than overlaying the skyline or interpolating their pixels.
  function adjustTime() {
    for (const page of pages.filter(p => p.dataset.layout === 'time')) {
      const [night, day] = page.querySelectorAll('a');
      const daylight = page.classList.contains('is-day');
      night.firstElementChild.sizes = originalSizes.get(daylight ? day : night);
      day.firstElementChild.sizes = originalSizes.get(daylight ? night : day);
    }
  }
  for (const control of grid.querySelectorAll('.day-switch')) {
    const page = control.closest('.spread');
    const buttons = [...control.querySelectorAll('button')];
    function change(day) {
      if (day === page.classList.contains('is-day')) return;
      const prints = [...page.querySelectorAll('a')];
      const before = prints.map(a => a.getBoundingClientRect());
      page.classList.toggle('is-day', day);
      buttons.forEach(b => b.setAttribute('aria-pressed', (b.dataset.light === 'day') === day));
      adjustTime();
      if (!motion.matches) return;
      prints.forEach((a, i) => {
        a.getAnimations().forEach(animation => animation.cancel());
        const from = before[i], to = a.getBoundingClientRect();
        const x = from.x - to.x + (from.width - to.width) / 2;
        const y = from.y - to.y + (from.height - to.height) / 2;
        a.animate([
          { transform: 'translate(' + x + 'px,' + y + 'px) scale(' + from.width / to.width + ')' },
          { transform: 'none' }
        ], { duration: 480, easing: 'cubic-bezier(.22,.76,.25,1)' });
      });
    }
    buttons.forEach(b => {
      b.addEventListener('click', () => change(b.dataset.light === 'day'));
      b.addEventListener('pointerenter', e => {
        if (e.pointerType === 'mouse' && !e.buttons && motion.matches) change(b.dataset.light === 'day');
      });
    });
    control.addEventListener('pointermove', e => {
      if (!e.buttons) return;
      const rect = control.getBoundingClientRect();
      change(e.clientX < rect.x + rect.width / 2);
    });
  }

  // Only paginate vertical gestures if the whole folio fits on screen.
  // Latch one turn until the inertial tail ends; a deliberate reversal
  // with enough travel starts a new gesture.
  let last = 0, sum = 0, latched = false;
  wall.addEventListener('wheel', event => {
    if (!selected() || dialog.open || event.ctrlKey || event.metaKey || pages.length < 2) return;
    const horizontal = Math.abs(event.deltaX) > Math.abs(event.deltaY);
    const strip = event.target.closest('.print-scroll');
    if (horizontal && strip && strip.scrollWidth > strip.clientWidth) return;
    if (!horizontal && document.documentElement.scrollHeight > innerHeight + 2) return;
    const delta = (horizontal ? event.deltaX : event.deltaY) * [1, 18, innerHeight][event.deltaMode];
    if (!delta) return;
    if (event.cancelable) event.preventDefault();
    const now = performance.now();
    if (now - last > 180 || (sum * delta < 0 && Math.abs(delta) > 4)) {
      latched = false;
      sum = 0;
    }
    last = now;
    if (latched) return;
    sum += delta;
    if (Math.abs(sum) >= 34) { latched = true; step(Math.sign(sum)); }
  }, { passive: false });

  let drag, ignoreClick = false;
  grid.addEventListener('dragstart', event => event.preventDefault());
  grid.addEventListener('pointerdown', event => {
    ignoreClick = false;
    if (!selected() || event.button || event.target.closest('button,.day-switch')) return;
    if (!event.isPrimary) { drag = null; grid.style.transform = ''; return; }
    const strip = event.target.closest('.print-scroll');
    if (strip && strip.scrollWidth > strip.clientWidth) {
      if (event.pointerType !== 'mouse') return;
      drag = { id:event.pointerId, x:event.clientX, y:event.clientY, strip, offset:strip.scrollLeft };
    } else drag = { id: event.pointerId, x: event.clientX, y: event.clientY };
  });
  grid.addEventListener('pointermove', event => {
    if (drag?.id !== event.pointerId) return;
    const dx = event.clientX - drag.x, dy = event.clientY - drag.y;
    if (!drag.moved && (Math.abs(dx) < 8 || Math.abs(dx) < Math.abs(dy) * 1.25)) return;
    if (!drag.moved) grid.setPointerCapture(event.pointerId);
    drag.moved = ignoreClick = true;
    if (drag.strip) {
      drag.strip.style.scrollSnapType = 'none';
      drag.strip.scrollLeft = drag.offset - dx;
      return;
    }
    if (motion.matches) grid.style.transform = 'translateX(' + Math.max(-48, Math.min(48, dx * .28)) + 'px)';
  });
  function release(event) {
    // A touch transfers implicit capture from the image to its container.
    if (event.type === 'lostpointercapture' && event.target !== grid) return;
    if (drag?.id !== event.pointerId) return;
    const dx = event.clientX - drag.x;
    const start = grid.style.transform;
    grid.style.transform = '';
    if (start && motion.matches) grid.animate([{transform:start},{transform:'none'}],{duration:190,easing:'ease-out'});
    if (drag.strip) drag.strip.style.scrollSnapType = '';
    else if (event.type === 'pointerup' && drag.moved && Math.abs(dx) > 42) step(dx < 0 ? 1 : -1);
    drag = null;
  }
  ['pointerup','pointercancel','lostpointercapture'].forEach(type => grid.addEventListener(type, release));
  grid.addEventListener('click', event => {
    if (ignoreClick && event.detail) { event.preventDefault(); event.stopPropagation(); }
    ignoreClick = false;
  }, true);

  if (!selected()) archive.open();
  if (!location.hash) arrive(0);
  return {
    reveal(tile) {
      token++;
      pending = active;
      if (selected()) {
        const index = pages.indexOf(tile.closest('.spread'));
        if (index >= 0) { mark(index); return; }
        mode('index');
      }
      archive.reveal(tile);
    }
  };
}
