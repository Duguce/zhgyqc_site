import { chooseSnack, createTraits } from '../core/traits.mjs';
import { food } from '../animation/food.js';

const { sin, cos, PI } = Math, tau = 2 * PI;
const fix = n => Math.round(n * 1000) / 1000;
const rise = (t, start, length) => {
  const v = Math.max(0, Math.min(1, (t - start) / length));
  return v * v * (3 - 2 * v);
};
const pulse = (t, start, up, stay, down) => rise(t, start, up) - rise(t, start + up + stay, down);
const move = (x, y) => `translate(${fix(x)} ${fix(y)}) `;
const rotate = (a, x, y) => `rotate(${fix(a)} ${x} ${y}) `;
const size = (a, b, x, y) => move(x, y) + `scale(${a} ${b}) ` + move(-x, -y);

// Optional details share the base pose's clock. The wheel, drag and basic
// poses still work if this chunk is unavailable on a slow connection.
export function createLife(root, signal, studio) {
  let traits = createTraits();
  const dialog = root.querySelector('dialog');
  const get = id => root.getElementById(id);
  const attr = (id, name, value) => get(id).setAttribute(name, value);
  const tf = (id, value) => attr(id, 'transform', value);
  const shift = (id, value) => tf(id, value + get(id).getAttribute('transform'));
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

  get('rig').insertAdjacentHTML('beforeend', WEATHER_PROPS);
  get('faceBase').insertAdjacentHTML('beforeend', `
    <g id="flushed" opacity="0" fill="#ee827c" stroke="none">
      <ellipse cx="382" cy="631" rx="58" ry="27"/><ellipse cx="738" cy="631" rx="58" ry="27"/>
    </g>`);
  get('xiaoman').insertAdjacentHTML('beforeend', `
    <g id="sparkles" opacity="0" fill="#ffe27a" stroke="#be722d" stroke-width="6">
      <path id="spark" d="M0-54Q9-9 43 0Q8 8 0 54Q-8 8-43 0Q-9-9 0-54Z"/>
      <use href="#spark" x="280" y="-40"/><use href="#spark" x="550" y="30"/>
    </g>
    <use href="#bead" id="drizzle" opacity="0"/>
    <g id="steam" opacity="0" stroke-linecap="round" fill="none" stroke-width="21">
      <path d="M-28 8q-22-25-5-54t-6-49M30-18q-18-23-3-45t-6-44"/>
    </g>`);
  for (const side of ['R', 'L']) {
    get('hand_' + side).insertAdjacentHTML('beforebegin', `
      <g id="bend${side}" fill="none" visibility="hidden">
        <path stroke-width="114"/><path stroke="#ffe5cf" stroke-width="100"/>
        <path stroke="#fff7ee" stroke-width="48"/>
      </g>`);
  }

  let snack, eating = false, previous, scene, release = 0;
  const effects = ['flushed', 'sparkles', 'drizzle', 'steam'];
  const rig = { get, attr, shift, tf, move, rotate, reach, pulse, rise };
  const props = ['petal', 'leaf', 'flake', 'drops'];
  let stage = studio?.stage(rig), loading, turn;
  function expression(s) {
    if (turn !== s.turn || previous !== s.action) for (const id of props) attr(id, 'opacity', 0);
    const t = s.time, u = t - s.start, action = s.action, w = s.weather;
    const arc = (name, ...timing) => action === name ? pulse(u, ...timing) : 0;
    const shy = arc('shy', .08, .58, 1.14, .73);
    const dizzy = arc('tumble', .25, .28, 1.16, .91);
    const play = arc('play', 0, .27, .94, .62);
    const hop = arc('play', .12, .21, .03, .29) + .72 * arc('play', .75, .2, 0, .29);
    const lookUp = arc('moon', .1, .82, 1.45, .94);
    const stretch = arc('stretch', .08, .81, .75, 1.09);
    const cover = arc('shelter', .05, .46, 1.11, .58);
    const shiver = (previous === action ? scene : w).freezing ? arc('hug', .54, .36, 1.21, .64) : 0;
    const heat = w.hot ? arc('fan', .2, .58, 1.53, .81) : 0;
    const gust = rise(Math.abs(s.wind), .66, .34) * s.wind;
    const free = !action || ['wag', 'tilt', 'breath', 'curious', 'fan', 'hug', 'shelter', 'flake', 'catch'].includes(action);
    const mood = (studio?.mood || traits.mood(s));
    const affection = free && mood === 'happy' ? .36 : 0;
    const cozy = free && mood === 'cozy' ? 1 : 0;
    const sleepy = free && mood === 'sleepy' ? 1 : 0;
    const dangling = s.held * (.16 + .13 * sin(t * 16) + .16 * Math.abs(s.sway));
    let aim;
    if (action === 'leaf' || action === 'petal') aim = falling(action, u);
    if (lookUp) aim = [w.light * (s.mirror ? -1 : 1), -1.6, lookUp];
    if (dizzy) aim = [1.35 * sin(9 * u), 1.25 * cos(9 * u), dizzy];
    if (action === 'catch') aim = [1.1, -1.6 + 2 * rise(u, .23, 1.17), pulse(u, 0, .35, 1.65, .59)];
    const pose = {
      aim, hop, hood: cover,
      brace: free ? -gust * (5.5 + 1.8 * sin(t * 4)) : 0,
      roll: 9 * shy + 13 * dizzy * sin(u * 7) + 8 * play * sin(u * 10) - 7 * lookUp
        + 2.6 * shiver * sin(26 * u) + 4 * (s.trail - s.sway) * (s.mirror ? -1 : 1),
      nodY: 13 * cozy + 16 * sleepy + 43 * shy + 25 * cover - 38 * lookUp - 55 * stretch + 12 * dizzy * cos(u * 7),
      lids: Math.max(shy, stretch, cover, shiver, sleepy * pulse(t % 9, 2, .28, .56, .43),
        arc('play', .1, .12, .23, .14), arc('play', .77, .09, .16, .16), arc('tumble', .05, .1, .15, .16)),
      flutter: dangling + .58 * hop + .73 * stretch + .91 * cover + .1 * affection
        + heat * (.13 + .08 * sin(u * 10 - .3)),
      joy: play + affection + .26 * dizzy,
      flick: 7 * cozy + 9 * sleepy + 19 * shy - 12 * hop + 9 * dizzy * cos(7 * u - .7) + 7 * cover
        - 11 * arc('curious', .02, .16, .04, .31) + 6 * s.held * sin(13 * t - .8)
    };
    s.days?.pose(s, pose, rig);
    if (stage) stage.pose(s, pose, mood);
    else pose.lids = Math.max(pose.lids, pulse(t % 5, 3, .09, .05, .15));
    return pose;
  }

  // Bend from each shoulder to the paw, in its own mirrored coordinate space.
  const raised = new Set();
  function reach(side, progress, x, y) {
    raised.add(side);
    const arm = get('bend' + side);
    arm.setAttribute('visibility', 'visible');
    const dx = (x - 670) * progress, dy = (y - 937) * progress;
    const curve = `M696 839Q${795 + 66 * progress} ${920 + dy * .43} ${670 + dx} ${937 + dy}`;
    for (const path of arm.children) path.setAttribute('d', curve);
    attr('sleeve_' + side, 'opacity', 1 - rise(progress, 0, .38));
    tf('hand_' + side, move(dx, dy) + rotate(-38 * progress, 670, 937));
  }

  function steam(x, y, amount, cold) {
    tf('steam', move(x, y));
    attr('steam', 'stroke', cold ? '#9fc7dd' : '#e2a264');
    attr('steam', 'opacity', fix(.86 * amount));
  }

  function render(s, still) {
    if (!still && !stage && !loading) {
      const url = STAGE;
      loading = import(url).then(module => {
        if (dialog.isConnected) stage = module.createStage(rig, dialog, signal);
      }).catch(() => {});
    }
    s.stage = still ? null : stage;
    const { action, weather: w } = s, t = s.time - s.start;
    if (still) for (const id of props) attr(id, 'opacity', 0);
    if (turn !== s.turn || previous !== action || still) {
      turn = s.turn;
      // Finish the same gesture if conditions refresh halfway through a catch.
      scene = w;
      for (const id of effects) attr(id, 'opacity', 0);
      previous = action;
    }
    for (const side of raised) attr('bend' + side, 'visibility', 'hidden');
    raised.clear();
    const mood = still ? 'calm' : (studio?.mood || traits.mood(s));
    if (dialog.dataset.mood !== mood) dialog.dataset.mood = mood;
    if (action === 'feed' && !eating) {
      snack = chooseSnack(w, snack || s.days?.snack, studio?.random);
      s.favorite = ['sakura','lemonade','mooncake','tanghulu'].includes(snack);
      food(get('serving'), snack);
      dialog.dataset.snack = snack;
    }
    if (eating && action !== 'feed') delete dialog.dataset.snack;
    eating = action === 'feed';
    s.days?.note(s, snack, still);
    stage?.draw(s, still);
    if (still) return;
    s.days?.draw(s, rig);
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
      steam(502 - 344 * puff, 725 - 90 * puff, pulse(t, .93, .32, .41, .67), true);
    }
    if (eating && (snack === 'sweetPotato' || snack === 'chestnut')) {
      steam(495 - 84 * rise(t, .25, 1.1), 784 - 52 * rise(t, .25, 1.1), pulse(t, .28, .24, .3, .44), false);
    }
    if (eating && (snack === 'iceCream' || snack === 'lemonade')) {
      const chill = pulse(t, 1.86, .12, .13, .36);
      for (const id of ['ears', 'faceBase', 'eyes']) shift(id, rotate(3.5 * chill * sin(31 * t), 560, 620));
    }
  }
  function input(s, event, ...args) {
    if (event === 'drop') release = s.sway;
    return traits.input(s, event, ...args);
  }
  return { input, expression, precipitation, render, reset() { traits = createTraits(); } };
}
