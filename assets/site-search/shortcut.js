(function () {
  if (window.top !== window) return;
  const url = document.currentScript.dataset.searchUrl;
  window.addEventListener('keydown', event => {
    if (event.defaultPrevented || event.repeat || event.isComposing || event.keyCode === 229 ||
        event.ctrlKey === event.metaKey || event.altKey || event.shiftKey ||
        event.key.toLowerCase() !== 'k') return;
    const target = event.composedPath()[0];
    if (target.isContentEditable || target.closest?.('input, textarea, select, [role="textbox"], [role="searchbox"], [contenteditable]') ||
        document.querySelector('dialog[open], [aria-modal="true"]:not([hidden])')) return;
    event.preventDefault();
    location.assign(url + '#focus');
  });
})();
