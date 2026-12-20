import { rise, pulse } from '../core/expression.mjs';
import { coatTint } from '../core/coat.mjs';

// The original nine-layer character rig. All coordinates are in SVG space.
export function createPose(root) {
  const parts = new Map([...root.querySelectorAll('[id]')].map(el => [el.id, el]));
  const $ = id => parts.get(id);
  const pet = $('pet');
  const { min, max, cos, sin, PI } = Math, tau = 2 * PI;
  const clamp = x => max(0, min(1, x)), mix = (a, b, x) => a + (b - a) * x, fix = x => Math.round(x * 1000) / 1000;
  const curve = x => clamp(x) ** 2 * (3 - 2 * clamp(x));
  const attr = (id, name, val) => { const el = $(id); if (el.getAttribute(name) !== String(val)) el.setAttribute(name, val) };
  const tf = (id, str) => attr(id, 'transform', str), path = (id, str) => attr(id, 'd', str);
  const move = (x, y) => 'translate(' + fix(x) + ' ' + fix(y) + ') ';
  const rotate = (a, x, y) => 'rotate(' + fix(a) + ' ' + x + ' ' + y + ') ';
  const size = (a, b, x, y) => move(x, y) + 'scale(' + fix(a) + ' ' + fix(b) + ') ' + move(-x, -y);
  // Interpolate only the eyelid contour. The iris stays behind the moving eyelid.
  let opened;
  const closed = [605, 597, 624, 550, 681, 530, 736, 563, 761, 578, 779, 553, 779, 567, 767, 571, 781, 583, 794, 573, 783, 591, 759, 586, 750, 585, 742, 581, 695, 557, 650, 559, 621, 589, 613, 594, 609, 600, 607, 596];
  const blinkCache = {};
  function eyelids(c, side) {
    if (c === blinkCache[side]) return;
    blinkCache[side] = c;
    let i = 0;
    opened ??= $('lash_R').getAttribute('d');
    const outline = opened.replace(/\d+/g, n => fix(mix(+n, closed[i++], c)));
    const drop = curve(c * 1.17);
    path('lid' + side, 'M612 603C623 ' + fix(492 + 101 * drop) + ' 730 ' + fix(456 + 134 * drop) + ' 761 ' + fix(533 + 76 * drop) + ' Q762 598 726 606Q682 591 612 603Z');
    path('lash_' + side, outline);
    attr('open_' + side, 'opacity', fix(1 - curve((c - .45) * 4)));
  }
  const feathers = [[750, 839, 84, .55, .83], [753, 819, 75, .69, .89], [765, 823, 65, .91, 1], [791, 840, 55, 1.21, 1], [766, 800, 45, 1.01, .9]];
  function wings(side, open, flap, lag, bank, idle, body, hood, track) {
    const a = side === 'R' ? 1 : -1;
    const shoulder = idle * 1.2 - open * 62 - 31 * hood + flap * 24 + a * bank * 6;
    tf('wing_' + side, move(35 * open, body - 10 * open) + size(1 + .43 * open, 1 + .31 * open, 708, 796) + rotate(shoulder, 708, 796));
    tf('fan_' + side, rotate(-4 * open + lag * 9, 772, 820));
    feathers.forEach(([px, py, angle, sx, sy], i) => {
      const spread = track(side + i, (2 - i) * 4.35 * open + lag * (i - 1.8) * 1.6 - flap * 4, 42 - i * 5);
      const stretch = 1 + open * (.46 + i * .02) - .045 * flap;
      tf('tip' + i + '_' + side, move(px, py) + rotate(angle + spread, 0, 0) + 'scale(' + fix(sx * stretch) + ' ' + fix(sy * (1 + .19 * open)) + ')');
    });
  }
  // Base and tip have different phases. The tail's attachment point never leaves the rump.
  function tail(t, lift, bank, flap, wag) {
    const wave = sec => sin(sec * 1.55) + .26 * sin(sec * 2.81 + .2);
    const swish = sec => wag * (sin(sec * tau * 1.03 - .67) + .19 * sin(sec * tau * 2.06 - .2));
    const bend = wave(t) * 17 + swish(t) * 78;
    const drift = wave(t - .23) * 19 + swish(t - .12) * 67;
    const dx = fix(drift - 30 * bank - 24 * lift);
    const dy = fix(11 * cos(t * 1.55) + .52 * drift + lift * 103 + flap * 7);
    const waveAngle = fix(4 * wave(t - .31) + 13 * swish(t - .22) + lift * 12 - 8 * bank);
    tf('cloud', move(dx, dy) + rotate(waveAngle, 1005, 832));
    const base = fix(1098 + bend + lift * 57);
    path('tailBase', 'M694 1051C850 ' + fix(1118 + lift * 63) + ' ' + fix(base - 54) + ' ' + fix(1015 + dy * .72) + ' ' + (927 + dx) + ' ' + (864 + dy) + 'L' + (1087 + dx) + ' ' + (784 + dy) + 'C' + fix(base + 117) + ' ' + fix(1036 + dy * .95) + ' ' + fix(1062 + bend * .35) + ' ' + fix(1255 + lift * 148) + ' 715 1171Z');
    path('glint', 'M813 1107Q' + fix(base - 7) + ' ' + fix(1062 + dy * .8) + ' ' + (978 + dx) + ' ' + (863 + dy) + 'Q' + (base + 45) + ' ' + fix(1028 + dy * .88) + ' 813 1107');
    path('tailInk', 'M802 1132Q1001 ' + fix(1213 + lift * 79) + ' ' + (base + 37) + ' ' + fix(956 + dy * .9) + 'Q1044 ' + fix(1190 + lift * 64) + ' 802 1132');
  }
  // The tuft crosses in front at the outer hip. Swap depth there, without
  // crossfading two tails or stretching the fur as it curls over the paws.
  function foldTail(wrap, trail, breath) {
    const forward = rise(wrap, .3, .7);
    const lower = rise(wrap, 0, .3);
    tf('tail', move(-70 * lower - 300 * forward, 10 * lower) + rotate(-16 * trail, 710, 1110));
    attr('cloud', 'visibility', forward ? 'hidden' : 'visible');
    attr('blanket', 'visibility', forward ? 'visible' : 'hidden');
    if (lower && !forward) tf('cloud', move(0, 245 * lower) + rotate(-14 * lower, 1020, 726));
    if (!forward) return;
    tf('fold', size(forward, 1, 850, 1070));
    tf('frontTuft', move(950 - 599 * forward, 981 + 31 * forward + 76 * sin(PI * forward) - 3 * breath)
      + rotate(-14 - 54 * forward, 0, 0) + 'scale(' + fix(1 - .1 * forward) + ')' + move(-1020, -726));
  }

  let lightSource, facing, shade;
  function lighting(w, mirror) {
    if (lightSource === w && facing === mirror) return;
    lightSource = w;
    facing = mirror;
    const direct = w.night ? .35 : w.fog || w.rain || w.snow ? .2 : w.cloudy ? .48 : 1;
    const side = w.light * direct;
    attr('face', 'cx', fix(.48 + side * mirror * .33));
    attr('face', 'cy', fix(.24 + Math.abs(side) * .27));
    attr('fur', 'x1', fix(.46 + side * mirror * .43));
    attr('fur', 'x2', fix(.54 - side * mirror * .36));
    $('shade').style.transform = 'translateX(' + fix(-side * 27) + '%) scaleX(' + fix(1 + Math.abs(side) * .44) + ')';
    shade = .15 + .16 * direct;
    const tint = coatTint(w, side);
    for (const id of ['face', 'fur']) $(id).children[1].style.stopColor = tint;
  }

  return function pose(s, life, frame, model) {
    const {cues:{gx,gy,open,close}, t,u,held,vertical,cover,ear,mirror,swing,trail,gust,breeze,
      curl,curious,settle,wake,yawn,catchLeaf,hug,x,y,flight,crouch,lift,bank,flap,lag,nod,wag,
      cold,tuck,breath,idle,shake,tilt,bob,body,focus,drift,wrap,lean,start,px,py,scale,height,track,d} = frame;
    lighting(s.weather, mirror);
    // Snow, droplets, glasses and scene props are attached to these groups
    // even when the WebGL companion replaces the underlying anatomy.
    attr('snowcap', 'opacity', fix(clamp(s.snow * 2.5)));
    tf('snowcap', size(1, s.snow, 520, 294));
    const head = move(12 + x * 10 + bank * 10, bob + close * 4 - 6) + rotate(tilt, 560, 620);
    life?.precipitation(s.action, u, head);
    tf('faceBase', head);
    tf('eyes', head);
    tf('post', move(0, body - 6 * lift));
    tf('rig', rotate(lean, 560, 1198) + size(1, 1 - curl * .08, 560, 1198));
    pet.style.transform = 'translate(' + fix(px) + 'px,' + fix(py) + 'px) rotate(' + fix(bank * 7 + s.sway * 11) +
      'deg) scale(' + fix(scale + (settle + crouch) * .05 - held * .035) + ',' + fix(scale - (settle + crouch) * .1 + held * .06 - vertical * .04) + ')';
    pet.style.opacity = flight ? rise(u, 0, .22) : 1;
    const shadow = $('shade').style;
    shadow.scale = fix(1 - .42 * height) + ' 1';
    shadow.filter = height ? 'blur(' + fix(2 * height) + 'px)' : '';
    shadow.opacity = fix(shade * (1 - start) * (1 - .92 * height));

    if (model) return;
    tf('ears', head);
    for (const side of ['R', 'L']) {
      const a = side === 'R' ? 1 : -1;
      const twitch = d[side] || 0;
      // Track the outside contour of each ear, then let the drop fall free.
      const bead = (t + (a === 1 ? 0 : 2.1)) % 4.8;
      const slide = rise(bead, .18, 1.4), fall = rise(bead, 1.6, .41);
      attr('rain' + side, 'opacity', fix(s.rain * pulse(bead, 0, .25, 1.45, .31)));
      if (s.rain && bead < 2.01) tf('rain' + side, move(948 + 109 * slide + 34 * sin(slide * PI)
        + a * breeze * fall * 56, 120 + slide * 245 + fall * 197));
      tf('ear_' + side, rotate(track(side, -a * tilt * .83 + 1.63 * sin(1.79 * t + a * .42) + 7 * twitch + ear * (1 + .18 * a) + 9 * a * tuck + nod * 6.25 * a + lag * 3.35 + close * 3.1 + .12 * bob
        + a * breeze * 11 - 16 * curious - 18 * wake + 19 * curl + a * (trail * 16 - swing * 10) + a * 6 * shake, 21 + a * 2, .62), 789, 394));
    }
    tf('pupilCore', size(1 + .24 * focus, 1 + .12 * focus, 667, 546) + rotate(-9, 667, 546));
    tf('muzzle', move(7 * x + nod * 4, 9 + y * 4) + size(1, 1 + .18 * lift - .13 * nod, 560, 592));
    attr('smile', 'opacity', fix((1 - yawn) * (1 - curl)));
    attr('yawning', 'opacity', fix(yawn));
    tf('yawning', size(1, .28 + .72 * yawn, 560, 608));
    tf('curl', rotate(-1.85 * nod + lag * 1.3 - .85 * idle, 560, 355));
    tf('collar', move(0, bob * .68) + rotate(tilt * .2, 560, 744));
    tf('torso', size(1 + .012 * breath + .035 * crouch, 1 - body / 456, 560, 1170));
    const hugLetter = .3 * cold + hug;
    tf('letter', move(0, -129 * lift - 33 * hugLetter + 28 * held) + size(1 - .43 * lift, 1 - .43 * lift, 560, 931));
    eyelids(close, 'R');
    eyelids(max(close, d.wink || 0), 'L');
    for (const side of ['R', 'L']) {
      const a = side === 'R' ? 1 : -1;
      tf('pupil_' + side, move(a * (gx * 10 + bank * 5 + nod * 3), gy * 6.8 - lift * 2.4));
      tf('brow_' + side, move(0, close * 7 - 10 * nod * a));
      const reach = lift * (-111 - 24 * a + flap * 4 + bank * 10) - 16 * held + 8 * hugLetter
        - (a === 1 ? catchLeaf * 85 : 0);
      const arm = move(0, -lift * 13 + 20 * held) + rotate(reach, 687, 821);
      tf('sleeve_' + side, arm);
      attr('sleeve_' + side, 'opacity', 1);
      tf('hand_' + side, arm + rotate(-reach * .61, 667, 940));
      attr('beans_' + side, 'opacity', fix(max(a === 1 ? catchLeaf : 0, curve((lift - .52) * 2.3))));
      tf('leg_' + side, move(9 + lift * (8 + 14 * a), lift * (7 + 20 * a) + lag * 6 + 58 * held - 32 * vertical) + rotate(lift * (9 + 11 * a) + held * (12 + a * 14 * sin(t * 6)) + a * trail * 24, 661, 1130));
      wings(side, open, flap, lag, bank, idle + 4 * tuck, body, cover, track);
    }
    tail(d.tail ?? t, lift, track('tail', bank + drift * 1.9, 14, .59), flap, wag);
    foldTail(wrap, drift, breath);
    tf('ribbons', move(0, body) + rotate(-13 * open, 676, 774));
    tf('ribbonA', size(1 + lift * .84 + .22 * breeze, 1, 680, 776) + rotate(track('a', 4 * idle + 11 * lag - 21 * breeze + trail * 26 + 9 * vertical, 19), 680, 776));
    tf('ribbonB', rotate(track('b', 6 * sin(1.9 * t) + flap * 13 - 34 * gust(.6) + 34 * trail + 15 * vertical, 15), 684, 787));
  };
}
