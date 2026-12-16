// SVG group bounds include invisible weather props and the empty corners of
// rotated symbols. Sample only paths that define the silhouette, once on open.
export function outlineCenter(get) {
  const outlines = [], cache = new Map();
  function add(node, source) {
    if (!cache.has(source)) {
      const path = source.tagName === 'path' ? source : source.querySelector('path');
      const length = path.getTotalLength();
      cache.set(source, Array.from({ length: 81 }, (_, i) => path.getPointAtLength(i * length / 80)));
    }
    const chain = [];
    for (let el = node; el !== get('xiaoman'); el = el.parentNode) chain.unshift(el);
    outlines.push({ chain, points: cache.get(source) });
  }
  for (const side of ['L', 'R']) {
    add(get('ear_' + side), get('auricle'));
    add(get('leg_' + side), get('foot').children[1]);
    for (let i = 0; i < 5; i++) add(get('tip' + i + '_' + side), get('plume'));
  }
  add(get('tuft'), get('tuft'));
  add(get('frontTuft'), get('tuft'));
  add(get('fold'), get('fold'));

  // Read local transforms only. No layout measurements on the animation loop.
  return () => {
    let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity;
    for (const { chain, points } of outlines) {
      if (chain.some(n => n.getAttribute('visibility') === 'hidden')) continue;
      const matrix = new DOMMatrix();
      for (const el of chain) {
        const list = el.transform.baseVal;
        for (let i = 0; i < list.numberOfItems; i++) matrix.multiplySelf(list.getItem(i).matrix);
      }
      const { a, b, c, d, e, f } = matrix;
      for (const p of points) {
        const x = a * p.x + c * p.y + e, y = b * p.x + d * p.y + f;
        left = Math.min(left, x);
        right = Math.max(right, x);
        top = Math.min(top, y);
        bottom = Math.max(bottom, y);
      }
    }
    return [(left + right) / 2, (top + bottom) / 2];
  };
}
