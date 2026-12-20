import { fix } from './rig.js';

const { sin, cos, PI } = Math, tau = 2 * PI;

function steam({ tf, move, attr }, x, y, amount, cold) {
  tf('steam', move(x, y));
  attr('steam', 'stroke', cold ? '#9fc7dd' : '#e2a264');
  attr('steam', 'opacity', fix(.86 * amount));
}

export function drawEffects(s, rig, scene, release, snack) {
  const { attr, tf, shift, move, rotate, rise, pulse, reach, precipitation } = rig;
  const { action } = s, t = s.time - s.start;
  const eating = action === 'feed';
  if (action === 'land' || action === 'tumble') {
    // Settle around the saved anchor. Never change the hit target or the saved position.
    const swing = 101 * release * Math.exp(-6 * t) * sin(13 * t) * (1 - rise(t, .39, .2));
    shift('rig', move(s.mirror ? -swing : swing, 0));
  }
  if (action === 'shy') {
    const cover = pulse(t, .1, .58, 1.12, .7);
    attr('flushed', 'opacity', .84 * pulse(t, 0, .44, 1.48, .64));
    reach('R', cover, 690, 584 + 11 * sin(t * 9));
    reach('L', pulse(t, .18, .57, 1, .72), 679, 600 - 10 * sin(t * 9));
  }
  if (action === 'tumble') {
    const arc = t * 4.2;
    tf('sparkles', move(285 + 86 * sin(arc), 141 + 38 * cos(arc)) + rotate(11 * sin(arc), 275, 0));
    attr('sparkles', 'opacity', pulse(t, .29, .27, 1.18, .86));
  }
  if (action === 'catch') {
    const reachOut = pulse(t, .26, .75, .76, .76);
    reach('R', reachOut, 927, 698);
    attr('beans_R', 'opacity', reachOut);
    const fall = rise(t, .08, 1.38);
    const prop = scene.snow ? 'flake' : 'drizzle';
    tf(prop, move(927 + 78 * sin(fall * tau), -45 + fall * 696) + rotate(scene.snow ? 164 * fall : 0, 0, 0));
    attr(prop, 'opacity', pulse(t, .1, .25, 1.17, .36));
  }
  if (action === 'shelter') {
    const shake = pulse(t, 1.8, .12, .45, .35);
    for (const id of ['ears', 'faceBase', 'eyes']) shift(id, rotate(8 * shake * sin(27 * t), 560, 620));
    precipitation('shake', t - 1.64);
  }
  if (action === 'hug' && scene.freezing) {
    const warm = pulse(t, .18, .64, 1.68, .9);
    for (const side of ['R', 'L']) reach(side, warm, 615, 721 + 7 * sin(18 * t));
    const puff = rise(t, .74, 1.47);
    steam(rig, 502 - 344 * puff, 725 - 90 * puff, pulse(t, .93, .32, .41, .67), true);
  }
  if (eating && (snack === 'sweetPotato' || snack === 'chestnut')) {
    steam(rig, 495 - 84 * rise(t, .25, 1.1), 784 - 52 * rise(t, .25, 1.1), pulse(t, .28, .24, .3, .44), false);
  }
  if (eating && (snack === 'iceCream' || snack === 'lemonade')) {
    const chill = pulse(t, 1.86, .12, .13, .36);
    for (const id of ['ears', 'faceBase', 'eyes']) shift(id, rotate(3.5 * chill * sin(31 * t), 560, 620));
  }
}
