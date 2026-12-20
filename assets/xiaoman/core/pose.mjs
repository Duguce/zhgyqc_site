import { pulse, rise } from './expression.mjs';

// One sampler per companion. The caller owns time, input and optional
// expression layers. No renderer, DOM or resource loading is required.
export function createSampler() {
  const { min, max, sin, PI } = Math, tau = 2 * PI;
  const clamp = x => max(0, min(1, x)), mix = (a, b, x) => a + (b - a) * x;
  const curve = x => clamp(x) ** 2 * (3 - 2 * clamp(x));
  // Blend the last displayed controls, even when a second gesture interrupts
  // the first transition. Keep the pointer anchor outside this interpolation.
  let previous, from, controls = {}, changed, last, speeds = {}, release;
  return function sample(s, expression, still = false) {
    const t = s.time, u = t - s.start;
    const on = k => s.action === k;
    const dt = t - last;
    last = t;
    if (previous !== s.turn) {
      from = controls;
      release = dt < .15 ? speeds : {};
      controls = {};
      speeds = {};
      changed = t;
      previous = s.turn;
    }
    // Carry the outgoing tangent through a short Hermite crossfade. Bound
    // extrapolation on fast reversals and discard stale velocity after a pause.
    const blend = t ? clamp((t - changed) / .21) : 1;
    const weight = curve(blend);
    const smooth = (name, value) => {
      const start = from[name] ?? value;
      const old = controls[name] ?? start;
      const v = release[name] || 0;
      const next = mix(start, value, weight) + .21 * blend * (1 - blend) ** 2 * v;
      if (dt > 0) speeds[name] = dt < .15 ? (next - old) / dt : 0;
      return controls[name] = next;
    };
    const { rest, held, vertical } = s;
    const { roll = 0, nodY = 0, lids = 0, flutter = 0, flick = 0, joy = 0, hop = 0,
      aim, brace = 0, hood = 0, detail: d = {} } = expression || {};
    const track = d.follow || ((_, value) => value);
    const bounce = smooth('hop', hop);
    const cover = smooth('hood', hood);
    const ear = smooth('ear', flick);
    const mirror = s.mirror ? -1 : 1;
    const swing = s.sway * mirror, trail = s.trail * mirror;
    const gust = phase => s.wind * mirror * (.78 + .16 * sin(t * 3.7 - phase) + .12 * sin(t * 6 - phase));
    const breeze = gust(0);
    const curl = on('fly') ? 0 : s.curl;
    const curious = smooth('curious', on('curious') ? pulse(u, 0, .35, .64, .8) : 0);
    const happy = smooth('happy', on('happy') ? pulse(u, .04, .16, .37, .49) : 0);
    const jump = smooth('jump', on('happy') ? pulse(u, .15, .24, .04, .29) * (1 - .45 * max(0, s.weather.warmth)) : 0);
    const settle = (on('land') || on('tumble')) ? (.24 + .98 * s.impact) *
      (pulse(u, 0, .12, 0, .2) - .32 * pulse(u, .21, .15, 0, .23)) : 0;
    const wake = smooth('wake', on('wake') ? pulse(u, 0, .24, .13, .87) : 0);
    const yawn = smooth('yawn', on('yawn') ? pulse(u, .2, .75, .78, .72) : 0);
    const catchLeaf = smooth('catchLeaf', on('leaf') ? pulse(u, 1.32, .87, .9, .5) : 0);
    const fan = smooth('fan', on('fan') ? pulse(u, .04, .58, 1.8, .76) : 0);
    const hug = smooth('hug', on('hug') ? pulse(u, .1, .68, 1.66, 1) : 0);
    let [x, y] = s.look, [gx, gy] = s.gaze;
    if (aim) {
      const [aimX, aimY, follow] = aim;
      x = mix(x, aimX, follow);
      y = mix(y, aimY, follow);
      gx = mix(gx, aimX, follow);
      gy = mix(gy, aimY, follow);
    }
    x = track('x', smooth('lookX', x), 22);
    y = track('y', smooth('lookY', y), 22);
    gx = smooth('gazeX', gx);
    gy = smooth('gazeY', gy);
    // Glide from the feather to the current perch, then settle before folding the wings.
    const flight = on('fly');
    const arc = rise(u, .24, .9);
    const crouch = flight ? pulse(u, 0, .14, .02, .15) + .84 * pulse(u, 1.02, .15, .02, .28) : d.squash || 0;
    const lift = flight ? pulse(u, .2, .39, .18, .36) : 0;
    const open = smooth('open', flight ? pulse(u, .14, .3, .62, .38) : flutter - (d.fold || 0) + .28 * wake +
      fan * (.41 + .2 * sin(10 * u)) + (on('spread') ? pulse(u, .05, .66, 1.09, .83) : 0));
    const bank = flight ? -sin(arc * PI) * lift * Math.sign(s.dx) : 0;
    const beat = flight ? pulse(u, .2, .19, .57, .28) : 0;
    const phase = (u - .26) * tau * 2.55;
    const flap = beat * (sin(phase) + .14 * sin(phase * 2 - .4));
    const lag = beat * sin(phase - .96) + fan * .5 * sin(10 * u - .84);
    const nod = smooth('nod', on('tilt') ? pulse(u, .1, .46, .47, .61) - .56 * pulse(u, 1.18, .4, .13, .54) : 0);
    const pat = smooth('pat', on('pet') ? pulse(u, 0, .32, 1.29, .63) : 0);
    const wag = smooth('wag', on('wag') ? pulse(u, 0, .43, 1.57, .6) : happy * 1.38 + pat + joy);
    const inhale = smooth('inhale', on('breath') ? pulse(u, 0, 1.18, .27, 2.13) : 0);
    const { night, rain, snow, cold, fog, cloudy } = s.weather;
    const tuck = (.45 * rain + .72 * snow + .15 * cloudy + .35 * cold + .23 * night + .95 * hug) * (1 - lift);
    const respire = sec => .82 * sin(sec * 1.78 + .34 * sin(sec * .59)) + .18 * sin(sec * 3.56 - .7);
    const breath = (1 - .85 * lift) * mix(respire(d.breath ?? t) + 1.72 * inhale, 1.45 * sin(t * 1.22), curl);
    const idle = sin(t * 1.21 + .15 * sin(t * .92)) + .21 * sin(t * 2.4);
    const shake = sin(u * 27) * (on('shake') ? 9 * pulse(u, .1, .13, .53, .4) :
      on('flake') ? 7 * pulse(u, 2.13, .16, .31, .32) : 0);
    const tilt = track('head', -12 + smooth('roll', roll) + nod * 20 + 4 * x + 1.38 * idle + bank * 5 + lift * 10 + shake
      + curious * 13 + 8 * wake - 5 * curl + swing * 5, 33);
    const bob = smooth('nodY', nodY) + 32 * tuck - 7.4 * breath + 42 * crouch + 5.5 * lag - 12 * lift + 5 * y
      + 15 * vertical + 45 * rest + 54 * curl - 40 * wake - 31 * yawn + 24 * curious + 43 * settle + 44 * held;
    const body = bob * .46;
    const blink = smooth('blink', on('blink') ? pulse(u, .06, .099, .065, .166) + pulse(u, .55, .076, .046, .18) : 0);
    const drowsy = smooth('drowsy', on('yawn') ? rise(u, .16, .6) : 0);
    const close = clamp(max(smooth('lids', lids), drowsy, on('sleep') ? 1 : curl, happy, pat, .27 * hug, .22 * fog,
      d.blink || 0, blink, flight ? .95 * pulse(u, .032, .09, .048, .159) : 0));
    const focus = smooth('focus', d.focus || 0);
    const drift = trail - gust(1.3) * .6;
    const wrap = max(curl, smooth('wrap', on('hug') ? pulse(u, .74, .96, .79, 1) : 0));
    const lean = smooth('brace', brace) * mirror;
    const biteTime = still ? .48 : u;
    const bite = on('feed') ? pulse(biteTime,.46,.22,.03,.25) + pulse(biteTime,1.06,.22,.03,.25)
      + pulse(biteTime,1.66,.22,.03,.25) : 0;
    const start = flight ? 1 - arc : 0;
    const px = flight ? s.dx * start - sin(arc * PI) * 15 : 0;
    const py = flight ? s.dy * start - lift * 28 + flap * 1.8 : -(jump + bounce) * 9 - wake * 3 - held * 6 + settle * 2 - 3 * vertical + crouch * 1.6;
    const scale = 1 - .66 * start - .09 * lift;
    const height = clamp(lift + .8 * held + .53 * (jump + bounce));
    // This small record is the full input contract for the skeletal driver.
    // Keep spring closures, prop placement and host transforms out of it.
    const cues = {gx,gy,close,open,joy,roll,flick,nod:nodY,wink:d.portraitWink||0,paw:d.portraitPaw||0,bite};
    return {cues, t,u,held,vertical,cover,ear,mirror,swing,trail,gust,breeze,curl,curious,settle,
      wake,yawn,catchLeaf,hug,x,y,flight,crouch,lift,bank,flap,lag,nod,wag,cold,tuck,breath,idle,
      shake,tilt,bob,body,focus,drift,wrap,lean,start,px,py,scale,height,track,d};
  };
}
