// Base joints, wheel feedback, then scene props. Even a still frame must
// let the overlays clear anything left behind by an interrupted action.
export function renderFrame(state, pose, wheel, life, still = false) {
  state.food = wheel?.food;
  pose(state, still ? null : life);
  wheel?.render(state, still);
  life?.render(state, still);
}
