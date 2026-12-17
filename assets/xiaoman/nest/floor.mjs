// Coordinates on the uncropped room plate. The gate is the last step on
// wood before a jump, never a standing position on the wicker itself.
const plans = {
  wide: { rug:[50,82,1], window:[58,69,.72], desk:[34,73,.82], lamp:[36,76,.88],
    gate:[69,75,.84], bed:[86,69,.66], sun:[8,80,.97],
    deskEdge:'28% 45%,28% 71%,26% 72%,26% 80%',
    rim:'75.8% 61%,77% 63.5%,80% 65.3%,84% 66.4%,87% 68.8%,91% 69.6%,94% 67%,100% 64%' },
  square: { rug:[50,82,1], window:[57,68,.68], desk:[35.5,71,.76], lamp:[38,75,.84],
    gate:[64,75,.84], bed:[84,68,.58], sun:[10,80,.96],
    deskEdge:'27.8% 47%,27.8% 68%,26% 68%,26% 74%',
    rim:'71% 61%,72.8% 63.7%,76% 65%,81% 65.8%,85% 67.5%,91% 69.8%,94% 64.5%,100% 61%' },
  tall: { rug:[50,81,1], window:[55,67,.68], desk:[42,70,.73], lamp:[44,74,.82],
    gate:[61,74,.81], bed:[82,65,.46], sun:[11,79,.96],
    deskEdge:'31.2% 50%,31.2% 66%,29% 66%,29% 71%',
    rim:'68% 60.6%,70.4% 62.3%,74% 63.3%,81% 63.8%,86% 65%,93% 66.1%,96% 62%,100% 61%' }
};

export function floorPlan(crop, visible, sun, size) {
  const plan = plans[crop];
  // Keep the silhouette inside the viewport on narrow and panoramic crops.
  const margin = Math.max(0,50 * visible - 43 * size);
  const points = {};
  for (const [name,point] of Object.entries(plan)) {
    if (!Array.isArray(point)) continue;
    const [x,y,k] = point;
    const span = name === 'bed' ? Math.max(0,50 * visible - 44 * size * k) : margin;
    const desired = name === 'sun' ? 50 + x * (1-2*sun) : x;
    points[name] = [Math.max(50-span, Math.min(50+span,desired)),y,k];
  }
  const desk = 'polygon(0 0,100% 0,100% 100%,26% 100%,' +
    plan.deskEdge.split(',').reverse().join(',') + ',0 45%)';
  const bed = 'polygon(0 0,100% 0,' + plan.rim.split(',').reverse().join(',') + ',66% 100%,0 100%)';
  return {points,desk,bed};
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
  const steps = Math.max(1,Math.round(distance / (hurry ? .33 : .25)));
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
    return {point, dir, turn, air, press, behind, phase:progress*steps*Math.PI,
      stride:jump ? 0 : drive, run:hurry ? 1.25 : 1};
  }};
}
