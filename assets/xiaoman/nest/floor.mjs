// Coordinates on the uncropped room plate. The gate is the last step on
// wood before a jump, never a standing position on the wicker itself.
const plans = {
  wide: { rug:[23,89,1], window:[34,87,.91], desk:[40,88,.95], lamp:[30,88,.93],
    gate:[75,88,.93], bed:[92.8,64,.82], sun:[27,89,.97],
    rim:'85% 74%,87% 60%,90% 63%,94% 65%,100% 65%' },
  square: { rug:[24,92,1], window:[62,90,.8], desk:[36,88,.85], lamp:[31,89,.87],
    gate:[69,89,.82], bed:[90,68,.57], sun:[14,91,.96],
    rim:'76% 80%,79% 66%,86% 68%,95% 70%,100% 70%' },
  tall: { rug:[23,92,1], window:[49,84,.76], desk:[38,83,.8], lamp:[30,85,.84],
    gate:[54,92,.85], bed:[80,90,.58], sun:[12,92,.96],
    rim:'54% 95%,57% 84%,66% 89%,75% 90%,95% 96%,100% 95%' }
};

export function floorPlan(crop, visible, sun, size, pan = 0) {
  const plan = plans[crop];
  // Keep the silhouette inside the viewport on narrow and panoramic crops.
  const margin = Math.max(0,50 * visible - 43 * size);
  const points = {};
  for (const [name,point] of Object.entries(plan)) {
    if (!Array.isArray(point)) continue;
    const [x,y,k] = point;
    const span = name === 'bed' ? Math.max(0,50 * visible - 44 * size * k) : margin;
    const desired = name === 'sun' ? 50 + x * (1-2*sun) : x;
    points[name] = [Math.max(50-pan-span, Math.min(50-pan+span,desired)),y,k];
  }
  const bed = 'polygon(0 0,100% 0,' + plan.rim.split(',').reverse().join(',') + ',66% 100%,0 100%)';
  return {points,bed};
}

export function smooth(t) {
  t = Math.min(1,Math.max(0,t));
  return t*t*(3-2*t);
}
const mix = (a,b,t) => a + (b-a)*t;

// A short look ahead, acceleration, then deceleration. Phase is measured
// in strides travelled, so feet don't keep marching as the body stops.
export function path(a, b, aspect, size, jump, hurry) {
  const dx = b[0]-a[0], dy = (b[1]-a[1])/aspect;
  const distance = Math.hypot(dx,dy) / (100 * size * (a[2]+b[2]) / 2);
  const steps = Math.max(1,Math.round(distance / (hurry ? .39 : .31)));
  // One cycle per full 3D stride, independent of the two-legged SVG gait.
  const cycles = Math.max(1,Math.ceil(distance*4.32/1.18));
  const duration = jump ? .88 : .36 + steps / (hurry ? 5.5 : 3.9);
  const lead = jump ? .16 : .11;
  const dir = dx / (Math.hypot(dx,dy) || 1);
  return { duration, jump, sample(seconds) {
    const t = Math.min(1,Math.max(0,seconds/duration));
    const u = Math.max(0, Math.min(1,(t-lead)/(jump ? .63 : .81)));
    const d = .21;
    const progress = jump ? smooth(u) : (u<d ? u*u/(2*d) :
      u>1-d ? 1-d-(1-u)**2/(2*d) : u-d/2)/(1-d);
    const drive = Math.min(1,u/d,(1-u)/d,distance/(steps*.25));
    const turn = smooth(t/.22)*(1-smooth((t-.77)/.23));
    const air = jump ? 4*u*(1-u) : 0;
    const press = jump ? Math.sin(Math.PI*smooth(t/lead)) + Math.sin(Math.PI*smooth((t-.79)/.21)) : 0;
    const point = a.map((v,i)=>mix(v,b[i],progress));
    // At the rim the feet have already cleared the basket in either direction.
    const behind = jump && (a[1] < b[1] ? u < .48 : u > .52);
    return {point, dir, turn, air, press, behind, cycle:progress*cycles, length:distance*4.32/cycles, phase:progress*steps*Math.PI,
      stride:jump ? 0 : drive, run:hurry ? 1.25 : 1};
  }};
}
