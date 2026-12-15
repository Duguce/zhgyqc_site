import { createBehavior, conditions } from './behavior.mjs';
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
        <button id="messenger" aria-description="Tap to play or wake. Drag or use the arrow keys to move. Home returns Xiaoman to the corner." aria-label="Play with Xiaoman">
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
  let behavior = createBehavior();
  let state = behavior.state;
  let frame, timer, last, visible = true, target = [0, 0], nearby = false;

  // Subscribe to the same conditions as the landscape, including offline fallback.
  function weather() {
    const data = document.querySelector('.weather-layer')?.dataset;
    dialog.dataset.sky = data?.sky || '';
    dialog.dataset.period = data?.period || '';
    state.weather = conditions(data);
    if (visible && reduced.matches) paint();
  }
  // The deferred weather script may still be loading on a fast first click.
  const observer = new MutationObserver(records => {
    if (records.some(record => record.type === 'childList')) watchWeather();
    else weather();
  });
  function watchWeather() {
    observer.disconnect();
    const layer = document.querySelector('.weather-layer');
    observer.observe(document.body, { childList: true });
    if (layer) observer.observe(layer, {
      attributes: true,
      attributeFilter: ['data-sky', 'data-period', 'data-tone', 'data-season',
        'data-temperature', 'data-flow', 'data-intensity', 'data-sun']
    });
    weather();
  }

  function animate(now) {
    const dt = (now - last) / 1000;
    if (dt >= .032) {
      last = now;
      behavior.tick(Math.min(dt, .25), dialog.classList.contains('edge'));
      const tracking = !['fly', 'sleep', 'drag', 'yawn'].includes(state.action);
      const direction = dialog.classList.contains('left') ? -1 : 1;
      for (let i = 0; i < 2; i++) {
        const aim = tracking ? target[i] * (i === 0 ? direction : 1) : 0;
        state.gaze[i] += (aim - state.gaze[i]) * (1 - Math.exp(-17 * dt));
        state.look[i] += (state.gaze[i] - state.look[i]) * (1 - Math.exp(-6.8 * dt));
      }
      paint();
    }
    // Once curled up, only the slow breathing cycle needs a frame.
    if (state.action === 'sleep' && state.curl > .98) {
      timer = setTimeout(() => { frame = requestAnimationFrame(animate); }, 135);
    } else frame = requestAnimationFrame(animate);
  }

  function stop() {
    cancelAnimationFrame(frame);
    clearTimeout(timer);
  }

  function sync() {
    stop();
    if (!visible || document.hidden || lifetime.signal.aborted) return;
    if (reduced.matches) {
      behavior = createBehavior();
      state = behavior.state;
      weather();
    } else {
      last = performance.now();
      frame = requestAnimationFrame(animate);
    }
  }

  function interact(event, vx, vy) {
    if (reduced.matches || !visible) return;
    const sleeping = state.action === 'sleep';
    behavior.interact(event, vx, vy);
    if (sleeping && state.action !== 'sleep') sync();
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
    stop();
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
    if (!visible || reduced.matches || e.pointerType !== 'mouse' || e.buttons || state.action === 'sleep') return;
    const bound = n => Math.max(-1, Math.min(1, n / 175));
    const dx = e.clientX - dock.point.x;
    const dy = e.clientY - dock.point.y + dock.size / 2;
    target = [bound(dx), bound(dy)];
    const distance = Math.hypot(dx, dy);
    if (!nearby && distance < 108) {
      nearby = true;
      interact('near');
    } else if (distance > 135) nearby = false;
  });
  listen(document.documentElement, 'pointerleave', () => { target = [0,0]; nearby = false; });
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
  const dock = perch(dialog, button, listen, interact, lifetime.signal);
  function paint(frameState = state) {
    const action = frameState.action || (frameState.rest > .5 ? 'rest' : 'idle');
    if (dialog.dataset.action !== action) {
      dialog.dataset.action = action;
      dialog.classList.toggle('flying', action === 'fly');
    }
    frameState.mirror = dialog.classList.contains('left');
    if (frameState.action === 'fly') {
      frameState.dx = origin.x - dock.point.x;
      frameState.dy = origin.y - dock.point.y;
    }
    pose(frameState);
  }
  watchWeather();
  if (!reduced.matches) {
    behavior.act('fly');
    paint();
  }
  view.observe(button);
  sync();
}
