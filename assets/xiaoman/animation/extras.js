import { secrets } from '../core/actions.mjs';

const { sin, cos, PI, max, min } = Math;
const spark = '<path fill="#ffe888" stroke="#ce8937" d="M0-88Q12-8 70 0Q11 9 0 88Q-12 9-70 0Q-11-8 0-88Z"/>';
const wing = '<path fill="#ffb865" d="M0 0C-177-184-154 7-71 9C-112 62-35 84 0 0Z"/>';
const lights = '<g><circle r="82" fill="#f8db61" opacity=".24" stroke="none"/><circle r="32" fill="#fffbb8" stroke="#eeb441"/></g>';
const art = {
  wish: '<path d="M-420 40L0-15V15Z" fill="#ffda79" opacity=".7" stroke="none"/>' + spark,
  butterfly: '<g>' + wing + '<g transform="scale(-1 1)">' + wing + '</g></g><path d="M0 25V-23L-18-44M0-23L18-44" stroke-width="16"/>',
  fireflies: lights.repeat(3),
  leafCrown: '<path fill="#eb9248" d="M-150 18Q-38-151 150-18Q50 99-150 18Z"/><path d="M-179 9Q-60 24 92-20"/>',
  snowPal: `<g fill="#f4fcff" stroke="#55738c"><ellipse cy="-79" rx="119" ry="102"/>
    <g><path d="M-89-249L-154-327L-146-198M89-249L154-327L146-198"/>
    <ellipse cy="-209" rx="146" ry="112"/><path d="M-68-220v10M68-220v10" stroke-width="28"/>
    <path d="M-18-180Q0-153 18-180"/><path d="M-104-121Q0-78 104-121" stroke="#e35548" stroke-width="32"/></g></g>`,
  rainbow: ['#ee8679','#ffca68','#86d6b4','#83b3ed'].map((c,i) => {
    const r = 308 - i * 36;
    return `<path d="M-${r} 0a${r} ${r} 0 0 1 ${2*r} 0" pathLength="1" stroke="${c}" stroke-width="34"/>`;
  }).join(''),
  gold: '<path fill="#ffda67" stroke="#bf762e" d="M-85 68Q-84-120 103-90L73-6L23 4L56 21Q0 85-85 68Z"/><path d="M-111 93L53-53" stroke="#fff9de"/>' + spark,
  snackDream: `<g stroke="#8c8ba1" fill="#fffcf6"><circle cx="-172" cy="149" r="20"/><circle cx="-131" cy="100" r="34"/>
    <ellipse rx="162" ry="125"/></g><circle r="84" fill="#f4bd7e"/>
    <path stroke-width="31" d="M-34-26h1M32-36h1M9 37h1"/>`,
  vault: spark.repeat(2),
  heart: '<path fill="url(#ruby)" stroke="#9d354c" d="M0 104C-231-33-70-169 0-69C70-169 231-33 0 104Z"/><path stroke="#fff7ef" stroke-width="22" d="M-78-39l13-14"/>',
  reading: `<path fill="#43858a" d="M0-97L241-137V118L0 155L-241 118V-137Z"/>
    <path fill="#fff7df" d="M0-100Q78-155 203-134V69Q79 49 0 113Q-79 49-203 69V-134Q-78-155 0-100Z"/>
    <path d="M0-100V113M-153-58l91 19M-153-6l71 15M153-58L62-39M153-6L82 9" stroke="#b5815a"/>`
};

