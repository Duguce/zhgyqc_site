// The original code/TeX stays readable while enhanced rendering waits.
// Previews are explicitly requested, so finish them even below the fold.
const waiting = new WeakMap();
let observer;

export function whenVisible(node, render) {
  queueMicrotask(() => {
    if (!node.isConnected) return;
    if (!globalThis.IntersectionObserver || node.closest('.qc-preview')) {
      render();
      return;
    }
    if (!observer) observer = new IntersectionObserver(entries => {
      for (const { target, isIntersecting } of entries) {
        if (!isIntersecting && target.isConnected) continue;
        observer.unobserve(target);
        const run = waiting.get(target);
        waiting.delete(target);
        if (target.isConnected) run?.();
      }
    });
    waiting.set(node, render);
    observer.observe(node);
  });
}
