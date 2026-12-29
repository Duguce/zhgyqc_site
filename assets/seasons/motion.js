// Only this transparent layer is redrawn on animation frames. The same
// positions are available to the still-image renderer at any resolution.
export function details(canvas, state, portrait, time, clear = true, clockSpace = false) {
  const c = canvas.getContext('2d');
  const { index, sky, night, live } = state;
  const W = canvas.width,
    H = canvas.height,
    h = portrait ? Math.min(H * (clockSpace ? 0.5 : 0.575), W * 0.97) : H;
  const water = H - 0.21 * h,
    u = h / 440;
  c.save();
  if (clear) c.clearRect(0, 0, W, H);
  const wind = state.wind ?? 0.23;
  const wave = (i, t) => 0.5 + 0.5 * Math.sin(i * 372.84 + t);
  const loop = (n) => n - Math.floor(n);
  const xOffset = portrait ? 0.09 : 0.36;
  // A broken line of reflected light on the water.
  c.strokeStyle = night ? '#f4dcaa' : '#fffcdf';
  c.lineWidth = u;
  for (let i = 0; i < 42; i++) {
    const x = W * (xOffset + 0.49 * wave(i, 0)) + 0.018 * W * Math.sin(time * 0.28 + i * 7);
    const y = water + h * (0.013 + loop(i * 0.347) * 0.17);
    c.globalAlpha = 0.39 * wave(i, time * 0.95);
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x + u * (6 + 22 * wave(i * 4, time * 0.44)), y);
    c.stroke();
  }
  const rain = sky === 'rain',
    snow = sky === 'snow' || (!live && [19, 20, 23].includes(index));
  if (!night && !snow && !rain && !['overcast', 'fog'].includes(sky)) {
    const geese = index >= 12 && index <= 16;
    for (let i = 0; i < (geese ? 8 : index >= 18 ? 2 : 4); i++) {
      const f = loop(0.34 + time * 0.016),
        x = W * (0.28 + 0.84 * f) + u * i * 15;
      c.save();
      c.translate(x, H - h * (0.65 + 0.009 * (geese ? Math.abs(i - 4) : i) + 0.02 * Math.sin(time * 0.34 + i)));
      c.scale(u * 0.83, u * 0.83);
      c.globalAlpha = Math.min(1, f * 12, (1 - f) * 12) * 0.8;
      c.fillStyle = '#223b3d';
      const wing = Math.sin(time * (geese ? 3 : 6) + i * 2) * 3 - 2;
      c.beginPath();
      c.moveTo(-8, wing);
      c.quadraticCurveTo(-2, wing - 1, 0, 0);
      c.quadraticCurveTo(2, wing - 1, 8, wing);
      c.quadraticCurveTo(2, wing + 1, 0, 2);
      c.quadraticCurveTo(-2, wing + 1, -8, wing);
      c.fill();
      c.restore();
    }
  }
  const firefly = night && index >= 6 && index < 12;
  const petals = [2, 3, 5, 9, 11].includes(index),
    leaves = index >= 12 && index < 18;
  const count =
    rain || snow ? Math.round(65 + 130 * (state.intensity ?? 0.42)) : firefly ? 16 : petals || leaves ? 10 : 0;
  for (let i = 0; i < count; i++) {
    const f = loop(i * 0.723 + time * (rain ? 0.65 : snow ? 0.088 : 0.057) * (0.8 + 0.44 * wave(i, 0)));
    const x =
      W * (xOffset + (1 - xOffset) * loop(i * 0.367 + wind * f * 0.16 + 0.032 * Math.sin(time * 0.64 + i)));
    const y = firefly && !rain && !snow ? water + (wave(i, time * 0.37) - 0.65) * h * 0.34 : H - h * (0.98 - f);
    const size = u * (0.65 + wave(i, 0));
    c.globalAlpha = Math.min(1, f * 8, (1 - f) * 8);
    if (portrait) c.globalAlpha *= Math.min(1, Math.max(0, (y / H - 0.54) * 9, (x / W - 0.54) * 9));
    if (rain) {
      c.globalAlpha *= 0.4;
      c.strokeStyle = '#608697';
      c.lineWidth = u;
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(x + wind * size * 4, y + size * 8);
      c.stroke();
    } else {
      c.beginPath();
      if (snow || firefly) {
        c.fillStyle = snow ? '#fffdf7' : '#ffe87c';
        c.globalAlpha *= snow ? 0.83 : wave(i, time * 2);
        c.arc(x, y, 1.42 * size, 0, Math.PI * 2);
      } else {
        c.globalAlpha *= 0.8;
        c.fillStyle = leaves ? '#bb6338' : '#f4c1bd';
        c.ellipse(x, y, 1.3 * size, 3 * size, i + time, 0, Math.PI * 2);
      }
      c.fill();
    }
  }
  c.restore();
}

export function motion(canvas) {
  const media = matchMedia('(prefers-reduced-motion: reduce)');
  let visible = true,
    suspended = false,
    frame = 0,
    last = 0,
    state,
    portrait,
    time = 0;
  function run(now) {
    if (now - last >= (portrait ? 32 : 16)) {
      time += Math.min(0.1, (now - last) / 1000);
      last = now;
      details(canvas, state, portrait, time);
    }
    frame = requestAnimationFrame(run);
  }
  function refresh() {
    cancelAnimationFrame(frame);
    const on = !media.matches && visible && !suspended && !document.hidden;
    canvas.parentNode.classList.toggle('still', !on);
    if (state && on) frame = requestAnimationFrame(run);
  }
  media.addEventListener('change', refresh);
  document.addEventListener('visibilitychange', refresh);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    refresh();
  }).observe(canvas);
  return {
    suspend(value) {
      suspended = value;
      refresh();
    },
    update(view, small) {
      state = view;
      portrait = small;
      const scale = Math.min(1.5, devicePixelRatio);
      canvas.width = Math.round(canvas.clientWidth * scale);
      canvas.height = Math.round(canvas.clientHeight * scale);
      details(canvas, state, portrait, time);
      refresh();
    }
  };
}
