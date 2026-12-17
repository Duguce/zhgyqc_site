// Only offered once the corresponding animation bundle is available.
export const durations = {
  sunbathe: 4.2, probe: 3.6, snowball: 4.6, blossoms: 3.9, maple: 4.8,
  gust: 3.4, stargaze: 4.5, bundle: 4.2, preen: 3.3,
  circle: 2.1, swat: 1.4, nuzzle: 2.2, startle: 1.25
};

export function episodes(w) {
  const list = [];
  if (w.snow) list.push('snowball');
  if (w.rain) list.push('probe');
  if (Math.abs(w.wind) >= .62) list.push('gust');
  if (w.freezing) list.push('bundle');
  if (w.rain || w.snow || w.fog) return list;
  if (w.night && !w.cloudy) list.push('stargaze');
  if (w.clear && !w.night && !w.hot && !w.cold) list.push('sunbathe');
  if (!w.night && w.season === 'spring') list.push('blossoms');
  if (!w.night && w.season === 'autumn') list.push('maple');
  return list;
}
