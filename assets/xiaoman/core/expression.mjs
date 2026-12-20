const { sin, cos, PI } = Math, tau = 2 * PI;
export const rise = (t, start, length) => {
  const v = Math.max(0, Math.min(1, (t - start) / length));
  return v * v * (3 - 2 * v);
};
export const pulse = (t, start, up, stay, down) => rise(t, start, up) - rise(t, start + up + stay, down);

// Eyes and the optional falling prop follow the same trajectory.
export function falling(action, u) {
  const leaf = action === 'leaf';
  const fall = rise(u, .1, leaf ? 2.15 : 3.4);
  const x = leaf ? 534 + 258 * fall + 126 * sin(tau * fall) : 510 + 450 * sin(5.6 * fall - 1.3);
  const y = -30 + fall * (leaf ? 812 : 1090);
  return {x,y,fall,follow:pulse(u, 0, .48, 2.4, .67)};
}

export function baseExpression(s, mood, scene) {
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
  if (action === 'leaf' || action === 'petal') {
    const {x,y,follow} = falling(action,u);
    aim = [(x - 560) / 440, (y - 530) / 550, follow];
  }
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
