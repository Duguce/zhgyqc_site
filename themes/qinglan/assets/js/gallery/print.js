// Full-resolution loading and thumbnail-to-print transitions.
export function loadPhoto(tile, priority) {
  const image = new Image();
  image.className = 'photo-wall__image';
  image.draggable = false;
  image.alt = tile.querySelector('img').alt;
  image.fetchPriority = priority;
  image.src = tile.href;
  const ready = image.decode().then(() => true, () => false);
  return { tile, image, ready };
}

export function discard(load) {
  if (!load) return;
  load.image.remove();
  load.image.removeAttribute('src');
}

export function printTransition(frame, motion) {
  let transition;
  motion.addEventListener('change', () => {
    if (!motion.matches) transition?.cancel();
  });

  function animatePhoto(opener, tile, opening, direction, reverse = false) {
    transition?.cancel();
    if (!motion.matches || !frame.animate || document.hidden) return;
    const end = { transform: 'none', opacity: 1, clipPath: 'inset(0)' };
    let start = { ...end, transform: 'translateX(' + direction * 8 + 'px)', opacity: .86 };
    if (opening && opener === tile && tile.offsetWidth) {
      // Animate the frame so decoding the full image never interrupts the zoom.
      // Scale uniformly and uncover the portion hidden by the thumbnail crop.
      const box = frame.getBoundingClientRect();
      const thumb = tile.getBoundingClientRect();
      const { width, height } = tile.dataset;
      const image = tile.querySelector('img');
      const [fx, fy] = getComputedStyle(image).objectPosition.split(' ').map(value => parseFloat(value) / 100);
      // Some prints omit a strip at the bottom. Align the top of the uncut photo.
      const cropHeight = tile.dataset.preview ? width * image.getAttribute('height') / image.getAttribute('width') : height;
      const fit = Math.min(1, box.width / width, box.height / height);
      const contain = getComputedStyle(image).objectFit === 'contain';
      const cover = (contain ? Math.min : Math.max)(thumb.width / width, thumb.height / cropHeight);
      const scale = cover / fit;
      const left = (box.width - width * fit) / 2 + (width * cover - thumb.width) * fx / scale;
      const top = (box.height - height * fit) / 2 + (cropHeight * cover - thumb.height) * fy / scale;
      const right = box.width - thumb.width / scale - left;
      const bottom = box.height - thumb.height / scale - top;
      const x = thumb.left - box.left - box.width / 2 + (box.width / 2 - left) * scale;
      const y = thumb.top - box.top - box.height / 2 + (box.height / 2 - top) * scale;
      start = { transform: 'translate(' + x + 'px,' + y + 'px) scale(' + scale + ')',
                clipPath: 'inset(' + [top, right, bottom, left].join('px ') + 'px)', opacity: .9 };
    }
    if (reverse && (!opening || opener !== tile || !tile.offsetWidth)) return;
    transition = frame.animate(reverse ? [end, start] : [start, end], {
      fill: reverse ? 'forwards' : 'none',
      duration: reverse ? 210 : opening ? 290 : 180, easing: 'cubic-bezier(.2,.72,.25,1)'
    });
  }
  return {
    animatePhoto,
    cancel: () => transition?.cancel(),
    finished: () => transition?.finished.catch(() => {})
  };
}
