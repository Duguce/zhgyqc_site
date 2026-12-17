// Let a short horizontal stroke reverse over the forehead before committing
// to a drag. Elsewhere the existing touch slop and native tap stay unchanged.
export function touchGestures(signal) {
  let pending;
  function cancel() {
    if (pending) clearTimeout(pending.timer);
    pending = null;
  }
  signal.addEventListener('abort', cancel);
  function begin(x, y, size, mirrored, interact) {
    const forehead = y < -.16 && Math.abs(x) < .32;
    const again = forehead && pending != null;
    cancel();
    const side = mirrored ? -x : x;
    const tap = y > .045 && y < .38 ?
      (side > .28 ? 'tail' : side < -.28 ? 'spread' : '') : '';
    if (!forehead && !tap) return;
    let peak = 0, rubbed = false;
    return {
      move(dx, dy) {
        if (!forehead || Math.abs(dx) > size * .4 || Math.abs(dy) > size * .17) return false;
        if (Math.abs(peak) >= 7 && (peak - dx) * Math.sign(peak) >= 7) rubbed = true;
        if (Math.abs(dx) > Math.abs(peak)) peak = dx;
        return rubbed || Math.abs(dx) >= 6;
      },
      end(dx, dy) {
        if (rubbed) return 'pet';
        if (Math.hypot(dx, dy) >= 9) return 'drag';
        if (tap) return tap;
        if (again) return 'shy';
        // Only forehead taps need a double-tap window. A new interaction,
        // navigation or dismissal always invalidates this pending tap.
        pending = { timer: setTimeout(() => {
          pending = null;
          if (!signal.aborted && !document.hidden) interact('tap');
        }, 280) };
        return 'pending';
      }
    };
  }
  return { begin, cancel };
}
