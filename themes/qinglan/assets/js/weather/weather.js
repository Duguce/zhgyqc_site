import { watchWeather } from './source.mjs';
import { localSky } from './sky.mjs';
import { phenologyAt } from './phenology.mjs';
import { colorLandscape, lightLandscape, observeLandscape } from './landscape.js';

(() => {
  const config = document.querySelector('meta[name="site-weather"]');
  if (!config) return;
  const { scope, motion } = config.dataset;
  const reduced = matchMedia('(prefers-reduced-motion: reduce), (forced-colors: active)');
  const credit = document.querySelector('.weather-credit');
  const layer = document.createElement('div');
  layer.className = 'weather-layer';
  layer.dataset.scope = scope;
  layer.setAttribute('aria-hidden', 'true');
  const template = HAS_LANDSCAPE && document.querySelector('template#weather-landscape');
  if (template) layer.append(template.content);
  const landscape = HAS_LANDSCAPE && layer.querySelector('.landscape');
  const preview = HAS_LANDSCAPE && config.hasAttribute('data-preview') && new URLSearchParams(location.search);
  let current, animation, stopLandscape, crossing;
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
    let term;
    if (HAS_LANDSCAPE && landscape) {
      term = phenologyAt(now, !!layer.dataset.southern, preview && (preview.get('term') || preview.get('season')));
      layer.dataset.term = term.id;
      layer.dataset.season = term.season;
      layer.dataset.silk = term.silk;
      // Keep the calendar running even without an observation. No extra fetch.
      clearTimeout(crossing);
      if (!document.hidden) crossing = setTimeout(updateLight, term.end - now + 1);
    }
    if (!current) return;
    const sky = localSky(current, now);
    layer.dataset.period = sky.day ? 'day' : 'night';
    layer.dataset.sun = sky.progress;
    if (HAS_LANDSCAPE && landscape) lightLandscape(layer, landscape, current, sky, now, term.growth);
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
        updateLight();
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
    if (data.southern) layer.dataset.southern = '1';
    else delete layer.dataset.southern;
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

  reduced.addEventListener('change', animate);
  document.addEventListener('visibilitychange', () => {
    if (HAS_LANDSCAPE && landscape) {
      if (document.hidden) clearTimeout(crossing);
      else updateLight();
    }
    animate();
  });
  watchWeather(config, show, landscape ? () => {
    layer.classList.add('changing');
    updateLight();
  } : updateLight, !!landscape);
})();
