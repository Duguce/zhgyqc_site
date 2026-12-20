import { prepareDesk } from './desk.js';
import { localKeepsakes } from '../../core/keepsakes.mjs';
import { photoSelection } from '../memory/state.mjs';
import { firstFrame } from './frames.js';
import { watchWeather } from 'js/weather/source.mjs';

// Runs inline so even a failed room bundle leaves a usable way out.
const root = document.documentElement;
const main = document.querySelector('main');
const veil = document.getElementById('arrival');
const outside = main.querySelector('.outlook');
let back = () => outside.click();
const sit = document.getElementById('sit');
const track = veil.querySelector('.arr-track');
const label = veil.querySelector('.arr-phase');
const actions = veil.querySelector('.arr-actions');
const reduced = matchMedia('(prefers-reduced-motion: reduce), (forced-colors: active)');
const atDesk = location.hash === '#desk';
const hints = history.state?.visit || (atDesk ? {} : Object.fromEntries(new URLSearchParams(location.hash.slice(1))));
if (location.hash && !atDesk) history.replaceState({visit:hints}, '', location.pathname + location.search);
const origin = document.referrer && new URL(document.referrer);
if (origin?.origin === location.origin && origin.pathname !== location.pathname) {
  outside.href = origin.href;
  outside.addEventListener('click', e => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || history.length < 2) return;
    e.preventDefault();
    history.back();
  });
}
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && !e.repeat && !document.querySelector('dialog[open]')) back();
});

// Start the close-up alongside the wide plate. Only an explicit data
// saving preference defers it until the first approach.
const loadDesk = prepareDesk(sit);
const eager = atDesk || !navigator.connection?.saveData;

function offerDesk(scene) {
  const caption = document.querySelector('.caption');
  const rail = scene.rail;
  let pending, timer;
  rail.position = rail.goal = 0;
  function cancel() {
    if (pending) {
      pending.abort();
      clearTimeout(timer);
      caption.textContent = '';
    }
    pending = null;
    sit.removeAttribute('aria-busy');
  }
  async function enter(restore = false) {
    if (pending) return;
    sit.setAttribute('aria-busy','true');
    timer = setTimeout(() => { caption.textContent = 'Opening the desk…'; }, 250);
    const attempt = pending = new AbortController();
    try {
      const [desk,,surface] = await loadDesk();
      if (!attempt.signal.aborted) {
        await desk.prepare(scene,surface);
        if (!attempt.signal.aborted) desk.travel(rail.goal,restore);
      }
    } catch {
      if (!attempt.signal.aborted) {
        cancel();
        rail.wake = false;
        rail.goal = 0;
        caption.textContent = 'Select the desk to retry';
      }
    } finally {
      if (pending === attempt) cancel();
    }
  }
  function move(goal,restore = false) {
    if (document.querySelector('dialog[open]')) return;
    if (goal !== 1) rail.wake = false;
    rail.goal = goal;
    if (pending && !goal) return cancel();
    if (rail.travel && !pending) return rail.travel(goal,restore);
    if (goal) return enter(restore);
  }
  rail.move = move;
  function approach(wake) {
    rail.cancelInput?.();
    rail.wake = wake;
    move(1);
  }
  sit.onclick = () => approach(false);
  main.querySelector('.remote .computer').onclick = () => approach(true);
  back = () => {
    rail.cancelInput?.();
    if (pending || rail.tick || rail.goal) move(0);
    else outside.click();
  };
  window.addEventListener('popstate', () => {
    rail.cancelInput?.();
    document.querySelector('dialog[open]')?.close();
    move(+(location.hash === '#desk'));
  });
  window.addEventListener('pagehide',() => { if (pending) move(0); });
  return () => move(1,true);
}
actions.querySelector('button').onclick = () => location.reload();
actions.querySelector('a').onclick = e => {
  e.preventDefault();
  back();
};

// Start the existing site weather cache in parallel with the room, then
// hand the same subscription to the window. No network dependency for entry.
let observation, paint, revealing = false;
const config = document.querySelector('meta[name="site-weather"]');
function weather(data) {
  observation = data;
  if (revealing) return;
  if (paint) return paint(data);
  const sky = data?.sky || hints.sky;
  const snow = document.querySelector('.snowcap');
  if (snow && sky === 'snow' && (data?.temperature ?? Number(hints.temperature)) < 4) {
    snow.src = snow.dataset.src;
  }
}
if (config) watchWeather(config, weather);
else weather(null);
function connect(update) {
  paint = update;
  paint(observation);
}

let value = 0, shown = 0, counter, failed = false;
function count() {
  shown += Math.ceil((value-shown)*.22);
  veil.querySelector('.arr-count').textContent = shown + '%';
  counter = shown < value ? requestAnimationFrame(count) : null;
}
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const demo = PREVIEW && new URLSearchParams(location.search).get('arrival') === 'slow';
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
  if (demo && !final) queue = queue.then(() => wait(points * 48)).then(advance);
  else advance();
  return queue;
}

