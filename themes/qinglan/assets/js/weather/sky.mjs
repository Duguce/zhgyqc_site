// Low-precision ecliptic longitudes (Astronomical Almanac, D46, and
// https://aa.usno.navy.mil/faq/sun_approx). Phase runs from new to full to new.
export function moonPhase(now) {
  const days = (now - Date.UTC(2000, 0, 1, 12)) / 86400000;
  const t = days / 36525;
  const sin = degrees => Math.sin(degrees * Math.PI / 180);
  const anomaly = 357.529 + .98560028 * days;
  const sun = 280.459 + .98564736 * days + 1.915 * sin(anomaly) + .02 * sin(2 * anomaly);
  const moon = 218.32 + 481267.881 * t + 6.29 * sin(135 + 477198.87 * t)
    - 1.27 * sin(259.3 - 413335.36 * t) + .66 * sin(235.7 + 890534.22 * t)
    + .21 * sin(269.9 + 954397.74 * t) - .19 * sin(anomaly) - .11 * sin(186.5 + 966404.03 * t);
  const turns = (moon - sun) / 360;
  return turns - Math.floor(turns);
}

// A circular limb and an elliptical terminator. Waxing lights the right side.
export function moonPath(phase) {
  const limb = phase < .5 ? 1 : 0;
  const width = Math.cos(phase * 2 * Math.PI);
  const arc = width > 0 ? 1 - limb : limb;
  return 'M0 -16A16 16 0 0 ' + limb + ' 0 16A' +
    (16 * Math.abs(width)).toFixed(2) + ' 16 0 0 ' + arc + ' 0 -16Z';
}

// One turn of the local calendar, with the coolest point in mid-January.
// A mild spring advances leafing, a mild autumn delays leaf fall. Limit the
// shift to about ten days, and let it vanish near midsummer and midwinter.
export function seasonBlend({ utcOffset, recentTemperature, southern }, now) {
  const local = now + (utcOffset ?? 0) * 1000;
  const year = new Date(local).getUTCFullYear();
  const start = Date.UTC(year, 0, 1);
  const fraction = (local - start) / (Date.UTC(year + 1, 0, 1) - start);
  let phase = (fraction - .04) * 4 + (southern ? 2 : 0);
  if (Number.isFinite(recentTemperature)) {
    const angle = phase * Math.PI / 2;
    const reference = 13 - 15 * Math.cos(angle);
    phase += Math.max(-.11, Math.min(.11, (recentTemperature - reference) / 90)) * Math.sin(angle);
  }
  const index = Math.floor(phase);
  const t = phase - index;
  const mix = t * t * (3 - 2 * t);
  const weights = [0, 0, 0, 0];
  weights[(index + 4) % 4] = 1 - mix;
  weights[(index + 5) % 4] = mix;
  return weights;
}

// Keep the calendar label for diagnostics. Only seasonBlend drives the artwork.
export function localSky(data, now) {
  const { sunrise, sunset, utcOffset, southern } = data;
  const localMonth = new Date(now + (utcOffset ?? 0) * 1000).getUTCMonth();
  const month = southern ? (localMonth + 6) % 12 : localMonth;
  const season = ['winter', 'spring', 'summer', 'autumn', 'winter'][Math.floor((month + 1) / 3)];
  const seconds = now / 1000;
  const length = sunset - sunrise;
  if (!(length > 0 && length < 86400 && Math.abs(seconds - sunrise) < 86400)) {
    return { season, day: data.day, progress: data.sun ?? .5, twilight: data.twilight || 0 };
  }
  const day = seconds >= sunrise && seconds < sunset;
  const twilight = event => Math.max(0, 1 - Math.abs(seconds - event) / 3600);
  // The night arc is illustrative. Reuse the same local dawn on the adjacent day.
  const nightStart = seconds < sunrise ? sunset - 86400 : sunset;
  const progress = day ? (seconds - sunrise) / length : (seconds - nightStart) / (86400 - length);
  return { season, day, progress: Math.max(0, Math.min(1, progress)),
           twilight: twilight(sunset) - twilight(sunrise) };
}
