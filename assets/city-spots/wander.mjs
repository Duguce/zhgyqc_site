// Straight-line estimates only order candidates. Every accepted leg, including
// the trip home, requires a provider duration before it appears in an itinerary.
export const interests = {
  "古建筑": "古迹", "自然": "公园", "人文": "博物馆", "摄影": "风景名胜", "美食": "美食"
};
const budgets = {
  30: { stops: 1, visit: 8 }, 60: { stops: 2, visit: 13 },
  240: { stops: 4, visit: 34 }, 480: { stops: 6, visit: 50 }
};
const speeds = { walking: 1.2, riding: 3.8, driving: 7 };

export function distanceMeters(a, b) {
  const rad = Math.PI / 180;
  const x = (a.lng - b.lng) * Math.cos((a.lat + b.lat) * rad / 2);
  return Math.hypot(x, a.lat - b.lat) * 111195;
}

export function radiusFor({ minutes, mode, loop }) {
  return Math.min(25000, Math.round(minutes * 60 * speeds[mode] * (loop ? 0.32 : 0.57)));
}

// Unknown hours (including day-of-week restrictions) are not a promise of entry.
// Only reject an explicit closure or a simple daily range we can interpret.
function openDuring(place, arrival, stay) {
  const hours = String(place.businessHours || "").trim();
  if (/^(暂停营业|停业|已关闭|歇业|闭馆|休息)$/u.test(hours)) return false;
  const match = /^(\d{1,2}):(\d\d)\s*[-~至]\s*(\d{1,2}):(\d\d)$/.exec(hours);
  if (!match) return true;
  const open = +match[1] * 60 + +match[2], close = +match[3] * 60 + +match[4];
  const clock = (Math.floor(arrival / 60000) + 8 * 60) % 1440;
  const windowMinutes = (close - open + 1440) % 1440;
  return !windowMinutes || (clock - open + 1440) % 1440 + stay <= windowMinutes;
}

export function visitID(place) {
  return place.id ? "poi:" + place.id : "name:" + place.name;
}

// Footprints contain only confirmed public stops. Never save departure points,
// addresses, route geometries, device locations or unvisited surprises.
export function footprints() {
  const key = "city-spots.visits.v1";
  const seen = new Set();
  try {
    const ids = JSON.parse(localStorage.getItem(key));
    if (Array.isArray(ids)) for (const id of ids.slice(-300)) {
      if (typeof id === "string" && id.length <= 160) seen.add(id);
    }
  } catch { /* Use page memory when browser storage is blocked. */ }
  function persist() {
    try {
      if (seen.size) localStorage.setItem(key, JSON.stringify([...seen]));
      else localStorage.removeItem(key);
    } catch {
      try { localStorage.removeItem(key); } catch { /* Blocked storage. */ }
      return false;
    }
    return true;
  }
  return {
    seen,
    remember(place) {
      seen.add(visitID(place));
      if (seen.size > 300) seen.delete(seen.values().next().value);
      return persist();
    },
    forget() { seen.clear(); return persist(); }
  };
}

