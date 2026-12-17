// Dates are city calendar days. Never retain individual timestamps or pointer data.
const key = 'xiaoman.memory.v1';
const dayMs = 86400000;
export function cityDay(now, offset) {
  return Math.floor((now + offset * 1000) / dayMs);
}

export function festival(day) {
  const date = new Date(day * dayMs);
  const md = (date.getUTCMonth() + 1) * 100 + date.getUTCDate();
  if (md >= 1224 && md <= 1226) return 'christmas';
  if (md === 1231 || md === 101) return 'newyear';
  return '';
}

export function bond(days) {
  return [2, 4, 8, 15].filter(min => days >= min).length;
}

function read(storage) {
  if (!storage) return;
  try {
    const m = JSON.parse(storage.getItem(key));
    if (m && ['first', 'last', 'visits', 'active', 'days', 'pats', 'feeds', 'discoveries']
      .every(k => Number.isSafeInteger(m[k]) && m[k] >= 0)
        && m.first <= m.last && m.active <= m.last && m.days <= m.visits
        && m.visits <= m.last - m.first + 1 && typeof m.snack === 'string') return m;
  } catch { /* Private browsing or a corrupt record. */ }
}

export const traits = ['affectionate', 'foodie', 'playful', 'sleepy', 'curious'];
const evidence = {
  pet: 0, shy: 0, nuzzle: 0, feed: 1, play: 2, swat: 2, circle: 2,
  tail: 4, spread: 4, sneeze: 4, startle: 4, tumble: 4
};
const memories = ['snow', 'blossom', 'newYear', 'discovery', 'hundred', 'anniversary'];

function anniversary(first, day) {
  const then = new Date(first * dayMs), now = new Date(day * dayMs);
  const year = now.getUTCFullYear();
  if (year <= then.getUTCFullYear()) return false;
  const month = then.getUTCMonth();
  // A leap-day companion celebrates on February 28 in ordinary years.
  const date = Math.min(then.getUTCDate(), new Date(Date.UTC(year, month + 1, 0)).getUTCDate());
  return month === now.getUTCMonth() && date === now.getUTCDate();
}

function normalize(m) {
  // Extend v1 in place. Old totals cannot tell us how recent an interaction was.
  m.streak = Number.isSafeInteger(m.streak) && m.streak > 0 ? m.streak : 1;
  m.seen = (m.seen | 0) & 31;
  m.scores = traits.map((_, i) => {
    const n = m.scores?.[i];
    return Number.isFinite(n) && n > 0 ? Math.min(1, n) : 0;
  });
  const dates = {};
  for (const id of memories) {
    const day = m.dates?.[id];
    if (Number.isSafeInteger(day) && day >= m.first && day <= m.last) dates[id] = day;
  }
  m.dates = dates;
  return m;
}

// Read-only views such as the local Nest never advance the city calendar.
export function rememberedTraits() {
  let record;
  try { record = read(localStorage); } catch { /* Storage may be blocked. */ }
  return normalize(record || {}).scores;
}

export function meet(storage, today) {
  let record = read(storage);
  const gap = record ? today - record.last : -1;
  record = normalize(record ?? { first: today, last: today, visits: 1, active: 0, days: 0,
    pats: 0, feeds: 0, discoveries: 0, snack: '' });

  function remember(id, day) {
    if (record.dates[id] != null) return false;
    record.dates[id] = day;
    return true;
  }
  function advance(day) {
    const elapsed = day - record.last;
    if (elapsed <= 0) return;
    record.streak = elapsed === 1 ? record.streak + 1 : 1;
    record.last = day;
    record.visits++;
    record.scores = record.scores.map(n => n * .94 ** elapsed);
    record.seen = 0;
  }
  function learn(i) {
    // At most one contribution to each trait per city day.
    if (record.seen & (1 << i)) return false;
    record.seen |= 1 << i;
    record.scores[i] += .25 * (1 - record.scores[i]);
    return true;
  }
  function save() {
    const date = new Date(record.last * dayMs);
    if (date.getUTCMonth() === 0 && date.getUTCDate() === 1) remember('newYear', record.last);
    if (record.visits >= 100) remember('hundred', record.last);
    if (anniversary(record.first, record.last)) remember('anniversary', record.last);
    try { storage?.setItem(key, JSON.stringify(record)); } catch { storage = null; }
  }
  advance(today);
  save();
  const welcome = gap < 0 ? '' : gap === 0 ? 'wave' : anniversary(record.first, today) ? 'anniversary'
    : gap >= 30 ? 'reunion' : gap >= 7 ? 'bound' : record.streak >= 3 ? 'close' : 'wag';

  function update(day) {
    const latest = read(storage);
    if (latest) record = normalize(latest);
    if (day < record.last) return false;
    advance(day);
    return true;
  }

  function observe(day, event) {
    if (!update(day)) return;
    if (event === 'night') learn(3);
    else if (event === 'snow' || event === 'blossom') remember(event, day);
    save();
  }

  function note(action, day, snack = '') {
    if (!Object.hasOwn(evidence, action) || !update(day)) return;
    if (day > record.active) {
      record.days++;
      record.active = day;
    }
    if (action === 'pet' || action === 'shy') record.pats++;
    if (action === 'feed') {
      record.feeds++;
      record.snack = snack;
    }
    learn(evidence[action]);
    const bit = { shy: 1, play: 2, tumble: 4, swat: 8, circle: 16, nuzzle: 32,
      tail: 64, spread: 128, sneeze: 256, startle: 512 }[action];
    if (bit) {
      record.discoveries |= bit;
      remember('discovery', day);
    }
    save();
  }

  return { welcome, note, observe, get level() { return bond(record.days); },
    get snack() { return record.snack; }, get scores() { return record.scores; } };
}
