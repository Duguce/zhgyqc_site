// Keep the current weather options and their cooldowns. Personality only
// changes the relative odds of actions which are already available.
export function choose(pool, random, [affection, food, play, sleep, curiosity], feeling, weather) {
  if (feeling) {
    play += feeling.excitement * .6;
    affection += feeling.trust * .5;
    sleep += feeling.tired * .65;
    curiosity += feeling.wary * .5;
  }
  const preferences = {
    wag: affection, tilt: curiosity, breath: sleep, dream: sleep,
    scan: curiosity, inspect: curiosity, spread: play, stretch: play,
    tail: play, groom: food, scarf: affection, catch: play,
    blossoms: play, snowball: play, maple: curiosity, stargaze: sleep
  };
  // Scale only eligible gestures, after cooldowns. The same personality
  // can reach for a warm shower and tuck its wings away in a cold one.
  const { warmth = 0, thaw = .5, wet = 0, snow } = weather || {};
  const cold = Math.max(0, -warmth);
  const bias = {
    bundle: snow ? 5 * (1 - thaw) : 7 * cold,
    melt: .14 + 5 * thaw, snowball: 1.4 - thaw, flake: 1.45 - thaw,
    probe: (1 + warmth) ** 2 + .1, shelter: .45 + wet + 4 * cold,
    catch: snow ? 1 : Math.max(.1, 1 + warmth), shake: 1 + .7 * warmth,
    evening: 4, fan: 1 + warmth, wipe: 1 + warmth ** 2,
    blossoms: 1 - .9 * Math.max(0, warmth)
  };
  const weights = pool.map(name => (1 + 3 * (preferences[name] || 0)) * (bias[name] ?? 1));
  let pick = random() * weights.reduce((a, b) => a + b, 0);
  return pool.find((_, i) => (pick -= weights[i]) <= 0) ?? pool.at(-1);
}

// Count deliberate changes of direction, not pointer events. Tiny jitters and
// motion on separate drags must never add up to a dizzy spell.
export function createTraits() {
  let lastTap = -Infinity, lastPat = -Infinity, taps = 0, pats = 0;
  let lastTurn = -Infinity, turns = 0, direction = 0, dizzyAfter = 0;
  let origin = [0, 0];
  let affection = -Infinity, shaken = -Infinity;

  function input(s, event, vx, vy, position) {
    const { time, action } = s;
    if (event === 'near') return event;
    if (event === 'tap' && !['sleep', 'yawn', 'wake'].includes(action)) {
      taps = time - lastTap < .64 ? taps + 1 : 1;
      lastTap = time;
      if (taps === 3) {
        taps = 0;
        return 'play';
      }
    } else taps = 0;
    if (event === 'pet') {
      shaken = -Infinity;
      affection = time;
      pats = time - lastPat < 5 ? pats + 1 : 1;
      lastPat = time;
      if (pats === 3) {
        pats = 0;
        return 'shy';
      }
    } else if (event !== 'tap' && event !== 'menu') pats = 0;
    if (event === 'feed') affection = time;
    if (event === 'drag') {
      if (action !== 'drag' || time - lastTurn > .6) {
        direction = turns = 0;
        origin = action === 'drag' ? position : [0, 0];
        lastTurn = time;
      }
      const axis = Math.abs(vx) > Math.abs(vy) ? 0 : 1;
      const speed = axis ? vy : vx;
      const sign = Math.sign(speed);
      const next = sign * (axis + 1);
      if (Math.abs(speed) >= 550 && (direction === next || sign * (position[axis] - origin[axis]) >= 28)) {
        if (next === -direction) turns++;
        else if (next !== direction) turns = 0;
        origin = position;
        direction = next;
        lastTurn = time;
      }
    }
    if (event === 'drop' && turns >= 3 && time - lastTurn < .4 && time >= dizzyAfter) {
      dizzyAfter = time + 8;
      shaken = time;
      affection = -Infinity;
      return 'tumble';
    }
    return event;
  }

  function mood({ action, time, weather, rest, feeling }) {
    if (['windDown','moonlit','return'].includes(action)) return 'sleepy';
    if (['notice','glance','study','melt'].includes(action)) return 'curious';
    if (action === 'sated' || action === 'cuddle') return 'content';
    if (['yawn', 'sleep'].includes(action)) return 'sleepy';
    if (action === 'shy') return 'shy';
    if (action === 'tumble') return 'dizzy';
    if (action === 'play') return 'playful';
    if (action === 'curious' || action === 'catch') return 'curious';
    if (action === 'happy' || time - affection < 8) return 'happy';
    if (time - shaken < 14) return 'wary';
    if (feeling?.wary > .22) return 'wary';
    if (feeling?.excitement > .49) return 'playful';
    if (feeling?.fed > .3 || feeling?.trust > .3) return 'content';
    if (time - affection < 28) return 'content';
    if (weather.night && rest > .4) return 'sleepy';
    return weather.cold ? 'cozy' : 'calm';
  }
  return { input, mood };
}

const snacks = {
  spring: ['strawberry', 'cherries', 'sakura'],
  summer: ['watermelon', 'iceCream', 'lemonade'],
  autumn: ['chestnut', 'apple', 'mooncake'],
  winter: ['sweetPotato', 'cookie', 'tanghulu']
};

export function chooseSnack({ season, hot, cold }, previous, random = Math.random) {
  const items = Object.hasOwn(snacks, season) ? snacks[season] : null;
  if (!items) return 'cookie';
  const roll = random();
  if (roll < .1 && previous !== items[2]) return items[2];
  const preferFirst = cold ? .73 : hot ? .37 : .55;
  const index = roll < preferFirst ? 0 : 1;
  return items[index] === previous ? items[1 - index] : items[index];
}
