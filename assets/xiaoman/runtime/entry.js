import { tabState } from '../core/continuity.mjs';
import { approach } from '../site/approach.js';

const feather = document.querySelector('#xm > button');
// Move the drawing before the deferred weather script mounts the scene.
const scene = document.querySelector('#weather-landscape')?.content;
scene?.querySelector('use[href="#ridge-wall"]')?.parentNode.append(feather.querySelector('#xm-plume'));
if (!window.frameElement?.hasAttribute('data-projected')) {
  feather.hidden = false;
  approach(feather);
}
let retry = 0;
feather.onclick = async () => {
  if (feather.hasAttribute('aria-busy')) return;
  feather.setAttribute('aria-busy', 'true');
  try {
    const fetchPart = url => import(url + (retry ? '?retry=' + retry : ''));
    const [pet, rig] = await Promise.all([fetchPart(feather.dataset.module), fetchPart(feather.dataset.rig)]);
    feather.removeAttribute('title');
    feather.setAttribute('aria-label', 'Summon Xiaoman');
    pet.summon(feather, rig.createPose, tabState());
  } catch {
    retry++;
    feather.title = 'Could not load Xiaoman. Try again';
    feather.setAttribute('aria-label', feather.title);
  } finally {
    feather.removeAttribute('aria-busy');
  }
};
