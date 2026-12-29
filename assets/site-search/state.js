const recentsKey = 'site-search.recent.v1';

export function readRecent() {
  try {
    const list = JSON.parse(sessionStorage.getItem(recentsKey));
    return list.filter(q => typeof q === 'string' && q.length <= 120).slice(0, 5);
  } catch { return []; }
}

export function saveRecent(list) {
  try {
    if (list.length) sessionStorage.setItem(recentsKey, JSON.stringify(list));
    else sessionStorage.removeItem(recentsKey);
  } catch { /* The current tab can still use the in-memory list. */ }
}

export function locatePassage(event, { doc, terms, bodyHit }) {
  if (!['blog', 'moment'].includes(doc.type) || event.defaultPrevented ||
      event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  const path = new URL(doc.url, location.href).pathname;
  try {
    sessionStorage.setItem('site-search.passage.v1', JSON.stringify({
      path, terms: bodyHit ? terms : [], saved: Date.now()
    }));
  } catch { /* Follow the regular article link. */ }
}

export function initialState(filters, sort) {
  const params = new URLSearchParams(location.hash.slice(1));
  const fromLink = params.has('q') || params.has('type');
  const data = fromLink ? Object.fromEntries(params) : history.state?.siteSearch || {};
  const type = filters.find(b => b.dataset.type === data.type)?.dataset.type || 'all';
  sort.value = [...sort.options].some(o => o.value === data.sort) ? data.sort : 'relevance';
  return {
    q: String(data.q || '').slice(0, 120), type,
    top: fromLink ? 0 : Number(data.top) || 0,
    focus: params.has('focus') ? 'query' : fromLink ? null : data.focus
  };
}

// Keep query changes on this history entry. Only an explicit share exposes
// the query in a fragment, which is not sent with the HTTP request.
export function saveState(q, type, sort) {
  const focus = document.activeElement;
  const state = { q, type, sort, top: window.scrollY, focus: focus?.id };
  try {
    history.replaceState({ ...history.state, siteSearch: state }, '', location.pathname + location.search);
  } catch { /* Some browsers rate-limit history writes. */ }
}

export function shareURL(q, type, sort) {
  const params = new URLSearchParams({ q });
  if (type !== 'all') params.set('type', type);
  if (sort !== 'relevance') params.set('sort', sort);
  return location.origin + location.pathname + '#' + params;
}
