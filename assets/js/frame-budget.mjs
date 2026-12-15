// Sample complete groups of paints. Back off only after sustained pressure
// and require a longer stretch of headroom before restoring full speed.
export function frameBudget(economical) {
  let interval = economical ? 49 : 32;
  let samples = 0, busy = 0, healthy = 0;
  return {
    get interval() { return interval; },
    record(duration, gap) {
      if (economical) return;
      if (duration > 9 || gap > interval + 23) busy++;
      if (++samples < 30) return;
      if (busy >= 8) interval = 49;
      healthy = busy <= 1 ? healthy + 1 : 0;
      if (healthy >= 3) interval = 32;
      samples = busy = 0;
    }
  };
}
