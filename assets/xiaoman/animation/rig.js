const { sin, cos, PI } = Math, tau = 2 * PI;
export const fix = n => Math.round(n * 1000) / 1000;
const rise = (t, start, length) => {
  const v = Math.max(0, Math.min(1, (t - start) / length));
  return v * v * (3 - 2 * v);
};
const pulse = (t, start, up, stay, down) => rise(t, start, up) - rise(t, start + up + stay, down);
const move = (x, y) => `translate(${fix(x)} ${fix(y)}) `;
const rotate = (a, x, y) => `rotate(${fix(a)} ${x} ${y}) `;
const size = (a, b, x, y) => move(x, y) + `scale(${a} ${b}) ` + move(-x, -y);

// All optional SVG parts belong to one summon. Clear falling props before
// posing the next clip and reset the paws before drawing new scene layers.
export function createRig(root) {
  const get = id => root.getElementById(id);
  const attr = (id, name, value) => {
    const el = get(id);
    if (el.getAttribute(name) !== String(value)) el.setAttribute(name, value);
  };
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

  const effects = ['flushed', 'sparkles', 'drizzle', 'steam'];
  const props = ['petal', 'leaf', 'flake', 'drops'];
  // Bend from each shoulder to the paw, in its own mirrored coordinate space.
  const raised = new Map();
  function reach(side, progress, x, y) {
    raised.set(side, { progress, x, y });
    bend(side, progress, x, y);
  }
  function bend(side, progress, x, y, returning = false) {
    const arm = get('bend' + side);
    arm.setAttribute('visibility', 'visible');
    const dx = (x - 670) * progress, dy = (y - 937) * progress;
    const curve = `M696 839Q${795 + 66 * progress} ${920 + dy * .43} ${670 + dx} ${937 + dy}`;
    for (const path of arm.children) path.setAttribute('d', curve);
    attr('sleeve_' + side, 'opacity', 1 - rise(progress, 0, .38));
    (returning ? shift : tf)('hand_' + side, move(dx, dy) + rotate(-38 * progress, 670, 937));
  }

  function clearProps() {
    for (const id of props) attr(id, 'opacity', 0);
  }
  function reset(changed, time, still) {
    if (changed) for (const id of effects) attr(id, 'opacity', 0);
    // Remove props immediately. Ease each interrupted paw back onto its
    // moving sleeve. A fresh reach takes ownership in the same frame.
    for (const [side, paw] of raised) {
      if (changed) paw.release ??= time;
      const amount = paw.release == null ? 0 : paw.progress * (1 - rise(time, paw.release, .18));
      if (!still && amount > .01) bend(side, amount, paw.x, paw.y, true);
      else {
        attr('bend' + side, 'visibility', 'hidden');
        raised.delete(side);
      }
    }
  }
  return { get, attr, shift, tf, move, rotate, reach, pulse, rise, falling, precipitation, clearProps, reset };
}
