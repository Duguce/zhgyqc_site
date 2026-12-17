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

export function meet(storage, today) {
  let record = read(storage);
  const gap = record ? today - record.last : -1;
  const welcome = gap < 0 ? '' : gap >= 30 ? 'reunion' : gap >= 7 ? 'bound' : gap ? 'wag' : 'wave';
  record ??= { first: today, last: today, visits: 1, active: 0, days: 0,
    pats: 0, feeds: 0, discoveries: 0, snack: '' };

  function save(day) {
    if (day > record.last) {
      record.last = day;
      record.visits++;
    }
    try { storage?.setItem(key, JSON.stringify(record)); } catch { storage = null; }
  }
  save(today);

  function note(action, day, snack = '') {
    if (!['pet', 'feed', 'shy', 'play', 'tumble'].includes(action)) return;
    // Another tab may have recorded today's first interaction.
    record = read(storage) || record;
    if (day > record.active && day >= record.last) {
      record.days++;
      record.active = day;
    }
    if (action === 'pet' || action === 'shy') record.pats++;
    if (action === 'feed') {
      record.feeds++;
      record.snack = snack;
    }
    record.discoveries |= { shy: 1, play: 2, tumble: 4 }[action] || 0;
    save(day);
  }

  return { welcome, note, get level() { return bond(record.days); }, get snack() { return record.snack; } };
}
