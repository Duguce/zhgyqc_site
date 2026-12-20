import {ramp,PI,sin} from '../model/geometry.mjs';

// Seconds on the shared 1.5s flight clock. The 2D path reaches its perch
// at 1.14. Reading the phase directly also works on the reverse flight.
export function arrival(t) {
  const wing=ramp(.105,.36,t)*ramp(1.49,1.04,t);
  const beat=wing*sin((t-.23)*PI*4.9);
  const lift=ramp(.16,.43,t);
  const front=lift*ramp(1.115,.835,t);
  const rear=lift*ramp(1.18,.94,t);
  const cushion=ramp(1.065,1.19,t)*ramp(1.41,1.19,t);
  return {front,rear,cushion,fold:ramp(.92,1.48,t),
    spread:wing*(.92+.16*beat),beat,
    pitch:.105*cushion-.082*wing+.026*beat,
    tilt:.115*ramp(1.03,.54,t)+.035*ramp(1.17,1.35,t)*ramp(1.5,1.35,t)};
}
