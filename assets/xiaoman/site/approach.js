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
      const hints = JSON.parse(feather.dataset.room);
      const files = hints.classic && !document.querySelector('script[data-nest]').dataset.nest.endsWith('/cascade/')
        ? hints.classic : hints;
      function warm(href) {
        const link = document.createElement('link');
        link.rel = 'prefetch';
        link.fetchPriority = 'low';
        link.href = href;
        document.head.append(link);
      }
      warm(files.style);
      warm(files.module);
      // Avoid serialising the two largest transfers on fast connections.
      if (connection?.effectiveType !== '3g') {
        if (files.gorge) {
          warm(files.sky);
          warm(files.gorge);
          return;
        }
        const plate = matchMedia('(max-aspect-ratio: 39/50)').matches ? files.tall :
          matchMedia('(max-aspect-ratio: 3/2)').matches ? files.square : files.wide;
        warm(plate);
        warm(files.ridge);
        warm(files.fixtures);
        warm(files.worktop);
      }
    }, 140);
  }
  window.addEventListener('xiaoman:approach', prepare);
}
