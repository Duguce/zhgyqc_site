import { pointerGestures } from './pointer.mjs';
import { durations, episodes } from './episodes.mjs';
import { createStories } from './stories.js';

const { sin, cos, min, max, abs, exp } = Math;

// Short irregular beats are scheduled against the same visible-time clock as
// the large gestures. Integrating phase avoids jumps when the mood changes.
export function createStage(rig) {
  const { pulse, rise, attr, move, shift, rotate, reach } = rig;
  const stories = createStories(rig);
  const pointer = pointerGestures();
  let last = 0, breathing = 0, tail = 0, ease = 0, wind = 0;
  let blinkAt, twice, twitchAt, side, glanceAt, glanceX, glanceY, gesture;
  let d, pawSide;
  function pose(s, p, mood) {
    const { action, time, weather: w } = s, t = time - s.start;
    if (time < last || !last) {
      last = breathing = tail = time;
      ease = wind = 0;
      blinkAt = time + 2 + Math.random() * 2;
      twitchAt = time + 1.8;
      glanceAt = time + 4;
      glanceX = null;
      side = 1;
    }
    const dt = min(.25, time - last);
    last = time;
    const beat = (start, ...shape) => pulse(t, start, ...shape);
    const arc = (name, ...shape) => action === name ? beat(...shape) : 0;
    const free = !action || ['wag','tilt','breath','curious'].includes(action);
    const excited = mood === 'happy' || mood === 'playful';
    const wary = mood === 'wary';
    const target = excited ? 1 : mood === 'content' ? .54 : wary ? -.85 : -.32 * s.rest;
    ease += (target - ease) * (1 - exp(-dt * 2.7));
    breathing += dt * (1 + .22 * ease + .19 * s.held);
    tail += dt * (1 + .39 * ease - .3 * s.curl);
    wind += (s.wind - wind) * (1 - exp(-dt * 3.8));
    d = p.detail = { breath: breathing, tail, squash: 0 };

    if (time > blinkAt + .82) {
      blinkAt = time + 2.1 + Math.random() * 3.8;
      twice = Math.random() < .18;
    }
    const blink = at => pulse(time, at, .084, .049, .143);
    d.blink = action === 'wake' ? 0 : blink(blinkAt) + (twice ? blink(blinkAt + .39) : 0);
    if (time > twitchAt + .55) {
      twitchAt = time + 2 + Math.random() * 4.2;
      side = Math.random() < .5 ? -1 : 1;
    }
    for (const sign of [1, -1]) {
      const age = time - twitchAt - (sign === side ? 0 : .16);
      const flick = sin(22 * age) * pulse(age, 0, .08, .13, .24);
      const listen = arc('curious', .04, .16, .21, .36);
      d[sign > 0 ? 'R' : 'L'] = (sign === side ? 1.35 : .33) * flick * (1 - s.curl)
        - listen * (s.gaze[0] * sign >= 0 ? 1.8 : .28);
    }
    if (time > glanceAt + 1.6) {
      glanceAt = time + 3.1 + 4 * Math.random();
      glanceX = Math.random() * 2.4 - 1.2;
      glanceY = -.28 - Math.random() * .58;
    }
    if (!action && !p.aim && Math.hypot(...s.gaze) < .16 && glanceX != null) {
      p.aim = [glanceX, glanceY, pulse(time, glanceAt, .16, .8, .48)];
    }
    if (free) {
      p.lids = max(p.lids, .31 * s.rest, .24 * max(0, -ease));
      p.flick -= ease * 6;
      p.nodY -= ease * 13;
      p.joy += max(0, ease) * (.28 + .22 * sin(2.68 * time));
      p.brace -= 3 * min(0, ease);
    }
    // Lead each hop with a compression, then let the legs take the landing.
    d.squash = arc('happy', 0, .12, .02, .12) * .64 + arc('happy', .62, .12, 0, .24) * .54
      + arc('play', 0, .1, .02, .17) * .7 + arc('play', .56, .12, .02, .17) * .73
      + arc('play', 1.2, .11, 0, .26) * .56;
    d.wink = arc('wake', 0, .05, .33, .26);
    const stretch = arc('wake', .45, .33, .15, .48);
    p.flutter += .58 * stretch;
    p.nodY -= 31 * stretch;
    p.roll += 12 * d.wink - 5 * stretch;
    p.flick += 12 * s.held - 14 * arc('land', 0, .12, .03, .25);
    d.shock = arc('land', 0, .075, .09, .19) * min(1, .3 + s.impact + abs(s.vertical))
      + arc('startle', 0, .09, .24, .38);
    p.hop += .7 * arc('startle', .05, .17, 0, .33);
    p.flutter += .47 * arc('startle', .02, .18, .08, .55);
    p.nodY -= 32 * d.shock;
    p.flick -= 12 * d.shock;
    const groom = arc('preen', .05, .71, 1.68, .79);
    p.aim = groom ? [1, 1.3, groom] : p.aim;
    p.roll += 27 * groom;
    p.nodY += 54 * groom;
    d.preen = groom;
    const circle = arc('circle', 0, .25, 1.21, .6);
    if (circle) {
      const angle = (pointer.angle ?? 0) + (pointer.direction ?? 1) * 6.28 * rise(t, 0, 1.9);
      const x = cos(angle) * (s.mirror ? -1 : 1);
      p.aim = [1.9 * x, 1.6 * sin(angle), circle];
      p.roll += 16 * x * circle;
      p.nodY += 34 * sin(angle) * circle;
    }
    const rub = arc('nuzzle', .04, .42, 1.12, .54);
    p.lids = max(p.lids, rub, .7 * groom);
    p.roll += rub * (9 + 12 * sin(t * 6));
    p.nodY -= 59 * rub;
    p.joy += rub * .92;
    if (action !== gesture) {
      gesture = action;
      pawSide = s.gaze[0] < 0 ? 'L' : 'R';
    }
    d.swat = arc('swat', .08, .28, .09, .38);
    p.roll += 13 * d.swat * (pawSide === 'L' ? -1 : 1);
    p.flutter += .16 * d.swat;
    stories.pose(s, p, t);
  }

  function draw(s, still) {
    stories.draw(s, still);
    if (still || !d) return;
    const t = s.time - s.start;
    if (d.shock) {
      attr('smile', 'opacity', 1 - d.shock);
      attr('yawning', 'opacity', d.shock);
      for (const side of ['R','L']) shift('brow_' + side, move(0, -38 * d.shock));
    }
    const breeze = (wind - s.wind) * (s.mirror ? -1 : 1);
    if (abs(wind) > .025 || abs(breeze) > .01) {
      const flick = 7 * wind * sin(s.time * 8.4) + 18 * breeze;
      shift('ribbonA', rotate(flick, 675, 779));
      shift('ribbonB', rotate(flick * .61 + 4 * wind * sin(s.time * 6.1 - .8), 686, 790));
    }
    if (d.swat) {
      reach(pawSide, d.swat, 897, 678 + 47 * sin(9 * t));
      attr('beans_' + pawSide, 'opacity', d.swat);
    }
    if (d.preen) {
      shift('wing_R', rotate(-29 * d.preen, 712, 800));
      reach('R', d.preen, 889 + 55 * sin(t * 8), 807 + 43 * sin(t * 8));
    }
  }
  return { durations, episodes, point: pointer.point, clear: pointer.clear, react: pointer.react, pose, draw };
}
