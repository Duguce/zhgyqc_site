// One request per optional feature and summon. Only failed imports are
// retried. Initialization errors must stay visible to the browser tests.
export function optional(signal, fetchModule = url => import(url), delay = 800) {
  return (url, mount) => {
    let attempts = 0, pending = false;
    function start() {
      if (pending || signal.aborted) return;
      pending = true;
      const src = url + (attempts ? '?retry=' + attempts : '');
      fetchModule(src).then(module => {
        if (!signal.aborted) mount(module);
      }, () => {
        if (signal.aborted || ++attempts > 2) return;
        const handle = setTimeout(() => {
          signal.removeEventListener('abort', cancel);
          pending = false;
          start();
        }, delay * attempts);
        function cancel() { clearTimeout(handle); }
        signal.addEventListener('abort', cancel, { once: true });
      });
    }
    return start;
  };
}
