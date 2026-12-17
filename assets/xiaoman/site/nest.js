import { localKeepsakes } from '../core/keepsakes.mjs';
import { trackReading } from './reading.js';
import { trackViewer } from './gallery.js';

// Personal Hugo preview only. No visible controls or room assets on site pages.
const {nest, section, entry} = document.querySelector('script[data-nest]').dataset;
const memory = localKeepsakes();
let flush;
if (entry && section === 'blogs') flush = trackReading(memory, entry);
if (entry && section === 'moments') memory.letter(entry);
if (section === 'photos') trackViewer(memory);

function visit() {
  flush?.();
  const hints = new URLSearchParams({from:section});
  const weather = document.querySelector('.weather-layer')?.dataset;
  for (const name of ['temperature','flow','sky','season','period','intensity','sun','utcOffset']) {
    if (weather?.[name]) hints.set(name,weather[name]);
  }
  // Forward only development overrides, never arbitrary page parameters.
  const params = new URLSearchParams(location.search);
  const destination = new URL(nest, location.href);
  if (params.has('weather')) {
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
