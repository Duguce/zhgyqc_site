// Opening the wheel is not a visit. Wait for deliberate focus on Nest.
// Only warm immutable files, never a weather response or a visitor's photos.
export function approach(feather) {
  const connection = navigator.connection;
  let timer;
  function prepare({detail:button}) {
    clearTimeout(timer);
    if (connection?.saveData || /2g/.test(connection?.effectiveType)) return;
    timer = setTimeout(() => {
      if (document.hidden || !button?.isConnected ||
          !button.parentElement.classList.contains('active') || button.closest('[inert]')) return;
      window.removeEventListener('xiaoman:approach', prepare);
      const files = JSON.parse(feather.dataset.room);
      const plate = matchMedia('(max-aspect-ratio: 39/50)').matches ? files.tall :
        matchMedia('(max-aspect-ratio: 4/3)').matches ? files.square : files.wide;
      function warm(href, next) {
        const link = document.createElement('link');
        link.rel = 'prefetch';
        link.fetchPriority = 'low';
        link.href = href;
        if (next) link.onload = next;
        document.head.append(link);
      }
      warm(files.style);
      warm(files.module);
      // Give one full-resolution plate a chance to reach the HTTP cache
      // before navigation cancels speculative requests.
      warm(plate, () => {
        if (!document.hidden && button.isConnected && button.parentElement.classList.contains('active')) {
          warm(files.ridge);
        }
      });
    }, 180);
  }
  window.addEventListener('xiaoman:approach', prepare);
}
