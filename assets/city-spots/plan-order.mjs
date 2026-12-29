import { straightLineKm } from './route.mjs';

// A geographical suggestion, not a claim about street travel time. Keep
// the first stop fixed. Reversing a chain changes at most two end edges,
// so both open and circular trips can be improved without API fan-out.
export function suggestOrder(places, loop) {
  const order = places.slice();
  if (order.length < 3) return order;
  let checks = 60000;
  let changed;
  do {
    changed = false;
    for (let i = 1; i < order.length - 1; i++) {
      for (let j = i + 1; j < order.length; j++) {
        if (--checks < 0) return order;
        const before = order[i - 1], after = order[j + 1] || (loop && order[0]);
        const current = straightLineKm(before, order[i]) + (after ? straightLineKm(order[j], after) : 0);
        const alternative = straightLineKm(before, order[j]) + (after ? straightLineKm(order[i], after) : 0);
        if (alternative + .001 >= current) continue;
        for (let a = i, b = j; a < b; a++, b--) {
          [order[a], order[b]] = [order[b], order[a]];
        }
        changed = true;
      }
    }
  } while (changed);
  return order;
}
