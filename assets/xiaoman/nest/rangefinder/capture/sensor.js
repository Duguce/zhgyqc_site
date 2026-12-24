import {cadence} from './exposure.mjs';

// At most one sampling loop per camera, including rapid album round trips.
// An old decode may finish, but cannot present into a new live session.
export function sensor(studio,reduced,state,present,fallback) {
  const clock=cadence();
  let generation=0, busy=false, nextQuiet=0, timer;
  async function sample(now=performance.now()) {
    timer=requestAnimationFrame(sample);
    if (busy || document.hidden || state.review ||
        (reduced.matches ? now<nextQuiet : !clock.due(now))) return;
    nextQuiet=now+450;
    clock.begin(now);
    busy=true;
    const token=generation, start=performance.now();
    try {
      await studio.sample(true);
      if (token!==generation || state.review) return;
      present();
      clock.finish(performance.now()-start);
    } catch { if (token===generation) fallback(); }
    finally { busy=false; }
  }
  function stop() {
    generation++;
    cancelAnimationFrame(timer);
  }
  return {stop,start(){stop();sample();}};
}
