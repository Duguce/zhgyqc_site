import { smooth } from '../floor.mjs';

// Look targets in rig space, relative to the perch. The paws stay planted.
// Eyes lead the head. Looking at the camera also draws an early ear flick.
const targets = {
  journal:[.28,1.35,22,-4], binder:[-.92,1,9,-1],
  camera:[1.23,.82,6,1.7], mail:[.78,.72,10,1],
  computer:[-.79,.46,5,-2], tea:[-1,.64,-14,-1], on:[-.88,-.32,4,-2], off:[-.76,-.21,0,0]
};
export function expression(p, name, t) {
  const [x,y,nod,roll] = targets[name];
  const pulse = (a,b,c,d) => smooth((t-a)/(b-a))-smooth((t-c)/(d-c));
  const eyes = pulse(0,.16,.96,1.58);
  const turn = pulse(name === 'camera' ? .21 : .13,.57,.98,1.78);
  const sniff = name === 'tea' ? pulse(.33,.55,.58,.75)+.64*pulse(.77,.89,.94,1.21) : 0;
  p.aim = [x,y-.68*sniff,eyes];
  p.nodY += nod*turn-19*sniff;
  p.roll += roll*turn;
  p.flick += (name === 'binder' ? 12 : 6)*pulse(.29,.45,.5,.82)-3*pulse(.56,.73,.75,1.1);
  if (name === 'on') {
    const adapt = pulse(.13,.35,.52,1.39);
    p.lids = Math.max(p.lids,.83*pulse(0,.09,.18,.59),.22*adapt);
    p.nodY -= 8*adapt;
  }
  if (name === 'tea') {
    if (p.detail) p.detail.squash = .1*sniff;
    p.flick += 3*sniff;
    p.lids = Math.max(p.lids,.46*sniff);
  }
  if (name === 'off') p.lids = Math.max(p.lids,pulse(.08,.28,.41,.82));
  if (name === 'camera') p.flick += 10*pulse(.02,.13,.17,.4);
  if (name === 'journal') p.lids = Math.max(p.lids,.24*turn,.87*pulse(.68,.84,.93,1.22));
}

// Gaze leads the head. As the outside corner crosses the gutter the
// eyes travel right to left, then release before the next idle gesture.
export function followPage(p, {x,lift,phase,flutter}) {
  const pulse = (a,b,c,d) => smooth((phase-a)/(b-a))-smooth((phase-c)/(d-c));
  const attention = flutter ? .38 : 1;
  const eyes = attention*pulse(0,.09,.77,.98);
  const head = attention*pulse(.09,.29,.78,1);
  const across = (x-203)/192;
  const height = Math.max(0,Math.min(1,lift/175));
  p.aim = [.28+.84*across,1.37-.94*height,eyes];
  p.nodY += (22-17*height)*head;
  p.roll -= 4.1*across*head;
  p.flick += attention*(6*pulse(.12,.24,.26,.45)-2*pulse(.32,.45,.52,.7));
  if (!flutter) p.lids = Math.max(p.lids,.55*pulse(.83,.87,.89,.97));
}

// Seconds of undisturbed time at the rail. Settle one wrist at a time,
// take a look outside, then ease down onto both paws. No wall-clock timers.
export function perchPose(seconds, night, sky, variation = 0) {
  const snow = sky === 'snow', rain = sky === 'rain';
  const cycle = seconds % ((night ? 54 : 72) + 8*variation);
  const ease = (a,b) => smooth((cycle-a)/(b-a));
  const pulse = (a,b,c,d) => ease(a,b)-ease(c,d);
  const delay = (night ? 16 : snow ? 21 : 33) + 4*variation;
  const look = (rain ? 6 : 10) + 2*variation;
  const glance = pulse(look,look+1.2,look+(rain ? 5 : 3.6),look+(rain ? 6.6 : 5.4));
  const rest = pulse(delay,delay+6,delay+29,delay+35);
  return {
    left:pulse(3,3.35,3.42,3.94), right:pulse(4.18,4.54,4.61,5.12),
    lean:pulse(.55,1.64,2.15,3.04), glance, rest,
    blink:rest*pulse(delay+7,delay+7.5,delay+8,delay+8.86)
  };
}

