// Both Nest renderers use the same progress easing, labels and final dissolve.
export function arrival(veil,reduced,demo) {
  const track=veil.querySelector('.arr-track');
  const label=veil.querySelector('.arr-phase');
  let value = 0, shown = 0, counter, failed = false;
  function count() {
    shown += Math.ceil((value-shown)*.22);
    veil.querySelector('.arr-count').textContent = shown + '%';
    counter = shown < value ? requestAnimationFrame(count) : null;
  }
  const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
  let queue = Promise.resolve();
  function progress(points, final = false) {
    const advance = () => {
      if (failed) return;
      value = Math.min(final ? 100 : 99,value+points);
      track.setAttribute('aria-valuenow', value);
      track.firstElementChild.style.width = value + '%';
      if (final || reduced.matches) {
        cancelAnimationFrame(counter);
        shown = value;
        count();
      } else if (!counter) count();
      const text = value === 100 ? 'Welcome home' : value >= 95 ? 'Almost home'
        : value >= 75 ? 'Waking Xiaoman' : value >= 50 ? 'Gathering the light'
        : value >= 10 ? 'Preparing the room' : 'Opening the window';
      if (label.textContent !== text) label.textContent = text;
    };
    // Only the local preview can slow down the display of completed steps.
    if (PREVIEW && demo && !final) queue = queue.then(() => wait(points * 48)).then(advance);
    else advance();
    return queue;
  }

  async function reveal(animate,warm=false) {
    await queue;
    if (failed) return;
    progress(5, true);
    if (animate && !reduced.matches) {
      if (warm) veil.style.transitionDuration = '.42s';
      veil.classList.add('leaving');
      // Wait on the actual compositor transition (including cancellation).
      await Promise.allSettled(veil.getAnimations().map(animation => animation.finished));
    }
    if (!failed) veil.remove();
  }
  function stop() {
    failed = true;
    cancelAnimationFrame(counter);
  }
  return {progress,stop,reveal,settled:()=>queue};
}
