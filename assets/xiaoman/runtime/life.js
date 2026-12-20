import { createDiscoveries } from './discoveries.js';
export { activate } from '../input/activate.js';
import { createStage } from './stage.js';
import { character } from '../animation/character.js';
import { chooseSnack, createTraits } from '../core/traits.mjs';
import { schedule } from '../core/behavior.mjs';
import { createRig } from '../animation/rig.js';
import { baseExpression } from '../core/expression.mjs';
import { drawEffects } from '../animation/effects.js';

// Optional details share the base pose's clock. The wheel, drag and basic
// poses still work if this chunk is unavailable on a slow connection.
export function createLife(root, signal, studio, load) {
  let traits = createTraits();
  const dialog = root.querySelector('dialog');
  const rig = createRig(root);
  let snack, eating = false, previous, scene, release = 0;
  let stage = studio?.stage(rig), turn;
  function expression(s) {
    const changed = turn !== s.turn || previous !== s.action;
    if (changed) rig.clearProps();
    const mood = studio?.mood || traits.mood(s);
    const pose = baseExpression(s, mood, changed ? s.weather : scene);
    s.days?.connect?.(character, createDiscoveries);
    s.days?.pose(s, pose, rig);
    if (stage) stage.pose(s, pose, mood);
    else pose.lids = Math.max(pose.lids, rig.pulse(s.time % 5, 3, .09, .05, .15));
    return pose;
  }

  function render(s, still) {
    if (!still) {
      stage ??= createStage(rig, dialog, signal, null, load);
    }
    s.stage = still ? null : stage;
    const { action, weather: w } = s;
    const changed = turn !== s.turn || previous !== action || still;
    if (still) rig.clearProps();
    if (changed) {
      turn = s.turn;
      previous = action;
      // Keep the original conditions if the weather changes during a catch.
      scene = w;
    }
    rig.reset(changed, s.time, still || action === 'feed');
    const mood = still ? 'calm' : (studio?.mood || traits.mood(s));
    if (dialog.dataset.mood !== mood) dialog.dataset.mood = mood;
    if (action === 'feed' && !eating) {
      snack = chooseSnack(w, snack || s.days?.snack, studio?.random);
      s.favorite = ['sakura','lemonade','mooncake','tanghulu'].includes(snack);
      s.food?.(rig.get('serving'), snack);
      dialog.dataset.snack = snack;
    }
    if (eating && action !== 'feed') delete dialog.dataset.snack;
    eating = action === 'feed';
    s.days?.note(s, snack, still);
    stage?.draw(s, still);
    if (still) return;
    s.days?.draw(s, rig);
    drawEffects(s, rig, scene, release, snack);
  }

  function input(s, event, ...args) {
    if (event === 'drop') release = s.sway;
    return traits.input(s, event, ...args);
  }
  return { schedule, input, expression, precipitation: rig.precipitation, render, reset() { traits = createTraits(); } };
}