export function deskReactions(desk, resident, reduced, host) {
  let cue, timer, now = 0, last = 0, hoverAfter = 0, teaAfter = 0;
  let variation = Math.random(), nextSteam = 0;
  const pose = perchPose(0,false);
  const keys = ['left','right','rest','lean'];
  const room = desk.closest('.room');
  let snap = -10, look = -10;
  room.addEventListener('focus-subject',()=>{ if (now-look>1.8) look=now; });
  room.addEventListener('shutter',()=>{ if (now-snap>1.8) snap=now; });
  function grip() {
    for (const key of keys) {
      const value = pose[key].toFixed(3);
      if (host.style.getPropertyValue('--grip-'+key) !== value) host.style.setProperty('--grip-'+key,value);
    }
  }
  const cancel = () => {
    clearTimeout(timer);
    cue = null;
    variation = Math.random();
    nextSteam = now + 16 + 4*variation;
    last = now;
    Object.assign(pose,perchPose(0,false));
    grip();
  };
  function watch(name, direct) {
    if (reduced.matches || desk.inert || document.querySelector('dialog[open]')) return;
    if (!direct && now < hoverAfter) return;
    if (name === 'tea') {
      if (now < teaAfter) return;
      teaAfter = now + 18;
    }
    // Noticing steam on its own should not postpone a snowy-day nap.
    if (direct || name !== 'tea') last = now;
    cue = {name, start:now};
    hoverAfter = now + 2.6;
  }
  for (const name of ['journal','binder','camera','mail','computer']) {
    const el = desk.querySelector('.'+name);
    if (!el) continue;
    el.addEventListener('pointerenter', e => {
      if (e.pointerType === 'mouse') timer = setTimeout(() => watch(name,false),185);
    });
    for (const event of ['pointerleave','pointerdown','pointercancel']) {
      el.addEventListener(event, () => clearTimeout(timer));
    }
  }
  reduced.addEventListener('change',cancel);
  window.addEventListener('pagehide',cancel);
  room.addEventListener('settled',cancel);
  room.addEventListener('pointermove',() => { if (!desk.inert) last = now; });
  desk.addEventListener('pointerdown',() => { last = now; });
  resident.onDeskPose((s,p,leaf) => {
    const dt = Math.min(.08,s.time-now);
    now = s.time;
    if (desk.inert || reduced.matches) {
      // Lift out of the resting pose before the paws leave the rail.
      if (pose.rest || pose.left || pose.right || pose.lean) {
        for (const key in pose) pose[key] *= Math.exp(-16*dt);
        grip();
      }
      last = now;
      return;
    }
    if (s.action === 'sleep' || s.action === 'yawn' || document.querySelector('dialog[open]') ||
        (s.source === 'direct' && s.action !== 'wag')) {
      // A pat takes priority, but both wrists return to their contacts
      // over several frames rather than jumping out of a deep rest.
      if (s.action !== 'sleep' && s.action !== 'yawn' && !reduced.matches &&
          document.querySelector('#inspect[open][data-mode=live]')) {
        const t = now-snap;
        if (t<1.78) expression(p,'camera',t);
        const a = now-look;
        if (a<1.9) {
          p.aim = [0,-.1,smooth(a/.14)-smooth((a-1.3)/.6)];
          p.nodY -= 10*(smooth((a-.12)/.42)-smooth((a-1.2)/.7));
        }
      }
      if (host.classList.contains('beside-screen')) {
        // A small glance along the bottom of the display. Keep the idle
        // breath and blink, without following the pointer over the text.
        const attention = .6 + .21*Math.sin(now*.83);
        p.aim = [-1.1,-.76,attention];
        p.roll -= 3*attention;
      }
      cue = null;
      for (const key in pose) pose[key] *= Math.exp(-12*dt);
      grip();
      last = now;
      return;
    }
    const sky = document.documentElement.dataset.sky;
    const idle = !s.action || s.action === 'breath' || s.action === 'wag';
    if (now >= nextSteam) {
      nextSteam = now + 49 + 19*Math.random();
      if (idle && !cue && !leaf && now-last > 14 && !pose.rest && pose.glance < .01 &&
          +document.documentElement.style.getPropertyValue('--steam') > .32) watch('tea',false);
    }
    if (cue) {
      const t = now - cue.start;
      if (t < 1.78) expression(p,cue.name,t);
      else cue = null;
    }
    const tracking = idle && !cue && leaf && pose.rest < .35;
    if (tracking) followPage(p,leaf);
    const quiet = idle && !cue && !tracking;
    const target = perchPose(quiet ? now-last : 0,s.weather.night,sky,variation);
    // Release the old pose gradually when the pointer wakes Xiaoman.
    const blend = 1-Math.exp(-10*dt);
    for (const key in pose) {
      pose[key] += (target[key]-pose[key])*blend;
      if (pose[key] < .0001) pose[key] = 0;
    }
    grip();
    const {left,right,glance,lean,rest,blink} = pose;
    if (quiet && glance) {
      // Follow a single falling trail rather than scanning the entire pane.
      const drop = sky === 'rain' ? smooth((now-last-7-2*variation)/3) : 0;
      p.aim = [-1.34+.21*drop,-1.18+.83*drop,glance];
      p.nodY += 18*drop*glance;
    }
    p.roll += 2.1*(left-right) - 4.5*glance + 1.7*rest;
    const breath = Math.sin(now*1.63);
    p.flick += 4*lean - (6+.7*breath)*rest;
    p.nodY += (44 + 3*breath + (sky === 'snow' ? 6 : 0))*rest + 13*lean - 19*glance;
    p.lids = Math.max(p.lids,rest*(sky === 'snow' ? .74 : s.weather.night ? .52 : .26),blink);
  });
  return name => watch(name,true);
}
