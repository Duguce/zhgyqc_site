// Coordinates are relative to the centre of the fitted image. Keep the
// subject under the fingers while scaling, then clamp to the visible bounds.
export function viewerGestures(frame, step, wake, { maxScale = 4, onZoom } = {}) {
  const pointers = new Map();
  let scale = 1, x = 0, y = 0;
  let start, pinch, tap;
  const clamp = n => Math.max(1, Math.min(maxScale, n));
  function render(next, left, top) {
    const image = frame.querySelector('img:not([hidden])');
    if (!image) return;
    const changed = next !== scale;
    scale = clamp(next);
    const limitX = Math.max(0, (image.offsetWidth * scale - frame.clientWidth) / 2);
    const limitY = Math.max(0, (image.offsetHeight * scale - frame.clientHeight) / 2);
    x = Math.min(limitX, Math.max(-limitX, left));
    y = Math.min(limitY, Math.max(-limitY, top));
    frame.classList.toggle('is-zoomed', scale > 1);
    frame.style.setProperty('--magnify', 'translate(' + x + 'px,' + y + 'px) scale(' + scale + ')');
    if (changed) onZoom?.(scale);
  }
  function reset() {
    pointers.clear();
    start = pinch = tap = null;
    scale = 1;
    x = y = 0;
    frame.style.removeProperty('--magnify');
    frame.classList.remove('is-zoomed');
    onZoom?.(scale);
  }
  function point(event) {
    const rect = frame.getBoundingClientRect();
    return { x: event.clientX - rect.x - rect.width / 2, y: event.clientY - rect.y - rect.height / 2 };
  }
  function pair() {
    const [a, b] = pointers.values();
    return { x:(a.x+b.x)/2, y:(a.y+b.y)/2, distance: Math.max(1, Math.hypot(a.x-b.x,a.y-b.y)) };
  }
  function zoomAt(p, next) {
    next = clamp(next);
    const factor = next / scale;
    render(next, p.x - (p.x - x) * factor, p.y - (p.y - y) * factor);
  }
  frame.addEventListener('pointerdown', event => {
    if (event.button || event.target.closest('button') || pointers.size === 2) return;
    const p = point(event);
    pointers.set(event.pointerId, p);
    frame.setPointerCapture(event.pointerId);
    if (pointers.size === 2) {
      start = tap = null;
      pinch = { ...pair(), scale, left:x, top:y };
    } else start = { ...p, left:x, top:y, swipe:scale === 1, background:event.target === frame };
  });
  frame.addEventListener('pointermove', event => {
    if (!pointers.has(event.pointerId)) return;
    const p = point(event);
    pointers.set(event.pointerId, p);
    if (pinch) {
      const center = pair();
      const next = clamp(pinch.scale * center.distance / pinch.distance);
      render(next, center.x - (pinch.x - pinch.left) * next / pinch.scale,
        center.y - (pinch.y - pinch.top) * next / pinch.scale);
    } else if (start && scale > 1) {
      render(scale, start.left + p.x - start.x, start.top + p.y - start.y);
    }
  });
  function finish(event) {
    // A touch transfers implicit capture from the image to its container.
    if (event.type === 'lostpointercapture' && event.target !== frame) return;
    if (!pointers.delete(event.pointerId)) return;
    if (pinch) {
      pinch = null;
      start = { ...pointers.values().next().value, left:x, top:y, swipe:false, afterPinch:true };
      return;
    }
    if (event.type === 'pointerup' && start && !start.afterPinch) {
      const p = point(event);
      const dx = p.x - start.x, dy = p.y - start.y;
      if (step && start.swipe && Math.abs(dx) > 44 && Math.abs(dx) > Math.abs(dy) * 1.4) {
        step(dx < 0 ? 1 : -1);
      } else if (Math.hypot(dx,dy) < 9) {
        const now = performance.now();
        if (tap && now - tap.time < 335 && Math.hypot(p.x-tap.x,p.y-tap.y) < 28) {
          zoomAt(p, scale > 1 ? 1 : 2);
          tap = null;
        } else tap = { ...p, time:now };
        wake(start.background);
      }
    }
    start = null;
  }
  ['pointerup','pointercancel','lostpointercapture'].forEach(type => frame.addEventListener(type, finish));
  window.addEventListener('resize', reset);
  return {
    reset,
    refit: () => render(scale, x, y),
    zoomAtCenter: next => zoomAt({x:0,y:0}, next),
    zoomAtPointer: (event, next) => zoomAt(point(event), next),
    pan: (dx, dy) => render(scale, x + dx, y + dy),
  };
}
