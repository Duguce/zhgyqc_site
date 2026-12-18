import { smooth } from '../floor.mjs';

// All channels are sampled from one playhead, including on history reversal.
// Leave time to look up before the dolly, and to settle after it stops.
export function travelPose(t) {
  const ease = (start,end) => smooth((t-start)/(end-start));
  const pulse = (a,b,c) => ease(a,b)-ease(b,c);
  const push = ease(.075,.94);
  const run = ease(.075,.375);
  const vault = ease(.365,.51);
  const contact = pulse(.77,.875,.947);
  return {
    push, background:push*(.78+.22*push),
    run, vault, occlude:ease(.10,.20),
    turn:pulse(0,.115,.49), stride:pulse(.075,.22,.358),
    press:pulse(.29,.361,.414), air:pulse(.36,.458,.53),
    // The head stays behind the rail at the pose change (.52).
    peek:.96*(1-ease(.536,.82))-.037*pulse(.71,.815,.885)+.014*pulse(.821,.89,1),
    left:ease(.681,.819), right:ease(.729,.868),
    nod:37*contact-15*pulse(.885,.946,1),
    blink:.47*pulse(.79,.834,.906),
    tilt:5*pulse(.56,.736,.889)-2*pulse(.79,.87,1),
    ears:-8*pulse(.6,.765,.87)+6*pulse(.77,.895,1)
  };
}

// Smooth irregular frame delivery without accumulating missed time. A
// reversal shares the same cadence, including on a high refresh display.
export function cameraStep(previous, elapsed) {
  const sample = Math.max(0,Math.min(32,elapsed));
  if (!previous) return Math.min(17,sample);
  return previous + (sample - previous) * .38;
}

// Brake through zero on reversal. Integrate the ramp analytically so
// 30 Hz and 120 Hz cover the same distance, including a second reversal.
export function advance(position, speed, forward, ms, goal = +forward) {
  const max = forward ? 1/1580 : -1/1370;
  // Slow as a live gesture approaches its temporary destination. Once
  // released, the endpoint easing in travelPose supplies the final brake.
  const target = goal === +forward ? max : Math.min(1/1580,Math.max(-1/1370,(goal-position)/105));
  const duration = Math.abs(target-speed)*94000;
  const ramp = Math.min(duration,ms);
  const next = ramp < duration ? speed+(target-speed)*ramp/duration : target;
  const t = position + ramp*(speed+next)/2 + (ms-ramp)*target;
  return {position:Math.max(0,Math.min(1,t)),speed:next};
}
