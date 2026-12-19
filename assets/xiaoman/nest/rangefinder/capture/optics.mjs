export const clamp = (x,lo,hi)=>Math.max(lo,Math.min(hi,x));
export const stops = [2,2.8,4,5.6,8,11,16];
export const speeds = [1,2,4,8,15,30,60,125,250,500,1000,2000];

const autoSpeeds=[1,2,3,4,5,6,8,10,13,15,20,25,30,40,50,60,80,100,125,160,200,250,320,400,500,640,800,1000,1250,1600,2000];

// The painted plates are already exposed. Meter relative to a reference
// midtone, so switching to an equivalent pair doesn't re-light the scene.
export function meter({aperture,speed,shift,ev},night,lit,{bias=0,red=0,blue=0}={}) {
  const reference = night ? (lit ? 45 : 28) : 500;
  const nominal = night ? 800 : 100;
  const mode = aperture ? speed ? 'M':'A' : speed ? 'S':shift ? 'P*':'P';
  const ideal = reference*100/nominal;
  const closest = (list,value)=>list.reduce((a,b)=>Math.abs(Math.log(b/value))<Math.abs(Math.log(a/value)) ? b:a);
  const f = aperture ? stops[aperture-1] : speed ? closest(stops,Math.sqrt(reference/speeds[speed-1])) : stops[shift];
  let denominator = speed ? speeds[speed-1] : closest(speeds,reference/(f*f));
  // Use the automatic shutter's fine steps before hitting the ISO floor.
  // User-selected shutter speeds and physical f-stops never drift.
  const factor=2**(ev/3+bias);
  if (!speed && factor*denominator*f*f<ideal)
    denominator=autoSpeeds.find(d=>d*factor*f*f>=ideal) ?? 2000;
  const requested = 100*denominator*f*f/ideal*factor;
  const iso = clamp(Math.round(requested),100,6400);
  const gain = ideal*iso/(100*denominator*f*f);
  return {mode,f,denominator,iso,gain,bias,red,blue,ev:ev/3,limited:requested<99 || requested>6401,
    label:mode+'   F'+f+'   '+(denominator===1?'1″':'1/'+denominator)+'   ISO '+iso};
}

export function focusPlane(x,y,subject) {
  if (subject && Math.hypot((x-1220)/310,(y-578)/235)<1) return 1;
  if (y>=1000) return 2;
  return y<760 ? 0 : y<945 ? 1 : 2;
}

// Depth is expressed in relative diopters. Interpolate the opening, not
// the f-number, so a wide-open lens responds evenly in either direction.
export function rack() {
  let fromDepth,fromAperture,depth,aperture,start,goal,opening;
  return (plane,f,now,snap)=>{
    if (plane!==goal || opening!==1/f) {
      goal=plane;
      opening=1/f;
      fromDepth=depth ?? plane;
      fromAperture=aperture ?? opening;
      start=now;
    }
    const duration=100+Math.min(105,Math.abs(goal-fromDepth)*68);
    const t=snap ? 1 : clamp((now-start)/duration,0,1);
    const k=t*t*(3-2*t);
    depth=t===1 ? goal : fromDepth+(goal-fromDepth)*k;
    aperture=t===1 ? opening : fromAperture+(opening-fromAperture)*k;
    if (snap) start=now-duration;
    return {depth,aperture,moving:depth!==goal || aperture!==opening};
  };
}
