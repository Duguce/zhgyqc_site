import { colorLandscape, observeLandscape } from './landscape.js';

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
  const template = document.querySelector('template#weather-landscape');
  if (template) layer.append(template.content);
  const landscape = layer.querySelector('.landscape');
  const pause = document.querySelector('.weather-pause');
  let current, animation, stopLandscape, timer, pending, nextCheck = 0;
  let paused = false;
  try { paused = localStorage.getItem('weather-paused') === '1'; } catch (_) {}
  const canMove = () => current && motion && !paused && !document.hidden && !reduced.matches;
  const wet = () => ['rain', 'snow'].includes(current?.sky);

  async function animate() {
    layer.classList.toggle('paused', paused);
    if (pause) {
      pause.hidden = reduced.matches || !(landscape || wet() || animation);
      pause.setAttribute('aria-pressed', String(paused));
      pause.title = paused ? 'Resume weather animation' : 'Pause weather animation';
    }
    if (!canMove()) {
      stopLandscape?.();
      stopLandscape = null;
      if (!current || paused || reduced.matches) stopAnimation();
      return;
    }
    if (landscape && !stopLandscape && window.IntersectionObserver) {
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
    if (pause && !landscape && !wet()) pause.hidden = true;
  }

  function show(data) {
    layer.classList.toggle('changing', !!current && !!data);
    if (credit) credit.hidden = !data;
    if (!data) {
      current = null;
      animate();
      layer.remove();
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
    layer.dataset.tone = delta < 0 ? 'cool' : 'warm';
    // Local daylight changes the direction of the light, never the reader's theme.
    layer.dataset.period = data.day ? 'day' : 'night';
    layer.style.setProperty('--tint', ((cold + warm) * 100) + '%');
    layer.style.setProperty('--warmth', ((.32 * (1 - cold) + .68 * warm) * 100) + '%');
    layer.style.setProperty('--thaw', (thaw * 100) + '%');
    const coverage = Math.max(0, Math.min(1, data.clouds));
    layer.style.setProperty('--coverage', data.sky === 'clear' ? 1 : .9 + .1 * coverage);
    if (landscape) colorLandscape(layer, landscape, data, coverage);
    animate();
  }
  // A manual light/dark switch should never wait for the weather transition,
  // even if the last refresh produced identical colors and no transitionend.
  new MutationObserver(() => {
    layer.classList.remove('changing');
    animation?.colors();
  }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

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
        if (!skies.includes(data.sky) || ![data.wind, data.intensity, data.clouds].every(Number.isFinite)) {
          throw new Error('Invalid weather');
        }
        show(data);
        nextCheck = Date.now() + interval;
      } catch (_) {
        show(null);
        nextCheck = Date.now() + Math.min(interval, 5 * 60000);
      } finally {
        clearTimeout(timeout);
        pending = null;
      }
    }
    if (!document.hidden) timer = setTimeout(refreshWeather, nextCheck - Date.now());
  }

  pause?.addEventListener('click', () => {
    paused = !paused;
    try { localStorage.setItem('weather-paused', paused ? '1' : '0'); } catch (_) {}
    animate();
  });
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
    refreshWeather();
  }
})();