// A single detachable group owns all props. The body and hands use the same
// joints as everyday actions, so a drag never inherits a second animation.
export function createExtras({ get, move, rotate, pulse, rise, reach, shift }) {
  let layer, active, time, amount, hand, wind;
  function clear() {
    layer?.remove();
    layer = active = null;
  }
  function pose(s, p, clip, t) {
    if (active !== clip) {
      clear();
      if (clip && art[clip]) {
        const book = clip === 'reading';
        get(book ? 'letter' : 'rig').insertAdjacentHTML(book ? 'afterend' : 'beforeend',
          '<g id="surprise" fill="none" stroke="#88543b" stroke-width="14" stroke-linecap="round" stroke-linejoin="round">' + art[clip] + '</g>');
        layer = get('surprise');
      }
      active = clip;
    }
    if (!clip) return;
    p.detail ??= {};
    time = t;
    const a = amount = pulse(t, 0, .42, secrets[clip] - .96, .54);
    const beat = (...v) => pulse(t, ...v);
    const aim = (x, y) => { p.aim = [x,y,a]; };
    hand = 0;
    if (clip === 'wish') {
      const close = beat(1.25, .44, 1.82, .58);
      aim(3 * rise(t, .2, 1) - 1.5, -2);
      p.roll += 12 * a;
      p.nodY += -41 * a + 90 * close;
      p.lids = max(p.lids, close);
      hand = close;
    } else if (clip === 'butterfly' || clip === 'vault') {
      const insect = clip === 'butterfly';
      const u = t - (insect ? 3.05 : 0);
      const sneeze = pulse(u, .71, .12, .09, .43);
      const inhale = pulse(u, .06, .51, .09, .16);
      if (insect) aim(1.6 * (1 - rise(t, .28, 1.88)), .91);
      // A spontaneous vault already has the base sneeze underneath.
      if (s.action !== 'sneeze') p.nodY += 104 * sneeze - 52 * inhale;
      p.lids = max(p.lids, .57 * inhale, sneeze);
      p.hop += (insect ? .29 : 1.52) * pulse(u, .7, .27, .04, .44);
      p.flutter += .51 * sneeze;
      p.detail.squash = .64 * pulse(u, 1.36, .1, .03, .25);
    } else if (clip === 'fireflies' || clip === 'chase') {
      const tail = clip === 'chase';
      const x = tail ? 1.55 : cos(t * 2.4) * 1.9;
      aim(x, tail ? .96 : -1.4);
      p.roll += 13 * x * a;
      p.brace += 8 * x * a;
      p.joy += a;
      p.hop += .63 * a * max(0, -sin(t * 5));
      hand = beat(.35, .35, .18, .37) + beat(2.03, .38, .24, .54);
    } else if (clip === 'leafCrown') {
      aim(sin(t * 4), -2);
      p.roll += a * (12 + 8 * sin(t * 4));
      p.flutter += .36 * a;
      p.nodY += 32 * beat(1.65, .24, 0, .5);
    } else if (clip === 'snowPal') {
      aim(1.8, 1.6);
      p.roll += a * 27;
      hand = beat(.2, .49, 2.72, .46);
      p.nodY += hand * (52 + 25 * sin(t * 7));
      p.joy += beat(3.6, .28, 1.1, .6);
    } else if (clip === 'windCatch') {
      wind = Math.sign(s.wind || 1) * (s.mirror ? -1 : 1);
      aim(1.7, 1);
      hand = beat(.8, .32, 1.87, .74);
      p.brace -= wind * 12 * a;
      p.roll += 21 * hand;
      p.flick += 14 * a;
    } else if (clip === 'rainbow' || clip === 'heart') {
      const love = clip === 'heart';
      aim(0, -1.9);
      p.nodY -= a * 28;
      p.lids = max(p.lids, (love ? 1 : .4) * a);
      p.joy += a;
      if (love && s.action === clip) hand = a;
    } else if (clip === 'reading') {
      aim(sin(t * 4), 1.52);
      hand = a;
      p.nodY += a * (28 + 8 * sin(t * 4));
      p.roll += 11 * a;
      p.lids = max(p.lids, .62 * beat(3.2, .88, .35, .28));
    } else if (clip === 'bow') {
      p.nodY += 86 * a;
      p.roll += 12 * a;
      p.lids = max(p.lids, a);
      p.flick += 18 * a;
    } else if (clip === 'twirl') {
      p.hop += 1.79 * beat(.24, .49, .28, .49);
      p.flutter += .85 * a;
      p.detail.squash = .86 * (beat(0, .17, 0, .16) + beat(1.42, .13, .02, .34));
      p.joy += a;
    } else if (clip === 'seek') {
      const x = 1.9 * cos(t * 4);
      aim(x, -.48);
      p.roll += x * a * 14;
      p.flick -= a * 12;
      p.detail.focus = a;
    }
  }
  function draw() {
    if (!active) return;
    const t = time, a = amount;
    const set = (node, transform, opacity = a) => {
      node.setAttribute('transform', transform);
      node.setAttribute('opacity', opacity);
    };
    const at = (x,y,k=1) => move(x,y) + 'scale(' + k + ')';
    const together = y => { for (const side of ['L','R']) reach(side, hand, 622, y); };
    switch (active) {
      case 'wish': {
        const r = rise(t, .06, 1.35);
        set(layer, at(15 + 1170*r, 209 - 168*r, .9), a*(1-r**4));
        together(815);
        break;
      }
      case 'butterfly': {
        const fly = 1 - pulse(t,.2,1.9,1.62,.96);
        const breeze = .59 + .41 * cos(17*t);
        set(layer, get('faceBase').getAttribute('transform') + at(560 + fly*(512+72*sin(t*5)),594-476*fly,.8));
        set(layer.firstChild, 'scale(' + breeze + ' 1)', 1);
        break;
      }
      case 'fireflies':
        for (let i=0; i<3; i++) {
          const phase = t * 2.4 - i * 2.1;
          set(layer.children[i], at(560 + 578*cos(phase), 252 + 218*sin(phase*2+i), 1+.19*sin(7*t+i)));
        }
        if (hand) reach(cos(t*2.4)>0?'R':'L', hand, 897, 628);
        break;
      case 'leafCrown': {
        const drop = rise(t,.08,1.8);
        set(layer, get('faceBase').getAttribute('transform') + at(560 + 251*(1-drop)*sin(t*4), 9 + 183*drop) + rotate((1-drop)*98,0,0));
        break;
      }
      case 'snowPal': {
        const build = rise(t,.11,1.45), head = rise(t,1.51,1.45);
        set(layer, at(1022,1189,build));
        set(layer.firstChild.lastElementChild, at(0,-131*(1-head),head),head);
        if (hand) reach('R', hand, 916, 996-136*head+32*sin(t*7));
        break;
      }
      case 'rainbow':
        set(layer, at(560,210,.96));
        layer.setAttribute('stroke-dasharray', rise(t,.04,1.53) + ' 1');
        break;
      case 'windCatch':
        shift('ribbons', rotate(wind * (-52*a+43*hand+9*a*sin(t*9)),676,774));
        if (hand) reach('R',hand,838,776);
        break;
      case 'gold':
        set(layer, at(904+99*sin(t*2),791-545*rise(t,.35,2.65)) + rotate(t*34,0,0));
        set(layer.lastChild, at(118,-74,.71+.27*sin(t*9)));
        break;
      case 'snackDream':
        set(layer,at(1075+31*sin(3*t),149+27*sin(t*4),.92));
        break;
      case 'vault':
        for (const i of [0,1]) set(layer.children[i],at(12+i*1093,611+162*sin(6*t+i)),pulse(t,.76,.19,.23,.37));
        break;
      case 'twirl':
        shift('rig',rotate(360*rise(t,.31,1.09),560,640));
        break;
      case 'heart':
        set(layer,at(560,228-170*rise(t,.38,2.27),a*(1+.13*sin(t*10))));
        if (hand) together(792);
        break;
      case 'reading':
        for (const side of ['L','R']) reach(side,hand,774,928);
        set(layer,at(560,898+6*sin(t*4),a));
        break;
      case 'chase':
        if (hand) reach('R', hand, 929, 745);
        break;
    }
  }
  return { pose, draw, clear };
}
