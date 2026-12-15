// Positions are viewport pixels at the character's feet. The feather stays in
// document space, so scrolling the page never moves a hand-placed character.
const clamp = (v, min, max) => Math.max(min, Math.min(max, v));

function corner(bounds, size) {
  const { right, bottom } = bounds;
  const gutter = (document.documentElement.clientWidth - 870) / 2;
  if (gutter >= size * 1.5 + 12) return { x: right - 12, y: bottom - 12 };

  // Narrow screens have no continuous gutter. Prefer the lowest gap between
  // actual lines, rather than treating every full-width block as solid text.
  const x = right, left = x - size * .55;
  const top = Math.max(bounds.top, bottom - innerHeight * .28);
  const obstacles = [];
  function add(rect) {
    if (rect.right > left && rect.bottom > top - size && rect.top < bottom) obstacles.push(rect);
  }
  for (const item of document.querySelectorAll('main img, main a, footer a')) add(item.getBoundingClientRect());
  const walker = document.createTreeWalker(document.querySelector('.wrapper'), NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  while (walker.nextNode()) {
    const node = walker.currentNode;
    if (!node.data.trim()) continue;
    range.selectNodeContents(node);
    for (const rect of range.getClientRects()) add(rect);
  }
  let best = bottom, score = Infinity;
  for (let y = bottom; y >= top; y -= 6) {
    let overlap = 0;
    for (const r of obstacles) {
      overlap += Math.max(0, Math.min(r.bottom, y + 3) - Math.max(r.top, y - size - 4))
        * (Math.min(r.right, x + size * .62) - left);
    }
    if (overlap < score) { best = y; score = overlap; }
    if (!overlap) break;
  }
  return { x, y: best };
}

export function perch(dialog, button, listen, interact, signal) {
  let bounds, size, point, press, moved = false, manual = false, timer;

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
    size = button.offsetWidth;
    const width = document.documentElement.clientWidth, height = window.innerHeight;
    const header = document.querySelector('.header').offsetHeight + 8;
    const inset = parseFloat(getComputedStyle(dialog).getPropertyValue('--bottom')) || 0;
    bounds = { width, left: size * .6 + 9, right: width - size * .67 - 9,
      top: header + size + 10, bottom: height - inset - 18 };
    place(manual ? point : corner(bounds, size));
  }

  function moveTo(x, y) {
    manual = true;
    place({ x, y });
  }
  listen(button, 'pointerdown', e => {
    if (!e.isPrimary || e.button !== 0 || press) return;
    moved = false;
    press = { lastX: e.clientX, time: e.timeStamp, id: e.pointerId, x: e.clientX, y: e.clientY, origin: point, manual };
    button.setPointerCapture(e.pointerId);
  });
  listen(button, 'pointermove', e => {
    if (press?.id !== e.pointerId) return;
    const dx = e.clientX - press.x, dy = e.clientY - press.y;
    if (!moved) {
      if (Math.hypot(dx, dy) < (e.pointerType === 'touch' ? 9 : 5)) return;
      moved = true;
      dialog.classList.add('dragging');
    }
    const seconds = Math.max(.008, (e.timeStamp - press.time) / 1000);
    interact('drag', (e.clientX - press.lastX) / seconds);
    press.lastX = e.clientX;
    press.time = e.timeStamp;
    moveTo(press.origin.x + dx, press.origin.y + dy);
  });
  function release(e) {
    if (press?.id !== e.pointerId) return;
    if (moved && e.type !== 'pointerup') {
      manual = press.manual;
      place(press.origin);
    }
    if (moved) interact(e.type === 'pointerup' ? 'drop' : 'move');
    press = null;
    dialog.classList.remove('dragging');
  }
  for (const event of ['pointerup','pointercancel','lostpointercapture']) listen(button, event, release);
  // Native click includes Enter and Space. Discard the synthetic click after a drag.
  listen(button, 'click', e => {
    if (!moved || e.detail === 0) interact('tap');
  });
  listen(button, 'keydown', e => {
    const step = e.shiftKey ? 40 : 12;
    const delta = { ArrowLeft: [-step,0], ArrowRight: [step,0], ArrowUp: [0,-step], ArrowDown: [0,step] }[e.key];
    if (!delta && e.key !== 'Home') return;
    e.preventDefault();
    interact('move');
    if (delta) moveTo(point.x + delta[0], point.y + delta[1]);
    else { manual = false; resize(); }
  });
  listen(window, 'resize', resize);
  listen(window, 'scroll', () => {
    if (manual || bounds.width >= 1160) return;
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (!manual && !press) resize();
    }, 180);
  });
  signal.addEventListener('abort', () => clearTimeout(timer));
  resize();
  return { get point() { return point; }, get size() { return size; } };
}
