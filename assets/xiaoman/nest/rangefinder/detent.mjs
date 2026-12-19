// Integrate displacement in clicks. Keep a narrow dead band around half
// travel, then seat the nearest notch on release. Don't bank excess travel
// beyond the compensation dial's hard stops.
export function detent(offset,delta,ev,release=false) {
  const t=offset+delta;
  const n=Math.sign(t)*Math.floor(Math.abs(t)+(release?.5:.43));
  const steps=ev==null ? n : Math.max(-6-ev,Math.min(6-ev,n));
  let rest=t-steps;
  if (ev!=null && Math.abs(ev+t)>6) rest=Math.sign(rest)*Math.min(.35,Math.abs(rest));
  return {steps,rest:release ? 0 : rest};
}
