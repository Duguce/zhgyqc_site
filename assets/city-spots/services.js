// Only one load per service. Discard failed requests so retry starts afresh.
const pending = new Map();

function loadScript(src, getService) {
  if (getService()) return Promise.resolve(getService());
  if (pending.has(src)) return pending.get(src);
  const request = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    const timer = setTimeout(fail, 12000);
    function fail() {
      clearTimeout(timer);
      script.onload = script.onerror = null;
      script.remove();
      reject(new Error('服务加载失败，请稍后重试。'));
    }
    script.onload = () => {
      clearTimeout(timer);
      const service = getService();
      if (!service) return fail();
      resolve(service);
    };
    script.onerror = fail;
    script.src = src;
    document.head.appendChild(script);
  }).finally(() => pending.delete(src));
  pending.set(src, request);
  return request;
}

export function loadMap() {
  const config = window.AMAP_CONFIG || {};
  if (!config.key) return Promise.reject(new Error('缺少地图配置。'));
  window._AMapSecurityConfig = { securityJsCode: config.securityJsCode || config.securityCode };
  const plugins = 'AMap.PlaceSearch,AMap.Geocoder,AMap.Driving,AMap.Walking,AMap.Riding';
  const src = 'https://webapi.amap.com/maps?v=2.0&key=' + encodeURIComponent(config.key) + '&plugin=' + plugins;
  return loadScript(src, () => window.AMap?.Map && window.AMap.Geocoder && window.AMap.PlaceSearch && window.AMap);
}

export function loadHtml2Canvas() {
  return loadScript('https://cdn.jsdelivr.net/npm/html2canvas@1.4.1/dist/html2canvas.min.js', () => window.html2canvas);
}
