import { driver } from '../loading/driver.js';

// Keep the hand-drawn messenger on the page. This preference is local to
// the summon, so a normal visit to Nest can still prepare the 3D resident.
export function arrival(feather) {
  return driver(feather.dataset.driver,
    matchMedia('(prefers-reduced-motion: reduce), (forced-colors: active)'), 1800, '2d');
}
