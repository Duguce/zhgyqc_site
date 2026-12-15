import { localSky, moonPath, moonPhase } from './sky.mjs';

export function colorLandscape(layer, data, coverage) {
  const wind = Math.max(-1, Math.min(1, data.wind));
  layer.dataset.wind = wind < 0 ? 'west' : 'east';
  layer.style.setProperty('--drift', 65 - 36 * Math.abs(wind) + 's');
  layer.style.setProperty('--stars', 1 - coverage * .85);
}

// Only the sky clock needs a minute tick. The forecast keeps its own cache interval.
export function lightLandscape(layer, landscape, data) {
  const now = Date.now();
  const { day, season, progress, twilight } = localSky(data, now);
  layer.dataset.period = day ? 'day' : 'night';
  if (!landscape) return;
  layer.dataset.season = season;
  layer.style.setProperty('--horizon', twilight < 0 ? '#f7b8a3' : '#ed906a');
  layer.style.setProperty('--afterglow', Math.abs(twilight) * 60 + '%');
  const moon = landscape.querySelector('.ridge-night path');
  if (!moon) return;
  const altitude = Math.sin(progress * Math.PI);
  const height = day && season === 'winter' ? 23 : 32;
  landscape.style.setProperty('--sun-x', (progress - .5) * 94 + 'px');
  landscape.style.setProperty('--sun-y', (13 - height * altitude) + 'px');
  landscape.style.setProperty('--light-side', progress < .5 ? 1 : -1);
  landscape.style.setProperty('--side-light', day ? .36 - altitude * .22 : .05);
  if (!day) {
    const phase = moonPhase(now);
    moon.setAttribute('d', moonPath(phase));
    landscape.style.setProperty('--moon-glow', .18 + .48 * Math.sin(phase * Math.PI));
  }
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
    svg.classList.toggle('tracking', !!tracking);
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
      svg.classList.remove('tracking');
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
