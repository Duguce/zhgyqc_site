import { arrival } from './arrival.js';
import { tabState } from '../core/continuity.mjs';
import { localKeepsakes } from '../core/keepsakes.mjs';
import { trackReading } from './reading.js';
import { trackViewer } from './gallery.js';

// Personal site only. No visible controls or room assets on site pages.
const door = document.querySelector('script[data-nest]').dataset;
const {section, entry, preview} = door;
// Keep the wheel's prefetch and the site-wide shortcut on the same route.
// Hugo preview can pin the classic room in one tab for comparisons.
let classic = false;
if (preview !== undefined) {
  const choice = new URLSearchParams(location.search).get('nest');
  try {
    if (choice === 'classic' || choice === 'cascade') sessionStorage.setItem('xm.retreat.preview', choice);
    classic = sessionStorage.getItem('xm.retreat.preview') === 'classic';
  } catch { classic = choice === 'classic'; }
}
if (!classic) door.nest += 'cascade/';
// Hugo preview only. Keep reading pages and the projected site quiet.
if (MODE === 'preview' && !window.frameElement?.hasAttribute('data-projected') &&
    ['auto','2d','3d'].includes(new URLSearchParams(location.search).get('xiaoman'))) {
  const {pet,rig,drawing,driver}=document.querySelector('script[data-nest]').dataset;
  Promise.all([import(pet),import(rig),import(drawing),arrival({dataset:{driver}})]).then(([actor,motion,art,renderer])=>{
    const origin=document.createElement('div');
    origin.id='xm';
    origin.style.cssText='position:absolute;right:12%;top:100px;width:0;height:0;z-index:3';
    const trigger=document.createElement('button');
    trigger.dataset.driver=driver;
    trigger.style.display='none';
    origin.append(trigger);
    document.body.append(origin);
    actor.summon(trigger,motion.createPose,tabState(),renderer,art.default);
  }).catch(error=>console.warn('Xiaoman preview unavailable',error));
}
let flush;
if (MODE === 'blogs' && entry) flush = trackReading(localKeepsakes(), entry);
if (MODE === 'moments' && entry) localKeepsakes().letter(entry);
if (MODE === 'photos') trackViewer(localKeepsakes());
if (MODE === 'home') {
  const remember = event => {
    const card = event.target.closest?.('.pub-links a')?.closest('.pub-item[id]');
    if (card) localKeepsakes().openPaper(card.id.slice(6));
  };
  document.addEventListener('click',remember);
  document.addEventListener('auxclick',e => { if (e.button === 1) remember(e); });
}

// An entry-local fallback for browsers that evict the page from memory.
window.addEventListener('pageshow', () => {
  if (!Number.isFinite(history.state?.nestScroll)) return;
  const {nestScroll:top, ...state} = history.state;
  history.replaceState(state,'');
  const stop = new AbortController();
  for (const name of ['pointerdown','wheel','keydown','touchstart','pagehide']) {
    window.addEventListener(name, () => stop.abort(), {signal:stop.signal, passive:true});
  }
  document.fonts.ready.then(() => requestAnimationFrame(() => {
    if (!stop.signal.aborted) window.scrollTo({top,behavior:'instant'});
    stop.abort();
  }));
});

function visit() {
  if (window.frameElement?.hasAttribute('data-projected')) return;
  flush?.();
  if (history.state === null || history.state?.constructor === Object) {
    history.replaceState({...history.state,nestScroll:scrollY},'');
  }
  const hints = new URLSearchParams({from:section});
  const weather = document.querySelector('.weather-layer')?.dataset;
  for (const name of ['temperature','flow','sky','season','period','intensity','sun','utcOffset']) {
    if (weather?.[name]) hints.set(name,weather[name]);
  }
  // Forward only development overrides, never arbitrary page parameters.
  const params = new URLSearchParams(location.search);
  const destination = new URL(door.nest, location.href);
  const renderer = params.get('xiaoman');
  if (preview !== undefined && ['2d','3d','auto'].includes(renderer)) destination.searchParams.set('xiaoman',renderer);
  if (preview !== undefined && params.has('weather')) {
    for (const key of ['weather','period','temp','wind','season','intensity']) {
      if (params.has(key)) destination.searchParams.set(key, params.get(key));
    }
  }
  destination.hash = hints;
  location.assign(destination);
}
window.addEventListener('xiaoman:visit-nest', visit);
window.addEventListener('keydown', event => {
  if (event.defaultPrevented || event.repeat || event.isComposing || event.ctrlKey || event.metaKey ||
      !event.altKey || !event.shiftKey || event.code !== 'KeyN' ||
      event.target.isContentEditable || event.target.closest?.('input,textarea,select')) return;
  event.preventDefault();
  visit();
});
