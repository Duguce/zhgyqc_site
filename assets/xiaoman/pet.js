import { perch } from './perch.js';
import { createPose } from './motion.js';

const reduced = matchMedia('(prefers-reduced-motion: reduce), (forced-colors: active)');

export function summon(feather) {
  const host = document.createElement('div');
  const root = host.attachShadow({ mode: 'open' });
  root.innerHTML = `
    <style>${STYLES}</style>
    <dialog aria-label="Xiaoman, the mountain messenger">
      <div class="perch">
        <span id="shade"></span>
        <button id="messenger" aria-description="Drag or use the arrow keys to move. Home returns Xiaoman to the corner." aria-label="Move Xiaoman">
          <span id="pet">${ART}</span>
        </button>
      </div>
      <button id="dismiss" aria-label="Send Xiaoman home" title="Send Xiaoman home">×</button>
    </dialog>`;
  const get = selector => root.querySelector(selector);
  const dialog = get('dialog'), button = get('#messenger');
  const pose = createPose(root);
  const lifetime = new AbortController();
  const listen = (target, type, fn) => target.addEventListener(type, fn, { signal: lifetime.signal });
  const state = { time: 0, start: 0, action: '', gaze: [0,0], look: [0,0], weather: {} };
  let frame, last, visible = true, target = [0,0], nextIdle = 5, turn = 0;

  function act(action) {
    state.action = action;
    dialog.classList.toggle('flying', action === 'fly');
    state.start = state.time;
    if (reduced.matches) pose(state);
  }

  // Subscribe to the same conditions as the landscape, including offline fallback.
  function weather() {
    const { sky, period, tone } = document.querySelector('.weather-layer')?.dataset || {};
    dialog.dataset.sky = sky || '';
    dialog.dataset.period = period || '';
    state.weather = {
      night: period === 'night', rain: sky === 'rain', snow: sky === 'snow',
      cold: tone === 'cool', fog: sky === 'fog', cloudy: sky === 'clouds' || sky === 'overcast'
    };
    if (visible && reduced.matches) pose(state);
  }
  // The deferred weather script may still be loading on a fast first click.
  const observer = new MutationObserver(watchWeather);
  function watchWeather() {
    observer.disconnect();
    const layer = document.querySelector('.weather-layer');
    observer.observe(document.body, { childList: true });
    if (layer) observer.observe(layer, { attributes: true, attributeFilter: ['data-sky','data-period','data-tone'] });
    weather();
  }
  watchWeather();

  const duration = { fly: 1.5, wag: 2.6, spread: 2.65, tilt: 2.3, blink: 1.35, breath: 3.6 };
  function animate(now) {
    frame = requestAnimationFrame(animate);
    const dt = Math.min(.06, (now - last) / 1000);
    if (dt < .032) return;
    last = now;
    state.time += dt;
    if (state.time - state.start >= duration[state.action]) act('');
    if (state.time > nextIdle && !state.action) {
      const { rain, snow, night, fog, cloudy } = state.weather;
      const stretch = rain ? 'blink' : snow || night ? 'breath' : fog || cloudy || dialog.classList.contains('edge') ? 'tilt' : 'spread';
      act(['wag', stretch, 'tilt'][turn++ % 3]);
      nextIdle = state.time + (night ? 12 : 8);
    }
    for (let i = 0; i < 2; i++) {
      const aim = state.action === 'fly' ? 0 : target[i];
      state.gaze[i] += (aim - state.gaze[i]) * (1 - Math.exp(-17 * dt));
      state.look[i] += (state.gaze[i] - state.look[i]) * (1 - Math.exp(-6.8 * dt));
    }
    paint();
  }

  function sync() {
    cancelAnimationFrame(frame);
    if (!visible || document.hidden) return;
    if (reduced.matches) {
      state.look = [0,0];
      state.gaze = [0,0];
      state.time = 0;
      act('');
    } else {
      last = performance.now();
      frame = requestAnimationFrame(animate);
    }
  }

  const view = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    sync();
  });
  async function dismiss(restore = true) {
    if (lifetime.signal.aborted) return;
    lifetime.abort();
    view.disconnect();
    observer.disconnect();
    cancelAnimationFrame(frame);
    if (restore && !reduced.matches && visible && state.action !== 'fly') {
      dialog.inert = true;
      get('#dismiss').hidden = true;
      get('#shade').hidden = true;
      // Return to the ridge when visible, otherwise fly off the nearest side.
      origin = source();
      if (origin.y < 64) origin = { x: dock.point.x > innerWidth / 2 ? innerWidth + 50 : -50, y: dock.point.y - 90 };
      const start = performance.now();
      while (!document.hidden && !reduced.matches) {
        const now = await new Promise(requestAnimationFrame);
        const remaining = 1.5 - (now - start) / 480;
        if (remaining <= 0) break;
        paint({ ...state, action: 'fly', start: state.time - remaining });
      }
    }
    dialog.close();
    host.remove();
    feather.hidden = false;
    if (restore) feather.focus({ preventScroll: true });
  }

  listen(get('#dismiss'), 'click', () => dismiss());
  listen(document, 'keydown', e => {
    if (e.key !== 'Escape' || e.defaultPrevented || e.repeat) return;
    if (visible) dismiss(document.activeElement === host);
  });

  listen(window, 'pointermove', e => {
    if (!visible || reduced.matches || e.pointerType !== 'mouse') return;
    const rect = button.getBoundingClientRect();
    const bound = n => Math.max(-1, Math.min(1, n / 175));
    target = [bound(e.clientX - rect.left - rect.width/2), bound(e.clientY - rect.top - rect.height/2)];
  });
  listen(document.documentElement, 'pointerleave', () => { target = [0,0]; });
  listen(button, 'pointerenter', e => {
    if (e.pointerType === 'mouse' && !reduced.matches && !state.action) act('tilt');
  });
  listen(document, 'visibilitychange', sync);
  listen(reduced, 'change', sync);

  function source() {
    const r = feather.parentNode.getBoundingClientRect();
    return { x: r.left, y: r.top };
  }
  let origin = source();
  feather.after(host);
  feather.hidden = true;
  dialog.show();
  const dock = perch(dialog, button, listen, () => {
    if (state.action === 'fly') {
      act('');
      pose(state);
    }
  }, lifetime.signal);
  function paint(frameState = state) {
    if (frameState.action === 'fly') {
      frameState.dx = origin.x - dock.point.x;
      frameState.dy = origin.y - dock.point.y;
    }
    pose(frameState);
  }
  if (!reduced.matches) act('fly');
  paint();
  view.observe(button);
  sync();
}
