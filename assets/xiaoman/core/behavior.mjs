import { duration, episodes, scenes, secrets, transition } from './actions.mjs';
import { createRoutines } from './routines.mjs';

import { createController } from './controller.mjs';
export { conditions } from './weather.mjs';

export function createBehavior(random = Math.random) {
  const controller = createController();
  controller.enable((...args) => schedule(...args, random));
  return controller;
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
  if (w.term === 'xiaoman' && !w.night) return ['twirl', 'fan'];
  return { spring: ['petal'], summer: ['fan'], autumn: ['leaf'], winter: ['hug'] }[w.season] || [];
}

export function schedule(state, drag, cooldown, random = Math.random) {
  const recent = [];
  let touched = state.start, next = touched + 4 + random() * 3, lastIdle = '', waiting = '';
  const routines = createRoutines(random);
  const act = (name, source) => transition(state, name, source);
  function touch() {
    waiting = '';
    touched = state.time;
    next = touched + 5 + random() * 5;
  }

  function idle(edge) {
    const { time, weather: w } = state;
    const common = ['wag', 'tilt', 'breath'];
    if (state.days) common.push('groom', 'scarf', 'inspect', 'tail', 'scan', 'stretch', 'dream', 'sneeze');
    if (!edge && !w.rain && !w.snow && !w.night && !w.hot && !w.cloudy) common.push('spread');
    if (state.days && state.feeling?.trust > .34 && !w.hot) common.push('hug');
    const ready = name => !recent.includes(name) && time >= (cooldown.get(name) || 0);
    if (state.stage) common.push('preen');
    const stories = state.stage?.episodes(w) || [];
    const seasonal = accents(w).concat(stories).filter(ready);
    const preview = !lastIdle && state.days?.sample;
    const sample = preview && (common.includes(preview) || seasonal.includes(preview) ||
      (state.stage && (Object.hasOwn(episodes, preview) || Object.hasOwn(scenes, preview) || Object.hasOwn(secrets, preview))));
    const pool = seasonal.length && (!lastIdle || random() < .65) ? seasonal : common.filter(ready);
    // Re-evaluate conditions before starting a scene that just finished loading.
    const queued = seasonal.includes(waiting) || (common.includes(waiting) && ready(waiting));
    const pending = sample ? preview : (queued && waiting) ||
      (state.stage && state.days?.events?.idle(state));
    if (pending || pool.length) {
      const choice = pending || state.days?.pick?.(pool, random, state.feeling, w) ||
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
      recent.push(lastIdle);
      if (recent.length > 2) recent.shift();
      act(lastIdle, 'idle');
      cooldown.set(lastIdle, time + (lastIdle === 'sneeze' ? 55 : common.includes(lastIdle) ? 24 : 22));
    }
    next = time + (8 + random() * 6) * (w.night ? 1.45 : 1 + .55 * Math.max(0, w.warmth - .3));
  }

  function tick(dt, edge) {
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
    const moving = held && time - drag.lastDrag < .09;
    state.sway = ease(state.sway, moving ? drag.speed : 0, 13);
    state.vertical = ease(state.vertical, moving ? drag.vertical : 0, 11);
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

  return { tick, touch, act };
}
