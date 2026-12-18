import { smooth } from '../floor.mjs';

// Coordinates measured on the 416 × 163 painted spread. Each cross-section
// starts on the *same* inclined spine. Integrate the tangent so a curling
// edge consumes paper length instead of stretching or detaching the page.
export const duration = 2.15;
export function leafPoint(u,v,left) {
  const x = 201 + 5*v;
  const width = left ? -159 - 28*v : 168 + 24*v;
  const arch = 4*u*(1-u);
  const top = (left ? -10 : -5)*u - (left ? 16 : 9)*arch;
  const bottom = 144 + 1*u - (left ? 6 : 4)*arch;
  return [x + width*u, top + (bottom-top)*v];
}

export function mesh(seconds, flutter = false) {
  // Lift the outer corner, roll over the spine and settle the free edge
  // a little more slowly than the initial pull.
  const phase = smooth((seconds-.24)/1.68);
  const turn = flutter ? 0 : phase + .22*phase*(1-phase);
  const corner = Math.sin(Math.PI*smooth(seconds/(flutter ? duration : .86)));
  const bounce = flutter ? 0 : Math.sin(Math.PI*smooth((seconds-1.92)/.23));
  const rows = [];
  for (let j=0;j<=4;j++) {
    const v = j/4;
    const [spine,y] = leafPoint(0,v,false);
    const row = [{x:spine,y,z:0}];
    let x = spine, z = 0;
    for (let i=1;i<=16;i++) {
      const u = i/16, mid = u-1/32;
      const bend = Math.sin(Math.PI*turn);
      const angle = Math.PI*turn + bend*(.93*(.5-mid)+.14*(v-.5)) +
        corner*mid**4*v**3*(flutter ? .32 : .54) - .072*bounce*mid*mid;
      const right = leafPoint(u,v,false), left = leafPoint(u,v,true);
      const width = (right[0]-spine)*(1-turn)+(spine-left[0])*turn;
      const length = width/i;
      x += Math.cos(angle)*length;
      z += Math.sin(angle)*length;
      const flatY = right[1]*(1-turn)+left[1]*turn;
      row.push({x,y:flatY-z*.63,z});
    }
    rows.push(row);
  }
  return rows;
}

export function pageInterval(wind,random) {
  return 60 + (1-Math.abs(wind))*30 + random*60;
}
