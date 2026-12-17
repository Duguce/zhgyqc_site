import { localSky } from './sky.mjs';
import { colorLandscape, lightLandscape, observeLandscape } from './landscape.js';

(() => {
  const config = document.querySelector('meta[name="site-weather"]');
  const { scope, motion, refresh } = config.dataset;
  const interval = Math.max(1, Math.min(60, Number(refresh) || 15)) * 60000;
  const skies = ['clear', 'clouds', 'overcast', 'fog', 'rain', 'snow'];
  const reduced = matchMedia('(prefers-reduced-motion: reduce), (forced-colors: active)');
  const credit = document.querySelector('.weather-credit');
  const layer = document.createElement('div');
  layer.className = 'weather-layer';
  layer.dataset.scope = scope;
  layer.setAttribute('aria-hidden', 'true');
  const template = HAS_LANDSCAPE && document.querySelector('template#weather-landscape');
  if (template) layer.append(template.content);
  const landscape = HAS_LANDSCAPE && layer.querySelector('.landscape');
  let current, animation, stopLandscape, timer, pending, nextCheck = 0;
  let retry = 30000;
  const cacheKey = 'site-weather';
  const canMove = () => current && motion && !document.hidden && !reduced.matches;
  const wet = () => ['rain', 'snow'].includes(current?.sky);

  async function animate() {
    if (!canMove()) {
      stopLandscape?.();
      stopLandscape = null;
      if (!current || reduced.matches) stopAnimation();
      return;
    }
    if (HAS_LANDSCAPE && landscape && !stopLandscape && window.IntersectionObserver) {
      stopLandscape = observeLandscape(landscape);
    }
    if (!animation && wet()) {
      try {
        const { createWeather } = await import(motion);
        if (!canMove() || !wet() || animation) return;
        animation = createWeather(layer, scope, stopAnimation);
      } catch (_) { return; } // Keep the ambient tint if canvas is unavailable.
    }
    animation?.update(current);
  }

  function stopAnimation() {
    animation?.destroy();
    animation = null;
  }

  function updateLight() {
    const now = Date.now();
    const sky = localSky(current, now);
    layer.dataset.period = sky.day ? 'day' : 'night';
    layer.dataset.sun = sky.progress;
    if (HAS_LANDSCAPE && landscape) lightLandscape(layer, landscape, current, sky, now);
  }

  function show(data) {
    layer.classList.toggle('changing', !!current && !!data);
    if (credit) credit.hidden = !data;
    if (!data) {
      current = null;
      animate();
      // Keep the inline illustration while offline, without implying a forecast.
      if (landscape) {
        layer.removeAttribute('style');
        landscape.removeAttribute('style');
        delete layer.dataset.sky;
        delete layer.dataset.wind;
        delete layer.dataset.period;
        delete layer.dataset.tone;
        delete layer.dataset.temperature;
        delete layer.dataset.season;
        delete layer.dataset.flow;
        delete layer.dataset.intensity;
        delete layer.dataset.sun;
        if (!layer.isConnected) document.body.prepend(layer);
      } else layer.remove();
      return;
    }
    // Cold and warm light fade through neutral paper around 18°C. Snow is
    // more sensitive to temperatures near freezing than the general tint.
    const temperature = Number.isFinite(data.temperature) ? data.temperature : null;
    const delta = (temperature ?? 18) - 18;
    const cold = Math.min(1, Math.max(0, -delta / 22));
    const warm = Math.min(1, Math.max(0, delta / 16));
    const thaw = temperature === null ? .5 : Math.max(0, Math.min(1, (temperature + 6) / 10));
    current = { ...data, thaw };
    if (!layer.isConnected) document.body.prepend(layer);
    layer.dataset.sky = data.sky;
    if (Number.isFinite(data.utcOffset)) layer.dataset.utcOffset = data.utcOffset;
    layer.dataset.flow = data.wind;
    layer.dataset.intensity = data.intensity;
    if (temperature === null) delete layer.dataset.temperature;
    else layer.dataset.temperature = temperature;
    layer.dataset.tone = delta < 0 ? 'cool' : 'warm';
    layer.style.setProperty('--tint', ((cold + warm) * 100) + '%');
    layer.style.setProperty('--warmth', ((.32 * (1 - cold) + .68 * warm) * 100) + '%');
    layer.style.setProperty('--thaw', (thaw * 100) + '%');
    const coverage = Math.max(0, Math.min(1, data.clouds));
    layer.style.setProperty('--coverage', data.sky === 'clear' ? 1 : .9 + .1 * coverage);
    if (HAS_LANDSCAPE && landscape) colorLandscape(layer, current, coverage);
    updateLight();
    animate();
  }
  // Only ease in the atmosphere. The page and publication cards switch their
  // foreground and surface together, without an intermediate blended frame.
  new MutationObserver(() => {
    layer.classList.remove('changing');
    animation?.colors();
    if (current && !document.hidden && !reduced.matches && scope !== 'ambient') {
      layer.animate?.([{ opacity: .55 }, { opacity: 1 }], { duration: 240, easing: 'ease-out' });
    }
  }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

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
      show(cached.data);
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
        show(data);
        retry = 30000;
        nextCheck = Date.now() + interval;
        if (Number.isFinite(data.issued)) {
          nextCheck = Math.min(nextCheck, data.issued * 1000 + interval);
          try {
            sessionStorage.setItem(cacheKey, JSON.stringify({ url: config.content, data }));
          } catch (_) {}
        }
      } catch (_) {
        show(null);
        nextCheck = Date.now() + Math.min(interval, retry);
        retry = Math.min(retry * 2, 5 * 60000);
      } finally {
        clearTimeout(timeout);
        pending = null;
      }
    } else if (current) {
      layer.classList.add('changing');
      updateLight();
    }
    const delay = nextCheck - Date.now();
    // Plain pages only need to wake at the next day/night boundary.
    let tick = Infinity;
    if (current?.sunrise) {
      const now = Date.now();
      const boundary = (now < current.sunrise * 1000 ? current.sunrise : current.sunset) * 1000;
      if (boundary > now) tick = boundary - now;
      if (landscape) tick = Math.min(tick, 60000 - now % 60000);
    }
    if (!document.hidden) timer = setTimeout(refreshWeather, Math.min(tick, delay));
  }

  reduced.addEventListener('change', animate);
  // Only Hugo's development server emits data-preview.
  const params = config.hasAttribute('data-preview') ? new URLSearchParams(location.search) : null;
  const sample = params?.get('weather');
  const preview = skies.includes(sample);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      clearTimeout(timer);
      animate();
    } else {
      if (!preview) refreshWeather();
      animate();
    }
  });
  if (preview) {
    const value = Number(params.get('temp')?.trim() || NaN);
    const temperature = Number.isFinite(value) ? value : ({ snow: -6, rain: 6 }[sample] ?? 21);
    const period = params.get('period');
    const twilight = period === 'dawn' ? -1 : period === 'dusk' ? 1 : 0;
    const wind = Math.max(-1, Math.min(1, Number(params.get('wind') ?? .32) || 0));
    show({ sky: sample, temperature, intensity: .72, wind,
           clouds: sample === 'clear' ? .1 : .8, day: period !== 'night',
           twilight, sun: (1 + twilight) / 2 });
  } else {
    restore();
    if (!current && landscape) show(null);
    window.addEventListener('online', () => {
      if (!current) {
        nextCheck = 0;
        refreshWeather();
      }
    });
    refreshWeather();
  }
})();
