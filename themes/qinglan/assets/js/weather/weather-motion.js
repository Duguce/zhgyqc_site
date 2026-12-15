import { frameBudget } from './frame-budget.mjs';

// Loaded on demand for wet weather only. All geometry is in CSS pixels.
export function createWeather(layer, scope, onIdle) {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  layer.append(canvas);
  const header = document.querySelector('.header');
  const main = document.querySelector('main');
  const footer = document.querySelector('.footer');
  const article = scope === 'article';
  const viewer = document.querySelector('.scholar-lightbox');
  const economical = navigator.connection?.saveData || navigator.hardwareConcurrency <= 4;
  const budget = frameBudget(economical);
  const particles = [];
  const edges = [];
  const masks = [];
  let visibleMasks, lastScroll;
  let width, height, gutter, headerHeight, footerTop, palette, count;
  let frame, lastTime, elapsed = 0;
  let rain = 0, snow = 0, depth = 0, wind = 0, target;

  function colors() {
    const css = getComputedStyle(layer);
    // Read resolved colors so the canvas shares the CSS temperature palette.
    palette = { rain: css.color, snow: getComputedStyle(canvas).color,
                rim: css.getPropertyValue('--snow-rim'), top: css.getPropertyValue('--snow-top') };
  }

  // Cache document coordinates, so scrolling only requires reading scrollY.
  function measure() {
    // Only the canvas is viewport-sized when the home landscape scrolls.
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    gutter = main.getBoundingClientRect().left;
    const ratio = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(3200000 / (width * height)));
    const pixelsX = Math.round(width * ratio), pixelsY = Math.round(height * ratio);
    if (canvas.width !== pixelsX) canvas.width = pixelsX;
    if (canvas.height !== pixelsY) canvas.height = pixelsY;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.lineCap = 'round';
    const density = (scope === 'home' ? 1 : .58) * (economical ? .72 : 1);
    count = Math.round(Math.min(190, Math.max(62, width * height / 7200)) *
                       density * (width <= 620 ? .4 : 1));
    while (particles.length < count) {
      particles.push({ x: Math.random(), y: Math.random(), size: Math.random(),
                       phase: Math.random() * 2 * Math.PI, weight: Math.random(), mix: Math.random() });
    }
    edges.length = masks.length = 0;
    lastScroll = null;
    const offset = window.scrollY;
    headerHeight = header.offsetHeight;
    footerTop = footer.getBoundingClientRect().top + offset;
    function mask(box) {
      masks.push({ left: box.left - 7, right: box.right + 7,
                   top: box.top + offset - 5, bottom: box.bottom + offset + 7 });
    }
    // Exclude individual text lines, leaving the empty area beside the bio open.
    const range = document.createRange();
    for (const el of main.querySelectorAll('.hero-body > *, .section-title, .pub-note, .not-found > *')) {
      range.selectNodeContents(el);
      for (const line of range.getClientRects()) mask(line);
      if (el.classList.contains('section-title')) {
        const box = el.getBoundingClientRect();
        const x = range.getBoundingClientRect().right + parseFloat(getComputedStyle(el).columnGap);
        edges.push({ x, y: box.top + offset + box.height / 2, length: box.right - x });
      }
    }
    for (const el of main.querySelectorAll('.timeline-main, .timeline-meta, .pub-list, .fact-list, .scholar-shell > .scholar-hero, .scholar-pagination')) {
      mask(el.getBoundingClientRect());
    }
    for (const el of main.querySelectorAll('.hero-photo, .scholar-shell > .scholar-hero, .entry-grid')) {
      const box = el.getBoundingClientRect();
      edges.push({ x: box.left + 6, y: box.top + offset, length: box.width - 12 });
    }
    resume();
  }

  function visibility(x, y, scroll) {
    // Fade away in the last few pixels before the sticky bar and credits.
    let alpha = Math.min(1, (y - headerHeight) / 24);
    y += scroll;
    alpha = Math.min(alpha, (footerTop - y) / 24);
    if (alpha <= 0) return 0;
    if (article) return Math.min(alpha, Math.max(0, (gutter - Math.min(x, width - x)) / 36));
    for (const box of visibleMasks) {
      const distance = Math.max(box.left - x, x - box.right, box.top - y, y - box.bottom);
      if (distance < 0) return 0;
      alpha = Math.min(alpha, distance / 15);
    }
    return alpha;
  }

  function fall(dt, scroll) {
    if (!article && scroll !== lastScroll) {
      // Include offscreen endpoints, the longest streak and the 15px fade.
      visibleMasks = masks.filter(box => box.bottom >= scroll - 56 && box.top <= scroll + height + 56);
      lastScroll = scroll;
    }
    // Fade individual particles through the changeover instead of switching
    // every drop to a snowflake on the same frame.
    const strength = rain + snow;
    const fraction = rain / strength;
    for (let i = 0; i < count; i++) {
      const p = particles[i];
      const { size, phase, weight } = p;
      const wet = p.mix < fraction;
      let opacity = Math.min(1, (strength - weight * .64) * 4);
      if (rain && snow) opacity *= Math.min(1, Math.abs(fraction - p.mix) * 12);
      if (opacity <= 0) continue;
      const slope = wind * .42;
      const speed = wet ? 290 + 240 * size + rain * 85 : 14 + 27 * size + 12 * target.thaw;
      const drift = wet ? speed * slope : 25 * wind + (11 - 5 * target.thaw) * Math.sin(phase + elapsed * .85);
      p.x = (p.x + dt * drift / (width + 36) + 1) % 1;
      p.y = (p.y + dt * speed / (height + 40)) % 1;
      const x = p.x * (width + 36) - 18;
      const y = p.y * (height + 40) - 20;
      const length = 5 + 10 * size + 4 * rain;
      let alpha = visibility(x, y, scroll);
      if (wet && alpha > 0) alpha = Math.min(alpha, visibility(x - length * slope, y - length, scroll));
      if (alpha <= 0) continue;
      // Keep open space near the text quieter than the outer margins.
      alpha *= .33 + .67 * Math.min(1, Math.abs(p.x - .5) * 2.6);
      ctx.beginPath();
      if (wet) {
        ctx.globalAlpha = alpha * opacity * (.16 + .25 * size);
        ctx.strokeStyle = palette.rain;
        ctx.lineWidth = .55 + size * .55;
        ctx.moveTo(x - length * slope, y - length);
        ctx.lineTo(x, y);
        ctx.stroke();
      } else {
        const radius = .7 + size * (1.65 - .45 * target.thaw);
        ctx.globalAlpha = alpha * opacity * (.34 + .48 * size);
        ctx.fillStyle = palette.snow;
        if (size > .89 + .08 * target.thaw) {
          // A few slowly turning ice crystals among the softer, distant flakes.
          ctx.lineWidth = 1.15;
          ctx.strokeStyle = palette.snow;
          for (let j = 0; j < 3; j++) {
            const angle = phase + elapsed * .32 + j * Math.PI / 3;
            const dx = Math.cos(angle) * 3.25, dy = Math.sin(angle) * 3.25;
            ctx.moveTo(x - dx, y - dy);
            ctx.lineTo(x + dx, y + dy);
          }
          ctx.stroke();
          ctx.beginPath();
          ctx.fillStyle = palette.top;
        }
        ctx.arc(x, y, size > .89 ? 1.05 : radius, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // Snow changes depth over time, but its contour only depends on layout.
  function contour(x, length) {
    const points = [];
    for (let i = 0; i < length; i += 2) {
      const taper = Math.min(1, i / 14, (length - i) / 14);
      const relief = .61 + .17 * Math.sin(i * .046 + x) + .13 * Math.cos(i * .14)
                         + .08 * Math.sin(i * .32) + .05 * Math.cos(i * 1.3);
      points.push(taper * relief);
    }
    return points;
  }

  function snowbank(edge, y) {
    const { x, length } = edge;
    const points = edge.points ??= contour(x, length);
    ctx.beginPath();
    ctx.moveTo(x, y);
    for (let i = 0; i < points.length; i++) {
      ctx.lineTo(x + i * 2, y - points[i] * depth);
    }
    ctx.lineTo(x + length, y);
    ctx.globalAlpha = Math.min(1, depth / 2);
    ctx.lineWidth = 1;
    ctx.strokeStyle = palette.rim;
    ctx.stroke();
    ctx.fillStyle = palette.top;
    ctx.fill();
  }

  function ripples(x, y, length) {
    ctx.strokeStyle = palette.rain;
    ctx.lineWidth = 1;
    const n = Math.ceil(length / 110);
    for (let i = 0; i < n; i++) {
      const t = elapsed * (.6 + .7 * rain) + i * .618 + x * .02;
      const phase = t % 1;
      const center = x + (i + .5 + Math.sin(Math.floor(t) * 31 + i) * .28) * length / n;
      ctx.globalAlpha = rain * (1 - phase) * .67;
      ctx.beginPath();
      ctx.ellipse(center, y, 1 + Math.sqrt(phase) * 14, .4 + phase * 1.9, 0, 0, 2 * Math.PI);
      ctx.stroke();
    }
  }

  function approach(value, goal, step) {
    return value + Math.max(-step, Math.min(step, goal - value));
  }

  function paint(now) {
    frame = 0;
    const gap = now - lastTime;
    if (gap < budget.interval) {
      frame = requestAnimationFrame(paint);
      return;
    }
    const start = performance.now();
    const dt = Math.min(.08, gap / 1000);
    lastTime = now;
    elapsed += dt;
    rain = approach(rain, target.rain, dt / 6);
    snow = approach(snow, target.snow, dt / 6);
    const meltRate = .12 + .45 * target.thaw;
    depth = approach(depth, target.depth, dt * (target.depth > depth ? .35 : meltRate));
    wind = approach(wind, target.wind, dt / 4);
    const scroll = window.scrollY;
    ctx.clearRect(0, 0, width, height);
    if (rain || snow) fall(dt, scroll);
    for (const edge of edges) {
      const y = edge.y - scroll;
      if (y < headerHeight + 6 || y > height + 10 || edge.length < 42) continue;
      if (depth) snowbank(edge, y);
      if (rain) ripples(edge.x, y, edge.length);
    }
    budget.record(performance.now() - start, gap);
    if (rain || snow || depth) frame = requestAnimationFrame(paint);
    else onIdle();
  }

  function resume() {
    cancelAnimationFrame(frame);
    if (!target || document.hidden || viewer?.open || (article && gutter < 16)) return;
    lastTime = performance.now() - budget.interval;
    frame = requestAnimationFrame(paint);
  }

  const sizeObserver = new ResizeObserver(measure);
  const viewerObserver = viewer && new MutationObserver(resume);
  if (viewer) viewerObserver.observe(viewer, { attributes: true, attributeFilter: ['open'] });
  sizeObserver.observe(canvas);
  sizeObserver.observe(main);
  sizeObserver.observe(header);
  sizeObserver.observe(footer);
  document.addEventListener('visibilitychange', resume);
  measure();
  return {
    colors,
    update(data) {
      colors();
      const strength = Math.min(1, Math.max(.2, data.intensity));
      const nextRain = data.sky === 'rain' ? strength : 0;
      const nextSnow = data.sky === 'snow' ? strength : 0;
      const bank = nextSnow && edges.length ? (3 + 3 * strength) * (1 - .72 * data.thaw) : 0;
      if (!target) {
        rain = nextRain;
        snow = nextSnow;
        wind = data.wind;
        depth = Math.min(2, bank * .6);
      }
      target = { rain: nextRain, snow: nextSnow, wind: data.wind, depth: bank, thaw: data.thaw };
      resume();
    },
    destroy() {
      cancelAnimationFrame(frame);
      sizeObserver.disconnect();
      viewerObserver?.disconnect();
      document.removeEventListener('visibilitychange', resume);
      canvas.remove();
    }
  };
}
