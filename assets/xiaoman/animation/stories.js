// Props use the same joints as the pet. The ball and scarf go behind the paws,
// the leaf and petals in front of the head. Nothing spills into the page.
export function createStories({ get, attr, tf, shift, reach, pulse, rise, rotate, move }) {
  const { sin, cos, PI, max } = Math;
  get('letter').insertAdjacentHTML('afterend', `
    <g id="snowball" fill="#f8fdff" stroke="#7099c0" stroke-width="8" opacity="0">
      <path d="M-119 3Q-126-39-100-61Q-94-92-54-99Q-22-130 16-113Q62-121 86-82Q125-65 114-27Q144 8 111 45Q112 80 77 92Q58 124 22 110Q-24 131-55 103Q-98 110-108 64Q-134 38-119 3Z"/>
      <path d="M-110 15Q-53 94 35 63Q86 52 114-3Q114 99 4 108Q-96 112-110 15" fill="#bdd9ef" stroke="none"/>
      <path d="M-60-26L-21-53M13-34L49-56M53-6L72-22" stroke="#d4e7f6" stroke-width="17"/>
    </g>
    <use id="muffler" href="#collar" opacity="0"/>
  `);
  get('rig').insertAdjacentHTML('beforeend', `
    <g id="spray" opacity="0">
      <use href="#bead"/><use href="#bead" transform="translate(-72 -28) scale(.73)"/>
    </g>
    <g id="bloom" opacity="0" fill="#ffd1db" stroke="#b56874" stroke-width="6">
      <path id="bud" d="M-48-26Q-20-72 17-35L25-16L42-24Q61 22 9 48Q-51 25-48-26Z"/>
      <use href="#bud"/><use href="#bud"/>
    </g>
    <g id="autumn" opacity="0" stroke="#9b461f" stroke-width="8">
      <path fill="#f59437" d="M-100 28Q-103-113 114-91Q90 87-100 28Z"/>
      <path d="M-131 53L81-70M-64 14L-58-46M-22-10L37 1M24-36L37-65" fill="none"/>
    </g>`);
  let current, f, prop, start, warmth;
  function clear() {
    if (prop) attr(prop, 'opacity', 0);
    prop = null;
  }
  function pose(s, p, t) {
    const { action, weather } = s;
    if (action !== current || start !== s.start) {
      clear();
      current = action;
      start = s.start;
      warmth = weather.warmth;
    }
    f = {};
    const arc = (...args) => pulse(t, ...args);
    const look = (x, y, a) => { p.aim = [x, y, a]; };
    const squint = a => { p.lids = max(p.lids, a); };
    const sun = weather.light * (s.mirror ? -1 : 1);
    switch (action) {
      case 'sunbathe': {
        const bask = arc(.1, .79, 2.19, 1.02);
        look(sun, -1.55, bask);
        p.roll += 11 * sun * bask;
        p.nodY -= 47 * bask;
        p.flutter += (.58 + .06 * sin(5 * t)) * arc(.22, 1.04, 1.41, 1.36);
        squint(arc(.65, .41, 2.12, .58));
        p.joy += .32 * bask;
        break;
      }
      case 'evening': {
        const rest = arc(.08, 1.15, 2.18, 1.14);
        const wind = s.wind * (s.mirror ? -1 : 1);
        look(-wind, -1.1, rest);
        p.roll += rest * (13 - 12 * wind);
        p.nodY -= rest * (37 + 9 * sin(2.4 * t));
        p.flick += rest * (14 * wind + 4 * sin(5 * t));
        p.flutter += rest * (.14 + .21 * Math.abs(wind));
        squint(arc(.64, .62, 1.79, .8));
        break;
      }
      case 'probe': {
        const probe = f.probe = arc(.22, .71 - .17 * warmth, 1 + .17 * warmth, .56);
        const cold = f.cold = max(0, -warmth) * probe;
        p.detail.fold = .24 * cold;
        p.flutter += .23 * max(0, warmth) * probe;
        p.joy += .52 * max(0, warmth) * probe;
        const fall = rise(t, .65, .91);
        look(1.39, -1.2 + fall * 2.22, probe);
        p.roll += 15 * probe;
        p.nodY += 28 * fall * probe + 42 * cold;
        const shake = arc(2.12, .18, .4, .56);
        const beat = (23 + 4 * warmth) * (t - 2.12);
        p.roll += (9 + 3 * warmth) * shake * sin(beat);
        p.flick += 18 * shake * cos(beat);
        squint(shake);
        break;
      }
      case 'snowball': {
        const roll = f.roll = arc(.06, .73, 2.82, .9);
        f.pack = arc(.62, .38, 1.2, .53);
        f.show = arc(2.29, .62, .66, .8);
        look(0, 1.68, roll - f.show * .79);
        p.nodY += 58 * roll - 76 * f.show;
        p.roll += 8 * f.pack * sin(10 * t);
        p.joy += .85 * f.show;
        squint(arc(2.84, .23, .43, .32));
        break;
      }
      case 'blossoms': {
        const chase = arc(.06, .44, 2.69, .63);
        const x = sin(t * 3.04 - 1.07);
        look(1.57 * x, -1.6 + 2.65 * rise(t, .25, 2.5), chase);
        p.roll += chase * 13 * x;
        p.nodY += chase * (-29 + 42 * rise(t, .36, 2.13));
        p.hop += (.84 - .51 * max(0, warmth)) * arc(1.7, .3, .08, .45);
        p.detail.squash += .7 * arc(1.52, .15, 0, .17) + .48 * arc(2.41, .13, 0, .23);
        p.flutter += .38 * arc(1.59, .42, .32, .55);
        f.pick = arc(2.03, .59, .54, .57);
        break;
      }
      case 'maple': {
        f.pick = arc(.64, .69, .85, .54);
        const toss = f.toss = rise(t, 1.89, .94);
        look(1.6 - 2 * toss, 1.24 - 2.94 * toss, arc(.08, .6, 2.95, .84));
        p.roll += 19 * f.pick - 12 * arc(2.16, .64, .8, .9);
        p.nodY += 44 * f.pick - 37 * toss * (1 - rise(t, 3.7, .89));
        p.joy += .74 * arc(2.8, .45, .77, .66);
        squint(arc(2.73, .16, .2, .24));
        break;
      }
      case 'gust': {
        const press = f.press = arc(.09, .46, 1.86, .91);
        p.brace -= s.wind * 5 * press;
        p.roll -= 8 * press * s.wind * (s.mirror ? -1 : 1);
        squint(.38 * press + .6 * arc(.57, .21, .18, .37));
        p.flick += press * (12 + 4 * sin(t * 17));
        p.nodY += 32 * press;
        break;
      }
      case 'stargaze': {
        const moon = arc(.04, .91, 2.48, .95);
        look(sun, -1.68, moon);
        p.nodY -= 48 * moon;
        p.roll += 12 * moon;
        f.yawn = arc(1.8, .56, .44, .66);
        p.flick += 14 * f.yawn;
        squint(f.yawn);
        break;
      }
      case 'bundle': {
        f.hide = arc(.22, .84, 2.02, 1.06);
        p.roll += 12 * f.hide;
        const cold = max(0, -warmth);
        f.grip = cold * arc(.74, .38, 1.55, .64);
        f.rub = f.grip * sin(t * (13 + 6 * cold));
        f.stamp = max(0, 2 * cold - 1) * arc(.6, .35, 1.6, .6) * sin(11 * t);
        p.detail.fold = .23 * f.hide;
        p.brace += 3 * f.stamp;
        p.nodY += (51 + 23 * cold) * f.hide + 8 * Math.abs(f.stamp);
        p.flick += 17 * f.hide;
        look(.91 * sin(t * 4), -.53, f.hide);
        squint(.32 * arc(1.05, .32, .38, .48));
        break;
      }
    }
  }
  function draw(s, still) {
    if (still || !f) return clear();
    const t = s.time - s.start;
    const show = (id, alpha, transform) => {
      prop = id;
      attr(id, 'opacity', alpha);
      tf(id, transform);
    };
    if (current === 'snowball') {
      const rock = sin(t * 12) * f.pack, lift = f.show;
      const radius = .21 + .79 * rise(t, .61, 1.84);
      show('snowball', pulse(t, .36, .46, 2.94, .61),
        move(560 + 24 * rock, 1047 - 220 * lift - 74 * radius) + rotate(28 * rock, 0, 0) + 'scale(' + radius + ')');
      for (const sign of [-1, 1]) {
        reach(sign > 0 ? 'R' : 'L', f.roll, 606 + radius * 70 + sign * 24 * rock, 1005 - 211 * lift + sign * 32 * rock);
      }
    } else if (current === 'probe') {
      if (f.cold) reach('L', f.cold, 677, 758);
      reach('R', f.probe, 940, 729);
      attr('beans_R', 'opacity', f.probe);
      const fall = rise(t, .65, .91);
      const flick = rise(t, 1.58, .53);
      show('spray', pulse(t, .61, .24, .9, .46), move(941 + 155 * flick, 24 + 633 * fall - 95 * sin(PI * flick)));
      if (t > 2.12) rigRain(t);
    } else if (current === 'blossoms') {
      const a = rise(t, 2.19, .54);
      reach('R', f.pick, 904, 740);
      show('bloom', pulse(t, 0, .35, 2.7, .69), '');
      [...get('bloom').children].forEach((el, i) => {
        const age = t - i * .27, x = 547 + 455 * sin(age * 3.04 - 1.07);
        const y = -57 + (i ? 1160 : 714) * rise(age, .1, 2.65);
        el.setAttribute('transform', move(i ? x : x + a * (904 - x), y) + rotate(age * 176, 0, 0));
      });
    } else if (current === 'maple') {
      const up = f.toss;
      reach('R', f.pick, 953, 932 - 241 * rise(t, 1.42, .58));
      // Aim the throw at the moving ear, then follow its local coordinates.
      const head = get('faceBase').transform.baseVal;
      const matrix = new DOMMatrix();
      for (let i = 0; i < head.numberOfItems; i++) matrix.multiplySelf(head.getItem(i).matrix);
      const ear = matrix.transformPoint({ x: 455, y: 198 });
      const y = 1098 - 258 * rise(t, .79, .6) - 230 * rise(t, 1.42, .58);
      const travel = move(959 + (ear.x - 959) * up, y + (ear.y - y) * up - 190 * sin(PI * up));
      show('autumn', pulse(t, .08, .4, 3.39, .76), travel + rotate(19 + up * (353 + Math.atan2(matrix.b, matrix.a) * 180 / PI), 0, 0));
    } else if (current === 'gust') {
      reach('R', f.press, 732, 783 + 11 * sin(t * 13));
      shift('ribbonA', rotate(-11 * f.press, 677, 774));
    } else if (current === 'stargaze') {
      attr('smile', 'opacity', 1 - f.yawn);
      attr('yawning', 'opacity', f.yawn);
      tf('yawning', move(560, 625) + 'scale(1 ' + (.21 + .79 * f.yawn) + ')' + move(-560, -625));
    } else if (current === 'bundle') {
      show('muffler', rise(f.hide, .02, .26), move(0, -144 * f.hide));
      for (const side of ['L', 'R']) {
        const sign = side === 'R' ? 1 : -1;
        const lift = max(0, sign * f.stamp);
        shift('leg_' + side, move(0, -63 * lift) + rotate(-11 * lift, 664, 1140));
        reach(side, f.hide, 715 - 108 * f.grip, 714 + sign * f.rub * 36);
      }
    }
  }
  function rigRain(t) {
    const u = t - 2.12;
    tf('drops', move(0, -94 * sin(PI * rise(u, 0, .9))));
    attr('drops', 'opacity', pulse(u, .04, .13, .29, .35));
  }
  return { pose, draw };
}
