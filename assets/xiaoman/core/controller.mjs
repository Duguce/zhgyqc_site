import { direct } from './actions.mjs';

const limit = n => Math.max(-1, Math.min(1, n));

export function createController() {
  const state = {
    time: 0, start: 0, turn: 0, source: '', action: '', weather: {
      wind: 0, light: 0, warmth: 0, wet: 0, thaw: .5, night: false, rain: false,
      snow: false, cold: false, fog: false, cloudy: false
    }, gaze: [0, 0], look: [0, 0],
    rest: 0, curl: 0, held: 0, sway: 0, trail: 0,
    vertical: 0, impact: 0, wind: 0, snow: 0, rain: 0
  };
  const drag = { speed: 0, vertical: 0, lastDrag: 0 };
  const cooldown = new Map();
  let schedule;
  function act(name, source = 'direct') {
    if (schedule) return schedule.act(name, source);
    if (state.action === 'drag' && name && name !== 'land' && name !== 'tumble') return false;
    state.action = name;
    state.source = name ? source : '';
    state.start = state.time;
    state.turn++;
    return true;
  }

  function interact(event, vx = 0, vy = 0) {
    const { time, action } = state;
    if (event === 'menu') {
      if (action !== 'sleep' && action !== 'yawn') act('menu');
    } else if (event === 'close') {
      if (action === 'menu') act('');
    } else if (['pet', 'feed', 'yawn', 'wake', 'play', 'shy', 'tail', 'spread'].includes(event)) {
      act(event);
    } else if (event === 'near') {
      if ((action && state.source !== 'page') || time < (cooldown.get('curious') || 0)) return;
      cooldown.set('curious', time + 5);
      act('curious', 'near');
    } else if (event === 'tap') {
      if (action === 'drag' || action === 'wake' || action === 'happy') return;
      act(action === 'sleep' || action === 'yawn' ? 'wake' : 'happy');
    } else if (event === 'drag') {
      if (action !== 'drag') act('drag', 'drag');
      drag.speed = limit(vx / 1100);
      drag.vertical = limit(vy / 1100);
      drag.lastDrag = time;
      if (action === 'drag') return;
    } else if (event === 'drop' || event === 'tumble') {
      state.impact = time - drag.lastDrag < .1 ? Math.max(0, drag.vertical) + .25 * Math.abs(drag.speed) : 0;
      act(event === 'drop' ? 'land' : 'tumble');
    } else if (event === 'move') {
      act('');
    }
    schedule?.touch();
  }

  function tick(dt, edge) {
    state.time += dt;
    if (schedule) schedule.tick(dt, edge);
    else if (state.time - state.start >= direct[state.action]) act(state.action === 'yawn' ? 'sleep' : '');
  }
  function enable(factory) {
    schedule ??= factory(state, drag, cooldown);
  }
  return { state, act, interact, tick, enable };
}
