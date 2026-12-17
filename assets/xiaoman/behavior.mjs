import { duration, episodes, scenes, secrets, transition } from './actions.mjs';
import { createRoutines } from './routines.mjs';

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
    time: 0, start: 0, turn: 0, source: '', action: '', weather: conditions(), gaze: [0, 0], look: [0, 0],
    rest: 0, curl: 0, held: 0, sway: 0, trail: 0,
    vertical: 0, impact: 0, wind: 0, snow: 0, rain: 0
  };
  let touched = 0, next = 4 + random() * 3, lastIdle = '', waiting = '';
  let speed = 0, vertical = 0, lastDrag = 0;
  const cooldown = new Map();
  const routines = createRoutines(random);

  const act = (name, source) => transition(state, name, source);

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
    waiting = '';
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
    const stories = state.stage?.episodes(w) || [];
    const seasonal = accents(w).concat(stories).filter(ready);
    const preview = !lastIdle && state.days?.sample;
    const sample = preview && (common.includes(preview) ||
      (state.stage && (Object.hasOwn(episodes, preview) || Object.hasOwn(scenes, preview) || Object.hasOwn(secrets, preview))));
    const pool = seasonal.length && (!lastIdle || random() < .65) ? seasonal : common.filter(ready);
    // Re-evaluate conditions before starting a scene that just finished loading.
    const pending = sample ? preview : (seasonal.includes(waiting) && waiting) ||
      (state.stage && state.days?.events?.idle(state));
    if (pending || pool.length) {
      const choice = pending || state.days?.pick?.(pool, random, state.feeling) ||
        pool[Math.floor(random() * pool.length)];
      const needsProps = stories.includes(choice) || Object.hasOwn(scenes, choice);
      if (needsProps && state.stage?.prepare?.() === false) {
        if (waiting !== choice) {
          waiting = choice;
          next = time + .4;
          return;
        }
        lastIdle = 'tilt';
      } else lastIdle = choice;
      waiting = '';
      act(lastIdle, 'idle');
      cooldown.set(lastIdle, time + (lastIdle === 'sneeze' ? 55 : common.includes(lastIdle) ? 24 : 22));
    }
    next = time + (8 + random() * 6) * (w.night || w.hot ? 1.45 : 1);
  }

  function tick(dt, edge) {
    state.time += dt;
    const { time, start, action, weather } = state;
    if (action && time - start >= duration[action]) {
      const follow = state.stage && (state.days?.events?.after(state) || routines.finish(state));
      if (follow && (follow === 'yawn' || follow === 'twirl' || state.stage.prepare?.() !== false)) {
        act(follow, follow === 'yawn' ? 'direct' : 'idle');
        next = time + duration[follow] + 4;
      } else act(action === 'yawn' ? 'sleep' : '');
    }
    const response = state.stage?.react(state, state.source === 'idle' || state.source === 'page');
    if (response && act(response, 'pointer')) {
      waiting = '';
      touched = time;
      next = time + 6;
    }
    const cue = state.stage?.cue?.(state);
    if (cue && act(cue, 'page')) {
      waiting = '';
      touched = time;
      next = time + duration[cue] + 4;
    }
    if (!state.action) {
      const remaining = (weather.night ? 50 : 90) - (state.days?.drowsy || 0) - (time - touched);
      const bedtime = state.stage && routines.beforeSleep(state, remaining);
      if (remaining <= 0) act('yawn');
      else if (bedtime && state.stage.prepare?.() !== false) act(bedtime, 'idle');
      else if (time >= next && remaining > 6) idle(edge);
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
