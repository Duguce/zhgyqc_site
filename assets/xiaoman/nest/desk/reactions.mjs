import { smooth } from '../floor.mjs';

// Look targets in rig space, relative to the perch. The paws stay planted.
// Only the eyes lead. The head and ear settle after the gaze has returned.
const targets = {
  journal:[.28,1.35,22,-4], binder:[-.92,1,9,-1],
  camera:[1.23,.82,6,1.7], mail:[.78,.72,10,1],
  tea:[-1,.64,-14,-1], on:[-.88,-.32,4,-2], off:[-.76,-.21,0,0]
};
export function expression(p, name, t) {
  const [x,y,nod,roll] = targets[name];
  const pulse = (a,b,c,d) => smooth((t-a)/(b-a))-smooth((t-c)/(d-c));
  const eyes = pulse(0,.16,.96,1.58);
  const turn = pulse(.13,.57,.98,1.78);
  const sniff = name === 'tea' ? pulse(.33,.55,.58,.75)+.64*pulse(.77,.89,.94,1.21) : 0;
  p.aim = [x,y-.68*sniff,eyes];
  p.nodY += nod*turn-19*sniff;
  p.roll += roll*turn;
  p.flick += (name === 'binder' ? 12 : 6)*pulse(.29,.45,.5,.82)-3*pulse(.56,.73,.75,1.1);
  if (name === 'on') p.lids = Math.max(p.lids,.83*pulse(0,.09,.18,.59));
  if (name === 'off') p.lids = Math.max(p.lids,pulse(.08,.28,.41,.82));
  p.lids = Math.max(p.lids,.32*sniff);
}

export function deskReactions(desk, resident, reduced) {
  let cue, timer, now = 0, last = 0, hoverAfter = 0, teaAfter = 0, resting = 0;
  const cancel = () => { clearTimeout(timer); cue = null; last = now; resting = 0; };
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
  desk.closest('.room').addEventListener('settled',cancel);
  desk.addEventListener('pointermove',() => { last = now; });
  desk.addEventListener('pointerdown',() => { last = now; });
  resident.onDeskPose((s,p) => {
    const dt = Math.min(.08,s.time-now);
    now = s.time;
    if (desk.inert || reduced.matches || s.action === 'sleep' || s.action === 'yawn' ||
        (s.source === 'direct' && s.action !== 'wag')) {
      if (cue) cancel();
      return;
    }
    if (cue) {
      const t = now - cue.start;
      if (t < 1.78) expression(p,cue.name,t);
      else cue = null;
    }
    const quiet = !cue && (!s.action || s.action === 'breath');
    const rest = quiet ? smooth((now-last-(s.weather.night ? 16 : 33))/6) : 0;
    resting += (rest-resting)*(1-Math.exp(-5*dt));
    p.nodY += 26*resting;
    p.lids = Math.max(p.lids,resting*(s.weather.night ? .44 : .15));
  });
  return name => watch(name,true);
}
