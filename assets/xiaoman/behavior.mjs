// Time is measured in visible seconds. A hidden tab never ages the companion.
const duration = {
  fly: 1.5, wag: 2.6, spread: 2.65, tilt: 2.3, blink: 1.35, breath: 3.6,
  curious: 1.8, happy: 1.15, land: .6, yawn: 4, wake: 1.5, pet: 2.35, feed: 2.6,
  groom: 3.8, scarf: 3.1, inspect: 3.4, tail: 3.1, scan: 3.6, dream: 3.8, sneeze: 2.4,
  tumble: 2.7, play: 1.9, shy: 2.6, catch: 2.7, shelter: 3, stretch: 2.8, moon: 3.4,
  petal: 3.8, leaf: 3.6, fan: 3.2, hug: 3.5, wipe: 2.3, shake: 1.4, flake: 3.5
};

const limit = n => Math.max(-1, Math.min(1, n));

export function conditions({ sky, period, season, temperature, tone, flow, intensity, sun } = {}) {
  const c = temperature == null || temperature === '' ? NaN : Number(temperature);
  return {
    wind: limit(+flow || 0), wet: Math.max(0, limit(+intensity || 0)),
    light: limit((Number(sun ?? .5) - .5) * 2 || 0),
    thaw: Number.isFinite(c) ? Math.max(0, limit((c + 6) / 10)) : .5,
    dawn: period === 'day' && +sun < .1, freezing: c <= -5,
    night: period === 'night', clear: sky === 'clear', rain: sky === 'rain', snow: sky === 'snow',
    fog: sky === 'fog', cloudy: sky === 'clouds' || sky === 'overcast',
    cold: Number.isFinite(c) ? c <= 6 : tone === 'cool', hot: c >= 30, season
  };
}

function accents(w) {
  if (w.snow) return w.wet > 0 && w.wet < .5 ? ['catch', 'flake'] : ['flake', 'hug'];
  if (w.rain) {
    if (w.wet >= .65) return ['shelter', 'shake'];
    return w.wet ? ['catch', 'blink'] : ['shake', 'blink'];
  }
  if (w.fog) return ['tilt', 'blink'];
  if (w.hot) return ['fan', 'wipe'];
  if (w.cold) return ['hug'];
  if (!w.cloudy && w.night) return ['moon'];
  if (w.dawn) return ['stretch'];
  return { spring: ['petal'], summer: ['fan'], autumn: ['leaf'], winter: ['hug'] }[w.season] || [];
}

export function createBehavior(random = Math.random) {
  const state = {
    time: 0, start: 0, action: '', weather: conditions(), gaze: [0, 0], look: [0, 0],
    rest: 0, curl: 0, held: 0, sway: 0, trail: 0,
    vertical: 0, impact: 0, wind: 0, snow: 0, rain: 0
  };
  let touched = 0, next = 4 + random() * 3, lastIdle = '', speed = 0, vertical = 0, lastDrag = 0;
  const cooldown = new Map();

  function act(name) {
    state.action = name;
    state.start = state.time;
  }

  function interact(event, vx = 0, vy = 0) {
    const { time, action } = state;
    if (event === 'menu') {
      if (action !== 'sleep' && action !== 'yawn') act('menu');
    } else if (event === 'close') {
      if (action === 'menu') act('');
    } else if (['pet', 'feed', 'yawn', 'wake', 'play', 'shy'].includes(event)) {
      act(event);
    } else if (event === 'near') {
      if (action || time < (cooldown.get('curious') || 0)) return;
      cooldown.set('curious', time + 5);
      act('curious');
    } else if (event === 'tap') {
      if (action === 'drag' || action === 'wake' || action === 'happy') return;
      act(action === 'sleep' || action === 'yawn' ? 'wake' : 'happy');
    } else if (event === 'drag') {
      if (action !== 'drag') act('drag');
      speed = limit(vx / 1100);
      vertical = limit(vy / 1100);
      lastDrag = time;
      if (action === 'drag') return;
    } else if (event === 'drop' || event === 'tumble') {
      state.impact = time - lastDrag < .1 ? Math.max(0, vertical) + .25 * Math.abs(speed) : 0;
      act(event === 'drop' ? 'land' : 'tumble');
    } else if (event === 'move') {
      act('');
    }
    touched = time;
    next = time + 5 + random() * 5;
  }

  function idle(edge) {
    const { time, weather: w } = state;
    const common = ['wag', 'tilt', 'breath'];
    if (state.days) common.push('groom', 'scarf', 'inspect', 'tail', 'scan', 'stretch', 'dream', 'sneeze');
    if (!edge && !w.rain && !w.snow && !w.night && !w.hot && !w.cloudy) common.push('spread');
    const ready = name => name !== lastIdle && time >= (cooldown.get(name) || 0);
    if (state.stage) common.push('preen');
    const seasonal = accents(w).concat(state.stage?.episodes(w) || []).filter(ready);
    const pool = seasonal.length && (!lastIdle || random() < .65) ? seasonal : common.filter(ready);
    const preview = !lastIdle && state.days?.sample;
    if (preview && (common.includes(preview) || Number.isFinite(state.stage?.durations[preview]))) {
      pool.splice(0, pool.length, preview);
    }
    if (pool.length) {
      lastIdle = pool[Math.floor(random() * pool.length)];
      act(lastIdle);
      cooldown.set(lastIdle, time + (lastIdle === 'sneeze' ? 55 : common.includes(lastIdle) ? 24 : 22));
    }
    next = time + (8 + random() * 6) * (w.night || w.hot ? 1.45 : 1);
  }

  function tick(dt, edge) {
    state.time += dt;
    const { time, start, action, weather } = state;
    if (time - start >= (duration[action] ?? state.stage?.durations[action] ?? Infinity)) {
      act(action === 'yawn' ? 'sleep' : '');
    }
    const response = state.stage?.react(state, state.action === lastIdle);
    if (response) {
      act(response);
      touched = time;
      next = time + 6;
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
    const moving = held && time - lastDrag < .09;
    state.sway = ease(state.sway, moving ? speed : 0, 13);
    state.vertical = ease(state.vertical, moving ? vertical : 0, 11);
    state.wind = ease(state.wind, weather.wind, 2.5);
    state.rain = ease(state.rain, weather.rain ? .45 + .55 * weather.wet : 0, 3);
    // A jump or a shake sheds the snow. Wet snow builds up less and melts faster.
    const shedding = state.action === 'happy' || state.action === 'play' || held ||
      (state.action === 'flake' && time - state.start > 2.18);
    const depth = weather.snow ? (.55 + .45 * weather.wet) * (1 - .65 * weather.thaw) : 0;
    state.snow = ease(state.snow, shedding ? 0 : depth,
      shedding ? 16 : depth > state.snow ? .26 + .26 * weather.wet : .35 + weather.thaw);
    state.trail = ease(state.trail, state.sway, 7);
  }

  return { state, tick, interact, act };
}
