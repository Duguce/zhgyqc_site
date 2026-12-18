// Derive the shared phase from the actual camera and native dialog state.
// A history reversal or a tab restore never needs to replay missed events.
export function stage(room) {
  const main = room.closest('main');
  const dialogs = [...document.querySelectorAll('dialog')];
  const sync = () => {
    const mode = document.hidden ? 'hidden'
      : dialogs.some(d => d.open && d.dataset.mode === 'live') ? 'shooting'
      : dialogs.some(d => d.open) ? 'reading'
      : room.dataset.moving || (document.documentElement.classList.contains('seated') ? 'desk' : 'room');
    if (main.dataset.stage !== mode) main.dataset.stage = mode;
  };
  const observer = new MutationObserver(sync);
  for (const dialog of dialogs) observer.observe(dialog,{attributeFilter:['open','data-mode']});
  observer.observe(room,{attributeFilter:['data-moving']});
  document.addEventListener('visibilitychange',sync);
  window.addEventListener('pageshow',sync);
  sync();
  return main;
}
