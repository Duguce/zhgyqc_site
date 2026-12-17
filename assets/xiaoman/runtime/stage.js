import { episodes } from '../core/episodes.mjs';
import { observePage } from '../site/awareness.js';
import { createDetails } from '../animation/details.js';

// Wire input, page cues and optional scenes to the same visible-time clock.
export function createStage(rig, dialog, signal, studio, load) {
  let scenes = studio?.scenes;
  const fetchScenes = !studio && load(SCENES, module => { scenes = module.createScenes(rig); });
  function prepare() {
    if (!scenes) fetchScenes();
    return !!scenes;
  }
  const page = studio ? {} : observePage(dialog, signal, prepare);
  const details = createDetails(rig, studio?.random || Math.random);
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
    react: (s, idle) => s.pointer?.react(s, idle)
  };
}
