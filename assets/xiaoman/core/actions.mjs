// A single clock owns the active clip. A gesture like a sneeze can be
// spontaneous or requested, so priority belongs to its source, not its name.
export const priority = { idle: 1, page: 1.5, near: 2, pointer: 3, direct: 4, drag: 5 };

export const episodes = {
  sunbathe: 4.2, probe: 3.6, snowball: 4.6, blossoms: 3.9, maple: 4.8,
  gust: 3.4, stargaze: 4.5, bundle: 4.2, evening: 4.6, preen: 3.3,
  circle: 2.1, swat: 1.4, nuzzle: 2.2, startle: 1.25
};

// Infrequent poses are drawn by the optional scenes module.
export const scenes = {
  groom: 3.8, scarf: 3.1, inspect: 3.4, scan: 3.6, dream: 3.8,
  tidy: 3.8, sated: 4.5, cuddle: 3.45, windDown: 4, moonlit: 4, melt: 4.65,
  study: 4.6, notice: 1.95, glance: 1.65, breeze: 1.45, farewell: 2.55,
  dim: 1.65, shield: 2.3, return: 2.85
};

export const secrets = {
  wish: 4.8, butterfly: 5.4, fireflies: 5.6, leafCrown: 4.9, snowPal: 5.8,
  rainbow: 4.6, windCatch: 4.2, gold: 3.3, snackDream: 5.8, vault: 2.4,
  twirl: 2.25, heart: 2.8, reading: 6.2, bow: 1.85, chase: 2.75, seek: 2.6
};

export const direct = {
  menu: Infinity, drag: Infinity, sleep: Infinity,
  fly: 1.5, wag: 2.6, spread: 2.65, tilt: 2.3, blink: 1.35, breath: 3.6,
  curious: 1.8, happy: 1.15, land: .6, yawn: 4, wake: 1.5, pet: 2.35, feed: 2.6,
  tumble: 2.7, play: 1.9, shy: 2.6, tail: 3.1
};

export const duration = {
  ...secrets,
  ...scenes,
  ...direct,
  sneeze: 2.4,
  catch: 2.7, shelter: 3, stretch: 2.8, moon: 3.4,
  petal: 3.8, leaf: 3.6, fan: 3.2, hug: 3.5, wipe: 2.3, shake: 1.4, flake: 3.5,
  ...episodes
};

export function transition(state, name, source = 'direct') {
  if (name && (!Object.hasOwn(priority, source) || !Object.hasOwn(duration, name))) return false;
  if (state.action === 'drag') {
    if (name && name !== 'land' && name !== 'tumble') return false;
  } else if (name && priority[source] < priority[state.source] &&
      state.time - state.start < duration[state.action]) return false;
  state.action = name;
  state.source = name ? source : '';
  state.start = state.time;
  state.turn++;
  return true;
}
