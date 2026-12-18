(() => {
  const wall = document.querySelector('.photo-wall');
  const tiles = Array.from(wall.querySelectorAll('.photo-wall__tile'));
  const dialog = wall.querySelector('dialog');
  if (!tiles.length) return;

  const grid = wall.querySelector('.photo-wall__grid');
  const exhibit = {
    groups: {}, weights: {}, ratios: {}, landscape: [], portrait: [],
    ...JSON.parse(grid.dataset.exhibit)
  };
  const motion = matchMedia('(prefers-reduced-motion: no-preference) and (forced-colors: none)');
  const zoom = 1.015;
  grid.style.setProperty('--photo-zoom', zoom);

  // naturalWidth is density-corrected for srcset. Check the selected file's
  // pixel width against the entire cover crop, including high-DPI screens.
  function allowZoom(image) {
    const source = image.srcset.split(',').find(candidate =>
      new URL(candidate.trim().split(/\s+/)[0], document.baseURI).href === image.currentSrc);
    const pixels = parseInt(source?.trim().split(/\s+/)[1], 10);
    const width = Math.max(image.clientWidth, image.clientHeight * image.naturalWidth / image.naturalHeight);
    image.classList.toggle('can-zoom', pixels >= Math.ceil(width * devicePixelRatio * zoom));
  }

  const thumbnails = tiles.map(tile => {
    const image = tile.querySelector('img');
    const ratio = Number(image.getAttribute('width')) / Number(image.getAttribute('height'));
    tile.addEventListener('pointerenter', event => {
      if (event.pointerType === 'mouse' && motion.matches && image.naturalWidth) allowZoom(image);
    });
    function reveal() {
      if (!image.animate || !motion.matches || dialog.open || location.hash || document.hidden) return;
      image.animate([{ opacity: .72, transform: 'translateY(2px)' }, { opacity: 1, transform: 'none' }],
                    { duration: 290, easing: 'ease-out' });
    }
    // The entire mosaic is one viewport. Each thumbnail enters once on load.
    if (image.complete) reveal();
    else image.addEventListener('load', reveal, { once: true });
    return { image, ratio, sizes: image.sizes };
  });
  const ratios = tiles.map((tile, i) => exhibit.ratios[tile.dataset.print] || thumbnails[i].ratio);
  function join(a, b) {
    return { a, b, weight: a.weight + b.weight };
  }
  function pack(nodes) {
    if (nodes.length === 1) return nodes[0];
    const middle = Math.ceil(nodes.length / 2);
    return join(pack(nodes.slice(0, middle)), pack(nodes.slice(middle)));
  }
  function collection(order) {
    const remaining = new Set(tiles.map((_, i) => i));
    const orderedTiles = [];
    function leaf(index) {
      const tile = tiles[index];
      orderedTiles.push(tile);
      return { first: index, weight: exhibit.weights[tile.dataset.print] || 1 };
    }
    function take(spec) {
      if (Array.isArray(spec)) {
        const members = spec.map(take).filter(Boolean);
        return members.length && pack(members);
      }
      const index = tiles.findIndex((tile, i) => remaining.has(i) && tile.dataset.print === spec);
      if (index >= 0) { remaining.delete(index); return leaf(index); }
    }
    const groups = [];
    for (const name of order) {
      const node = take(exhibit.groups[name]);
      if (node) {
        node.stack = name === exhibit.portrait_stack;
        groups.push(node);
      }
    }
    if (remaining.size) groups.push(pack([...remaining].map(leaf)));
    return { tree: pack(groups), tiles: orderedTiles };
  }
  const landscape = collection(exhibit.landscape);
  const portrait = collection(exhibit.portrait);
  const position = dialog.querySelector('.photo-wall__position');
  const status = dialog.querySelector('[aria-live]');
  let orderedTiles = tiles;
  let current;

  function updatePosition() {
    if (!current) return;
    const index = orderedTiles.indexOf(current) + 1;
    position.textContent = index + ' / ' + orderedTiles.length;
    status.textContent = 'Photo ' + index + ' of ' + orderedTiles.length + '. ' + current.querySelector('img').alt;
  }

  function arrange() {
    const width = grid.clientWidth, height = grid.clientHeight;
    if (!width || !height) return;
    const gap = parseFloat(getComputedStyle(grid).columnGap);
    const collection = width >= height ? landscape : portrait;
    if (orderedTiles !== collection.tiles) {
      const focused = document.activeElement;
      orderedTiles = collection.tiles;
      grid.append(...orderedTiles);
      if (grid.contains(focused)) focused.focus({ preventScroll: true });
      updatePosition();
    }

    // Try side-by-side and stacked arrangements within each group. Score
    // the actual cropping of the photos, rather than imposing row heights.
    function fit(node, w, h) {
      if (!node.a) {
        const crop = Math.log((w / h) / ratios[node.first]);
        return { score: crop * crop, index: node.first, w, h };
      }
      function split(across) {
        const span = (across ? w : h) - gap;
        const share = node.a.weight / node.weight;
        let fraction = share;
        if (!node.a.a && !node.b.a && !node.stack) {
          const ra = ratios[node.a.first], rb = ratios[node.b.first];
          const natural = across ? ra / (ra + rb) : rb / (ra + rb);
          fraction = 0.3 * share + 0.7 * natural;
        }
        const size = Math.round(span * fraction);
        if (size <= 0 || size >= span) return { score: Infinity };
        const a = fit(node.a, across ? size : w, across ? h : size);
        const b = fit(node.b, across ? span - size : w, across ? h : span - size);
        return { a, b, across, offset: size + gap, score: a.score + b.score };
      }
      if (node.stack && height > width) return split(false);
      const side = split(true), stack = split(false);
      return side.score < stack.score ? side : stack;
    }

    function place(box, x, y) {
      if (box.a) {
        place(box.a, x, y);
        place(box.b, x + (box.across ? box.offset : 0), y + (box.across ? 0 : box.offset));
        return;
      }
      const tile = tiles[box.index];
      Object.assign(tile.style, {
        left: x + 'px', top: y + 'px', width: box.w + 'px', height: box.h + 'px'
      });
      // Use the entire image width before object-fit crops it. Never cancel
      // an in-flight thumbnail to fetch a smaller one after layout.
      const { image, ratio, sizes } = thumbnails[box.index];
      image.classList.remove('can-zoom');
      const width = Math.ceil(Math.max(box.w, box.h * ratio));
      image.sizes = sizes.replace(/\d+vw/g, hint => `max(${hint}, ${width}px)`);
    }
    const layout = fit(collection.tree, width, height);
    if (!Number.isFinite(layout.score)) {
      grid.classList.remove('is-arranged');
      tiles.forEach(tile => ['left', 'top', 'width', 'height'].forEach(key => tile.style.removeProperty(key)));
      return;
    }
    place(layout, 0, 0);
    grid.classList.add('is-arranged');
  }
  arrange();
  if (window.ResizeObserver) new ResizeObserver(arrange).observe(grid);
  else window.addEventListener('resize', arrange);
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
  let swipeStart;
  let transition;

  function neighbor(direction) {
    const count = orderedTiles.length;
    const index = orderedTiles.indexOf(current);
    return orderedTiles[(index + direction + count) % count];
  }

  function loadPhoto(tile, priority) {
    const image = new Image();
    image.className = 'photo-wall__image';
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

  function enterPhoto(tile, opening, direction) {
    transition?.cancel();
    if (!motion.matches || !frame.animate || document.hidden) return;
    const end = { transform: 'none', opacity: 1, clipPath: 'inset(0)' };
    let start = { ...end, transform: 'translateX(' + direction * 8 + 'px)', opacity: .86 };
    if (opening && opener === tile) {
      // Animate the frame so decoding the full image never interrupts the zoom.
      // Scale uniformly and uncover the portion hidden by the thumbnail crop.
      const box = frame.getBoundingClientRect();
      const thumb = tile.getBoundingClientRect();
      const { width, height } = tile.dataset;
      const image = tile.querySelector('img');
      const [fx, fy] = getComputedStyle(image).objectPosition.split(' ').map(value => parseFloat(value) / 100);
      // Some prints omit a strip at the bottom. Align the top of the uncut photo.
      const cropHeight = tile.dataset.preview ? width / thumbnails[tiles.indexOf(tile)].ratio : height;
      const fit = Math.min(1, box.width / width, box.height / height);
      const cover = Math.max(thumb.width / width, thumb.height / cropHeight);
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
    transition = frame.animate([start, end], {
      duration: opening ? 240 : 180, easing: 'cubic-bezier(.2,.72,.25,1)'
    });
  }

  async function show(tile, direction = 1) {
    const previous = current;
    current = tile;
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
      frame.style.setProperty('--photo-height', tile.dataset.height + 'px');
      if (previous !== tile) enterPhoto(tile, !previous, direction);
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
    const tile = tileFromLocation();
    if (!tile) {
      if (!dialog.open) return;
      transition?.cancel();
      dialog.close();
      document.documentElement.style.overflow = previousOverflow;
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
      swipeStart = undefined;
      preview.removeAttribute('src');
      status.textContent = '';
      return;
    }

    if (!dialog.open) {
      grid.getAnimations?.({ subtree: true }).forEach(animation => animation.cancel());
      opener = tilesById.get(history.state?.photoWallOpener);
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

  function closeViewer() {
    if (closing) return;
    if (tilesById.has(history.state?.photoWallOpener)) {
      closing = true;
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

  frame.addEventListener('touchstart', event => {
    // A pan on a magnified photo belongs to the browser.
    swipeStart = event.touches.length === 1 && event.target instanceof HTMLImageElement &&
      !(window.visualViewport?.scale > 1) ? event.touches[0] : null;
  }, { passive: true });
  frame.addEventListener('touchcancel', () => { swipeStart = null; });
  frame.addEventListener('touchend', event => {
    if (!swipeStart || event.touches.length || window.visualViewport?.scale > 1) return;
    const dx = event.changedTouches[0].clientX - swipeStart.clientX;
    const dy = event.changedTouches[0].clientY - swipeStart.clientY;
    swipeStart = null;
    if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.5) step(dx < 0 ? 1 : -1);
  }, { passive: true });
  dialog.querySelectorAll('[data-step]').forEach(button => {
    button.hidden = tiles.length < 2;
    button.addEventListener('click', () => step(Number(button.dataset.step)));
  });
  dialog.addEventListener('keydown', event => {
    if (event.altKey || event.metaKey || event.ctrlKey || event.shiftKey) return;
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    step(event.key === 'ArrowRight' ? 1 : -1);
  });
  close.addEventListener('click', closeViewer);
  dialog.addEventListener('cancel', event => {
    event.preventDefault();
    closeViewer();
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
