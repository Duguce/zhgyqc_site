import { choose } from '../core/traits.mjs';
import { traits } from '../core/memory.mjs';
import { createCalendar } from './calendar.js';
export { watchWeather } from '../site/weather.js';

export function arrive(root, signal, offset, load) {
  const dialog = root.querySelector('dialog');
  const params = PREVIEW ? new URLSearchParams(location.search) : null;
  const demo = params?.has('xiaoman') && ['welcome', 'holiday', 'idle', 'weather', 'trait'].some(k => params.has(k));
  const sample = name => demo ? params.get(name) : null;
  let storage;
  try { if (!demo) storage = localStorage; } catch { /* Private browsing. */ }
  const calendar = createCalendar(root, signal, offset, sample, storage, load);
  const { memory, day, refresh } = calendar;
  let discoveries;
  const preview = sample('trait');
  const preset = traits.includes(preview) ? traits.map(name => +(name === preview)) : null;
  const scores = () => preset || memory.scores;
  const welcome = sample('welcome') || (preset ? 'wave' : memory.welcome);
  let motion, cancelled = false;
  function connect(create, discover) {
    motion ??= create(root, scores, signal);
    discoveries ??= discover(load, offset, sample('idle'));
  }
  const level = () => sample('welcome') === 'best' ? 4 : memory.level;

  let previous;
  function note(s, snack, still) {
    if (still) {
      cancelled = true;
      delete dialog.dataset.greeting;
      calendar.hide();
      discoveries?.clear();
    }
    if (!still && s.action === 'blossoms' && s.time - s.start >= 2.73) {
      calendar.observeBlossom();
    }
    if (s.turn === previous) return;
    previous = s.turn;
    if (s.source === 'direct' || s.source === 'pointer') memory.note(s.action, day(), snack);
  }

  let greeting;
  function interact(event, s, height) {
    if (event !== 'near') { cancelled = true; motion?.touch.cancel(); }
    motion?.input(event, s, height);
  }
  function pose(s, controls, rig) {
    if ((s.action && s.action !== 'fly') || s.time > 3.98) cancelled = true;
    const hello = cancelled || s.action || s.time < 1.5 ? '' :
      (calendar.outfit && welcome !== 'anniversary' ? calendar.outfit : level() === 4 && welcome === 'wave' ? 'best' : welcome);
    if (greeting !== hello) {
      greeting = hello;
      if (hello) dialog.dataset.greeting = hello;
      else delete dialog.dataset.greeting;
    }
    motion?.pose(s, controls, rig, hello, level());
    discoveries.pose(s, controls, rig, hello);
  }
  function draw(s, rig) {
    motion?.draw(s, rig);
    calendar.draw(s, greeting, rig);
    discoveries.draw();
  }
  return { connect, refresh, note, interact, pose, draw, get events() { return discoveries?.events; }, snack: memory.snack, sample: sample('idle'),
    pick: (pool, random, feeling, weather) => choose(pool, random, scores(), feeling, weather),
    get reunion() { return ['bound', 'reunion', 'anniversary'].includes(welcome); },
    get drowsy() { return 12 * scores()[3]; },
    get touch() { return motion?.touch; }
  };
}
