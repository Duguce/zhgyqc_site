import { viewerGestures } from '../gallery/gestures.js';

// Share gesture coordinates with Photographs. The article viewer has no slide
// navigation: every zoom belongs to a single figure and its original file.
const article = document.querySelector('.scholar-article');
if (article && typeof HTMLDialogElement !== 'undefined' && HTMLDialogElement.prototype.showModal) {
  installViewer(article);
}

function installViewer(article) {
  const zh = article.dataset.language === 'zh';
  const dialog = document.createElement('dialog');
  dialog.className = 'scholar-lightbox';
  dialog.setAttribute('aria-label', zh ? '图片预览' : 'Image preview');
  const frame = document.createElement('div');
  frame.className = 'scholar-lightbox__frame';
  const caption = document.createElement('p');
  caption.id = 'image-preview-caption';
  caption.className = 'scholar-lightbox__caption';
  const original = document.createElement('a');
  original.className = 'scholar-lightbox__original';
  original.target = '_blank';
  original.rel = 'noopener noreferrer';
  original.textContent = zh ? '查看原图 ↗' : 'Original ↗';
  const controls = document.createElement('div');
  controls.className = 'scholar-lightbox__controls';
  function control(label, text, action) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = text;
    button.setAttribute('aria-label', label);
    button.title = label;
    button.addEventListener('click', action);
    return button;
  }
  const close = control(zh ? '关闭图片' : 'Close image', '×', () => dialog.close());
  close.className = 'scholar-lightbox__close';
  close.autofocus = true;
  const minus = control(zh ? '缩小' : 'Zoom out', '−', () => zoomBy(1 / 1.5));
  const fit = control(zh ? '还原大小' : 'Fit image', '100%', () => gestures.zoomAtCenter(1));
  const plus = control(zh ? '放大' : 'Zoom in', '+', () => zoomBy(1.5));
  controls.append(minus, fit, plus);
  const retryText = zh ? '重试高清图' : 'Retry HD';
  const retry = control(retryText, retryText, () => upgrade(true));
  retry.className = 'scholar-lightbox__retry';
  retry.hidden = true;
  dialog.append(original, retry, close, frame, caption, controls);
  document.body.appendChild(dialog);

  let active;
  let timer;
  const maxScale = 6;
  const gestures = viewerGestures(frame, null, background => {
    if (background && active?.scale === 1) dialog.close();
  }, { maxScale, onZoom: scale => {
    if (!active) return;
    active.scale = scale;
    fit.textContent = Math.round(scale * 100) + '%';
    minus.setAttribute('aria-disabled', String(scale === 1));
    plus.setAttribute('aria-disabled', String(scale === maxScale));
    // Don't launch a succession of large downloads during pinch or wheel input.
    clearTimeout(timer);
    timer = setTimeout(upgrade, 160);
  } });
  function zoomBy(factor) {
    if (active) gestures.zoomAtCenter(active.scale * factor);
  }

  function imageAt(src) {
    const image = new Image();
    image.draggable = false;
    image.alt = active.source.alt;
    if (active.source.closest('.qc')) image.referrerPolicy = 'no-referrer';
    image.src = src;
    return image;
  }

  // Keep the visible image and its geometry intact until the replacement
  // has actually decoded. A delayed response cannot replace a newer preview.
  function hideRetry() {
    if (document.activeElement === retry) close.focus({ preventScroll: true });
    retry.hidden = true;
  }
  async function upgrade(restart = false) {
    const current = active;
    if (!current || !dialog.open || !current.variants.length) return;
    const pixels = frame.firstElementChild.offsetWidth * current.scale * (window.devicePixelRatio || 1);
    const largest = current.variants[current.variants.length - 1];
    const deep = current.scale >= 2 && pixels > largest.width * 1.05 && current.width > largest.width;
    const target = deep ? { src: original.href, width: current.width }
      : current.variants.find(v => v.width >= pixels) || largest;
    if (!restart && current.pending?.src === target.src) return;
    current.pending?.removeAttribute('src');
    current.pending = null;
    hideRetry();
    if (target.width <= current.displayed) return;
    const image = imageAt(target.src);
    current.pending = image;
    // Offer another attempt without cancelling a slow, healthy transfer.
    const needsRetry = () => {
      if (active === current && current.pending === image) retry.hidden = false;
    };
    const timeout = setTimeout(needsRetry, 20000);
    try {
      await image.decode();
      if (active !== current || current.pending !== image || !dialog.open) return;
      hideRetry();
      frame.replaceChildren(image);
      current.displayed = target.width;
    } catch {
      needsRetry();
    } finally {
      clearTimeout(timeout);
      if (current.pending === image) current.pending = null;
    }
  }

  function open(source, trigger) {
    if (active) return;
    const src = source.currentSrc || source.src;
    const variants = source.dataset.fullSrc ? source.srcset.split(',').flatMap(entry => {
      const match = entry.trim().match(/^(\S+)\s+(\d+)w$/);
      return match ? [{ src: new URL(match[1], document.baseURI).href, width: +match[2] }] : [];
    }) : [];
    const width = +source.dataset.fullWidth || source.naturalWidth || source.width;
    const height = +source.dataset.fullHeight || source.naturalHeight || source.height;
    active = {
      source, trigger, width, variants, scale: 1,
      displayed: variants.find(v => v.src === src)?.width || 0,
      overflow: document.documentElement.style.overflow,
    };
    original.href = source.dataset.fullSrc || src;
    const sibling = trigger.nextElementSibling;
    const text = trigger.hasAttribute('data-qc-image') ? source.alt :
      source.closest('figure')?.querySelector('figcaption')?.textContent.trim() ||
      (sibling?.matches('p, em, figcaption') && sibling.textContent.trim()) || source.alt;
    caption.textContent = text;
    caption.hidden = !text;
    if (text) dialog.setAttribute('aria-describedby', caption.id);
    else dialog.removeAttribute('aria-describedby');
    frame.style.setProperty('--ratio', width && height ? String(width / height) : 'auto');
    frame.style.setProperty('--image-width', Math.min(width || 1200, 1200) + 'px');
    frame.replaceChildren(imageAt(src));
    document.documentElement.style.overflow = 'hidden';
    dialog.showModal();
    close.focus({ preventScroll: true });
    gestures.reset();
    clearTimeout(timer);
    upgrade();
  }

  article.addEventListener('qinglan:preview', event => {
    const trigger = event.target.closest('.qc a[data-qc-image]');
    const image = trigger?.querySelector('img');
    if (image?.naturalWidth) open(image, trigger);
  });

  for (const img of article.querySelectorAll('.scholar-body__content img')) {
    if (img.closest('.scholar-comments')) continue;
    const link = img.closest('a');
    // Keep links to other destinations, downloads and modified clicks native.
    if (img.closest('button') || (link && (link.href !== img.src || link.hasAttribute('download')))) continue;
    const trigger = link || document.createElement('button');
    if (!link) {
      trigger.type = 'button';
      trigger.className = 'scholar-image-trigger';
      const width = img.getAttribute('width');
      if (width?.endsWith('%')) {
        trigger.style.width = width;
        img.removeAttribute('width');
      }
      img.before(trigger);
      trigger.appendChild(img);
    }
    trigger.setAttribute('aria-haspopup', 'dialog');
    trigger.setAttribute('aria-label', (zh ? '放大图片：' : 'Enlarge image: ') + (img.alt || (zh ? '文章配图' : 'Article image')));
    trigger.addEventListener('click', event => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.button) return;
      event.preventDefault();
      open(img, trigger);
    });
  }

  frame.addEventListener('wheel', event => {
    if (!active || !event.deltaY) return;
    event.preventDefault();
    const delta = event.deltaY * (event.deltaMode ? 16 : 1);
    gestures.zoomAtPointer(event, active.scale * Math.exp(-delta * (event.ctrlKey ? 0.01 : 0.002)));
  }, { passive: false });

  dialog.addEventListener('keydown', event => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.key === 'Tab') {
      if (event.shiftKey && document.activeElement === original) plus.focus();
      else if (!event.shiftKey && document.activeElement === plus) original.focus();
      else return;
    } else if (event.key === '+' || event.key === '=') zoomBy(1.5);
    else if (event.key === '-') zoomBy(1 / 1.5);
    else if (event.key === '0') gestures.zoomAtCenter(1);
    else if (event.key === 'ArrowLeft') gestures.pan(64, 0);
    else if (event.key === 'ArrowRight') gestures.pan(-64, 0);
    else if (event.key === 'ArrowUp') gestures.pan(0, 64);
    else if (event.key === 'ArrowDown') gestures.pan(0, -64);
    else return;
    event.preventDefault();
  });
  dialog.addEventListener('click', event => {
    if (event.target === dialog) dialog.close();
  });
  dialog.addEventListener('close', () => {
    if (!active) return;
    const { trigger, overflow, pending } = active;
    active = null;
    clearTimeout(timer);
    gestures.reset();
    pending?.removeAttribute('src');
    retry.hidden = true;
    frame.replaceChildren();
    document.documentElement.style.overflow = overflow;
    trigger.focus({ preventScroll: true });
  });
}
