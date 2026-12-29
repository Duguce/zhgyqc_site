import { moonPath, moonPhase, seasonBlend } from './sky.mjs';

export function colorLandscape(layer, data, coverage) {
  const wind = Math.max(-1, Math.min(1, data.wind));
  layer.dataset.wind = wind < 0 ? 'west' : 'east';
  layer.style.setProperty('--drift', 65 - 36 * Math.abs(wind) + 's');
  layer.style.setProperty('--stars', 1 - coverage * .85);
  layer.style.setProperty('--snow-width', 2.2 - 1.35 * data.thaw);
  layer.style.setProperty('--settle-time', 12 - data.intensity * 6 + 's');
  layer.style.setProperty('--melt-time', 16 - data.thaw * 12 + 's');
}

// Winter, spring, summer, autumn. Mix only local SVG paint, never page tokens.
function pigment(weights, palette) {
  const rgb = [0, 1, 2].map(channel => Math.round(
    weights.reduce((sum, weight, i) => sum + weight * palette[i][channel], 0)));
  return 'rgb(' + rgb.join(',') + ')';
}

export function lightLandscape(layer, landscape, data, sky, now, [buds, , russet]) {
  const { day, progress, twilight } = sky;
  const weights = seasonBlend(data, now);
  const [winter, spring, , autumn] = weights;
  const paint = landscape.style;
  paint.setProperty('--leaf', pigment(weights, [[51, 87, 124], [98, 156, 109], [10, 91, 77], [181, 90, 35]]));
  paint.setProperty('--peak', pigment(weights, [[145, 173, 203], [152, 188, 175], [86, 154, 166], [210, 164, 112]]));
  paint.setProperty('--bloom', spring * (.7 + .23 * buds));
  paint.setProperty('--ochre', autumn * (.7 + .23 * russet));
  paint.setProperty('--winter', winter);
  layer.style.setProperty('--horizon', twilight < 0 ? '#fab6bc' : '#f29b59');
  layer.style.setProperty('--afterglow', Math.abs(twilight) * 66 + '%');
  const moon = landscape.querySelector('.ridge-night path');
  if (!moon) return;
  const altitude = Math.sin(progress * Math.PI);
  const height = day ? 32 - 9 * winter : 32;
  paint.setProperty('--sun-x', (progress - .5) * 94 + 'px');
  paint.setProperty('--sun-y', (13 - height * altitude) + 'px');
  paint.setProperty('--light-side', progress < .5 ? 1 : -1);
  paint.setProperty('--side-light', (day ? .42 : .08) * (1 - altitude));
  paint.setProperty('--dawn', Math.max(0, -twilight));
  paint.setProperty('--dusk', Math.max(0, twilight));
  paint.setProperty('--noon', day ? altitude : 0);
  let moonlight = 0;
  if (!day) {
    const phase = moonPhase(now);
    moon.setAttribute('d', moonPath(phase));
    moonlight = Math.sin(phase * Math.PI) ** 2;
    paint.setProperty('--moon-glow', .18 + .48 * moonlight);
  }
  paint.setProperty('--moonlight', moonlight);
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

  function trackMouse() {
    const listen = active && mouse.matches ? 'addEventListener' : 'removeEventListener';
    window[listen]('pointermove', move, { passive: true });
    document.documentElement[listen]('pointerleave', center);
    window[listen]('blur', center);
    if (active) center();
  }

  function setActive(visible) {
    if (active === visible) return;
    active = visible;
    svg.classList.toggle('in-view', active);
    if (!hasDepth) return;
    const listen = active ? 'addEventListener' : 'removeEventListener';
    window[listen]('scroll', schedule, { passive: true });
    mouse[listen]('change', trackMouse);
    trackMouse();
    if (!active) {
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
