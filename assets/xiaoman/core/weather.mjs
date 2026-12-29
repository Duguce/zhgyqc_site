const limit = n => Math.max(-1, Math.min(1, n));

export function conditions({ sky, period, season, term, temperature, tone, flow, intensity, sun } = {}) {
  const c = temperature == null || temperature === '' ? NaN : Number(temperature);
  return {
    temperature: Number.isFinite(c) ? c : undefined,
    warmth: Number.isFinite(c) ? limit((c - 16) / 22) : 0,
    wind: limit(+flow || 0), wet: Math.max(0, limit(+intensity || 0)),
    light: limit((Number(sun ?? .5) - .5) * 2 || 0),
    thaw: Number.isFinite(c) ? Math.max(0, limit((c + 6) / 10)) : .5,
    dawn: period === 'day' && +sun < .1, dusk: period === 'day' && +sun > .88, freezing: c <= -5,
    night: period === 'night', clear: sky === 'clear', rain: sky === 'rain', snow: sky === 'snow',
    fog: sky === 'fog', cloudy: sky === 'clouds' || sky === 'overcast',
    cold: Number.isFinite(c) ? c <= 6 : tone === 'cool', hot: c >= 30, season, term
  };
}
