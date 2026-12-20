// Resolve a renderer once per visit/summon. A late module can populate the
// browser cache, but must never replace the actor already on screen.
export function restricted(choice, media, net = globalThis.navigator?.connection) {
  return choice === '2d' || media.matches || !!net?.saveData ||
    (choice !== '3d' && /^(slow-)?2g$/.test(net?.effectiveType));
}

function vector(root) {
  root.querySelector('dialog').dataset.renderer = 'vector';
}

export async function driver(url, media, timeout, preferred = 'auto') {
  const override = new URLSearchParams(location.search).get('xiaoman');
  const choice = override === '2d' || override === '3d' ? override : preferred;
  if (!url || restricted(choice, media)) return vector;
  let timer;
  try {
    return await Promise.race([
      import(url).then(module => module.dimensional),
      new Promise(resolve => { timer = setTimeout(() => resolve(vector), timeout); })
    ]);
  } catch { return vector; }
  finally { clearTimeout(timer); }
}
