// Use the site's own drawing. Both the page and its printed plates use the
// exact same vector costume, independent of the interactive pet's memories.
const clothes = ['#398e78', '#6597b5', '#d4963c', '#b64638'];
const tokens = [
  'bud',
  'drop',
  'peach',
  'kite',
  'willow',
  'peony',
  'garnet',
  'wheat',
  'rice',
  'lotus',
  'fan',
  'leaf',
  'plane',
  'grain',
  'reed',
  'osmanthus',
  'maple',
  'persimmon',
  'scarf',
  'snow',
  'snowman',
  'bowl',
  'plum',
  'stove'
];
const names =
  '新芽 春雨 桃花 纸鸢 柳枝 牡丹 石榴花 麦穗 稻穗 荷花 团扇 荷叶 梧桐叶 谷穗 芦花 桂花 红枫 柿子 围巾 雪花 雪人 饺子 梅花 手炉'.split(
    ' '
  );
const petals = (n, shade) =>
  Array.from(
    { length: n },
    (_, i) => `<ellipse rx="29" ry="52" cy="-40" fill="${shade}" transform="rotate(${(360 * i) / n})"/>`
  ).join('') + '<circle r="26" fill="#ffd77f"/>';
function token(kind) {
  const colors = {
    peach: '#ffa7b1',
    peony: '#da637d',
    garnet: '#f25237',
    lotus: '#ffd3df',
    osmanthus: '#ffb431',
    plum: '#be3749'
  };
  if (colors[kind])
    return petals(kind === 'peony' ? 9 : kind === 'lotus' ? 7 : kind === 'osmanthus' ? 4 : 5, colors[kind]);
  if (['wheat', 'rice', 'grain', 'reed'].includes(kind)) {
    const color = { wheat: '#f1bd43', rice: '#b5cc64', grain: '#dd8f24', reed: '#fff5cd' }[kind];
    return [-1, 0, 1]
      .map(
        (i) =>
          `<g transform="rotate(${i * 31} 0 55)" fill="${color}"><path d="M0 95V-123" stroke="#916331" stroke-width="10"/>${Array.from({ length: 6 }, (_, k) => `<ellipse cy="${-112 + k * 22}" rx="15" ry="29" transform="rotate(${k % 2 ? 36 : -36} 0 ${-91 + k * 22})"/>`).join('')}</g>`
      )
      .join('');
  }
  return {
    bud: '<path d="M0 80V-4Q-69 2-89-89Q0-82 0-4Q0-98 94-64Q76 18 0-4" fill="#96c64e"/>',
    drop: '<path d="M0-111C60-33 106 32 35 71Q0 84-35 71C-106 32-60-33 0-111Z" fill="#83d9ee"/><circle cx="-24" cy="12" r="16" fill="white"/>',
    kite: '<path fill="#e97348" d="M0-105 93-22 0 79-93-22Z"/><path fill="#ffdb80" d="M0-105V79L93-22H-93"/><path fill="none" d="M0 79q40 40-21 65"/>',
    willow: '<path d="M-60 88Q73-133 83-96Q66 22-17 47L38-35Q-53 19-60 88" fill="#65b46d"/>',
    fan: '<path d="M0 4V126" stroke-width="21"/><circle cy="-28" r="89" fill="#fff1c6"/><path d="M-71 10-15-44 4-27 31-51 76 6" fill="#6a9687"/>',
    leaf: '<path d="M0 0-106-23C-118-140 112-120 104-10S-84 111-103 22Z" fill="#51aa7b"/><path d="M0 0 56-61M0 0 70 23M0 0-62-60" stroke="#d9e99f"/>',
    plane: '<path d="M0 60-95-22-40-20 0-112 42-20 95-22Z" fill="#f5be50"/><path d="M0-53V110"/>',
    maple:
      '<path d="M0 101V44L-99-18-58-27-67-82-25-45 0-124 26-43 74-81 57-22 103-17 42 44 0 44" fill="#db492c"/>',
    persimmon:
      '<ellipse rx="95" ry="74" fill="#f58434"/><path d="M0-63-55-86-13-84 9-112 19-85 68-79 28-68 9-45Z" fill="#5d773d"/>',
    scarf:
      '<path d="M-98-76H85V16H17V107H-56V10H-98Z" fill="#d94535"/><path d="M-56 60H18M-56 86H18M-65-76V10" stroke="#ffcb7c" stroke-width="10"/>',
    snow: Array.from(
      { length: 6 },
      (_, i) =>
        `<path d="M0 0V-100M-24-75 0-55 24-75" stroke="#e8fbff" stroke-width="17" transform="rotate(${60 * i})"/>`
    ).join(''),
    snowman:
      '<circle cy="27" r="67" fill="#f0fcff"/><circle cy="-70" r="50" fill="white"/><path d="M-58-32H56" stroke="#eb5339" stroke-width="22"/><path d="M-19-81h2m32 0h2" stroke-width="14"/>',
    bowl: '<path d="M-98-23Q-55-100 1-44Q52-102 94-24Z" fill="#fff6e5"/><path d="M-110-22H110Q99 64 42 72H-42Q-98 65-110-22" fill="#ddebff"/><path d="M-96 6H96" stroke="#3767a8" stroke-width="14"/>',
    stove:
      '<rect x="-84" y="-54" width="168" height="130" rx="46" fill="#ad6936"/><path d="M-98-44H98M-60-44Q0-172 60-44" fill="none" stroke-width="12"/><circle r="23" cy="15" fill="#ffb550"/>'
  }[kind];
}
export function dress(button, index) {
  if (button.dataset.term === String(index)) return;
  button.dataset.term = index;
  button.setAttribute('aria-label', '小满与' + names[index] + '，轻触互动');
  const svg = document.querySelector('#drawing').content.querySelector('svg').cloneNode(true);
  const season = Math.floor(index / 6),
    color = clothes[season];
  svg
    .querySelector('#torso')
    .insertAdjacentHTML(
      'beforeend',
      `<path d="M391 767Q560 701 723 765L${season === 3 ? 845 : 772} 1070Q570 1139 ${season === 3 ? 278 : 348} 1070Z" fill="${color}"/><path d="M442 816L656 1088M736 827 477 1093M370 1040Q568 1080 754 1040" fill="none" stroke="#ffe7ae" stroke-width="16"/>`
    );
  const held = svg.querySelector('#letter');
  held.setAttribute('transform', 'translate(560 932) scale(1.18)');
  held.innerHTML = token(tokens[index]);
  if (index === 19 || index === 20) svg.querySelector('#snowcap').setAttribute('opacity', 1);
  button.replaceChildren(svg);
}

