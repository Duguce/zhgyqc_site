import { pointerGestures } from '../input/pointer.mjs';
import { episodes } from '../core/episodes.mjs';
import { observePage } from '../site/awareness.js';
import { createDetails } from '../animation/details.js';

// Wire input, page cues and optional scenes to the same visible-time clock.
export function createStage(rig, dialog, signal, studio) {
  let scenes = studio?.scenes, loading, retryAt = 0, retries = 0;
  function prepare() {
    if (!scenes && !loading && !signal.aborted && performance.now() >= retryAt) {
      const url = SCENES + (retries ? '?retry=' + retries : '');
      loading = import(url).then(module => {
        if (!signal.aborted) scenes = module.createScenes(rig);
      }).catch(() => { retries++; loading = null; retryAt = performance.now() + 15000; });
    }
    return !!scenes;
  }
  const page = studio ? {} : observePage(dialog, signal, prepare);
  const pointer = pointerGestures();
  const details = createDetails(rig, pointer, studio?.random || Math.random);
  function pose(s, p, mood) {
    if (!scenes && (s.days?.sample || ['pet','feed','wake'].includes(s.action) || s.rest > .9)) prepare();
    details.pose(s, p, mood);
    scenes?.pose(s, p, s.time - s.start);
  }
  function draw(s, still) {
    scenes?.draw(s, still);
    details.draw(s, still);
  }
  return {
    ...page, prepare, episodes, pose, draw,
    point: pointer.point, clear: pointer.clear, depart: pointer.depart, react: pointer.react
  };
}
