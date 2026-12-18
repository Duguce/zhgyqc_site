// Positive travel is toward the desk. Convert line/page wheels to pixels.
export function wheelDistance(value, mode) {
  return -value * (mode === 1 ? 16 : mode === 2 ? 360 : 1);
}

export function destination(goal, direction) {
  if (goal <= .08) return 0;
  if (goal >= .92) return 1;
  return +(direction > 0);
}
