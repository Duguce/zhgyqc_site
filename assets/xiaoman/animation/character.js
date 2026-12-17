import { springs } from './springs.mjs';
import { choose } from '../core/traits.mjs';
import { gestures } from './gestures.js';
import { touchGestures } from '../input/touch.mjs';

export function character(root, scores, signal) {
  const motion = gestures();
  const joints = springs();
  const touch = touchGestures(signal);
  function pose(s, p, rig, hello, level) {
    motion.pose(s, p, rig, hello, level);
    joints.begin(s.time);
    p.detail = { follow: joints.follow };
    const { pulse } = rig;
    const t = s.time - s.start, u = s.time - 1.5;
    const [affection, food, play, sleep, curiosity] = scores();
    const arc = (name, ...args) => s.action === name ? pulse(t, ...args) : 0;
    const greeting = hello ? pulse(u, .08, .45, 1.05, .75) : 0;
    const lean = hello === 'close' ? greeting : 0;
    const stroke = s.action === 'pet' && root.getElementById('wheel') ? 0 : arc('pet', 0, .35, 1.28, .62);
    p.roll += stroke * (6 + 5 * Math.sin(t * 8));
    p.nodY -= 22 * stroke;
    const near = arc('curious', .05, .46, .62, .61);
    const nudge = lean + affection * (near + .76 * greeting);
    p.roll += nudge * (8 + 6 * Math.sin(s.time * 5.6));
    p.nodY -= 31 * nudge;
    p.brace += 6 * nudge * (s.gaze[0] || -.65) * (s.mirror ? -1 : 1);
    p.lids = Math.max(p.lids, Math.min(1, nudge));
    p.joy += .46 * nudge + food * arc('feed', 1.62, .29, .38, .28);
    p.flick -= food * (16 * arc('feed', 0, .25, .43, .52) + 11 * greeting);
    p.nodY += food * greeting * 28 * Math.sin(u * 9);
    p.flutter += play * (.35 * arc('swat', .03, .24, .37, .59) + .27 * greeting);
    p.hop += play * (.71 * arc('swat', .05, .25, .03, .31)
      + (hello === 'wave' ? .87 * pulse(u, .58, .27, .02, .36) : 0));
    const quiet = !s.action ? (hello ? greeting : s.rest) : 0;
    p.lids = Math.max(p.lids, sleep * quiet * .58);
    p.nodY += 35 * sleep * quiet;
    const study = curiosity * (near + greeting + arc('scan', 0, .54, 2.25, .75));
    p.roll += 16 * study * Math.sin(3.7 * t);
    if (study && !near) p.aim = [1.4 * Math.sin(t * 3.7), -.65, study];
    if (hello === 'bound') {
      p.flick -= 19 * pulse(u, .03, .11, .22, .27);
      p.nodY += 34 * pulse(u, .29, .12, .03, .19);
    }
    if (hello === 'anniversary') {
      const leap = pulse(u, .26, .33, .06, .41);
      p.hop += 1.27 * leap;
      p.flutter += .78 * leap;
      p.lids = Math.max(p.lids, pulse(u, .33, .19, .57, .36));
      p.roll += 13 * greeting;
    }
  }
  return { input: motion.input, pose, draw: motion.draw, touch, pick: (pool, random, feeling) => choose(pool, random, scores(), feeling) };
}
