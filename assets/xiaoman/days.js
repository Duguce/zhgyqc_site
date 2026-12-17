import { cityDay, festival, meet } from './memory.mjs';
import { gestures } from './gestures.js';

// The clock follows the same city as the scene. Beijing is the offline default.
export function arrive(root, signal) {
  const dialog = root.querySelector('dialog');
  const params = PREVIEW ? new URLSearchParams(location.search) : null;
  const demo = params?.has('xiaoman') && ['welcome', 'holiday', 'idle', 'weather'].some(k => params.has(k));
  const sample = name => demo ? params.get(name) : null;
  const offset = () => Number(document.querySelector('.weather-layer')?.dataset.utcOffset ?? 28800);
  const day = () => cityDay(Date.now(), offset());
  let storage;
  try { if (!demo) storage = localStorage; } catch { /* Private browsing. */ }
  const memory = meet(storage, day());
  const welcome = sample('welcome') || memory.welcome;
  const level = () => sample('welcome') === 'best' ? 4 : memory.level;
  let attire, season, timer, cancelled = false;
  function refresh() {
    clearTimeout(timer);
    if (document.hidden || signal.aborted) return;
    const today = day();
    const next = sample('holiday') ?? festival(today);
    timer = setTimeout(refresh, (today + 1) * 86400000 - offset() * 1000 - Date.now() + 100);
    if (season === next) return;
    attire?.remove();
    attire = null;
    season = next;
    delete dialog.dataset.holiday;
    if (next !== 'christmas' && next !== 'newyear') return;
    const url = HOLIDAY;
    import(url).then(module => {
      if (!signal.aborted && season === next && !attire) {
        attire = module.dress(root, next);
        dialog.dataset.holiday = next;
      }
    }).catch(() => { season = ''; });
  }
  signal.addEventListener('abort', () => clearTimeout(timer));
  document.addEventListener('visibilitychange', refresh, { signal });
  refresh();

  let previous, lastStart;
  function note(s, snack, still) {
    if (still) {
      cancelled = true;
      delete dialog.dataset.greeting;
      attire?.hide();
    }
    if (s.action === previous && s.start === lastStart) return;
    previous = s.action;
    lastStart = s.start;
    memory.note(s.action, day(), snack);
  }

  const motion = gestures();
  let greeting;
  function interact(event, s, height) {
    if (event !== 'near') cancelled = true;
    motion.input(event, s, height);
  }
  function pose(s, controls, rig) {
    if ((s.action && s.action !== 'fly') || s.time > 3.98) cancelled = true;
    const hello = cancelled || s.action || s.time < 1.5 ? '' :
      (attire ? season : level() === 4 && welcome === 'wave' ? 'best' : welcome);
    if (greeting !== hello) {
      greeting = hello;
      if (hello) dialog.dataset.greeting = hello;
      else delete dialog.dataset.greeting;
    }
    motion.pose(s, controls, rig, hello, level());
  }
  function draw(s, rig) {
    motion.draw(s, rig);
    attire?.draw(s, greeting, rig);
  }
  return { refresh, note, interact, pose, draw, snack: memory.snack, sample: sample('idle') };
}
