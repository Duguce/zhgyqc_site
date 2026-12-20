import { driver } from '../loading/driver.js';

// Intent warms only the small driver. The engine and GLB wait for a summon.
export function arrival(feather) {
  return driver(feather.dataset.driver,
    matchMedia('(prefers-reduced-motion: reduce), (forced-colors: active)'), 1800);
}
