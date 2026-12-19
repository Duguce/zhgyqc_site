// A shutter owns a fixed pose of the camera, not of the subject. Integrate
// the intervals between observations, including the final partial interval.
export function integration(start,denominator) {
  const duration=1000/denominator;
  let elapsed=0;
  return now=>{
    const end=Math.min(duration,Math.max(elapsed,now-start));
    const interval=end-elapsed;
    elapsed=end;
    return {weight:end ? interval/end : 0,seconds:interval/1000,done:end>=duration-.001};
  };
}

export function cadence() {
  let spacing=1000/30,next=0,cost=0;
  return {
    due(now){ return now+.5>=next; },
    begin(now) {
      next=Math.max(now+spacing*.5,next+spacing);
    },
    finish(ms) {
      cost=cost*.82+ms*.18;
      spacing=cost>32 ? Math.min(100,cost*1.25) : cost>23 ? 1000/24 : 1000/30;
    }
  };
}
