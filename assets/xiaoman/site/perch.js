// Positions are viewport pixels at the character's feet. The feather stays in
// document space, so scrolling the page never moves a hand-placed character.
const clamp = (v, min, max) => Math.max(min, Math.min(max, v));

const headerHeight = () => document.querySelector('.header')?.offsetHeight || 0;

function corner(bounds, size) {
  const { right, bottom } = bounds;
  const main = document.querySelector('main');
  if (!main) return { x: right, y: bottom };
  const gutter = bounds.width - main.getBoundingClientRect().right + parseFloat(getComputedStyle(main).paddingRight);
  if (gutter >= size * 1.5 + 12) return { x: right - 12, y: bottom - 12 };
  if (gutter >= size * 1.16 + 9) return { x: right, y: bottom };

  // Measure visible lines once, after scrolling settles. Treat a whole paper
  // as occupied, but prefer its padding over an actual link if space runs out.
  const obstacles = [];
  function add(rect, weight) {
    if (rect.bottom > bounds.top - size - 28 && rect.top < bottom + 5 && rect.width) {
      obstacles.push({ rect, weight });
    }
  }
  for (const el of document.querySelectorAll('main a, main img, main button, footer a, .pub-item')) {
    for (const r of el.getClientRects()) add(r, el.matches('.pub-item') ? 1 : 100);
  }
  const walker = document.createTreeWalker(document.querySelector('.wrapper') || main, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  while (walker.nextNode()) {
    const node = walker.currentNode;
    if (!node.data.trim()) continue;
    range.selectNodeContents(node);
    for (const r of range.getClientRects()) add(r, 10);
  }

  let best, score = Infinity;
  // The close target sits above the outside ear, not across the full width.
  // Score its actual footprint separately so small gaps remain usable.
  for (const x of [right, bounds.left]) {
    const outer = x === right ? x + size * .76 : x - size * .72;
    const closeX = outer + (x === right ? -16 : 16);
    const lane = [];
    for (const { rect: r, weight } of obstacles) {
      if (r.right > x - size * .58 && r.left < x + size * .58) {
        lane.push([r.top - 4, r.bottom + size, weight]);
      }
      if (r.right > closeX - 16 && r.left < closeX + 16) {
        lane.push([r.top + size - 5, r.bottom + size + 27, weight]);
      }
    }
    for (let y = bottom; y >= bounds.top; y -= 4) {
      const distance = (bottom - y) / size + (x === right ? 0 : 3);
      if (score <= distance) break;
      let cost = distance;
      for (const [start, end, weight] of lane) {
        if (y > start && y < end) cost += (Math.min(y - start, end - y) + 8) * weight;
      }
      if (cost < score) { best = { x, y }; score = cost; }
    }
  }
  return best || { x: right, y: bottom };
}

export function perch(dialog, button, listen, interact, signal, touch) {
  let bounds, size, point, press, moved = false, manual = false, timer, hold, tap;

  // A manual perch is relative to the usable area, independent of the temporary
  // inward offset of the wheel. Keep narrow and wide layouts independent.
  function key() {
    return 'xiaoman.position.' + (bounds.width <= 620 ? 'small' : 'large');
  }
  function save() {
    try {
      const { left, right, top, bottom } = bounds;
      localStorage.setItem(key(), JSON.stringify([(point.x - left) / (right - left), (point.y - top) / (bottom - top)]));
    } catch { /* Storage may be unavailable. */ }
  }
  function reset() {
    try { localStorage.removeItem(key()); } catch {}
    manual = false;
    resize();
  }

  function place({ x, y }) {
    x = clamp(x, bounds.left, bounds.right);
    y = clamp(y, bounds.top, bounds.bottom);
    point = { x, y };
    dialog.style.left = x + 'px';
    dialog.style.top = y + 'px';
    // A dead zone keeps the character from flipping back and forth mid-drag.
    if (Math.abs(x - bounds.width / 2) > size / 2) {
      dialog.classList.toggle('left', x < bounds.width / 2);
    }
    dialog.classList.toggle('edge', x < size || x > bounds.width - size);
  }

  function resize() {
    const previous = bounds && key();
    size = button.offsetWidth;
    const width = document.documentElement.clientWidth, height = window.innerHeight;
    const header = headerHeight() + 8;
    const inset = parseFloat(getComputedStyle(dialog).getPropertyValue('--bottom')) || 0;
    bounds = { width, left: size * .6 + 9, right: width - size * .67 - 9,
      top: header + size + 10, bottom: height - inset - 18 };
    if (!press && (previous !== key() || manual)) {
      if (previous !== key()) manual = false;
      try {
        const coords = JSON.parse(localStorage.getItem(key()));
        if (Array.isArray(coords) && coords.length === 2 && coords.every(n => Number.isFinite(n) && n >= 0 && n <= 1)) {
          const { left, right, top, bottom } = bounds;
          moveTo(left + coords[0] * (right - left), top + coords[1] * (bottom - top));
          return;
        }
      } catch {}
    }
    place(manual || press ? point : corner(bounds, size));
  }

  function moveTo(x, y) {
    manual = true;
    place({ x, y });
  }
  listen(button, 'pointerdown', e => {
    if (!e.isPrimary || e.button !== 0 || press) return;
    moved = false;
    const rect = button.getBoundingClientRect();
    press = {
      lastX: e.clientX, lastY: e.clientY, time: e.timeStamp, id: e.pointerId,
      x: e.clientX, y: e.clientY, origin: point, manual,
      cx: rect.left + size / 2, feet: rect.bottom
    };
    if (e.pointerType === 'touch') {
      press.gesture = touch()?.begin((press.x - press.cx) / size,
        (press.y - press.feet) / size + .5, size, dialog.classList.contains('left'), interact);
    }
    button.setPointerCapture(e.pointerId);
    hold = setTimeout(() => {
      press.held = true;
      interact('menu');
    }, 450);
  });
  listen(button, 'contextmenu', e => {
    e.preventDefault();
    if (press && moved) return;
    clearTimeout(hold);
    if (press) press.held = true;
    interact('menu');
  });
  listen(button, 'pointermove', e => {
    if (press?.id !== e.pointerId || press.held) return;
    const dx = e.clientX - press.x, dy = e.clientY - press.y;
    if (!moved) {
      if (press.gesture?.move(dx, dy)) {
        clearTimeout(hold);
        return;
      }
      if (Math.hypot(dx, dy) < (e.pointerType === 'touch' ? 9 : 5)) return;
      moved = true;
      clearTimeout(hold);
      dialog.classList.add('dragging');
    }
    const seconds = Math.max(.008, (e.timeStamp - press.time) / 1000);
    interact('drag', (e.clientX - press.lastX) / seconds, (e.clientY - press.lastY) / seconds, [dx, dy]);
    press.lastY = e.clientY;
    press.lastX = e.clientX;
    press.time = e.timeStamp;
    moveTo(press.cx + dx, press.feet + dy);
  });
  function release(e) {
    if (press?.id !== e.pointerId) return;
    clearTimeout(hold);
    if (!moved && !press.held && press.gesture && e.type === 'pointerup' && touch()) {
      const action = press.gesture.end(e.clientX - press.x, e.clientY - press.y);
      if (action === 'drag') {
        moveTo(press.cx + e.clientX - press.x, press.feet + e.clientY - press.y);
        moved = true;
      } else {
        press.held = true;
        if (action !== 'pending') interact(action);
      }
    }
    if (moved && e.type !== 'pointerup') {
      manual = press.manual;
      place(press.origin);
    }
    if (moved) interact(e.type === 'pointerup' ? 'drop' : 'move');
    if (moved && e.type === 'pointerup') save();
    moved ||= press.held;
    press = null;
    dialog.classList.remove('dragging');
  }
  for (const event of ['pointerup','pointercancel','lostpointercapture']) listen(button, event, release);
  // Native click includes Enter and Space. Discard the synthetic click after a drag.
  listen(button, 'click', e => {
    if (e.detail) tap = e;
    if (!moved || e.detail === 0) interact('tap');
  });
  listen(button, 'keydown', e => {
    if ((e.shiftKey && e.key === 'F10') || e.key === 'ContextMenu') {
      e.preventDefault();
      interact('menu');
      return;
    }
    if (e.defaultPrevented || (dialog.classList.contains('choosing') && e.key.startsWith('Arrow'))) return;
    const step = e.shiftKey ? 40 : 12;
    const delta = { ArrowLeft: [-step,0], ArrowRight: [step,0], ArrowUp: [0,-step], ArrowDown: [0,step] }[e.key];
    if (!delta && e.key !== 'Home') return;
    e.preventDefault();
    interact('move');
    if (delta) {
      moveTo(point.x + delta[0], point.y + delta[1]);
      save();
    } else reset();
  });
  listen(window, 'resize', resize);
  function recheck() {
    if (manual || bounds.width >= 1160) return;
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (!manual && !press && !dialog.classList.contains('choosing')) resize();
    }, 180);
  }
  listen(window, 'scroll', recheck);
  const layout = new ResizeObserver(recheck);
  const main = document.querySelector('main');
  if (main) layout.observe(main);
  signal.addEventListener('abort', () => layout.disconnect());
  signal.addEventListener('abort', () => { clearTimeout(timer); clearTimeout(hold); });
  resize();
  return { reset, headerHeight, get tap() { return tap; }, get point() { return point; }, get size() { return size; } };
}
