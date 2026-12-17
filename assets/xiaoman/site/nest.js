// Local preview only. Keep the handoff independent of any visible control.
const { nest, section } = document.querySelector('script[data-nest]').dataset;
window.addEventListener('xiaoman:visit-nest', () => {
  const hints = new URLSearchParams({ from: section });
  const weather = document.querySelector('.weather-layer')?.dataset;
  for (const name of ['temperature', 'flow', 'sky', 'season', 'period']) {
    if (weather?.[name]) hints.set(name, weather[name]);
  }
  location.assign(nest + '#' + hints);
});
