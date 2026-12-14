(() => {
  'use strict';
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
  const landscape = document.getElementById('home-landscape');
  if (landscape) layer.append(landscape.content);
  let current, animation, timer, pending, nextCheck = 0;

  async function animate() {
    if (!current || !motion || document.hidden || reduced.matches) return;
    if (!animation && ['rain', 'snow'].includes(current.sky)) {
      try {
        const { createWeather } = await import(motion);
        if (!current || reduced.matches || document.hidden || animation) return;
        animation = createWeather(layer, scope, stopAnimation);
      } catch (_) { return; } // Keep the ambient tint if canvas is unavailable.
    }
    animation?.update(current);
  }

  function stopAnimation() {
    animation?.destroy();
    animation = null;
  }

  function show(data) {
    layer.classList.toggle('changing', !!current && !!data);
    if (credit) credit.hidden = !data;
    if (!data) {
      current = null;
      stopAnimation();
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

  reduced.addEventListener('change', () => {
    if (reduced.matches) stopAnimation();
    else animate();
  });
  // Only Hugo's development server emits data-preview.
  const params = config.hasAttribute('data-preview') ? new URLSearchParams(location.search) : null;
  const sample = params?.get('weather');
  const preview = skies.includes(sample);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      clearTimeout(timer);
    } else {
      if (!preview) refreshWeather();
      animate();
    }
  });
  if (preview) {
    const value = Number(params.get('temp')?.trim() || NaN);
    const temperature = Number.isFinite(value) ? value : ({ snow: -6, rain: 6 }[sample] ?? 21);
    show({ sky: sample, temperature, intensity: .72, wind: .32, clouds: .8,
           day: params.get('period') !== 'night' });
  } else {
    refreshWeather();
  }
})();
