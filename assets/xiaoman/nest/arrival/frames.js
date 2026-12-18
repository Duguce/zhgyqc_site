const frame = () => new Promise(resolve => requestAnimationFrame(resolve));

// Decode the browser's actual picture selection. A resize may invalidate
// decode() while the browser is still choosing a replacement source.
async function decode(image, required) {
  const src = image.currentSrc || image.src || image.srcset;
  try {
    await image.decode();
  } catch (error) {
    await frame();
    if (src !== (image.currentSrc || image.src || image.srcset) || !image.complete) return;
    if (required) throw error;
    image.hidden = true;
  }
}

export async function firstFrame(room, progress, styled, buffer = 0) {
  const images = selector => [...room.querySelectorAll(selector)];
  const hills = room.querySelector('.hills');
  const bough = document.querySelector('.bough');
  const cap = room.querySelector('.snowcap');
  const objects = [...room.querySelectorAll('.book img,.print img,.snapshot')];
  const groups = [
    {points:15, required:true, images:images('.study')},
    {points:9, required:true, images:images('.legs img,.prop img')},
    {points:6, required:true, images:images('.surface')},
    {points:20, required:true, images:[hills]},
    {points:5, images:[bough, cap]},
    {points:10, images:objects}
  ];
  // Prints stay hidden until their onload handler mounts the frame.
  const selected = img => (img?.src || img?.srcset) && !img.parentElement.hidden &&
    (!img.hidden || img.parentElement.classList.contains('print'));
  const sources = () => [room.clientWidth,room.clientHeight, ...groups.flatMap(group => group.images.map(img =>
    selected(img) ? img.currentSrc || img.src || img.srcset : ''))];
  // A late weather observation, a newly framed print or a change of crop
  // can change the visible set. Only credit a group once.
  do {
    const before = sources();
    await Promise.all(groups.map(async group => {
      await Promise.all(group.images.filter(selected).map(img => decode(img, group.required)));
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
      stable++;
      if (stable >= (progress ? 1 : 4) && performance.now() >= until) return;
    } while (true);
  } while (true);
}
