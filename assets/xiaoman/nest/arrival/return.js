// Keep the return point on this history entry only, including a cold Back
// after the browser has discarded the page. Never persist target URLs.
export function rememberView() {
  const selectors = ['.book','.letter','.desk-camera','.print.first','.print.second',
    '.folder','.binder','.journal','.camera','.mail'];
  document.addEventListener('click', e => {
    const link = e.target.closest('a[href]');
    if (!link || link.target || e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const from = link.matches('.view-photo,.print-link') ? '.camera'
      : link.closest('#journal') ? '.journal'
      : link.closest('#papers') ? (location.hash === '#desk' ? '.binder' : '.folder')
      : selectors.find(selector => link.matches(selector));
    if (from) {
      const resident = document.getElementById('resident');
      const perch = resident.classList.contains('resting') ? 'bed' : resident.dataset.spot;
      history.replaceState({...history.state,returnTo:from,perch},'');
    }
  });
  function restore() {
    const {returnTo, perch, ...state} = history.state || {};
    if (!selectors.includes(returnTo)) return;
    history.replaceState(state,'');
    document.querySelector('dialog[open]')?.close();
    const el = document.querySelector(returnTo);
    if (el && !el.hidden && !el.closest('[inert]')) el.focus({preventScroll:true});
  }
  window.addEventListener('pageshow', e => { if (e.persisted) restore(); });
  return restore;
}