export function printPet(svg) {
  const image = new Image();
  image.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(svg));
  return image.decode().then(() => image);
}

const greetings = [
  '第一片嫩芽，送给你。',
  '听，雨落在瓦上。',
  '春雷响了！',
  '一起去放纸鸢吧。',
  '折一枝新柳。',
  '牡丹开了，来赏花吧。',
  '石榴花红了。',
  '今天是我的节气！',
  '趁天晴，忙种稻。',
  '荷花里藏着长长的白昼。',
  '借你一阵扇底风。',
  '荷叶下边真凉快。',
  '梧桐落了一片叶。',
  '谷穗低头啦。',
  '芦花上有颗小露珠。',
  '桂花香，昼夜长短相当。',
  '枫叶比昨天红了。',
  '柿子熟了，分你一个。',
  '记得添件衣裳。',
  '接住一片雪花！',
  '来堆个小雪人吧。',
  '趁热，吃个饺子。',
  '梅花开了，闻闻看。',
  '手炉还暖着呢。'
];

export function greet(button, paused) {
  const index = Number(button.dataset.term);
  if (paused) return greetings[index];
  const motions = {
    sway: ['rotate(0)', 'rotate(-9deg)', 'rotate(7deg)', 'rotate(0)'],
    leap: ['translateY(0)', 'translateY(-14%)', 'translateY(0)', 'translateY(-5%)', 'translateY(0)'],
    lean: ['rotate(0)', 'rotate(9deg)', 'rotate(0)'],
    nod: ['scale(1)', 'scale(1.08,.94)', 'scale(.97,1.03)', 'scale(1)']
  };
  const svg = button.querySelector('svg'),
    hands = svg.querySelector('#post');
  for (const group of [svg, hands])
    group
      .getAnimations()
      .filter((a) => !a.animationName)
      .forEach((a) => a.cancel());
  const lift = 'translateY(-75px) rotate(-6deg)';
  const [face, gesture, repeats = 1] = {
    2: ['leap', 'translateY(-110px)', 1],
    3: ['lean', 'translate(94px,-130px) rotate(14deg)'],
    7: ['leap', lift, 2],
    10: ['sway', 'rotate(-26deg)', 3],
    14: ['lean', 'translate(-36px,-99px)'],
    19: ['sway', 'translateY(-145px) rotate(10deg)'],
    20: ['leap', lift],
    21: ['nod', 'translateY(-115px)']
  }[index] ?? [['sway', 'leap', 'lean', 'nod'][index % 4], lift];
  svg.animate(
    motions[face].map((transform) => ({ transform })),
    { duration: 940, easing: 'ease-in-out' }
  );
  hands.animate([{ transform: 'none' }, { transform: gesture }, { transform: 'none' }], {
    duration: repeats === 3 ? 430 : 740,
    iterations: repeats,
    easing: 'ease-in-out'
  });
  return greetings[index];
}
