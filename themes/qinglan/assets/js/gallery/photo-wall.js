import { createBook } from './book.js';
import { viewerGestures } from './gestures.js';

(() => {
  const wall = document.querySelector('.photo-wall');
  const tiles = Array.from(wall.querySelectorAll('.photo-wall__tile'));
  const dialog = wall.querySelector('dialog');
  if (!tiles.length) return;

  const grid = wall.querySelector('.photo-wall__grid');
  const motion = matchMedia('(prefers-reduced-motion: no-preference) and (forced-colors: none)');
  const book = createBook(wall, tiles, dialog, motion);
  const position = dialog.querySelector('.photo-wall__position');
  const status = dialog.querySelector('[aria-live]');
  let current;

  function updatePosition() {
    if (!current) return;
    const index = tiles.indexOf(current) + 1;
    position.textContent = index + ' / ' + tiles.length;
    status.textContent = 'Photo ' + index + ' of ' + tiles.length + '. ' + current.querySelector('img').alt;
  }

  if (typeof dialog.showModal !== 'function') return;

  const frame = dialog.querySelector('.photo-wall__frame');
  const preview = frame.querySelector('[data-preview]');
  const retry = frame.querySelector('[data-retry]');
  const close = dialog.querySelector('[data-close]');
  const tilesById = new Map(tiles.map(tile => [tile.id, tile]));
  let activeLoad;
  let displayed;
  let previewTimer;
  let prefetched;
  let opener;
  let previousOverflow;
  let closing = false;
  const infoButton = dialog.querySelector('[data-details]');
  const details = dialog.querySelector('#print-details');
  const gestures = viewerGestures(frame, step, wake);
  let idle;

  function wake() {
    clearTimeout(idle);
    dialog.classList.remove('is-idle');
    if (!dialog.open || !details.hidden || !motion.matches || closing) return;
    idle = setTimeout(() => {
      if (retry.hidden && !dialog.querySelector('button:hover, a:hover, :focus-visible')) {
        dialog.classList.add('is-idle');
      }
    }, 2800);
  }
  function toggleDetails(open) {
    details.hidden = !open;
    infoButton.setAttribute('aria-expanded', String(open));
    wake();
  }
  function describe(tile) {
    const { date, moment, story, mm, aperture, shutter, iso } = tile.dataset;
    const [numerator, denominator = 1] = (shutter || '').split('/').map(Number);
    const seconds = numerator / denominator;
    const exposure = [];
    if (+mm > 0) exposure.push(Number(Number(mm).toFixed(2)) + ' mm');
    if (+aperture > 0) exposure.push('ƒ/' + Number(aperture));
    if (seconds > 0 && Number.isFinite(seconds)) {
      exposure.push((seconds < .5 ? '1/' + Math.round(1 / seconds) : Number(seconds.toFixed(2))) + ' s');
    }
    if (+iso > 0) exposure.push('ISO ' + Number(iso));
    details.querySelector('[data-caption]').textContent = tile.firstElementChild.alt;
    details.querySelector('[data-date]').textContent = date;
    details.querySelector('[data-exposure]').textContent = exposure.join('   ·   ');
    const link = details.querySelector('[data-moment]');
    link.hidden = !moment;
    if (moment) {
      link.href = moment;
      link.setAttribute('aria-label', 'Read the moment: ' + story);
    } else link.removeAttribute('href');
  }
  infoButton.addEventListener('click', () => toggleDetails(details.hidden));
  for (const event of ['pointerdown','pointermove','focusin','keydown']) dialog.addEventListener(event, wake);

  let transition;

  function neighbor(direction) {
    const count = tiles.length;
    const index = tiles.indexOf(current);
    return tiles[(index + direction + count) % count];
  }

  function loadPhoto(tile, priority) {
    const image = new Image();
    image.className = 'photo-wall__image';
    image.draggable = false;
    image.alt = tile.querySelector('img').alt;
    image.fetchPriority = priority;
    image.src = tile.href;
    const ready = image.decode().then(() => true, () => false);
    return { tile, image, ready };
  }

  function discard(load) {
    if (!load) return;
    load.image.remove();
    load.image.removeAttribute('src');
  }

  motion.addEventListener('change', () => {
    if (!motion.matches) transition?.cancel();
  });

  function animatePhoto(tile, opening, direction, reverse = false) {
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

  async function show(tile, direction = 1) {
    const previous = current;
    current = tile;
    gestures.reset();
    describe(tile);
    wake();
    updatePosition();
    clearTimeout(previewTimer);
    if (document.activeElement === retry) close.focus({ preventScroll: true });
    retry.hidden = true;
    discard(activeLoad);
    if (prefetched?.tile === tile) {
      activeLoad = prefetched;
      activeLoad.image.fetchPriority = 'high';
    } else {
      discard(prefetched);
      activeLoad = loadPhoto(tile, 'high');
    }
    prefetched = undefined;

    const request = activeLoad;
    // Keep the last decoded frame until the next image is ready. A slow
    // connection still gets a preview, but a cache hit never flashes a thumbnail.
    let changed = false;
    let previewStarted = false;
    function present() {
      if (changed) return;
      changed = true;
      discard(displayed);
      displayed = undefined;
      frame.style.setProperty('--photo-width', tile.dataset.width + 'px');
      frame.style.setProperty('--full-ratio', tile.dataset.width / tile.dataset.height);
      if (previous !== tile) animatePhoto(tile, !previous, direction);
    }

    async function showPreview() {
      previewStarted = true;
      const thumbnail = tile.querySelector('img');
      preview.src = tile.dataset.preview || thumbnail.currentSrc || thumbnail.src;
      preview.alt = thumbnail.alt;
      if (displayed) {
        // On failure the alt text and retry control belong to this tile too.
        try { await preview.decode(); } catch { /* use the image fallback */ }
        if (request !== activeLoad) return;
      }
      present();
      preview.hidden = false;
    }
    if (displayed) previewTimer = setTimeout(showPreview, 180);
    else showPreview();

    const loaded = await request.ready;
    if (request !== activeLoad || !dialog.open) return;
    clearTimeout(previewTimer);
    if (!loaded) {
      if (!previewStarted) showPreview();
      retry.hidden = false;
      status.textContent = 'The full-size image could not load.';
      return;
    }
    present();
    preview.after(request.image);
    preview.hidden = true;
    displayed = request;
    gestures.refit();
    activeLoad = undefined;

    const next = neighbor(direction);
    if (next !== tile && !navigator.connection?.saveData) {
      prefetched = loadPhoto(next, 'low');
    }
  }

  function photoURL(tile) {
    const url = new URL(location.href);
    url.hash = tile ? encodeURIComponent(tile.id) : '';
    return url;
  }

  function tileFromLocation() {
    try {
      return tilesById.get(decodeURIComponent(location.hash.slice(1)));
    } catch {
      return undefined;
    }
  }

  function syncLocation() {
    closing = false;
    dialog.classList.remove('is-closing');
    const tile = tileFromLocation();
    if (!tile) {
      if (!dialog.open) return;
      transition?.cancel();
      dialog.close();
      document.documentElement.style.overflow = previousOverflow;
      if (!opener) book.reveal(current);
      (opener || current).focus({ preventScroll: Boolean(opener) });
      clearTimeout(previewTimer);
      discard(activeLoad);
      discard(displayed);
      displayed = undefined;
      discard(prefetched);
      current = undefined;
      activeLoad = undefined;
      prefetched = undefined;
      opener = undefined;
      gestures.reset();
      toggleDetails(false);
      preview.hidden = true;
      preview.removeAttribute('src');
      status.textContent = '';
      return;
    }

    if (!dialog.open) {
      grid.getAnimations?.({ subtree: true }).forEach(animation => animation.cancel());
      opener = tilesById.get(history.state?.photoWallOpener);
      book.reveal(opener || tile);
      previousOverflow = document.documentElement.style.overflow;
      document.documentElement.style.overflow = 'hidden';
      dialog.showModal();
      close.focus({ preventScroll: true });
    }
    if (tile !== current) show(tile);
  }

  function step(direction) {
    if (!current || closing) return;
    const tile = neighbor(direction);
    if (tile === current) return;
    history.replaceState(history.state, '', photoURL(tile));
    show(tile, direction);
  }

  async function closeViewer() {
    if (closing || !dialog.open) return;
    closing = true;
    if (opener === current && motion.matches && frame.animate && !document.hidden) {
      gestures.reset();
      dialog.classList.add('is-closing');
      animatePhoto(current, true, 0, true);
      await transition?.finished.catch(() => {});
      if (!closing || !dialog.open) return;
    }
    if (tilesById.has(history.state?.photoWallOpener)) {
      history.back();
    } else {
      history.replaceState(history.state, '', photoURL());
      syncLocation();
    }
  }

  tiles.forEach(tile => {
    tile.setAttribute('aria-haspopup', 'dialog');
    tile.addEventListener('click', event => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      // The projected gallery shares its host's Back stack. Keep changes
      // local to the current frame just like opening a photo by deep link.
      if (document.documentElement.hasAttribute('data-projected')) {
        history.replaceState(history.state, '', photoURL(tile));
      } else {
        history.pushState({ ...history.state, photoWallOpener: tile.id }, '', photoURL(tile));
      }
      syncLocation();
    });
  });

  dialog.querySelectorAll('[data-step]').forEach(button => {
    button.hidden = tiles.length < 2;
    button.addEventListener('click', () => step(Number(button.dataset.step)));
  });
  dialog.addEventListener('keydown', event => {
    if (event.altKey || event.metaKey || event.ctrlKey || event.shiftKey) return;
    if (['+', '=', '-', '0'].includes(event.key)) {
      event.preventDefault();
      gestures.zoomAtCenter(event.key === '-' || event.key === '0' ? 1 : 2);
      return;
    }
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    step(event.key === 'ArrowRight' ? 1 : -1);
  });
  close.addEventListener('click', closeViewer);
  dialog.addEventListener('cancel', event => {
    event.preventDefault();
    if (!details.hidden) {
      toggleDetails(false);
      infoButton.focus();
    } else closeViewer();
  });
  dialog.addEventListener('click', event => {
    if (event.target !== dialog) return;
    const bounds = dialog.getBoundingClientRect();
    if (event.clientX < bounds.left || event.clientX > bounds.right ||
        event.clientY < bounds.top || event.clientY > bounds.bottom) closeViewer();
  });
  retry.addEventListener('click', () => show(current));
  window.addEventListener('popstate', syncLocation);
  window.addEventListener('hashchange', syncLocation);
  syncLocation();
})();
