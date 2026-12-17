// One short-lived snapshot per tab, distinct from long-term affinity.
// Store deadlines, never a list of visits, routes or individual gestures.
const key = 'xiaoman.state.v1';
const lifetime = { sleep: 30*60000, feed: 90000, pet: 60000, play: 30000, tired: 120000 };

export function continuity(storage, now = Date.now) {
  function read() {
    const record = {};
    try {
      const saved = JSON.parse(storage.getItem(key));
      const time = now();
      for (const [name, duration] of Object.entries(lifetime)) {
        const end = saved?.[name];
        if (Number.isFinite(end) && end > time && end <= time + duration) record[name] = end;
      }
    } catch { /* Private browsing or corrupt state. */ }
    return record;
  }

  function note(action, afterSleep = false) {
    if (action === 'shy') action = 'pet';
    if (action === 'yawn') action = 'sleep';
    if (afterSleep !== false && !['sleep','yawn'].includes(afterSleep) &&
        !Object.hasOwn(lifetime,action)) action = 'wake';
    if (!Object.hasOwn(lifetime,action) && action !== 'wake') return;
    const record = read();
    if (action === 'tired' && record.sleep) return;
    if (action !== 'sleep') delete record.sleep;
    if (action !== 'tired') delete record.tired;
    if (action !== 'wake') record[action] = now() + lifetime[action];
    try {
      if (Object.keys(record).length) storage.setItem(key, JSON.stringify(record));
      else storage.removeItem(key);
    } catch { /* Interaction still works without storage. */ }
  }

  function resume(controller, inRoom) {
    const record = read();
    const state = controller.state;
    const remaining = name => record[name] ? Math.max(0, (record[name] - now()) / lifetime[name]) : 0;
    const fed = remaining('feed'), trust = remaining('pet'), excitement = remaining('play');
    const asleep = !!record.sleep;
    const waking = !asleep && ['sleep','yawn'].includes(state.action);
    state.arrival = { fed, trust, excitement, fatigue:remaining('tired') };
    // Keep the usual flight and calendar greeting on site pages. The face
    // and posture carry the feeling independently of that greeting.
    if (!asleep && !waking && (!inRoom || !(fed || trust || excitement))) return false;
    // Never repeat feed/pet or award another bond point on navigation.
    const action = asleep ? 'sleep' : waking ? 'wake' : excitement > Math.max(fed,trust)
      ? 'happy' : fed >= trust ? 'sated' : 'cuddle';
    controller.interact('move');
    controller.act(action, 'idle');
    state.rest = state.curl = +asleep;
    return true;
  }
  function leave(state) {
    if (state.rest > .65 && !state.curl) note('tired');
  }
  return {note,resume,leave};
}

export function tabState() {
  let storage;
  try { storage = window.sessionStorage; } catch { /* Disabled by the visitor. */ }
  return continuity(storage);
}
