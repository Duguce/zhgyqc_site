import { rise, pulse } from '../core/expression.mjs';

// Each clip drives the existing joints and yields immediately to direct input.
// Distances below are in the original drawing's viewBox, not CSS pixels.
const { sin, cos, abs, min, max } = Math;

export function gestures() {
  let high = 0, push = 0, hands, hug, sneeze, flap, flutter, tip;

  function input(event, s, feet) {
    if (event === 'drop') {
      high = max(0, min(1, (.64 - feet / innerHeight) * 2.6));
      push = s.sway;
    }
  }

  function pose(s, p, hello, level) {
    const { action, time } = s, t = time - s.start;
    const arc = (name, ...timing) => action === name ? pulse(t, ...timing) : 0;
    const look = (x, y, weight) => { if (weight) p.aim = [x, y, weight]; };
    hands = {};
    hug = 0;
    function paw(side, amount, x, y) {
      if (amount) hands[side] = [amount, x, y];
    }

    const rub = arc('yawn', 1.7, .64, .86, .65);
    const wipe = arc('wipe', .12, .63, .63, .78);
    paw('R', rub, 692 + 18 * sin(t * 15), 595);
    paw('L', wipe, 674 - (72 + 27 * max(0, s.weather.warmth)) * sin(t * 5), 486);
    p.roll += 8 * rub;
    p.nodY += 46 * wipe;
    p.lids = max(p.lids, wipe);

    const tail = arc('tail', .12, .6, 1.23, .98);
    look(1.55, .64, tail);
    p.roll += 21 * tail;
    p.joy += .86 * tail;
    const inhale = arc('sneeze', .07, .78, .12, .17);
    sneeze = arc('sneeze', .96, .13, .09, .5);
    p.nodY += -48 * inhale + 90 * sneeze - 13 * arc('sneeze', 1.36, .28, 0, .51);
    p.lids = max(p.lids, arc('sneeze', .83, .17, .34, .33));
    p.flick += 27 * sneeze - 9 * inhale;
    p.flutter += .37 * sneeze;

    // Three bites are followed by a wipe and a contented pause.
    const savor = arc('feed', 1.86, .17, .31, .25);
    p.lids = max(p.lids, savor);
    p.joy += .69 * savor;
    p.flick -= 10 * arc('feed', 0, .19, .17, .28);
    paw('L', arc('feed', 1.96, .21, .12, .28), 575 + 59 * sin(11 * t), 656);
    const nuzzle = arc('curious', .17, .43, .54, .55);
    if (level >= 1) p.joy += .4 * nuzzle;
    if (level >= 2) p.roll += 8 * nuzzle;
    if (level >= 3) {
      p.brace += 6 * s.gaze[0] * nuzzle * (s.mirror ? -1 : 1);
      p.lids = max(p.lids, nuzzle);
      p.nodY -= 27 * nuzzle;
    }
    if (level >= 2) p.flick += 10 * arc('pet', .06, .43, 1.1, .61);

    // Height controls the wing brake. Velocity controls the landing impulse.
    const hanging = arc('drag', 2.2, .58, .95, .69);
    const brake = (action === 'land' || action === 'tumble') ? high * pulse(t, 0, .13, .07, .38) : 0;
    p.flutter += brake * (.59 + .21 * sin(24 * t)) + .13 * abs(s.vertical);
    p.roll += 17 * hanging;
    p.lids = max(p.lids, .32 * hanging);
    p.flick += hanging * 14 + 9 * s.vertical;
    flutter = s.held * sin(12 * time) + brake * sin(25 * t);
    flap = (s.trail - .28 * s.sway) * (s.mirror ? -1 : 1);
    // The long free end follows a reversal more slowly than the knot.
    if (action === 'land') flap += push * sin(t * 15) * (1 - rise(t, .03, .52)) * .5 * (s.mirror ? -1 : 1);

    tip = p.detail.follow('ribbonTip', flap, 16, .68);

    // Gather the envelope in the crook of the left arm before falling asleep.
    const cradle = action === 'sleep' ? 1 : arc('yawn', 1.05, .8, 3, .4) || s.curl;
    if (cradle && (action === 'yawn' || action === 'sleep' || action === 'wake')) {
      paw('L', cradle, 634, 925);
      if (action === 'sleep') paw('R', s.curl, 632, 925);
      hug = cradle * .57;
    }
    if (!hello) return;
    const u = time - 1.5;
    const wave = pulse(u, .08, .44, .85, .56);
    const bounce = pulse(u, .44, .25, .03, .32);
    const excited = ['bound', 'best', 'christmas', 'newyear'].includes(hello);
    if (hello === 'wave' || hello === 'best' || hello === 'anniversary') {
      paw('R', wave, 922 + 44 * sin(13 * u), 660 + 23 * cos(13 * u));
      p.roll += 9 * wave;
    }
    p.joy += wave * (hello === 'wave' ? .41 : 1.1);
    if (excited) {
      p.hop += 1.2 * bounce;
      p.lids = max(p.lids, pulse(u, .4, .16, .3, .23));
      p.flutter += .56 * bounce;
    }
    if (hello === 'reunion' || hello === 'best') {
      p.roll += 14 * pulse(u, .02, .25, .29, .28);
      p.flick -= 14 * wave;
      p.flutter += pulse(u, .69, .31, .65, .55) * (.56 + .24 * sin(u * 16));
      p.joy += pulse(u, .88, .35, .47, .5);
    }
  }

  function draw(s, { reach, shift, move, rotate, attr }) {
    for (const side of ['R', 'L']) {
      if (hands[side]) {
        reach(side, ...hands[side]);
        if (!s.action) attr('beans_' + side, 'opacity', hands[side][0]);
      }
      if (flutter) shift('leg_' + side, rotate((side === 'R' ? 1 : -1) * 14 * flutter, 661, 1130));
    }
    if (hug) shift('letter', move(0, -63 * hug));
    if (sneeze) {
      attr('smile', 'opacity', 1 - sneeze);
      attr('yawning', 'opacity', sneeze);
    }
    if (flap || abs(tip) > .001) {
      shift('ribbonA', rotate(-41 * flap, 673, 777));
      shift('ribbonB', rotate(-38 * flap - 14 * tip, 684, 787));
    }
  }
  return { input, pose, draw };
}
