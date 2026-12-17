import { cityDay, festival, meet } from '../core/memory.mjs';

// Use the site's UTC offset for day boundaries and holiday changes.
// The Studio never instantiates this adapter or touches visitor storage.
export function createCalendar(root, signal, offset, sample, storage, load) {
  const dialog = root.querySelector('dialog');
  const day = () => cityDay(Date.now(), offset());
  const memory = meet(storage, day());
  let attire, season, timer;
  let date = day(), night, snow, spring;
  let holiday, hearts;
  function dress() {
    if (holiday && !attire && (season === 'christmas' || season === 'newyear')) {
      attire = holiday.dress(root, season);
      dialog.dataset.holiday = season;
    }
  }
  const prepare = load(HOLIDAY, module => { holiday = module; dress();
    if (anniversary) hearts = module.anniversary(root); });
  const anniversary = (sample('welcome') || memory.welcome) === 'anniversary';
  if (anniversary) prepare();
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
    if (holiday) dress();
    else prepare();
  }
  signal.addEventListener('abort', () => clearTimeout(timer));
  document.addEventListener('visibilitychange', refresh, { signal });
  window.addEventListener('pageshow', event => {
    if (event.persisted) memory.observe(day());
  }, {signal});
  refresh();

  function observeBlossom() {
    if (spring === date) return;
    spring = date;
    memory.observe(date, 'blossom');
  }

  return {
    day, memory, refresh, observeBlossom,
    get outfit() { return attire ? season : ''; },
    hide() { attire?.hide(); hearts?.hide(); },
    draw(s, greeting, rig) {
      attire?.draw(s, greeting, rig);
      if (greeting === 'anniversary') hearts?.draw(s, rig);
      else hearts?.hide();
    }
  };
}
