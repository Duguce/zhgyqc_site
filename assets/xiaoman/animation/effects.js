import { fix } from './rig.js';

const { sin, cos, PI } = Math, tau = 2 * PI;

export function baseExpression(s, mood, scene, { pulse, rise, falling }) {
  const t = s.time, u = t - s.start, action = s.action, w = s.weather;
  const arc = (name, ...timing) => action === name ? pulse(u, ...timing) : 0;
  const shy = arc('shy', .08, .58, 1.14, .73);
  const dizzy = arc('tumble', .25, .28, 1.16, .91);
  const play = arc('play', 0, .27, .94, .62);
  const hop = arc('play', .12, .21, .03, .29) + .72 * arc('play', .75, .2, 0, .29);
  const lookUp = arc('moon', .1, .82, 1.45, .94);
  const stretch = arc('stretch', .08, .81, .75, 1.09);
  const cover = arc('shelter', .05, .46, 1.11, .58);
  const shiver = scene.freezing ? arc('hug', .54, .36, 1.21, .64) : 0;
  const heat = Math.max(0, scene.warmth);
  const fan = heat * arc('fan', .2, .58, 1.53, .81);
  const gust = rise(Math.abs(s.wind), .66, .34) * s.wind;
  const free = !action || ['wag', 'tilt', 'breath', 'curious', 'fan', 'hug', 'shelter', 'flake', 'catch'].includes(action);
  const affection = free && mood === 'happy' ? .36 : 0;
  const cozy = free && mood === 'cozy' ? 1 : 0;
  const sleepy = free && mood === 'sleepy' ? 1 : 0;
  const dangling = s.held * (.16 + .13 * sin(t * 16) + .16 * Math.abs(s.sway));
  let aim;
  if (action === 'leaf' || action === 'petal') aim = falling(action, u);
  if (lookUp) aim = [w.light * (s.mirror ? -1 : 1), -1.6, lookUp];
  if (dizzy) aim = [1.35 * sin(9 * u), 1.25 * cos(9 * u), dizzy];
  if (action === 'catch') aim = [1.1, -1.6 + 2 * rise(u, .23, 1.17), pulse(u, 0, .35, 1.65, .59)];
  return {
    aim, hop: hop * (1 - .35 * heat), hood: cover,
    brace: free ? -gust * (5.5 + 1.8 * sin(t * 4)) : 0,
    roll: 9 * shy + 13 * dizzy * sin(u * 7) + 8 * play * sin(u * 10) - 7 * lookUp
      + 2.6 * shiver * sin(26 * u) + 4 * (s.trail - s.sway) * (s.mirror ? -1 : 1),
    nodY: 13 * cozy + 16 * sleepy + 43 * shy + 25 * cover - 38 * lookUp - 55 * stretch + 12 * dizzy * cos(u * 7),
    lids: Math.max(shy, stretch, cover, shiver, sleepy * pulse(t % 9, 2, .28, .56, .43),
      arc('play', .1, .12, .23, .14), arc('play', .77, .09, .16, .16), arc('tumble', .05, .1, .15, .16)),
    flutter: dangling + .58 * hop + .73 * stretch + .91 * cover + .1 * affection
      + fan * (.18 + .13 * sin(u * (10 + 3 * heat) - .3)),
    joy: play + affection + .26 * dizzy,
    flick: 7 * cozy + 9 * sleepy + 19 * shy - 12 * hop + 9 * dizzy * cos(7 * u - .7) + 7 * cover
      - 11 * arc('curious', .02, .16, .04, .31) + 6 * s.held * sin(13 * t - .8)
  };
}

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
