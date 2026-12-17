export { episodes as durations } from './actions.mjs';

export function episodes(w) {
  const list = [];
  if (w.snow) list.push('snowball', 'melt');
  if (w.rain) list.push('probe');
  if (Math.abs(w.wind) >= .62) list.push('gust');
  if (w.freezing || (w.rain && w.warmth < 0) || (w.snow && w.thaw < 1)) list.push('bundle');
  if (w.rain || w.snow || w.fog) return list;
  if (w.night && !w.cloudy) list.push('stargaze');
  if (w.dusk && Math.abs(w.wind) >= .08 && Math.abs(w.wind) < .62) list.push('evening');
  else if (w.clear && !w.night && !w.hot && !w.cold) list.push('sunbathe');
  if (!w.night && w.season === 'spring') list.push('blossoms');
  if (!w.night && w.season === 'autumn') list.push('maple');
  return list;
}
