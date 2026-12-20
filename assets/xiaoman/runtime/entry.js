import { tabState } from '../core/continuity.mjs';
import { arrival } from '../site/arrival.js';
import { approach } from '../site/approach.js';

const feather = document.querySelector('#xm > button');
// Move the drawing before the deferred weather script mounts the scene.
const scene = document.querySelector('#weather-landscape')?.content;
scene?.querySelector('use[href="#ridge-wall"]')?.parentNode.append(feather.querySelector('#xm-plume'));
if (!window.frameElement?.hasAttribute('data-projected')) {
  feather.hidden = false;
  approach(feather);
  let timer;
  const warm=()=>{clearTimeout(timer);timer=setTimeout(()=>arrival(feather),160)};
  for(const type of ['pointerenter','focus']) feather.addEventListener(type,warm);
  for(const type of ['pointerleave','blur']) feather.addEventListener(type,()=>clearTimeout(timer));
}
let retry = 0;
feather.onclick = async () => {
  if (feather.hasAttribute('aria-busy')) return;
  feather.setAttribute('aria-busy', 'true');
  try {
    const fetchPart = url => import(url + (retry ? '?retry=' + retry : ''));
    const {module, rig, drawing} = feather.dataset;
    const [pet, motion, art, renderer] = await Promise.all([
      fetchPart(module), fetchPart(rig), fetchPart(drawing), arrival(feather)
    ]);
    feather.removeAttribute('title');
    feather.setAttribute('aria-label', 'Summon Xiaoman');
    pet.summon(feather, motion.createPose, tabState(), renderer, art.default);
  } catch {
    retry++;
    feather.title = 'Could not load Xiaoman. Try again';
    feather.setAttribute('aria-label', feather.title);
  } finally {
    feather.removeAttribute('aria-busy');
  }
};
