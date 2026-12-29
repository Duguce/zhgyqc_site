// Local speeds (km/h) only seed the search area and shortlist. Never display
// the estimates or compare a real journey with a straight-line estimate.
const speeds = { walking: 4.5, riding: 13, transit: 20, driving: 27 };

function km(a, b) {
  const dx = (a.lng - b.lng) * Math.cos((a.lat + b.lat) * Math.PI / 360);
  return 111.2 * Math.hypot(dx, a.lat - b.lat);
}

export function searchArea(origins) {
  // Give slower travellers less distance to cover.
  const weights = origins.map(({ mode }) => 1 / speeds[mode]);
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  const mean = key => origins.reduce((sum, o, i) => sum + o.place[key] * weights[i], 0) / total;
  const center = { lng: mean('lng'), lat: mean('lat') };
  const farthest = Math.max(...origins.map(o => km(center, o.place)));
  return { center, radius: Math.round(Math.max(1000, Math.min(6000, farthest * 600))) };
}

function metrics(times) {
  const total = times.reduce((sum, time) => sum + time, 0);
  const longest = Math.max(...times);
  const gap = longest - Math.min(...times);
  // Penalize the mean too, so equally long journeys do not win by default.
  return { total, longest, gap, balance: total / times.length + gap };
}

export function ranked(candidates, priority) {
  return [...candidates].sort((a, b) => a[priority] - b[priority] ||
    a.longest - b.longest || a.total - b.total || a.gap - b.gap);
}

export function shortlist(origins, places, priority) {
  const unique = [];
  for (const place of places) {
    if (!place?.name || !Number.isFinite(place.lng) || !Number.isFinite(place.lat) ||
        Math.abs(place.lng) > 180 || Math.abs(place.lat) > 90) continue;
    if (unique.some(p => (p.id && p.id === place.id) ||
        (p.name === place.name && km(p, place) < 0.05) || km(p, place) < 0.005)) continue;
    unique.push(place);
  }
  const estimates = unique.map(place => ({
    place, ...metrics(origins.map(o => km(o.place, place) / speeds[o.mode]))
  }));
  return ranked(estimates, priority).slice(0, 5).map(c => c.place);
}

export async function compareVenues(origins, venues, route, signal, progress) {
  const results = [];
  let completed = 0;
  let failure;
  // Sequential venues, two workers per venue. Stop asking about a venue
  // after a failed journey, never count a missing trip as zero minutes.
  for (const place of venues) {
    const segments = [];
    let i = 0;
    let failed = false;
    async function worker() {
      while (!failed && i < origins.length) {
        signal.throwIfAborted();
        const index = i++;
        const origin = origins[index];
        try {
          const here = km(origin.place, place) < 0.005;
          const segment = here ? { seconds: 0, meters: 0, path: [] }
            : await route(origin.place, place, origin.mode, signal);
          if (!here && !(Number.isFinite(segment?.seconds) && segment.seconds > 0)) {
            throw new Error('部分行程缺少用时，请换个出行方式。');
          }
          segments[index] = segment;
        } catch (error) {
          failed = true;
          if (['AbortError', 'TimeoutError', 'MapServiceError'].includes(error.name)) throw error;
          failure = error;
        }
      }
    }
    await Promise.all([worker(), worker()]);
    signal.throwIfAborted();
    if (!failed) results.push({ place, segments, ...metrics(segments.map(s => s.seconds)) });
    progress(++completed, venues.length);
  }
  if (!results.length && failure) throw failure;
  return results;
}
