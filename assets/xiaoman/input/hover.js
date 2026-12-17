import { pointerGestures } from './pointer.mjs';

export function track(dock, interact) {
  const pointer = pointerGestures();
  const bound = n => Math.max(-1, Math.min(1, n / 175));
  let target = [0,0], nearby = false;
  function move(x, y, ms) {
    const dx = x - dock.point.x, dy = y - dock.point.y + dock.size / 2;
    pointer.point(dx / dock.size, dy / dock.size, ms, dock.point.x < innerWidth / 2);
    target = [bound(dx), bound(dy)];
    const distance = Math.hypot(dx, dy);
    if (!nearby && distance < 108) {
      nearby = true;
      interact('near');
    } else if (distance > 135) nearby = false;
  }
  function follow(state, aim, dt) {
    const tracking = !['fly', 'sleep', 'drag', 'yawn'].includes(state.action);
    for (let i = 0; i < 2; i++) {
      const goal = tracking ? (aim || target)[i] * (i === 0 && state.mirror ? -1 : 1) : 0;
      state.gaze[i] += (goal - state.gaze[i]) * (1 - Math.exp(-17 * dt));
      state.look[i] += (state.gaze[i] - state.look[i]) * (1 - Math.exp(-6.8 * dt));
    }
  }
  function reset() { target = [0,0]; nearby = false; }
  return {
    move, follow, get nearby() { return nearby; }, pointer,
    leave() { reset(); pointer.clear(); },
    depart() { reset(); pointer.depart(); }
  };
}
