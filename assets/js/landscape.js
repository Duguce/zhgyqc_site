// The API provides the city's solar progress and a signed twilight strength.
// Fall back to midday positioning when solar times aren't available.
export function colorLandscape(layer, landscape, data, coverage) {
  const wind = Math.max(-1, Math.min(1, data.wind));
  const twilight = data.twilight || 0;
  const sun = data.sun ?? .5;
  layer.dataset.wind = wind < 0 ? 'west' : 'east';
  layer.style.setProperty('--drift', 65 - 36 * Math.abs(wind) + 's');
  layer.style.setProperty('--stars', 1 - coverage * .85);
  layer.style.setProperty('--horizon', twilight < 0 ? '#f7b8a3' : '#ed906a');
  layer.style.setProperty('--afterglow', Math.abs(twilight) * 60 + '%');
  landscape.style.setProperty('--sun-x', (sun - .5) * 62 + 'px');
  landscape.style.setProperty('--sun-y', (12 - 26 * Math.sin(sun * Math.PI)) + 'px');
}

// The illustration lives in document space. Never transform the fixed rain canvas.
export function observeLandscape(svg) {
  const mouse = matchMedia('(hover: hover) and (pointer: fine) and (min-width: 901px)');
  const hasDepth = svg.querySelector('.plane');
  let pointer, frame, active = false;

  function render() {
    frame = 0;
    const bottom = svg.getBoundingClientRect().bottom;
    const tracking = pointer && pointer.clientY < bottom;
    const x = tracking ? 1 - 2 * pointer.clientX / innerWidth : 0;
    const y = tracking ? 1 - 2 * pointer.clientY / bottom : 0;
    const distance = Math.min(1, Math.max(0, window.scrollY / 200));
    svg.style.setProperty('--pan-x', x * 7.4 + 'px');
    svg.style.setProperty('--pan-y', y * 3 + 'px');
    svg.style.setProperty('--travel', distance * 12 + 'px');
  }
  function schedule() {
    if (!frame) frame = requestAnimationFrame(render);
  }
  function center() {
    pointer = null;
    schedule();
  }
  function move(event) {
    if (event.pointerType !== 'mouse' || !mouse.matches) return;
    pointer = event;
    schedule();
  }

  function setActive(visible) {
    if (active === visible) return;
    active = visible;
    svg.classList.toggle('in-view', active);
    if (!hasDepth) return;
    const listen = active ? 'addEventListener' : 'removeEventListener';
    window[listen]('scroll', schedule, { passive: true });
    window[listen]('pointermove', move, { passive: true });
    document.documentElement[listen]('pointerleave', center);
    window[listen]('blur', center);
    mouse[listen]('change', center);
    if (active) center();
    else {
      pointer = null;
      cancelAnimationFrame(frame);
      frame = 0;
    }
  }
  const observer = new IntersectionObserver(([entry]) => setActive(entry.isIntersecting));
  observer.observe(svg);
  return () => {
    observer.disconnect();
    setActive(false);
  };
}
