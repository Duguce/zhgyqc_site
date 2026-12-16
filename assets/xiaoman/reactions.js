// Layer short gestures over the current weather pose on the same animation clock.
export function reactions(root) {
  const get = id => root.getElementById(id);
  get('xiaoman').insertAdjacentHTML('beforeend', COOKIE);
  const attr = (id, name, value) => get(id).setAttribute(name, value);
  const shift = (id, transform) => attr(id, 'transform', transform + ' ' + get(id).getAttribute('transform'));
  const rise = (t, start, length) => {
    const v = Math.max(0, Math.min(1, (t - start) / length));
    return v * v * (3 - 2 * v);
  };
  const pulse = (t, start, up, stay, down) => rise(t, start, up) - rise(t, start + up + stay, down);
  let eating = false;
  return (s, still) => {
    const pet = s.action === 'pet', feed = s.action === 'feed';
    if (eating && !feed) {
      attr('cookie', 'opacity', 0);
      attr('letter', 'opacity', 1);
    }
    eating = feed;
    if (!pet && !feed) return;
    const t = still ? .48 : s.time - s.start;
    const stroke = pet ? pulse(t, 0, .35, 1.28, .62) : 0;
    const nuzzle = stroke * Math.sin(6.25 * t - .75);
    const snack = feed ? pulse(t, .08, .43, 1.48, .46) : 0;
    const bite = feed ? [.46, 1.06, 1.66].reduce((v, time) => v + pulse(t, time, .22, .03, .25), 0) : 0;
    const head = `translate(${-15 * nuzzle} ${27 * stroke + 18 * nuzzle + 35 * bite}) rotate(${-7 * nuzzle + 5 * snack} 560 620)`;
    for (const id of ['faceBase', 'eyes', 'ears']) shift(id, head);
    for (const side of ['L', 'R']) {
      shift('ear_' + side, `rotate(${12 * stroke} 789 394)`);
      if (feed) {
        shift('pupil_' + side, `translate(0 ${10 * snack})`);
        shift('sleeve_' + side, `rotate(${10 * snack} 686 816)`);
        shift('hand_' + side, `translate(0 ${-98 * snack - 63 * bite})`);
      }
    }
    if (!feed) return;
    shift('letter', `translate(0 ${64 * snack})`);
    attr('letter', 'opacity', 1 - snack);
    attr('yawning', 'opacity', snack);
    attr('smile', 'opacity', 1 - snack);
    attr('yawning', 'transform', `translate(560 608) scale(1 ${.86 - .58 * bite}) translate(-560 -608)`);
    const n = rise(t, .66, .08) + rise(t, 1.26, .08);
    attr('bite1', 'r', Math.min(n, 1) * 85);
    attr('bite2', 'r', Math.max(n - 1, 0) * 96);
    const scale = snack * (1 - .11 * n - .78 * rise(t, 1.88, .36));
    attr('cookie', 'opacity', snack);
    attr('cookie', 'transform', `translate(${565 + 231 * (1 - snack)} ${838 - 111 * bite}) rotate(${-12 + 8 * bite}) scale(${scale})`);
  };
}
