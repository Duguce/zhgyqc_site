import { createSecrets } from '../core/secrets.mjs';
import { secrets } from '../core/actions.mjs';
import { cityDay, festival, meet, traits } from '../core/memory.mjs';

// The clock follows the same city as the scene. Beijing is the offline default.
export function arrive(root, signal) {
  const dialog = root.querySelector('dialog');
  const params = PREVIEW ? new URLSearchParams(location.search) : null;
  const demo = params?.has('xiaoman') && ['welcome', 'holiday', 'idle', 'weather', 'trait'].some(k => params.has(k));
  const sample = name => demo ? params.get(name) : null;
  const offset = () => Number(document.querySelector('.weather-layer')?.dataset.utcOffset ?? 28800);
  const day = () => cityDay(Date.now(), offset());
  let storage;
  try { if (!demo) storage = localStorage; } catch { /* Private browsing. */ }
  const memory = meet(storage, day());
  const preview = sample('trait');
  const preset = traits.includes(preview) ? traits.map(name => +(name === preview)) : null;
  const scores = () => preset || memory.scores;
  const welcome = sample('welcome') || (preset ? 'wave' : memory.welcome);
  const events = createSecrets(Math.random, () => {
    const hour = (Date.now() / 3600000 + offset() / 3600) % 24;
    return hour >= 22 || hour < 5;
  });
  let motion, loading, extras, request, retry = 0, retryAt = 0;
  let accent, accentStart, prior, previousHello;
  function load(rig, time) {
    if (request || signal.aborted || time < retryAt) return;
    const url = EXTRAS + (retry ? '?retry=' + retry : '');
    request = import(url).then(module => {
      if (!signal.aborted) extras = module.createExtras(rig);
    }).catch(() => { retry++; request = null; retryAt = time + 15; });
  }
  function enhance() {
    if (loading) return;
    const url = CHARACTER;
    loading = import(url).then(module => {
      if (!signal.aborted) motion = module.character(root, scores, signal);
    }).catch(() => {});
  }
  if (!dialog.hasAttribute('data-still')) enhance();
  const level = () => sample('welcome') === 'best' ? 4 : memory.level;
  let attire, season, timer, cancelled = false;
  let date = day(), night, snow, spring;
  function refresh() {
    clearTimeout(timer);
    if (document.hidden || signal.aborted) return;
    const today = day();
    const next = sample('holiday') ?? festival(today);
    if (date !== today) {
      date = today;
      memory.observe(today);
    }
    if (dialog.dataset.period === 'night' && night !== today) {
      night = today;
      memory.observe(today, 'night');
    }
    if (dialog.dataset.sky === 'snow' && snow !== today) {
      snow = today;
      memory.observe(today, 'snow');
    }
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

  let previous;
  function note(s, snack, still) {
    if (still) {
      cancelled = true;
      delete dialog.dataset.greeting;
      attire?.hide();
      motion?.hide();
      extras?.clear();
      accent = null;
    }
    if (!still && s.action === 'blossoms' && s.time - s.start >= 2.73 && spring !== date) {
      spring = date;
      memory.observe(date, 'blossom');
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
    enhance();
    if ((s.action && s.action !== 'fly') || s.time > 3.98) cancelled = true;
    const hello = cancelled || s.action || s.time < 1.5 ? '' :
      (attire && welcome !== 'anniversary' ? season : level() === 4 && welcome === 'wave' ? 'best' : welcome);
    if (greeting !== hello) {
      greeting = hello;
      if (hello) dialog.dataset.greeting = hello;
      else delete dialog.dataset.greeting;
    }
    motion?.pose(s, controls, rig, hello, level());
    events.weather(s);
    if (prior !== s.turn || previousHello !== hello) {
      prior = s.turn;
      previousHello = hello;
      accent = events.accent(hello || s.action, s.time);
      accentStart = s.time;
    }
    if (accent && s.time - accentStart >= secrets[accent]) accent = null;
    const clip = Object.hasOwn(secrets, s.action) ? s.action : accent;
    if (clip || Object.hasOwn(secrets, sample('idle'))) load(rig, s.time);
    extras?.pose(s, controls, clip, s.time - (accent ? accentStart : s.start));
  }
  function draw(s, rig) {
    motion?.draw(s, rig);
    attire?.draw(s, greeting, rig);
    extras?.draw();
  }
  return { refresh, note, interact, pose, draw, events, snack: memory.snack, sample: sample('idle'),
    pick: (pool, random, feeling) => motion?.pick(pool, random, feeling),
    get reunion() { return ['bound', 'reunion', 'anniversary'].includes(welcome); },
    get drowsy() { return 12 * scores()[3]; },
    get touch() { return motion?.touch; }
  };
}
