// Share speculative work with a click, but retry only a failed resource.
// Loading alone must never move the camera or replace the wide artwork.
export function prepareDesk(sit) {
  const {module,style,surface} = sit.dataset;
  let code, sheet, image, retry = '', timer;
  function load() {
    code ||= import(module + retry).catch(error => {
      code = null;
      retry = '?retry=' + Date.now();
      throw error;
    });
    sheet ||= new Promise((resolve,reject) => {
      const link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = style;
      link.onload = resolve;
      link.onerror = () => {
        link.remove();
        sheet = null;
        reject();
      };
      document.head.append(link);
    });
    if (!image) {
      const photo = new Image();
      photo.src = surface;
      image = photo.decode().then(() => photo, error => {
        image = null;
        throw error;
      });
    }
    return Promise.all([code,sheet,image]);
  }

  function stop() {
    clearTimeout(timer);
    timer = null;
  }
  function intent() {
    if (timer || (image && sheet && code)) return;
    timer = setTimeout(() => {
      stop();
      const net = navigator.connection;
      if (!document.hidden && !sit.closest('[inert]') && !net?.saveData &&
          !/2g|3g/.test(net?.effectiveType)) load().catch(() => {});
    }, 320);
  }
  sit.addEventListener('pointermove', e => { if (e.pointerType === 'mouse') intent(); });
  sit.addEventListener('focus', () => { if (sit.matches(':focus-visible')) intent(); });
  for (const type of ['pointerleave','pointercancel','blur']) sit.addEventListener(type,stop);
  document.addEventListener('visibilitychange',stop);
  return () => { stop(); return load(); };
}
