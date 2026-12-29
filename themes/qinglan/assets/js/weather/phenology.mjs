import { termAt, termIds } from './current-term.mjs';

// Values at each term's midpoint, beginning at Lichun. The ridgeline
// and the lodge use the same stages of bud, canopy, russet and rime.
const growth = [
  [.23,0,0,.48], [.32,0,0,.25], [.43,0,0,.07], [.56,0,0,0], [.69,.1,0,0], [.81,.19,0,0],
  [.54,.42,0,0], [.37,.62,0,0], [.21,.79,0,0], [.07,1,0,0], [0,.93,0,0], [0,.86,.04,0],
  [0,.7,.12,0], [0,.48,.25,0], [0,.26,.43,0], [0,.13,.57,0], [0,.06,.76,.05], [0,0,1,.24],
  [0,0,.56,.36], [0,0,.31,.51], [0,0,.15,.72], [0,0,.07,.83], [0,0,0,.98], [.03,0,0,1]
];
const seasons = ['spring', 'summer', 'autumn', 'winter'];
// Leave the original vermilion scarf intact in winter.
const silk = ['#398e78', '#6597b5', '#d4963c', ''];

// Outside the compact live table retain the old solar-longitude estimate.
// This fallback is for ambient art only, never for displayed calendar times.
function approximate(now) {
  const t = (now / 86400000 - 10957.5) / 36525;
  const a = Math.PI / 180;
  const m = (357.52911 + t * (35999.05029 - .0001537 * t)) * a;
  const lon = 280.46646 + t * (36000.76983 + .0003032 * t)
    + (1.914602 - t * (.004817 + .000014 * t)) * Math.sin(m)
    + (.019993 - .000101 * t) * Math.sin(2 * m) + .000289 * Math.sin(3 * m)
    - .00569 - .00478 * Math.sin(a * (125.04 - 1934.136 * t));
  return ((lon - 315) % 360 + 360) % 360 / 15;
}

export function phenologyAt(now, southern = false, preview) {
  const term = termAt(now);
  const season = seasons.indexOf(preview);
  const override = season < 0 ? termIds.indexOf(preview) : season * 6 + 3;
  const phase = override >= 0 ? override + .5 : term
    ? term.index + (now - term.start) / (term.end - term.start) : approximate(now);
  const index = Math.floor(phase);
  const local = (index + (southern ? 12 : 0)) % 24;
  const progress = phase - index;
  const before = (local + (progress < .5 ? 23 : 0)) % 24;
  const after = growth[(before + 1) % 24];
  const t = (progress + .5) % 1;
  const mix = t * t * (3 - 2 * t);
  return {
    id: termIds[index], localId: termIds[local], end: term?.end ?? now + 60000,
    peak: Math.min(1, 6 * Math.min(progress, 1 - progress)),
    season: seasons[Math.floor(local / 6)], silk: silk[Math.floor(local / 6)],
    growth: growth[before].map((v, i) => v + (after[i] - v) * mix)
  };
}
