// The original nine-layer character rig. All coordinates are in SVG space.
export function createPose(root) {
  const parts = new Map([...root.querySelectorAll('[id]')].map(el => [el.id, el]));
  const $ = id => parts.get(id);
  const pet = $('pet');
  const { min, max, cos, sin, PI } = Math, tau = 2 * PI;
  const clamp = x => max(0, min(1, x)), mix = (a, b, x) => a + (b - a) * x, fix = x => Math.round(x * 1000) / 1000;
  const curve = x => clamp(x) ** 2 * (3 - 2 * clamp(x));
  const rise = (t, s, d) => curve((t - s) / d);
  const pulse = (t, s, a, h, d) => rise(t, s, a) - rise(t, s + a + h, d);
  const attr = (id, name, val) => { const el = $(id); if (el.getAttribute(name) !== String(val)) el.setAttribute(name, val) };
  const tf = (id, str) => attr(id, 'transform', str), path = (id, str) => attr(id, 'd', str);
  const move = (x, y) => 'translate(' + fix(x) + ' ' + fix(y) + ') ';
  const rotate = (a, x, y) => 'rotate(' + fix(a) + ' ' + x + ' ' + y + ') ';
  const size = (a, b, x, y) => move(x, y) + 'scale(' + fix(a) + ' ' + fix(b) + ') ' + move(-x, -y);
  // Interpolate only the eyelid contour. The iris stays behind the moving eyelid.
  const opened = [605, 610, 601, 515, 665, 456, 737, 475, 765, 480, 785, 457, 782, 477, 768, 490, 788, 505, 811, 491, 799, 518, 774, 525, 788, 578, 726, 606, 783, 512, 676, 437, 623, 577, 617, 587, 612, 603, 608, 585];
  const closed = [605, 597, 624, 550, 681, 530, 736, 563, 761, 578, 779, 553, 779, 567, 767, 571, 781, 583, 794, 573, 783, 591, 759, 586, 750, 585, 742, 581, 695, 557, 650, 559, 621, 589, 613, 594, 609, 600, 607, 596];
  let lastBlink;
  function eyelids(c) {
    if (c === lastBlink) return;
    lastBlink = c;
    const p = opened.map((v, i) => fix(mix(v, closed[i], c)));
    const seg = (i, j) => p.slice(i, j).join(' ');
    const outline = 'M' + seg(0, 2) + 'C' + seg(2, 8) + 'Q' + seg(8, 12) + 'Q' + seg(12, 16) + 'Q' + seg(16, 20) + 'Q' + seg(20, 24) + 'Q' + seg(24, 28) + 'C' + seg(28, 34) + 'Q' + seg(34, 38) + 'L' + seg(38, 40) + 'Z';
    const drop = curve(c * 1.46);
    path('lid', 'M612 603C623 ' + fix(492 + 101 * drop) + ' 730 ' + fix(456 + 134 * drop) + ' 761 ' + fix(533 + 76 * drop) + ' Q762 598 726 606Q682 591 612 603Z');
    for (const side of ['R', 'L']) {
      path('lash_' + side, outline);
      attr('open_' + side, 'opacity', fix(1 - curve((c - .29) * 2.55)));
    }
  }
  const feathers = [[750, 839, 84, .55, .83], [753, 819, 75, .69, .89], [765, 823, 65, .91, 1], [791, 840, 55, 1.21, 1], [766, 800, 45, 1.01, .9]];
  function wings(side, open, flap, lag, bank, idle, body) {
    const a = side === 'R' ? 1 : -1;
    const shoulder = idle * 1.2 - open * 62 + flap * 24 + a * bank * 6;
    tf('wing_' + side, move(35 * open, body - 10 * open) + size(1 + .43 * open, 1 + .31 * open, 708, 796) + rotate(shoulder, 708, 796));
    tf('fan_' + side, rotate(-4 * open + lag * 9, 772, 820));
    feathers.forEach(([px, py, angle, sx, sy], i) => {
      const spread = (2 - i) * 4.35 * open + lag * (i - 1.8) * 1.6;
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

  // Use the same path for the falling object and the eyes tracking it.
  function falling(action, u) {
    const leaf = action === 'leaf';
    const fall = rise(u, .1, leaf ? 2.15 : 3.4);
    const x = leaf ? 534 + 258 * fall + 126 * sin(tau * fall) : 510 + 450 * sin(5.6 * fall - 1.3);
    const y = -30 + fall * (leaf ? 812 : 1090);
    tf(action, move(x, y) + rotate(55 * sin(10 * fall) - 20, 0, 0));
    attr(action, 'opacity', fix(pulse(u, 0, .3, leaf ? 2.55 : 2.8, .55)));
    const follow = pulse(u, 0, .48, 2.4, .67);
    return [(x - 560) / 440, (y - 530) / 550, follow];
  }

  function precipitation(action, u, head) {
    if (action === 'flake') {
      const fall = rise(u, .08, 1.55), scatter = rise(u, 2.27, .78);
      tf('flake', head + move(520 + 76 * sin(fall * tau) - scatter * 303,
        -125 + 343 * fall - 95 * sin(PI * scatter) + 153 * scatter) + rotate(124 * fall + scatter * 170, 0, 0));
      attr('flake', 'opacity', fix(pulse(u, .08, .35, 2.16, .49)));
    }
    if (action === 'shake') {
      const fling = rise(u, .26, .72);
      tf('drops', move(0, -120 * sin(PI * fling)) + size(1 + fling * .5, 1, 560, 400));
      attr('drops', 'opacity', fix(pulse(u, .23, .19, .24, .35)));
    }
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
    const tint = w.night ? '#ebeefe' : w.snow || w.fog || w.rain ? '#f4f7fc' :
      Math.abs(side) > .65 ? '#ffe1bf' : '#fff1df';
    for (const id of ['face', 'fur']) $(id).children[1].style.stopColor = tint;
  }

  // Blend the last displayed controls, even when a second gesture interrupts
  // the first transition. Keep the pointer anchor outside this interpolation.
  let previous, from = {}, controls = {}, changed = 0;
  return function pose(s) {
    const t = s.time, u = t - s.start;
    const on = k => s.action === k;
    if (previous !== s.action) {
      for (const id of ['petal', 'leaf', 'flake', 'drops']) attr(id, 'opacity', 0);
      from = controls;
      controls = {};
      changed = t;
      previous = s.action;
    }
    const weight = t ? rise(t, changed, .21) : 1;
    const smooth = (name, value) => {
      controls[name] = mix(from[name] ?? value, value, weight);
      return controls[name];
    };
    const { rest, held, vertical } = s;
    const mirror = s.mirror ? -1 : 1;
    const swing = s.sway * mirror, trail = s.trail * mirror;
    const gust = phase => s.wind * mirror * (.78 + .16 * sin(t * 3.7 - phase) + .12 * sin(t * 6 - phase));
    const breeze = gust(0);
    lighting(s.weather, mirror);
    const curl = on('fly') ? 0 : s.curl;
    const curious = smooth('curious', on('curious') ? pulse(u, 0, .35, .64, .8) : 0);
    const happy = smooth('happy', on('happy') ? pulse(u, .04, .16, .37, .49) : 0);
    const jump = smooth('jump', on('happy') ? pulse(u, .15, .24, .04, .29) : 0);
    const settle = on('land') ? (.6 + .72 * s.impact) *
      (pulse(u, 0, .12, 0, .2) - .32 * pulse(u, .21, .15, 0, .23)) : 0;
    const wake = smooth('wake', on('wake') ? pulse(u, 0, .24, .13, .87) : 0);
    const yawn = smooth('yawn', on('yawn') ? pulse(u, .2, .75, .78, .72) : 0);
    const rub = smooth('rub', on('yawn') ? pulse(u, 1.7, .64, .86, .65) : 0);
    const wipe = smooth('wipe', on('wipe') ? pulse(u, .12, .63, .63, .78) : 0);
    const catchLeaf = smooth('catchLeaf', on('leaf') ? pulse(u, 1.32, .87, .9, .5) : 0);
    const fan = smooth('fan', on('fan') ? pulse(u, .04, .58, 1.8, .76) : 0);
    const hug = smooth('hug', on('hug') ? pulse(u, .1, .68, 1.66, 1) : 0);
    let [x, y] = s.look, [gx, gy] = s.gaze;
    if (on('petal') || on('leaf')) {
      const [aimX, aimY, follow] = falling(s.action, u);
      x = mix(x, aimX, follow);
      y = mix(y, aimY, follow);
      gx = mix(gx, aimX, follow);
      gy = mix(gy, aimY, follow);
    }
    // Glide from the feather to the current perch, then settle before folding the wings.
    const flight = on('fly');
    const arc = rise(u, .24, .9);
    const crouch = flight ? pulse(u, 0, .14, .02, .15) + .84 * pulse(u, 1.02, .15, .02, .28) : 0;
    const lift = flight ? pulse(u, .2, .39, .18, .36) : 0;
    const open = flight ? pulse(u, .14, .3, .62, .38) : smooth('open', .28 * wake +
      fan * (.41 + .2 * sin(10 * u)) + (on('spread') ? pulse(u, .05, .66, 1.09, .83) : 0));
    const bank = flight ? -sin(arc * PI) * lift * Math.sign(s.dx) : 0;
    const beat = flight ? pulse(u, .2, .19, .57, .28) : 0;
    const phase = (u - .26) * tau * 2.55;
    const flap = beat * (sin(phase) + .14 * sin(phase * 2 - .4));
    const lag = beat * sin(phase - .96) + fan * .5 * sin(10 * u - .84);
    const nod = smooth('nod', on('tilt') ? pulse(u, .1, .46, .47, .61) - .56 * pulse(u, 1.18, .4, .13, .54) : 0);
    const pat = on('pet') ? pulse(u, 0, .32, 1.29, .63) : 0;
    const wag = smooth('wag', on('wag') ? pulse(u, 0, .43, 1.57, .6) : happy * 1.38 + pat);
    const inhale = smooth('inhale', on('breath') ? pulse(u, 0, 1.18, .27, 2.13) : 0);
    const { night, rain, snow, cold, fog, cloudy } = s.weather;
    const tuck = (.45 * rain + .72 * snow + .15 * cloudy + .35 * cold + .23 * night + .95 * hug) * (1 - lift);
    attr('snowcap', 'opacity', fix(clamp(s.snow * 2.5)));
    tf('snowcap', size(1, s.snow, 520, 294));
    const respire = sec => .82 * sin(sec * 1.78 + .34 * sin(sec * .59)) + .18 * sin(sec * 3.56 - .7);
    const breath = (1 - .85 * lift) * mix(respire(t) + 1.72 * inhale, 1.45 * sin(t * 1.22), curl);
    const idle = sin(t * 1.21 + .15 * sin(t * .92)) + .21 * sin(t * 2.4);
    const shake = sin(u * 27) * (on('shake') ? 9 * pulse(u, .1, .13, .53, .4) :
      on('flake') ? 7 * pulse(u, 2.13, .16, .31, .32) : 0);
    const tilt = -12 + nod * 20 + 4 * x + 1.38 * idle + bank * 5 + lift * 10 + shake
      + curious * 13 + 8 * wake - 5 * curl + swing * 5 + 8 * rub;
    const bob = 32 * tuck - 7.4 * breath + 42 * crouch + 5.5 * lag - 12 * lift + 5 * y
      + 15 * vertical + 45 * rest + 54 * curl - 40 * wake - 31 * yawn + 24 * curious + 43 * settle + 15 * held + 46 * wipe;
    const body = bob * .46;
    const cycle = t % 14.9;
    const blink = smooth('blink', on('blink') ? pulse(u, .06, .099, .065, .166) + pulse(u, .55, .076, .046, .18) : 0);
    const natural = pulse(cycle, 2.61, .079, .04, .144) + pulse(cycle, 6.8, .086, .06, .158) + pulse(cycle, 7.23, .08, .019, .117) + pulse(cycle, 12.42, .075, .06, .182);
    const drowsy = smooth('drowsy', on('yawn') ? rise(u, .16, .6) : 0);
    const close = max(drowsy, on('sleep') ? 1 : curl, happy, pat, .7 * wipe, .36 * hug, .22 * fog,
      night * pulse(cycle, 9.1, .32, .72, .4), natural, blink, flight ? .95 * pulse(u, .032, .09, .048, .159) : 0);
    const head = move(12 + x * 10 + bank * 10, bob + close * 4 - 6) + rotate(tilt, 560, 620);
    precipitation(s.action, u, head);
    for (const name of ['faceBase', 'eyes', 'ears']) tf(name, head);
    tf('muzzle', move(7 * x + nod * 4, 9 + y * 4) + size(1, 1 + .18 * lift - .13 * nod, 560, 592));
    attr('smile', 'opacity', fix((1 - yawn) * (1 - curl)));
    attr('yawning', 'opacity', fix(yawn));
    tf('yawning', size(1, .28 + .72 * yawn, 560, 608));
    tf('curl', rotate(-1.85 * nod + lag * 1.3 - .85 * idle, 560, 355));
    tf('collar', move(0, bob * .68) + rotate(tilt * .2, 560, 744));
    tf('torso', size(1 + .012 * breath + .035 * crouch, 1 - body / 456, 560, 1170));
    tf('post', move(0, body - 6 * lift));
    const hugLetter = .3 * cold + hug;
    tf('letter', move(0, -129 * lift - 33 * hugLetter + 28 * held) + size(1 - .43 * lift, 1 - .43 * lift, 560, 931));
    eyelids(close);
    // Bend the elbow when a paw comes up to the eyes or brow.
    const raised = rub || wipe;
    attr('forearm', 'visibility', raised ? 'visible' : 'hidden');
    const pawX = 670 + (rub ? (22 + 18 * sin(u * 15)) * rub : (4 - 72 * sin(u * 5)) * wipe);
    const pawY = 937 - 342 * rub - 451 * wipe;
    if (raised) {
      tf('forearm', rub ? '' : 'translate(1120 0) scale(-1 1)');
      const bend = 'M696 839Q' + fix(790 + 103 * raised) + ' ' + fix(920 - 160 * raised) +
        ' ' + fix(pawX) + ' ' + fix(pawY);
      path('elbow', bend);
      path('armFur', bend);
      path('armLight', bend);
    }
    const rattle = sec => sin(sec * 22) * pulse(sec, 0, .09, .14, .28);
    for (const side of ['R', 'L']) {
      const a = side === 'R' ? 1 : -1;
      const flick = rattle((t + 1.15) % 9.3 - 2.7 - (a === 1 ? 0 : .18)) + .58 * rattle((t + .4) % 10.6 - 6.5 - (a === 1 ? .22 : 0));
      // Track the outside contour of each ear, then let the drop fall free.
      const bead = (t + (a === 1 ? 0 : 2.1)) % 4.8;
      const slide = rise(bead, .18, 1.4), fall = rise(bead, 1.6, .41);
      attr('rain' + side, 'opacity', fix(s.rain * pulse(bead, 0, .25, 1.45, .31)));
      if (s.rain && bead < 2.01) tf('rain' + side, move(948 + 109 * slide + 34 * sin(slide * PI)
        + a * breeze * fall * 56, 120 + slide * 245 + fall * 197));
      tf('ear_' + side, rotate(-a * tilt * .83 + 1.63 * sin(1.79 * t + a * .42) + 7 * flick + 9 * a * tuck + nod * 6.25 * a + lag * 3.35 + close * 3.1 + .12 * bob
        + a * breeze * 11 - 16 * curious - 18 * wake + 19 * curl + a * (trail * 16 - swing * 10) + a * 6 * shake, 789, 394));
      tf('pupil_' + side, move(a * (gx * 10 + bank * 5 + nod * 3), gy * 6.8 - lift * 2.4));
      tf('brow_' + side, move(0, close * 7 - 10 * nod * a));
      const reach = lift * (-111 - 24 * a + flap * 4 + bank * 10) - 16 * held + 8 * hugLetter
        - (a === 1 ? catchLeaf * 85 : 0);
      const arm = move(0, -lift * 13 + 20 * held) + rotate(reach, 687, 821);
      const reaching = a === 1 ? rub : wipe;
      tf('sleeve_' + side, arm);
      attr('sleeve_' + side, 'opacity', fix(1 - rise(reaching, 0, .3)));
      tf('hand_' + side, reaching ? move(pawX - 670, pawY - 937) + rotate(-45 * reaching, 670, 937)
        : arm + rotate(-reach * .61, 667, 940));
      attr('beans_' + side, 'opacity', fix(max(a === 1 ? catchLeaf : 0, curve((lift - .52) * 2.3))));
      tf('leg_' + side, move(9 + lift * (8 + 14 * a), lift * (7 + 20 * a) + lag * 6 + 35 * held - 32 * vertical) + rotate(lift * (9 + 11 * a) + held * 12 + a * trail * 24, 661, 1130));
      wings(side, open, flap, lag, bank, idle + 4 * tuck, body);
    }
    const drift = trail - gust(1.3) * .6;
    tail(t, lift, bank + drift * 1.9, flap, wag);
    foldTail(max(curl, hug), drift, breath);
    tf('rig', size(1, 1 - curl * .08, 560, 1198));
    tf('ribbons', move(0, body) + rotate(-13 * open, 676, 774));
    tf('ribbonA', size(1 + lift * .84 + .22 * breeze, 1, 680, 776) + rotate(4 * idle + 11 * lag - 21 * breeze, 680, 776));
    tf('ribbonB', rotate(6 * sin(1.9 * t) + flap * 13 - 34 * gust(.6), 684, 787));
    const start = flight ? 1 - arc : 0;
    const px = flight ? s.dx * start - sin(arc * PI) * 15 : 0;
    const py = flight ? s.dy * start - lift * 28 + flap * 1.8 : -jump * 9 - wake * 3 - held * 6 + settle * 2 - 3 * vertical;
    const scale = 1 - .66 * start - .09 * lift;
    pet.style.transform = 'translate(' + fix(px) + 'px,' + fix(py) + 'px) rotate(' + fix(bank * 7 + s.sway * 11) +
      'deg) scale(' + fix(scale + settle * .05 - held * .035) + ',' + fix(scale - settle * .1 + held * .06 - vertical * .04) + ')';
    pet.style.opacity = flight ? rise(u, 0, .22) : 1;
    $('shade').style.opacity = fix(shade * (1 - start) * (1 - lift) * (1 - held) * (1 - .6 * jump));
  };
}
