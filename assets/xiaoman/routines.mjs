// Only a completed gesture can lead into a second beat. There is no pending
// timer to fire if a finger, the menu, or a new gesture interrupted the first.
export function createRoutines(random) {
  const ready = new Map();
  let bedtime = false;
  function allow(name, time, cooldown, odds) {
    if (time < (ready.get(name) || 0) || random() >= odds) return false;
    ready.set(name, time + cooldown);
    return true;
  }
  function finish({ action, time, feeling }) {
    if (action === 'windDown' || action === 'moonlit') return 'yawn';
    if (action === 'wake' && allow(action, time, 15, 1)) return 'tidy';
    if (action === 'feed' && allow(action, time, 14, .8 + .2 * (feeling?.fed || 0))) return 'sated';
    if (action === 'pet' && allow(action, time, 12, .66 + .32 * (feeling?.trust || 0))) return 'cuddle';
  }
  function beforeSleep({ time, weather: w }, remaining) {
    if (remaining > 9) bedtime = false;
    if (bedtime || remaining > 6 || remaining < 1) return;
    bedtime = true;
    if (!allow('bed', time, 32, .85)) return;
    return w.night && w.clear ? 'moonlit' : 'windDown';
  }
  return { finish, beforeSleep };
}
