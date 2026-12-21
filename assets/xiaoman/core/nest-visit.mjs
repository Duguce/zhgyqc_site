// Pass the weather to the next document in this tab only. Each history
// entry then owns its snapshot, including on reload and back/forward.
const key = 'xm.nest.pending';

export function sendVisit(destination, hints) {
  try {
    sessionStorage.setItem(key, JSON.stringify({
      target: destination.href, expires: Date.now() + 60000, hints: hints.toString()
    }));
  } catch {
    // Storage blocked. The arrival script consumes this before first paint.
    destination.hash = hints;
  }
}

export function receiveVisit() {
  const url = new URL(location.href);
  const fragment = Object.fromEntries(new URLSearchParams(url.hash.slice(1)));
  let visit = history.state?.visit;
  try {
    const pending = sessionStorage.getItem(key);
    if (pending) {
      sessionStorage.removeItem(key);
      const {target, expires, hints} = JSON.parse(pending);
      if (!visit && target === url.href && expires > Date.now() &&
          document.referrer.startsWith(url.origin + '/')) {
        visit = Object.fromEntries(new URLSearchParams(hints));
      }
    }
  } catch { /* The fragment path also works with storage disabled. */ }
  if (fragment.from) {
    visit = fragment;
    url.hash = '';
  }
  if (visit && (fragment.from || !history.state?.visit)) {
    try { history.replaceState({...history.state, visit}, '', url.href); }
    catch { /* Keep the room usable if history writes are disabled. */ }
  }
  return visit || fragment;
}
