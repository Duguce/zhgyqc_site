// Time is measured in visible seconds. A hidden tab never ages the companion.
const duration = {
  fly: 1.5, wag: 2.6, spread: 2.65, tilt: 2.3, blink: 1.35, breath: 3.6,
  curious: 1.8, happy: 1.15, land: .6, yawn: 4, wake: 1.5,
  petal: 3.8, leaf: 3.6, fan: 3.2, hug: 3.5, wipe: 2.3, shake: 1.4, flake: 3.5
};

export function conditions({ sky, period, season, temperature, tone } = {}) {
  const c = temperature == null || temperature === '' ? NaN : Number(temperature);
  return {
    night: period === 'night', rain: sky === 'rain', snow: sky === 'snow',
    fog: sky === 'fog', cloudy: sky === 'clouds' || sky === 'overcast',
    cold: Number.isFinite(c) ? c <= 6 : tone === 'cool', hot: c >= 30, season
  };
}

function accents(w) {
  if (w.snow) return ['flake', 'hug'];
  if (w.rain) return ['shake', 'blink'];
  if (w.fog) return ['tilt', 'blink'];
  if (w.hot) return ['fan', 'wipe'];
  if (w.cold) return ['hug'];
  return { spring: ['petal'], summer: ['fan'], autumn: ['leaf'], winter: ['hug'] }[w.season] || [];
}

export function createBehavior(random = Math.random) {
  const state = {
    time: 0, start: 0, action: '', weather: conditions(), gaze: [0, 0], look: [0, 0],
    rest: 0, curl: 0, held: 0, sway: 0, trail: 0
  };
  let touched = 0, next = 4 + random() * 3, lastIdle = '', speed = 0, lastDrag = 0;
  const cooldown = new Map();

  function act(name) {
    state.action = name;
    state.start = state.time;
  }

  function interact(event, velocity = 0) {
    const { time, action } = state;
    if (event === 'near') {
      if (action || time < (cooldown.get('curious') || 0)) return;
      cooldown.set('curious', time + 5);
      act('curious');
    } else if (event === 'tap') {
      if (action === 'drag' || action === 'wake' || action === 'happy') return;
      act(action === 'sleep' || action === 'yawn' ? 'wake' : 'happy');
    } else if (event === 'drag') {
      if (action !== 'drag') act('drag');
      speed = Math.max(-1, Math.min(1, velocity / 1100));
      lastDrag = time;
      if (action === 'drag') return;
    } else if (event === 'drop') {
      act('land');
    } else if (event === 'move') {
      act('');
    }
    touched = time;
    next = time + 5 + random() * 5;
  }

  function idle(edge) {
    const { time, weather: w } = state;
    const common = ['wag', 'tilt', 'breath'];
    if (!edge && !w.rain && !w.snow && !w.night && !w.hot && !w.cloudy) common.push('spread');
    const ready = name => name !== lastIdle && time >= (cooldown.get(name) || 0);
    const seasonal = accents(w).filter(ready);
    const pool = seasonal.length && (!lastIdle || random() < .65) ? seasonal : common.filter(ready);
    if (pool.length) {
      lastIdle = pool[Math.floor(random() * pool.length)];
      act(lastIdle);
      cooldown.set(lastIdle, time + (common.includes(lastIdle) ? 12 : 22));
    }
    next = time + (8 + random() * 6) * (w.night || w.hot ? 1.45 : 1);
  }

  function tick(dt, edge) {
    state.time += dt;
    const { time, start, action, weather } = state;
    if (action in duration && time - start >= duration[action]) {
      act(action === 'yawn' ? 'sleep' : '');
    }
    if (!state.action) {
      const quiet = time - touched;
      if (quiet >= (weather.night ? 50 : 90)) act('yawn');
      else if (time >= next) idle(edge);
    }
    const ease = (value, goal, rate) => Math.abs(goal - value) < .0001
      ? goal : value + (goal - value) * (1 - Math.exp(-dt * rate));
    const sleeping = state.action === 'sleep';
    const held = state.action === 'drag';
    const resting = sleeping || time - touched > (weather.night ? 14 : 25);
    state.rest = ease(state.rest, +resting, resting ? 2 : 9);
    state.curl = ease(state.curl, +sleeping, sleeping ? 2.6 : 7);
    state.held = ease(state.held, +held, 16);
    state.sway = ease(state.sway, held && time - lastDrag < .09 ? speed : 0, 13);
    state.trail = ease(state.trail, state.sway, 7);
  }

  return { state, tick, interact, act };
}
