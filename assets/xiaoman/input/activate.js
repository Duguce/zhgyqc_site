export function activate(load, listen, dock, interact, active) {
  // A touch-only visit never needs the cursor recognizer. Preserve the start
  // of the first gesture on a cold cache, without retaining a pointer history.
  let tracking;
  const points = [];
  const hover = load(HOVER, module => {
    tracking = module.track(dock, interact);
    for (const point of points) tracking.move(...point);
    points.length = 0;
  });
  function leave() { points.length = 0; tracking?.leave(); }
  listen(window, 'pointermove', e => {
    if (!active() || e.pointerType !== 'mouse' || e.buttons) return;
    if (tracking) tracking.move(e.clientX, e.clientY, e.timeStamp);
    else {
      if (points.length === 64) points.shift();
      points.push([e.clientX, e.clientY, e.timeStamp]);
      hover();
    }
  });
  listen(document.documentElement, 'pointerleave', () => { points.length = 0; tracking?.depart(); });
  listen(window, 'blur', leave);
  return { leave, get current() { return tracking; } };
}
