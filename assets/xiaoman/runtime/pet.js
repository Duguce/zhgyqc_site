import { createBehavior, conditions } from '../core/behavior.mjs';
import { perch } from '../site/perch.js';

const reduced = matchMedia('(prefers-reduced-motion: reduce), (forced-colors: active)');

export function summon(feather, createPose) {
  const host = document.createElement('div');
  const root = host.attachShadow({ mode: 'open' });
  root.innerHTML = `
    <style>${STYLES}</style>
    <dialog aria-label="Xiaoman, the mountain messenger">
      <div class="perch">
        <span id="shade"></span>
        <button id="messenger" aria-expanded="false" aria-description="Tap for actions or to wake. Hold or press Shift+F10 for actions. Drag or use arrow keys to move. Home resets position." aria-label="Play with Xiaoman">
          <span id="pet">${ART}</span>
        </button>
      </div>
      <button id="dismiss" aria-label="Send Xiaoman home" title="Send Xiaoman home">×</button>
    </dialog>`;
  const get = selector => root.querySelector(selector);
  const dialog = get('dialog'), button = get('#messenger');
  const pose = createPose(root);
  const lifetime = new AbortController();
  const listen = (target, type, fn, capture = false) =>
    target.addEventListener(type, fn, { signal: lifetime.signal, capture });
  let behavior = createBehavior();
  let state = behavior.state;
  let frame, timer, last, visible = true, target = [0, 0], nearby = false;
  let wheel, pending, retry = 0;
  let life, days, loading, attempts = 0;
  const calendar = DAYS;
  import(calendar).then(module => {
    if (!lifetime.signal.aborted) days = module.arrive(root, lifetime.signal);
  }).catch(() => {});
  function enhance() {
    if (loading) return;
    const url = LIFE + (attempts ? '?retry=' + attempts : '');
    loading = import(url).then(module => {
      if (lifetime.signal.aborted) return;
      life = module.createLife(root, lifetime.signal);
      if (reduced.matches) paint();
    }).catch(() => { attempts++; loading = null; });
  }

  // Subscribe to the same conditions as the landscape, including offline fallback.
  function weather() {
    const data = document.querySelector('.weather-layer')?.dataset;
    dialog.dataset.sky = data?.sky || '';
    dialog.dataset.period = data?.period || '';
    state.weather = conditions(data);
    days?.refresh();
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
        'data-temperature', 'data-flow', 'data-intensity', 'data-sun', 'data-utc-offset']
    });
    weather();
  }

  function animate(now) {
    if (reduced.matches) return sync();
    const dt = (now - last) / 1000;
    if (dt >= .032) {
      last = now;
      behavior.tick(Math.min(dt, .25), dialog.classList.contains('edge'));
      const tracking = !['fly', 'sleep', 'drag', 'yawn'].includes(state.action);
      const direction = dialog.classList.contains('left') ? -1 : 1;
      for (let i = 0; i < 2; i++) {
        const aim = tracking ? (wheel?.aim || target)[i] * (i === 0 ? direction : 1) : 0;
        state.gaze[i] += (aim - state.gaze[i]) * (1 - Math.exp(-17 * dt));
        state.look[i] += (state.gaze[i] - state.look[i]) * (1 - Math.exp(-6.8 * dt));
      }
      paint();
    }
    // Keep the full rate through transitions, brief blinks and direct input.
    const delay = state.action === 'sleep' && state.curl > .98 ? 176 :
      !state.action && state.rest > .98 && !nearby && !state.rain && !state.snow ? 48 : 0;
    if (delay) timer = setTimeout(() => { timer = null; frame = requestAnimationFrame(animate); }, delay);
    else frame = requestAnimationFrame(animate);
  }

  function stop() {
    cancelAnimationFrame(frame);
    clearTimeout(timer);
    timer = null;
  }

  function sync() {
    stop();
    days?.touch?.cancel();
    state.stage?.pause?.();
    state.stage?.clear();
    if (!visible || document.hidden || lifetime.signal.aborted) return;
    dialog.toggleAttribute('data-still', reduced.matches);
    if (reduced.matches) {
      if (!wheel?.open && state.action !== 'sleep') {
        life?.reset();
        behavior = createBehavior();
        state = behavior.state;
      }
      weather();
    } else {
      enhance();
      last = performance.now();
      frame = requestAnimationFrame(animate);
    }
  }

  async function open() {
    if (wheel?.open || pending) return;
    if (!wheel) {
      const token = pending = {};
      try {
        const url = WHEEL + (retry ? '?retry=' + retry : '');
        const module = await import(url);
        if (pending !== token || lifetime.signal.aborted) return;
        wheel = module.mount(root, dock, interact, listen);
        button.removeAttribute('title');
      } catch {
        retry++;
        button.title = 'Could not open actions. Try again';
        return;
      } finally {
        if (pending === token) pending = null;
      }
    }
    behavior.interact('menu');
    wheel.show(state);
    paint();
  }

  function interact(event, vx, vy, displacement) {
    if (state.action === 'drag' && !['drag', 'drop', 'move'].includes(event)) return;
    if (event === 'near' && (wheel?.open || reduced.matches)) return;
    const asleep = state.action === 'sleep' || state.action === 'yawn';
    if (event === 'feed' || event === 'pet') enhance();
    if (event !== 'near' && state.action !== 'drag') state.stage?.pause?.();
    days?.interact(event, state, dock.point.y);
    if (!reduced.matches && life) event = life.input(state, event, vx, vy, displacement);
    if (event === 'menu') return open();
    if (event === 'tap') {
      if (!wheel?.open && !pending && !asleep) return open();
      if ((wheel?.open || pending) && (asleep || reduced.matches)) event = 'close';
    }
    if (event !== 'near') {
      pending = null;
      wheel?.hide();
    }
    const sleeping = state.action === 'sleep';
    behavior.interact(event, vx, vy);
    if (reduced.matches) {
      if (state.action === 'yawn') behavior.act('sleep');
      state.curl = +(state.action === 'sleep');
      if (['wake', 'land', 'drag'].includes(state.action)) behavior.act('');
      if (['pet', 'feed'].includes(state.action)) {
        clearTimeout(timer);
        state.start = state.time - .48;
        timer = setTimeout(() => {
          if (state.action === event) interact('move');
        }, 1600);
      }
      paint();
    } else if (sleeping && state.action !== 'sleep') sync();
    else if (timer && visible && !document.hidden) {
      stop();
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

  // The ring slides inward at a corner. A second tap on the original spot
  // should still hit Xiaoman, even when a sector has moved under the pointer.
  let tap;
  listen(dialog, 'click', e => {
    if (!e.detail || reduced.matches) return;
    if (button.contains(e.target)) tap = e;
    else if (wheel?.open && tap && e.timeStamp - tap.timeStamp < 490 &&
        Math.hypot(e.clientX - tap.clientX, e.clientY - tap.clientY) < 16) {
      tap = null;
      e.stopPropagation();
      interact('tap');
      button.focus({ preventScroll: true });
    }
  }, true);
  listen(get('#dismiss'), 'click', () => dismiss());
  listen(document, 'keydown', e => {
    if (e.key !== 'Escape' || e.defaultPrevented || e.repeat) return;
    if (wheel?.open || pending) {
      interact('close');
      button.focus({ preventScroll: true });
      return;
    }
    if (visible) dismiss(document.activeElement === host);
  });
  listen(document, 'pointerdown', e => {
    state.stage?.clear();
    if (!e.composedPath().includes(button)) days?.touch?.cancel();
    if ((wheel?.open || pending) && !e.composedPath().includes(host)) interact('close');
  });

  listen(window, 'pointermove', e => {
    if (!visible || reduced.matches || e.pointerType !== 'mouse' || e.buttons || state.action === 'sleep') return;
    const bound = n => Math.max(-1, Math.min(1, n / 175));
    const dx = e.clientX - dock.point.x;
    const dy = e.clientY - dock.point.y + dock.size / 2;
    state.stage?.point(dx / dock.size, dy / dock.size, e.timeStamp, state.mirror);
    target = [bound(dx), bound(dy)];
    const distance = Math.hypot(dx, dy);
    if (!nearby && distance < 108) {
      nearby = true;
      interact('near');
    } else if (distance > 135) nearby = false;
  });
  function leave() { target = [0,0]; nearby = false; state.stage?.clear(); }
  listen(document.documentElement, 'pointerleave', () => {
    target = [0,0];
    nearby = false;
    state.stage?.depart?.();
  });
  listen(window, 'blur', leave);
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
  const dock = perch(dialog, button, listen, interact, lifetime.signal, () =>
    !reduced.matches && !wheel?.open && !pending && !['fly','sleep','yawn'].includes(state.action) ? days?.touch : null);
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
    frameState.days = days;
    pose(frameState, reduced.matches ? null : life);
    wheel?.render(frameState, reduced.matches);
    life?.render(frameState, reduced.matches);
  }
  watchWeather();
  if (!reduced.matches) {
    behavior.act('fly');
    paint();
  }
  view.observe(button);
  sync();
}
