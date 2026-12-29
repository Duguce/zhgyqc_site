// A same-tab result can point to a passage without making the query part of
// the article's public URL or its history entry.
(function () {
  if (window.top !== window) return;
  const key = 'site-search.passage.v1';
  let visit;
  try {
    const value = sessionStorage.getItem(key);
    if (!value) return;
    sessionStorage.removeItem(key);
    visit = JSON.parse(value);
  } catch (_) { return; }

  const navigation = performance.getEntriesByType('navigation')[0];
  const source = document.referrer && new URL(document.referrer);
  const age = Date.now() - visit?.saved;
  if (location.hash || (navigation && navigation.type !== 'navigate') ||
      (source && (source.origin !== location.origin || source.pathname !== document.currentScript.dataset.searchUrl)) ||
      visit?.path !== location.pathname || !(age >= 0 && age < 20000) ||
      !Array.isArray(visit.terms)) return;

  const body = document.querySelector('.scholar-body__content');
  if (!body) return;
  // Title hits deliberately start at the top. In both cases, let new
  // reading progress replace an old bookmark only after reader input.
  body.dataset.searchVisit = '';
  const input = new AbortController();
  const release = () => {
    delete body.dataset.searchVisit;
    input.abort();
  };
  for (const name of ['wheel', 'touchstart', 'pointerdown', 'keydown', 'hashchange']) {
    window.addEventListener(name, release, { passive: true, signal: input.signal });
  }
  if (!visit.terms.length) return;

  const blocks = 'p, li, pre, td, th, h1, h2, h3, h4, h5, h6, figcaption';
  function locate() {
    // Walk only the article, excluding controls, tags and comments. The
    // first term is the spelling that appeared in the result excerpt.
    const walker = document.createTreeWalker(body, NodeFilter.SHOW_TEXT);
    // Match across links and emphasis without splitting or replacing DOM
    // nodes. A block break keeps adjacent headings and cells separate.
    let text = '', previous;
    const spans = [];
    for (let node; (node = walker.nextNode());) {
      const parent = node.parentElement;
      if (parent.closest('.scholar-lastupdate')) break;
      if (parent.closest('button, script, style, [hidden], .code-lang')) continue;
      const block = parent.closest(blocks);
      if (previous !== block) text += '\n';
      previous = block;
      spans.push({ node, start: text.length, end: text.length + node.length });
      text += node.data;
    }
    for (const term of visit.terms) {
      if (typeof term !== 'string' || !term.trim()) continue;
      for (let at = text.indexOf(term); at !== -1; at = text.indexOf(term, at + 1)) {
        const end = at + term.length;
        if (/^[a-z]/i.test(term) && /[a-z]/i.test(text.charAt(at - 1))) continue;
        if (/^[a-z]{1,2}$/i.test(term) && /[a-z]/i.test(text.charAt(end))) continue;
        const first = spans.find(span => span.end > at);
        const last = spans.find(span => span.end >= end);
        if (!first || !last || first.start > at || last.start >= end) continue;
        const range = new Range();
        range.setStart(first.node, at - first.start);
        range.setEnd(last.node, end - last.start);
        if (range.getClientRects().length) return range;
      }
    }
  }

  // Table wrappers and code controls are installed by the deferred reader.
  document.addEventListener('DOMContentLoaded', () => {
    if (input.signal.aborted || location.hash) return;
    const range = locate();
    if (!range) return;
    const parent = range.startContainer.parentElement;
    const scroller = parent.closest('.table-scroll, pre');
    const block = parent.closest(blocks) || parent;
    const highlight = window.CSS?.highlights && window.Highlight;
    if (highlight) CSS.highlights.set('search-passage', new Highlight(range));
    else block.classList.add('scholar-search-hit');

    function align() {
      const rect = range.getBoundingClientRect();
      if (!rect.height) return;
      if (scroller) {
        const bounds = scroller.getBoundingClientRect();
        if (rect.left < bounds.left || rect.right > bounds.right) {
          scroller.scrollLeft += rect.left - bounds.left - 20;
        }
      }
      window.scrollBy({ top: rect.top - innerHeight * .32, behavior: 'instant' });
    }
    const observer = window.ResizeObserver && new ResizeObserver(align);
    observer?.observe(body);
    align();
    function clear() {
      observer?.disconnect();
      if (highlight) CSS.highlights.delete('search-passage');
      else block.classList.remove('scholar-search-hit');
      input.signal.removeEventListener('abort', clear);
      window.removeEventListener('pagehide', clear);
      clearTimeout(timer);
    }
    const timer = setTimeout(clear, 2500);
    input.signal.addEventListener('abort', clear, { once: true });
    window.addEventListener('pagehide', clear);
  }, { once: true });
})();
