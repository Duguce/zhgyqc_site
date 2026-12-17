import { createStories } from './stories.js';

// The lenses live inside the eye group, so they inherit pitch, bob and mirror.
// Warm brass edges echo the envelope seal. Leave both irises unobscured.
const spectacles = `
  <g id="spectacles" opacity="0" fill="none" stroke-linecap="round">
    <path d="M347 544L296 512M773 544L824 512M537 550Q560 533 583 550"
      stroke="#502d29" stroke-width="18"/>
    <g id="lens">
      <ellipse cx="442" cy="552" rx="95" ry="85" stroke="#3b2930" stroke-width="21" fill="#bdeef5" fill-opacity=".13"/>
      <path d="M356 524Q384 451 477 478M389 618Q450 651 511 605" stroke="#ffce85" stroke-width="7"/>
      <path d="M371 552Q374 516 410 502M415 513L428 509" stroke="#fffaf0" stroke-width="11" opacity=".87"/>
    </g>
    <use href="#lens" transform="translate(1120 0) scale(-1 1)"/>
    <path d="M302 516L324 529M796 529L818 516M542 546Q560 535 578 546" stroke="#e4a354" stroke-width="8"/>
  </g>`;

export function createScenes(rig) {
  const { get, attr, tf, shift, move, rotate, pulse, rise, reach } = rig;
  const { sin, cos, max } = Math;
  const stories = createStories(rig);
  let last, f;
  function clear() {
    if (last === 'study') attr('spectacles', 'opacity', 0);
    if (last === 'melt') {
      attr('flake', 'opacity', 0);
      attr('drizzle', 'opacity', 0);
    }
    if (last === 'cuddle') attr('flushed', 'opacity', 0);
    last = '';
  }
  function pose(s, p, t) {
    if (s.action !== last) {
      clear();
      last = s.action;
      if (last === 'study' && !get('spectacles')) get('eyes').insertAdjacentHTML('beforeend', spectacles);
    }
    stories.pose(s, p, t);
    const a = (...args) => pulse(t, ...args);
    const look = (x, y, weight) => { p.aim = [x, y, weight]; };
    const close = x => { p.lids = max(p.lids, x); };
    const [x, y] = s.source === 'page' ? s.pageAim : [-1.25, -.55];
    f = {};
    switch (s.action) {
      case 'groom': {
        const lick = f.lick = a(.1, .55, .46, .53);
        const comb = f.comb = a(1.13, .61, 1.02, .86);
        look(.48, 1.16, lick);
        p.roll += 13 * comb + 7 * lick;
        close(max(comb, lick));
        p.flick += comb * (17 + 6 * sin(9 * (t - 1.67)));
        p.nodY += 24 * lick + 33 * comb;
        break;
      }
      case 'scarf': {
        const scarf = f.scarf = a(.16, .55, 1.36, .81);
        f.pull = scarf * (.5 - .5 * cos((t - .74) * 6));
        look(0, 1.56, scarf);
        p.nodY += 22 * scarf;
        p.roll += 6 * f.pull;
        break;
      }
      case 'inspect': {
        const read = a(.12, .56, 1.72, .75);
        f.hug = a(.75, .56, 1.02, .75);
        look(0, 1.56, read);
        p.nodY += 36 * read;
        p.roll += 10 * read;
        close(a(1.58, .24, .52, .43));
        break;
      }
      case 'scan': {
        const scan = a(.12, .47, 2.25, .64);
        look(-1.2 + 2.4 * rise(t, 1.32, .57), -.45, scan);
        p.roll += 7 * scan * sin(t * 2.35);
        close(a(1.42, .09, .04, .17));
        p.flick -= 9 * scan;
        break;
      }
      case 'dream': {
        const dream = a(.15, .82, 1.83, .9);
        look(-.56, -.88, dream);
        p.roll -= 6 * dream;
        close(.24 * dream);
        break;
      }
      case 'tidy': {
        const stretch = f.stretch = a(.03, .56, .41, .67);
        const tug = f.tug = a(1.47, .55, .94, .73);
        const straighten = f.straighten = tug * (.5 - .5 * cos(7 * (t - 1.83)));
        p.flutter += .82 * stretch;
        p.nodY += -58 * stretch + 31 * tug;
        p.roll += 8 * stretch - 9 * straighten;
        p.flick -= 9 * stretch;
        close(stretch);
        look(0, 1.64, tug);
        break;
      }
      case 'sated': {
        const pat = f.pat = a(.05, .56, 1.32, .72);
        const settle = a(1.76, .87, .78, .95);
        p.nodY += pat * (25 + 8 * sin(8 * t)) + settle * 61;
        p.roll += 11 * settle;
        p.joy += .75 * pat;
        p.flick += 13 * settle;
        p.detail.fold = .12 * settle;
        close(max(a(.47, .22, .72, .38), settle));
        break;
      }
      case 'cuddle': {
        const rub = a(.04, .35, .53, .56);
        const hide = f.hide = a(1.55, .46, .61, .67);
        const toward = s.gaze[0] || (s.mirror ? .7 : -.7);
        p.brace += 8 * toward * rub * (s.mirror ? -1 : 1);
        p.nodY += -43 * rub + 38 * hide;
        p.roll += 14 * rub * sin(5 * t) + 13 * hide;
        p.joy += 1.2 * a(.22, .48, 1.28, .88);
        p.flick += 16 * hide;
        close(max(rub, hide));
        break;
      }
      case 'windDown':
      case 'moonlit': {
        const night = last === 'moonlit';
        const search = a(.04, .51, .92, .54);
        const play = f.play = night ? 0 : a(1.45, .44, .76, .51);
        const tuck = f.tuck = a(night ? 1.8 : 2.66, .56, night ? .86 : .15, .58);
        look(night ? s.weather.light : 1.4 * sin(3.4 * t), night ? -1.52 : -.28, search);
        if (play) look(1.63, 1.32, play);
        p.roll += 8 * search + 19 * play + 12 * tuck;
        p.nodY += (night ? -57 : -21) * search + 35 * play + 43 * tuck;
        p.joy += play;
        close(.85 * tuck);
        break;
      }
      case 'melt': {
        const fall = f.fall = rise(t, .36, 1.69);
        f.paw = a(.82, .74, 2.36, .62);
        f.thaw = rise(t, 2.24, 1.39 - .73 * s.weather.thaw);
        const flick = f.flick = a(3.34, .23, .04, .54) * sin((t - 3.34) * 17);
        f.release = rise(t, 3.59, .54);
        p.flutter += .13 * Math.abs(flick);
        p.roll -= 7 * flick;
        const watch = a(0, .47, 3.24, .8);
        look(1.29 + .22 * sin(5 * fall), -1.74 + 2.83 * fall, watch);
        p.nodY += (-51 + 87 * fall) * watch;
        p.roll += 12 * watch + 6 * a(2.73, .26, .45, .72);
        p.flick -= 16 * a(2, .17, .08, .46);
        close(a(3.51, .17, .12, .35));
        break;
      }
      case 'study': {
        const wear = f.wear = a(.14, .73, 2.74, .8);
        const read = a(.76, .47, 1.92, .5);
        f.adjust = a(.1, .61, .14, .59) + a(3.11, .44, .18, .73);
        const scan = rise(t, 1.12, .75) - rise(t, 1.9, .16) + rise(t, 2.07, .8);
        look(x + .78 * (scan - .5), y + .62 * rise(t, 1.88, .31), read);
        p.roll += (10 + 4 * x) * wear + 4 * scan * read;
        p.nodY += 16 * wear + 20 * a(2.94, .18, .02, .32);
        p.flick -= 8 * read;
        close(a(.45, .14, .06, .21));
        break;
      }
      case 'notice':
      case 'glance': {
        const see = a(.02, .29, last === 'notice' ? .91 : .62, .61);
        look(x, last === 'notice' ? -1.4 : y, see);
        p.roll += (9 + 5 * x) * see;
        p.flick -= 11 * see;
        p.nodY -= (last === 'notice' ? 46 : 18) * see;
        break;
      }
      case 'breeze': {
        const hold = f.hold = a(0, .23, .48, .68);
        p.brace -= 5 * hold;
        p.roll += 6 * hold * y;
        p.flick += 18 * hold;
        p.detail.fold = .16 * hold;
        close(.3 * hold);
        break;
      }
      case 'farewell': {
        const wave = f.wave = a(.04, .48, 1.21, .73);
        p.joy += 1.07 * wave;
        p.roll += 13 * wave;
        p.detail.wink = a(.7, .14, .25, .28);
        break;
      }
      case 'dim':
      case 'shield': {
        const bright = last === 'shield';
        const adapt = a(0, .18, bright ? .88 : .31, bright ? 1.13 : .86);
        f.shade = bright ? a(.07, .44, .65, 1.02) : 0;
        p.roll += 10 * adapt;
        p.nodY += (bright ? 33 : -23) * adapt;
        p.detail.focus = (bright ? -.92 : 1.12) * adapt;
        close(bright ? max(.62 * adapt, a(.01, .09, .21, .36)) :
          a(.02, .11, .08, .21) + a(.49, .14, .05, .26));
        break;
      }
      case 'return': {
        const stir = a(0, .31, .63, .83);
        f.rub = a(.19, .52, .48, .69);
        p.roll += 15 * stir - 6 * a(1.69, .28, .18, .5);
        p.nodY += 47 * stir - 24 * a(1.49, .41, .18, .58);
        p.detail.wink = a(.29, .3, .9, .5);
        p.flick -= 15 * a(1.48, .19, .04, .48);
        close(.79 * stir);
        break;
      }
    }
  }
  function draw(s, still) {
    stories.draw(s, still);
    if (still || !f) return clear();
    const t = s.time - s.start;
    if (last === 'groom') {
      const brush = sin(9 * (t - 1.67));
      reach('R', pulse(t, .1, .55, 2.12, .88), 632 + f.comb * (180 + 14 * brush),
        646 - f.comb * (133 + 31 * brush) + 16 * f.lick * sin(16 * t));
    }
    if (f.scarf) {
      for (const side of ['R','L']) reach(side, f.scarf, 672 + 18 * f.pull, 787 + 35 * f.pull);
      shift('collar', move(0, 31 * f.pull) + rotate(-5 * f.pull, 560, 782));
    }
    if (f.hug) {
      for (const side of ['R','L']) reach(side, f.hug, 663, 871);
      shift('letter', move(0, -63 * f.hug));
    }
    if (f.stretch) for (const side of ['R', 'L']) reach(side, f.stretch, 1004, 606);
    if (f.tug || f.tuck) {
      const grip = f.tug || f.tuck;
      for (const side of ['R', 'L']) reach(side, grip, 665, f.tug ? 791 + 32 * f.straighten : 899);
      if (f.tug) shift('collar', move(0, 27 * f.straighten));
      else shift('letter', move(0, -38 * grip));
    }
    if (f.play) reach('R', f.play, 906 + 50 * sin(t * 7), 874);
    if (f.pat) {
      reach('R', f.pat, 617 + 48 * sin(7 * t), 1018 + 26 * cos(7 * t));
      shift('letter', move(-41 * f.pat, -38 * f.pat));
    }
    if (last === 'cuddle') {
      attr('flushed', 'opacity', .84 * f.hide);
      if (f.hide) {
        reach('L', f.hide, 709, 649);
        reach('R', f.hide, 704, 622 + 14 * sin(9 * t));
      }
    }
    if (last === 'melt') {
      const x = 914 + 93 * sin(f.fall * 6.28), y = -32 + 685 * f.fall;
      const offset = -62 * f.flick;
      reach('R', f.paw, 914 + offset, 720 + 24 * f.flick);
      attr('beans_R', 'opacity', f.paw);
      tf('flake', move(x, y) + rotate(157 * f.fall, 0, 0) + 'scale(' + (1 - .82 * f.thaw) + ')');
      attr('flake', 'opacity', rise(t, .3, .29) * (1 - f.thaw));
      // The bead detaches at the end of the wrist flick and falls in an arc.
      const u = Math.max(0, t - 3.59);
      tf('drizzle', move(914 + (u ? 55.5 + 305*u : offset),
        652 + 21*f.thaw + (u ? -21.5 - 120*u + 920*u*u : 24*f.flick)));
      attr('drizzle', 'opacity', f.thaw * (1 - f.release));
    }
    if (last === 'study') {
      attr('spectacles', 'opacity', rise(f.wear, .13, .69));
      tf('spectacles', move(0, 279 * (1 - f.wear)) + rotate(12 * (1 - f.wear), 560, 552));
      if (f.adjust) reach('R', f.adjust, 808, 833 - 253 * f.wear);
    }
    if (f.hold) {
      reach('R', f.hold, 726, 773);
      shift('ribbonA', rotate(-27 * f.hold, 675, 779));
      shift('ribbonB', rotate((-32 + 9 * sin(t * 17)) * f.hold, 684, 790));
    }
    if (f.wave) {
      reach('R', f.wave, 926 + 68 * sin(t * 10), 654 + 30 * cos(t * 10));
      attr('beans_R', 'opacity', f.wave);
    }
    if (f.shade) reach('L', f.shade, 719, 503 + 15 * sin(t * 8));
    if (f.rub) reach('L', f.rub, 708 + 27 * sin(t * 12), 579);
  }
  return { pose, draw };
}
