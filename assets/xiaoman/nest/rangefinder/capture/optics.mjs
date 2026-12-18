export const clamp = (x,lo,hi)=>Math.max(lo,Math.min(hi,x));
export const stops = [2,2.8,4,5.6,8,11,16];
export const speeds = [1,2,4,8,15,30,60,125,250,500,1000,2000];

// The painted plates are already exposed. Meter relative to a reference
// midtone, so switching to an equivalent pair doesn't re-light the scene.
export function meter({aperture,speed,shift,ev},night,lit) {
  const reference = night ? (lit ? 45 : 28) : 500;
  const nominal = night ? 800 : 100;
  const mode = aperture ? speed ? 'M':'A' : speed ? 'S':shift ? 'P*':'P';
  const ideal = reference*100/nominal;
  const closest = (list,value)=>list.reduce((a,b)=>Math.abs(Math.log(b/value))<Math.abs(Math.log(a/value)) ? b:a);
  const f = aperture ? stops[aperture-1] : speed ? closest(stops,Math.sqrt(reference/speeds[speed-1])) : stops[shift];
  const denominator = speed ? speeds[speed-1] : closest(speeds,reference/(f*f));
  const requested = 100*denominator*f*f/ideal*2**(ev/3);
  const iso = clamp(Math.round(requested),100,6400);
  const gain = ideal*iso/(100*denominator*f*f);
  return {mode,f,denominator,iso,gain,ev:ev/3,limited:requested<99 || requested>6401,
    label:mode+'   F'+f+'   '+(denominator===1?'1″':'1/'+denominator)+'   ISO '+iso};
}

export function focusPlane(x,y,subject) {
  if (subject && Math.hypot((x-1220)/310,(y-578)/235)<1) return 1;
  if (y>=1000) return 2;
  if (x>310 && x<860 && y>437 && (y<510 || x<510 || y>875)) return 1.6;
  if (x>1935 && y>592) return 1.6;
  return y<760 ? 0 : y<945 ? 1 : 2;
}
