import { smooth } from '../floor.mjs';

// Look targets in rig space, relative to the perch. The paws stay planted.
// Eyes lead the head. Looking at the camera also draws an early ear flick.
const targets = {
  journal:[.28,1.35,22,-4], binder:[-.92,1,9,-1],
  camera:[1.23,.82,6,1.7], mail:[.78,.72,10,1],
  tea:[-1,.64,-14,-1], on:[-.88,-.32,4,-2], off:[-.76,-.21,0,0]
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
  if (name === 'on') p.lids = Math.max(p.lids,.83*pulse(0,.09,.18,.59));
  if (name === 'off') p.lids = Math.max(p.lids,pulse(.08,.28,.41,.82));
  if (name === 'camera') p.flick += 10*pulse(.02,.13,.17,.4);
  if (name === 'journal') p.lids = Math.max(p.lids,.24*turn,.87*pulse(.68,.84,.93,1.22));
  p.lids = Math.max(p.lids,.32*sniff);
}

// Seconds of undisturbed time at the rail. Settle one wrist at a time,
// take a look outside, then ease down onto both paws. No wall-clock timers.
export function perchPose(seconds, night) {
  const cycle = seconds % (night ? 54 : 72);
  const ease = (a,b) => smooth((cycle-a)/(b-a));
  const pulse = (a,b,c,d) => ease(a,b)-ease(c,d);
  const delay = night ? 16 : 33;
  const glance = pulse(10,11.2,13.6,15.4);
  const rest = pulse(delay,delay+6,delay+29,delay+35);
  return {
    left:pulse(3,3.35,3.42,3.94), right:pulse(4.18,4.54,4.61,5.12),
    lean:pulse(.55,1.64,2.15,3.04), glance, rest,
    blink:rest*pulse(delay+7,delay+7.5,delay+8,delay+8.86)
  };
}

export function deskReactions(desk, resident, reduced, host) {
  let cue, timer, now = 0, last = 0, hoverAfter = 0, teaAfter = 0;
  const pose = perchPose(0,false);
  const keys = ['left','right','rest','lean'];
  const room = desk.closest('.room');
  function grip() {
    for (const key of keys) {
      const value = pose[key].toFixed(3);
      if (host.style.getPropertyValue('--grip-'+key) !== value) host.style.setProperty('--grip-'+key,value);
    }
  }
  const cancel = () => {
    clearTimeout(timer);
    cue = null;
    last = now;
    Object.assign(pose,perchPose(0,false));
    grip();
  };
  function watch(name, direct) {
    last = now;
    if (reduced.matches || desk.inert || document.querySelector('dialog[open]')) return;
    if (!direct && now < hoverAfter) return;
    if (name === 'tea') {
      if (now < teaAfter) return;
      teaAfter = now + 18;
    }
    cue = {name, start:now};
    hoverAfter = now + 2.6;
  }
  for (const name of ['journal','binder','camera','mail']) {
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
  resident.onDeskPose((s,p) => {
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
      if (cue || Object.values(pose).some(Boolean)) cancel();
      last = now;
      return;
    }
    if (cue) {
      const t = now - cue.start;
      if (t < 1.78) expression(p,cue.name,t);
      else cue = null;
    }
    const quiet = !cue && (!s.action || s.action === 'breath');
    const target = perchPose(quiet ? now-last : 0,s.weather.night);
    // Release the old pose gradually when the pointer wakes Xiaoman.
    const blend = 1-Math.exp(-10*dt);
    for (const key in pose) {
      pose[key] += (target[key]-pose[key])*blend;
      if (pose[key] < .0001) pose[key] = 0;
    }
    grip();
    const {left,right,glance,lean,rest,blink} = pose;
    if (!cue && glance) p.aim = [-1.34,-1.18,glance];
    p.roll += 2.1*(left-right) - 4.5*glance + 1.7*rest;
    p.flick += 4*lean - 6*rest;
    p.nodY += 44*rest + 13*lean - 19*glance;
    p.lids = Math.max(p.lids,rest*(s.weather.night ? .52 : .26),blink);
  });
  return name => watch(name,true);
}
