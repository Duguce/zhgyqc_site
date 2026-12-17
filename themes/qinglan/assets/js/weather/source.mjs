// Shared by site pages and standalone scenes. Keep the observation and
// its original expiry together when navigating between them.
export const skies = ['clear', 'clouds', 'overcast', 'fog', 'rain', 'snow'];

export function previewWeather(params) {
  const sky = params?.get('weather');
  if (!skies.includes(sky)) return null;
  const value = Number(params.get('temp')?.trim() || NaN);
  const temperature = Number.isFinite(value) ? value : ({ snow:-6, rain:6 }[sky] ?? 21);
  const period = params.get('period');
  const twilight = period === 'dawn' ? -1 : period === 'dusk' ? 1 : 0;
  const wind = Math.max(-1, Math.min(1, Number(params.get('wind') ?? .32) || 0));
  const intensity = Math.max(0, Math.min(1, Number(params.get('intensity') ?? .72) || 0));
  return { sky, temperature, intensity, wind, clouds: sky === 'clear' ? .1 : .8,
    day: period !== 'night', twilight, sun: (1 + twilight) / 2 };
}

export function watchWeather(config, show, tickLight = show, continuous = true) {
  const sample = config.hasAttribute('data-preview') && previewWeather(new URLSearchParams(location.search));
  if (sample) return show(sample);
  const interval = Math.max(1, Math.min(60, Number(config.dataset.refresh) || 15)) * 60000;
  const cacheKey = 'site-weather';
  let timer, pending, nextCheck = 0, retry = 30000, current;
  function publish(data) {
    current = data;
    show(data);
  }

  function valid(data) {
    return skies.includes(data?.sky) && typeof data.day === 'boolean' &&
      [data.wind, data.intensity, data.clouds].every(Number.isFinite) &&
      Math.abs(data.wind) <= 1 && data.clouds >= 0 && data.clouds <= 1 &&
      data.intensity >= 0 && data.intensity <= 1 &&
      (data.issued == null || Number.isFinite(data.issued) && Date.now() - data.issued * 1000 < interval);
  }

  // Match the server's expiry across navigations. Never renew a cached response
  // just because the browser read it again or the tab came back into view.
  function restore() {
    try {
      const cached = JSON.parse(sessionStorage.getItem(cacheKey));
      if (cached?.url !== config.content || !valid(cached.data)) return;
      const issued = cached.data.issued * 1000;
      if (!(issued <= Date.now())) return;
      publish(cached.data);
      nextCheck = issued + interval;
    } catch (_) {} // Storage may be unavailable.
  }

  async function refreshWeather() {
    if (document.hidden || pending) return;
    clearTimeout(timer);
    if (Date.now() >= nextCheck) {
      pending = new AbortController();
      const timeout = setTimeout(() => pending.abort(), 8000);
      try {
        const response = await fetch(config.content, {
          signal: pending.signal, credentials: 'omit', referrerPolicy: 'no-referrer'
        });
        if (!response.ok) throw new Error('Weather unavailable');
        const data = await response.json();
        if (!valid(data)) throw new Error('Invalid weather');
        publish(data);
        retry = 30000;
        nextCheck = Date.now() + interval;
        if (Number.isFinite(data.issued)) {
          nextCheck = Math.min(nextCheck, data.issued * 1000 + interval);
          try {
            sessionStorage.setItem(cacheKey, JSON.stringify({ url: config.content, data }));
          } catch (_) {}
        }
      } catch (_) {
        publish(null);
        nextCheck = Date.now() + Math.min(interval, retry);
        retry = Math.min(retry * 2, 5 * 60000);
      } finally {
        clearTimeout(timeout);
        pending = null;
      }
    } else if (current) {
      tickLight(current);
    }
    const delay = nextCheck - Date.now();
    // Plain pages only need to wake at the next day/night boundary.
    let tick = Infinity;
    if (current?.sunrise) {
      const now = Date.now();
      const boundary = (now < current.sunrise * 1000 ? current.sunrise : current.sunset) * 1000;
      if (boundary > now) tick = boundary - now;
      if (continuous) tick = Math.min(tick, 60000 - now % 60000);
    }
    if (!document.hidden) timer = setTimeout(refreshWeather, Math.min(tick, delay));
  }

  restore();
  if (!current) show(null);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) clearTimeout(timer);
    else refreshWeather();
  });
  window.addEventListener('online', () => {
    if (!current) {
      nextCheck = 0;
      refreshWeather();
    }
  });
  refreshWeather();
}