const started = performance.now();
// A suspended tab or slow connection can still finish without a reload.
const slow = setTimeout(() => {
  label.textContent = 'Still preparing the room';
  actions.hidden = false;
}, 9000);
function fail() {
  failed = true;
  clearTimeout(slow);
  label.textContent = 'The room couldn’t load.';
  actions.hidden = false;
  if (!navigator.onLine) {
    label.textContent = 'Offline · waiting for connection';
    window.addEventListener('online', () => location.reload(), {once:true});
  }
}
async function open() {
  const styled = new Promise((resolve, reject) => {
    // Keep the preload intact. Changing its rel cancels the request in WebKit.
    const style = document.createElement('link');
    style.rel = 'stylesheet';
    style.href = document.querySelector('link[as=style]').href;
    style.onload = resolve;
    style.onerror = reject;
    document.head.append(style);
  });
  // WebKit may retain a failed module preload even across reloads. On a
  // retry only, give the failed import a fresh URL without changing the page.
  const url = new URL(document.querySelector('link[rel=modulepreload]').href);
  const key = 'nest:visit';
  let known = false;
  try { known = sessionStorage.getItem(key) === url.pathname; } catch {}
  const drawing = new URL(DRAWING, location.href);
  if (history.state?.retryModule) {
    const retry = Date.now();
    for (const part of [url, drawing]) part.searchParams.set('retry', retry);
  }
  const bundle = Promise.all([import(url.href), import(drawing.href)]).catch(error => {
    history.replaceState({...history.state,visit:hints, retryModule:true}, '');
    throw error;
  });
  // The stylesheet must be applied before reveal, but it needn't delay
  // the photo requests, weather layers, rig setup or image decoding.
  const memory = localKeepsakes();
  const catalog = JSON.parse(document.getElementById('catalog').textContent);
  const frames = main.querySelectorAll('.print img');
  photoSelection(catalog.photos,memory).prints.forEach((print,i)=>{ frames[i].src = print.src; });
  const resume = !!history.state?.returnTo;
  const table = eager ? loadDesk() : null;
  const [scene] = await Promise.all([
    bundle.then(async ([room, art]) => {
      performance.mark('nest:module');
      progress(5);
      const scene = room.prepare({drawing:art.default, hints, reduced, connect, progress, catalog, memory});
      // Never race a decode of the old worktop against a src replacement.
      const desk = table && table.then(async ([module,,surface]) => {
        await styled;
        await module.prepare(scene,surface);
        progress(10);
        return module;
      });
      const camera = desk && desk.then(async module => {
        scene.primeCamera = await module.inspection();
        progress(8);
      });
      if (!desk) progress(18);
      const plates = async () => {
        await desk;
        await firstFrame(main.querySelector('.room'),progress,styled,0,scene.prints);
        performance.mark('nest:decoded');
      };
      await Promise.all([scene.ready,camera,plates()]);
      return scene;
    }),
    styled.then(() => progress(5)), table
  ]);
  if (history.state?.retryModule) history.replaceState({...history.state,retryModule:false}, '');
  const restore = scene.rememberView();
  const enter = offerDesk(scene);
  if (atDesk && location.hash === '#desk') await enter();
  // Prepaint under the still-opaque card. A late observation is queued
  // until the transition finishes, so it cannot relight a half-visible room.
  const animate = !resume && !reduced.matches;
  const warm = known && !demo && performance.now()-started < 600;
  revealing = true;
  const initial = observation;
  main.dataset.stage = 'arriving';
  // Count the opaque prepaint toward the loading card's minimum dwell.
  // Revalidate the crop until both the time and frame gates have passed.
  await queue;
  const dwell = (warm ? 180 : 430) - (performance.now()-started);
  const prime = () => {
    scene.primeCamera?.();
    return scene.prime();
  };
  await firstFrame(main.querySelector('.room'),null,styled,
    animate ? Math.max(warm ? 80 : 120,dwell) : 0,null,prime);
  performance.mark('nest:stable');
  performance.mark('nest:prepared');
  clearTimeout(slow);
  progress(5, true);
  if (animate && !reduced.matches) {
    if (warm) veil.style.transitionDuration = '.42s';
    veil.classList.add('leaving');
    // Wait on the actual compositor transition (including cancellation).
    await Promise.allSettled(veil.getAnimations().map(animation => animation.finished));
  }
  veil.remove();
  main.inert = false;
  main.removeAttribute('aria-busy');
  document.querySelector('meta[name="theme-color"]').content = '#38201c';
  scene.start(animate);
  revealing = false;
  if (initial !== observation) paint(observation);
  try { sessionStorage.setItem(key,url.pathname); } catch {}
  restore();
  performance.mark('nest:ready');
}
open().catch(fail);
