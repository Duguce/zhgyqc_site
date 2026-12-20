import { createSampler } from '../core/pose.mjs';

// Sample once, before either renderer writes a joint. A failed model draw
// can immediately paint the vector fallback from this same frame.
export function createFrame(pose, drawModel) {
  const sample = createSampler();
  return function renderFrame(state, wheel, life, still = false) {
    state.hasWheel = !!wheel;
    state.food = wheel?.food;
    const layers = still ? null : life;
    const frame = sample(state, layers?.expression?.(state), still);
    const model = !!drawModel?.(state, frame.cues);
    pose?.(state, layers, frame, model);
    wheel?.render(state, still, frame.cues, model);
    life?.render?.(state, still);
    return frame.cues;
  };
}
