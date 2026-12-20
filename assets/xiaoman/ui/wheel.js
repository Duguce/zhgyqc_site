import { food } from '../animation/food.js';
import { reactions } from '../animation/reactions.js';
import { outlineCenter } from './outline.js';

// A clipped sector owns the whole hit area. Its native button stays centered
// on the icon so keyboard focus and assistive clicks land on the right action.
function sector(slice, angle, span) {
  const points = [];
  for (const r of [50, 26.5]) {
    for (let i = 0; i <= 48; i++) {
      const a = angle + (i / 48 - .5) * span * (r === 50 ? 1 : -1);
      points.push(`${50 + r * Math.cos(a)}% ${50 + r * Math.sin(a)}%`);
    }
  }
  slice.style.clipPath = 'polygon(' + points.join(',') + ')';
  slice.style.setProperty('--x', 50 + 38.1 * Math.cos(angle) + '%');
  slice.style.setProperty('--y', 50 + 38.1 * Math.sin(angle) + '%');
  const line = document.createElement('i');
  line.style.transform = `rotate(${angle + span / 2}rad) translateX(112.766%)`;
  slice.parentNode.append(line);
}

export function mount(root, dock, interact, listen, tap) {
  const get = id => root.getElementById(id);
  const dialog = root.querySelector('dialog'), button = get('messenger');
  button.insertAdjacentHTML('afterend', '<style>' + GLASS + '</style>' + ACTIONS);
  button.setAttribute('aria-controls', 'wheel');
  const ring = get('wheel'), art = get('xiaoman');
  // The ring slides inward at a corner. A second tap on the original spot
  // should still hit Xiaoman, even when a sector has moved under the pointer.
  listen(dialog, 'click', e => {
    if (!e.detail || dialog.hasAttribute('data-still')) return;
    if (button.contains(e.target)) tap = e;
    else if (!ring.inert && tap && e.timeStamp - tap.timeStamp < 490 &&
        Math.hypot(e.clientX - tap.clientX, e.clientY - tap.clientY) < 16) {
      tap = null;
      e.stopPropagation();
      interact('tap');
      button.focus({ preventScroll: true });
    }
  }, true);
  const react = reactions(root);
  let center;
  const buttons = [...ring.querySelectorAll('button')];
  let aim = null, asleep = false, returning;
  const sleeping = state => state.action === 'sleep' || state.action === 'yawn';

  function place() {
    if (ring.inert) return;
    const width = document.documentElement.clientWidth;
    const height = innerHeight - (parseFloat(getComputedStyle(dialog).getPropertyValue('--bottom')) || 0);
    const top = Math.min(dock.headerHeight(), Math.max(0, height - 228));
    const diameter = Math.min(224, width - 16, height - top - 16);
    const pad = diameter / 2 + 8;
    const offset = (n, low, high) => Math.max(low + pad - n, Math.min(0, high - pad - n));
    const { x, y } = dock.point;
    dialog.style.setProperty('--in-x', offset(x, 0, width) + 'px');
    dialog.style.setProperty('--in-y', offset(y - dock.size / 2, top, height) + 'px');
    dialog.style.setProperty('--diameter', diameter + 'px');
    dialog.style.setProperty('--zoom', diameter * .345 / dock.size);
  }
  function show(state) {
    aim = [0, 0];
    asleep = sleeping(state);
    ring.querySelector('b').textContent = asleep ? 'Wake up' : 'Sleep';
    ring.classList.toggle('asleep', asleep);
    ring.inert = false;
    button.setAttribute('aria-expanded', 'true');
    place();
    dialog.classList.add('choosing');
  }
  function hide() {
    if (ring.inert) return;
    aim = null;
    for (const item of buttons) item.parentNode.classList.remove('active');
    ring.inert = true;
    button.setAttribute('aria-expanded', 'false');
    dialog.classList.remove('choosing');
  }
  function reset() {
    const before = button.getBoundingClientRect();
    hide();
    dock.reset();
    if (matchMedia('(prefers-reduced-motion: reduce), (forced-colors: active)').matches) return;
    const perch = button.parentNode;
    const dx = before.left + before.width / 2 - dock.point.x;
    const dy = before.bottom - dock.point.y;
    returning = perch.animate([
      { transform: `translate(${dx}px, ${dy}px)` },
      { transform: 'translate(0, 0)' }
    ], { duration: 420, easing: 'cubic-bezier(.25,.72,.26,1)' });
  }
  listen(button, 'pointerdown', () => returning?.cancel());
  buttons.forEach((item, i) => {
    const span = 2 * Math.PI / buttons.length;
    const angle = i * span - Math.PI / 2;
    sector(item.parentNode, angle, span);
    const track = () => {
      if (ring.inert || item.parentNode.classList.contains('active')) return;
      for (const other of buttons) other.parentNode.classList.toggle('active', item === other);
      aim = [Math.cos(angle), Math.sin(angle)];
      if (item.dataset.pick === 'Nest') window.dispatchEvent(new CustomEvent('xiaoman:approach', {detail:item}));
    };
    const clear = () => {
      if (!item.parentNode.classList.contains('active')) return;
      item.parentNode.classList.remove('active');
      if (!ring.inert) aim = [0, 0];
    };
    listen(item, 'pointermove', track);
    listen(item, 'pointerleave', clear);
    listen(item, 'focus', track);
    listen(item, 'blur', clear);
    listen(item, 'click', () => {
      let action = item.dataset.pick.toLowerCase();
      if (action === 'nest') {
        interact('close');
        button.focus({ preventScroll:true });
        window.dispatchEvent(new Event('xiaoman:visit-nest'));
        return;
      }
      if (action === 'reset') {
        reset();
        action = 'close';
      } else if (action === 'sleep') action = asleep ? 'wake' : 'yawn';
      interact(action);
      button.focus({ preventScroll: true });
    });
  });
  listen(window, 'resize', place);
  listen(window, 'scroll', () => { if (!ring.inert) interact('close'); });
  listen(root, 'focusout', e => {
    // WebKit may focus the dialog itself between pointerdown and click.
    const next = e.relatedTarget;
    if (!ring.inert && next && next !== dialog && next !== button && !ring.contains(next)) interact('close');
  });
  listen(dialog, 'keydown', e => {
    if (ring.inert) return;
    const i = ['ArrowUp', 'ArrowRight', 'ArrowDown', 'ArrowLeft'].indexOf(e.key);
    if (i >= 0) {
      e.preventDefault();
      const current = buttons.indexOf(root.activeElement);
      const next = current < 0 ? [0,1,2,buttons.length-1][i]
        : (current + (i === 0 || i === 3 ? -1 : 1) + buttons.length) % buttons.length;
      buttons[next].focus({ preventScroll: true });
    }
  });
  function render(s, still, cues, model) {
    react(s, still, cues, model);
    if (ring.inert) return;
    // The artwork's original viewBox is centered at (560,596). Align the
    // visible rig, excluding seasonal effects, even when sleeping or mirrored.
    const [x, y] = model ? [560, 596] : (center ??= outlineCenter(get))();
    const dx = (560 - x) * (s.mirror ? -1 : 1);
    const dy = 596 - y;
    const zoom = Number(dialog.style.getPropertyValue('--zoom'));
    art.style.setProperty('--art-x', dx * zoom / 19.2 + '%');
    art.style.setProperty('--art-y', 1.563 + dy * zoom / 13.44 + '%');
  }
  return { food, show, hide, render, get aim() { return aim; }, get open() { return !ring.inert; } };
}