function shuffle(values, random) {
  const out = [...values];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function check(signal) {
  if (signal.aborted) throw new DOMException("已取消", "AbortError");
}

// A missing connection is local to a pair. Do not retry network timeouts,
// permission errors or a quota failure with every stop in the pool.
function checkFailure(error, signal) {
  check(signal);
  if (["AbortError", "TimeoutError", "MapServiceError"].includes(error.name)) throw error;
}

async function findStops(options, api, signal, random) {
  const { start, selected, seen, avoid } = options;
  const radius = radiusFor(options);
  const topics = selected.length ? selected : shuffle(Object.keys(interests), random).slice(0, 3);
  const candidates = [];
  let failure;
  for (const topic of topics) {
    check(signal);
    let found;
    try {
      found = await api.nearby(start, interests[topic], radius, signal);
    } catch (error) {
      checkFailure(error, signal);
      failure = error;
      continue;
    }
    for (const poi of found) {
      const travel = distanceMeters(start, poi);
      if (!(travel > 70 && travel <= radius) || !poi.name || (avoid && seen.has(visitID(poi)))) continue;
      if (candidates.some(other => visitID(other) === visitID(poi) || distanceMeters(other, poi) < 75)) continue;
      candidates.push({ ...poi, topic });
    }
  }
  if (!candidates.length) throw failure || new Error("附近没有合适的地点，试试延长时间或调整偏好。");
  return candidates;
}

function estimate(a, b, options) {
  return distanceMeters(a, b) * 1.3 / speeds[options.mode];
}

// Keep several coherent walks in play. A slower day gets more visiting time,
// not just a larger radius. Try different directions and avoid immediate returns.
function propose(pool, options, random) {
  const { start, minutes, loop, previous } = options;
  const { stops, visit } = budgets[minutes];
  const max = minutes * 60;
  const ranked = [];
  for (let attempt = 0; attempt < 10; attempt++) {
    const route = [start];
    let used = 0;
    while (route.length <= stops) {
      const last = route[route.length - 1];
      let best, cost = Infinity;
      for (const place of pool) {
        if (route.includes(place)) continue;
        const leg = estimate(last, place, options);
        const home = loop ? estimate(place, start, options) : 0;
        const total = used + leg + home + visit * 60;
        if (total > max * 1.15 && route.length > 1) continue;
        const penalty = (last.topic === place.topic ? 0.5 : 0) + (previous.has(visitID(place)) ? 1 : 0);
        const score = penalty + (leg + home / 3) * stops / max + random();
        if (score < cost) { cost = score; best = place; }
      }
      if (!best) break;
      used += estimate(last, best, options) + visit * 60;
      route.push(best);
    }
    ranked.push(route);
  }
  return ranked.sort((a, b) => b.length - a.length);
}

async function validate(route, options, getLeg, now) {
  const { minutes, loop } = options;
  const budget = minutes * 60;
  const end = loop ? [...route, route[0]] : route;
  const legs = [];
  const places = [{ ...route[0], stay: 0 }];
  let seconds = 0, meters = 0;
  for (let i = 1; i < end.length; i++) {
    const from = end[i - 1], to = end[i];
    const segment = await getLeg(from, to);
    if (!(segment?.seconds > 0 && segment.meters > 0)) return;
    legs.push({ from, to, segment, mode: options.mode });
    seconds += segment.seconds;
    meters += segment.meters;
    if (i < route.length) {
      const stay = budgets[minutes].visit;
      if (!openDuring(to, now + seconds * 1000, stay)) return;
      places.push({ ...to, stay });
      seconds += stay * 60;
    }
    if (seconds > budget) return;
  }
  return { places, legs, seconds, meters };
}

// Keep the other stops and their order when changing a single destination.
function replacements(pool, { previous, start, swap, current }, random) {
  const base = [start, ...current.places.slice(1)];
  return shuffle(pool.filter(p => !previous.has(visitID(p))), random).map(place => {
    const route = [...base];
    route[swap] = place;
    return route;
  });
}

export async function generateWalk(options, api, signal, random = Math.random, now = Date.now()) {
  const { current, minutes, swap } = options;
  const previous = new Set(current?.places.slice(1).map(visitID));
  const settings = { ...options, previous };
  const pool = swap ? current.pool : await findStops(settings, api, signal, random);
  check(signal);
  const routes = swap ? replacements(pool, settings, random) : propose(pool, settings, random);
  // Route cache is scoped to one operation. Replacements can reuse unchanged edges.
  const cache = new Map();
  const key = (a, b) => [a.lng, a.lat, b.lng, b.lat].join(",");
  if (swap) for (const leg of current.legs) cache.set(key(leg.from, leg.to), leg.segment);
  let remaining = budgets[minutes].stops * 2 + 5;
  let failure;
  async function getLeg(a, b) {
    check(signal);
    const id = key(a, b);
    if (cache.has(id)) return cache.get(id);
    if (!remaining) return;
    remaining--;
    let seg;
    try {
      seg = await api.route(a, b, options.mode, signal);
    } catch (error) {
      checkFailure(error, signal);
      failure = error;
    }
    check(signal);
    cache.set(id, seg);
    return seg;
  }
  // If streets or opening hours make a planned outing impractical, test shorter
  // prefixes as well as different nearby stops before giving up.
  if (!swap) {
    const nearest = pool.slice().sort((a, b) =>
      distanceMeters(options.start, a) - distanceMeters(options.start, b));
    const first = routes[0];
    const alternatives = [];
    for (let i = first.length - 1; i > 1; i--) alternatives.push(first.slice(0, i));
    // Keep enough of the query allowance for a near, short fall-back.
    routes.splice(2, 0, ...alternatives, [options.start, nearest[0]]);
    for (const place of nearest.slice(1)) routes.push([options.start, place]);
  }
  for (const route of routes) {
    if (current && route.length === current.places.length &&
        route.every((p, i) => visitID(p) === visitID(current.places[i]))) continue;
    const result = await validate(route, settings, getLeg, now);
    if (result) return { ...result, pool };
  }
  throw failure || new Error(swap ? "没有合适的替换地点，原路线已保留。" : current ?
    "暂时没有其他合适路线，试试调整偏好。" : "没有在时限内可达的路线，试试延长时间或更换出行方式。");
}
