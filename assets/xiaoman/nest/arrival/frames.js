const decoded = new WeakMap();
const frame = () => new Promise(resolve => requestAnimationFrame(resolve));

// Decode the browser's actual picture selection. A resize may invalidate
// decode() while the browser is still choosing a replacement source.
async function decode(image, required) {
  const src = image.currentSrc || image.src || image.srcset;
  if (image.complete && image.naturalWidth && decoded.get(image) === src) return;
  try {
    await image.decode();
    decoded.set(image,src);
  } catch (error) {
    await frame();
    if (src !== (image.currentSrc || image.src || image.srcset) || !image.complete) return;
    if (required) throw error;
    image.hidden = true;
  }
}

export async function firstFrame(room, progress, styled, buffer = 0, prints, prime) {
  const images = selector => [...room.querySelectorAll(selector)];
  const hills = room.querySelector('.hills');
  const bough = document.querySelector('.bough');
  const cap = room.querySelector('.snowcap');
  // Gallery images are decoded offscreen by their owner before mounting.
  const groups = [
    {points:10, required:true, images:images('.study')},
    {points:6, required:true, images:images('.legs img,.prop img')},
    {points:4, required:true, images:images('.surface')},
    {points:13, required:true, images:[hills]},
    {points:4, images:[bough, cap]},
    {points:8, images:images('.book img'), pending:prints}
  ];
  const selected = img => (img?.src || img?.srcset) && !img.hidden;
  const sources = () => [room.clientWidth,room.clientHeight,devicePixelRatio, ...groups.flatMap(group => group.images.map(img =>
    selected(img) ? img.currentSrc || img.src || img.srcset : ''))];
  // A late weather observation, a newly framed print or a change of crop
  // can change the visible set. Only credit a group once.
  do {
    const before = sources();
    await Promise.all(groups.map(async group => {
      await Promise.all(group.images.filter(selected).map(img => decode(img, group.required)));
      if (group.pending) await group.pending;
      if (progress && group.points) await progress(group.points);
      group.points = 0;
    }));
    await styled;
    const until = performance.now() + buffer;
    let stable = 0;
    do {
      await frame();
      if (sources().some((src,i) => src !== before[i]) ||
          groups.some(group => group.images.some(img => selected(img) && !img.complete))) break;
      if (document.hidden || (prime && !prime())) {
        stable = 0;
        continue;
      }
      stable++;
      if (stable >= (progress ? 1 : 4) && performance.now() >= until) return;
    } while (true);
  } while (true);
}
