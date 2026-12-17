// Roll once per eligible gesture, never per frame. These timers are local to
// the current summon and use the same visible time as the base gestures.
export function createSecrets(random = Math.random, late = () => true) {
  const ready = new Map();
  let next = 0, previous, rainbow = 0, last = 0;
  function chance(name, time, odds, delay = 120) {
    if (time < next || time < (ready.get(name) || 0) || random() < 1 - odds) return;
    ready.set(name, time + delay);
    next = time + 26;
    return name;
  }
  function weather({ time, weather: w }) {
    if (time < last) {
      ready.clear();
      previous = null;
      next = rainbow = 0;
    }
    last = time;
    if (previous?.rain && w.clear && !w.night) rainbow = time + 48;
    if (!w.clear || w.night) rainbow = 0;
    previous = w;
  }
  function idle(s) {
    const { time, weather: w } = s;
    if (rainbow > time) {
      const name = chance('rainbow', time, 1);
      if (name) rainbow = 0;
      return name;
    }
    if (Math.abs(w.wind) >= .72) return chance('windCatch', time, .22);
    if (w.snow && w.season === 'winter') return chance('snowPal', time, .22);
    if (w.rain || w.snow || w.fog) return;
    if (w.night) {
      if (late() && chance('reading', time, .05, 180)) return 'reading';
      if (w.season === 'summer' && chance('fireflies', time, .22)) return 'fireflies';
      if (w.clear) return chance('wish', time, .15);
    } else if (w.season === 'spring' && w.clear) return chance('butterfly', time, .22);
    else if (w.season === 'autumn' && Math.abs(w.wind) > .06 && Math.abs(w.wind) < .62) {
      return chance('leafCrown', time, .2);
    }
  }
  function accent(name, time) {
    if (name === 'preen') return chance('gold', time, .02);
    if (name === 'sleep') return chance('snackDream', time, .05);
    if (name === 'sneeze') return chance('vault', time, .04);
    if (name === 'wave' || name === 'farewell') return chance('heart', time, .03);
  }
  function after({ action, favorite, time }) {
    if (action === 'feed' && favorite) return chance('twirl', time, .08);
  }
  return { weather, idle, accent, after };
}
