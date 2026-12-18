// Inline in the head, before the first paint. The loading screen owns its
// palette for its entire lifetime, even if a newer observation arrives.
const root = document.documentElement;
const config = document.querySelector('meta[name="site-weather"]');
const hints = history.state?.visit || Object.fromEntries(new URLSearchParams(location.hash.slice(1)));
const params = config?.hasAttribute('data-preview') && new URLSearchParams(location.search);
let {sky, period} = hints;
if (params && params.has('weather')) {
  sky = params.get('weather');
  period = params.get('period') || 'day';
} else if (!period && config) {
  try {
    const cached = JSON.parse(sessionStorage.getItem('site-weather'));
    if (cached?.url === config.content && Date.now()-cached.data.issued*1000 < config.dataset.refresh*60000) {
      sky = cached.data.sky;
      period = cached.data.day ? 'day' : 'night';
    }
  } catch { /* Missing storage uses the site theme. */ }
}
const night = period ? period === 'night' : root.dataset.theme === 'dark';
root.dataset.arrivalPeriod = night ? 'night' : 'day';
root.dataset.arrivalSky = sky || 'clear';
root.toggleAttribute('data-arrival-twilight',period === 'dusk' || period === 'dawn');
document.querySelector('meta[name="theme-color"]').content = night ? '#141f31' : '#f6efdf';
