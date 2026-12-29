import { conditions } from '../core/weather.mjs';

// The weather layer can mount late or be replaced. Share the same reading
// with the animation and the city calendar, including the offline fallback.
export function watchWeather(dialog, update) {
  let layer;
  function read() {
    const data = layer?.dataset;
    dialog.dataset.sky = data?.sky || '';
    dialog.dataset.period = data?.period || '';
    dialog.style.setProperty('--silk', data?.silk || '');
    dialog.toggleAttribute('data-silk', !!data?.silk);
    update(conditions(data), Number(data?.utcOffset ?? 28800));
  }
  const observer = new MutationObserver(records => {
    if (records.some(record => record.type === 'childList')) watch();
    else read();
  });
  function watch() {
    observer.disconnect();
    layer = document.querySelector('.weather-layer');
    observer.observe(document.body, { childList: true });
    if (layer) observer.observe(layer, {
      attributes: true,
      attributeFilter: ['data-sky', 'data-period', 'data-tone', 'data-season', 'data-term', 'data-silk',
        'data-temperature', 'data-flow', 'data-intensity', 'data-sun', 'data-utc-offset']
    });
    read();
  }
  watch();
  return observer;
}
