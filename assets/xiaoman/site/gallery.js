// The viewer changes its counter on clicks, deep links, swipes and arrow keys.
// Read its stable tile id, including when history.replaceState skips hashchange.
export function trackViewer(memory) {
  const counter = document.querySelector('.photo-wall__position');
  if (!counter) return;
  function capture() {
    if (!document.querySelector('.photo-wall__viewer[open]')) return;
    let id;
    try { id = decodeURIComponent(location.hash.slice(1)); } catch { return; }
    if (document.getElementById(id)?.matches('.photo-wall__tile')) memory.print(id);
  }
  new MutationObserver(capture).observe(counter, {childList:true});
  capture();
  window.addEventListener('pageshow', capture);
}
