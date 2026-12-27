(function() {
  const article = document.querySelector(".scholar-article");
  if (!article) return;
  const zh = article.dataset.language === "zh";
  /* Keep wide tables inside the centered reading column. */
  document.querySelectorAll('.scholar-body__content table').forEach(table => {
    const wrap = document.createElement('div');
    wrap.className = 'table-scroll';
    table.parentNode.insertBefore(wrap, table);
    wrap.appendChild(table);
  });

  if (article.dataset.variant === 'blogs') {
    const header = document.querySelector('.wrapper > .header');
    const end = article.querySelector('.scholar-lastupdate');
    const progress = document.createElement('span');
    progress.className = 'reading-progress';
    progress.setAttribute('aria-hidden', 'true');
    header.appendChild(progress);
    const sections = Array.from(article.querySelectorAll('.scholar-toc a[href^="#"]'), link => ({
      link, heading: document.getElementById(decodeURIComponent(link.hash.slice(1)))
    })).filter(section => section.heading);
    let distance, frame, active;
    const linkedSection = () => sections.find(item => item.link.hash === location.hash);

    function draw() {
      frame = 0;
      const fraction = distance > 0 ? Math.min(1, Math.max(0, scrollY / distance)) : 0;
      progress.style.transform = 'scaleX(' + fraction + ')';

      // Follow the reading position without writing a history entry on scroll.
      let section;
      for (const item of sections) {
        if (item.top > scrollY + 1) break;
        section = item;
      }
      // At the top the outline should still mark the link the reader followed.
      if (!section && location.hash) section = linkedSection();
      if (section !== active) {
        active?.link.removeAttribute('aria-current');
        section?.link.setAttribute('aria-current', 'location');
        active = section;
      }
    }
    function measure() {
      // End at the final paragraph, excluding tags, comments and navigation.
      distance = end.getBoundingClientRect().top + scrollY - innerHeight;
      const offset = header.offsetHeight + 20;
      article.style.setProperty('--heading-offset', offset + 'px');
      for (const section of sections) {
        section.top = section.heading.getBoundingClientRect().top + scrollY - offset;
      }
      draw();
    }
    window.addEventListener('scroll', () => {
      if (!frame) frame = requestAnimationFrame(draw);
    }, { passive: true });
    window.addEventListener('hashchange', draw);
    window.addEventListener('resize', measure);
    window.addEventListener('pageshow', measure);
    if (window.ResizeObserver) {
      // WebKit can deliver the article and header in one resize cycle on
      // history navigation. Apply layout-dependent styles in the next frame.
      let resizeFrame;
      const observer = new ResizeObserver(() => {
        if (resizeFrame) return;
        resizeFrame = requestAnimationFrame(() => {
          resizeFrame = 0;
          measure();
        });
      });
      observer.observe(article);
      observer.observe(header);
    }
    measure();
  }

  /* ── Code blocks ──
     The label and copy button live on a wrapper rather than inside <pre>, so
     they stay pinned to the visible corner while wide code scrolls under them. */
  const blocks = document.querySelectorAll('.scholar-body__content pre');
  blocks.forEach(block => {
    if (block.dataset.enhanced) return;
    block.dataset.enhanced = 'true';

    const wrap = document.createElement('div');
    wrap.className = 'code-block';
    block.parentNode.insertBefore(wrap, block);
    wrap.appendChild(block);

    const codeEl = block.querySelector('code');
    const cls = (codeEl && codeEl.className) || block.className || '';
    const lang = (cls.match(/language-(\w+)/) || [])[1];
    if (lang) {
      const lbl = document.createElement('span');
      lbl.className = 'code-lang';
      lbl.textContent = lang;
      wrap.appendChild(lbl);
    }

    const tools = document.createElement('div');
    tools.className = 'code-tools';
    const toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.textContent = zh ? '换行' : 'Wrap';
    toggle.setAttribute('aria-pressed', 'false');
    const btn = document.createElement('button');
    btn.className = 'code-copy';
    btn.type = 'button';
    btn.textContent = zh ? '复制' : 'Copy';
    btn.setAttribute('aria-live', 'polite');
    let reset;
    btn.addEventListener('click', async () => {
      const code = codeEl || block;
      clearTimeout(reset);
      btn.classList.remove('is-copied');
      try {
        await navigator.clipboard.writeText(code.innerText);
        btn.classList.add('is-copied');
        btn.textContent = zh ? '已复制' : 'Copied';
      } catch (_) {
        // Users can still copy manually if the browser denies clipboard access.
        const range = document.createRange();
        range.selectNodeContents(code);
        const selection = window.getSelection();
        selection.removeAllRanges();
        selection.addRange(range);
        btn.textContent = zh ? '请手动复制' : 'Copy manually';
      }
      reset = setTimeout(() => {
        btn.classList.remove('is-copied');
        btn.textContent = zh ? '复制' : 'Copy';
      }, 2200);
    });
    tools.append(toggle, btn);
    wrap.appendChild(tools);

    const syncScroll = () => {
      const overflowing = block.scrollWidth - block.clientWidth > 4;
      toggle.hidden = !overflowing && !wrap.classList.contains('is-wrapped');
      wrap.classList.toggle('is-scrollable', overflowing);
      wrap.classList.toggle(
        'is-at-end',
        overflowing && block.scrollLeft + block.clientWidth >= block.scrollWidth - 4
      );
    };
    toggle.addEventListener('click', () => {
      const wrapped = wrap.classList.toggle('is-wrapped');
      toggle.setAttribute('aria-pressed', String(wrapped));
      syncScroll();
    });
    syncScroll();
    document.fonts?.ready.then(syncScroll);
    block.addEventListener('scroll', syncScroll, { passive: true });
    window.addEventListener('resize', syncScroll, { passive: true });
  });

  /* Native modal dialog handles focus containment and Escape. */
  const zoomables = Array.from(article.querySelectorAll('.scholar-body__content img'))
    .filter(img => !img.closest('a, button'));
  if (zoomables.length && typeof HTMLDialogElement !== 'undefined') {
    const dialog = document.createElement('dialog');
    dialog.className = 'scholar-lightbox';
    dialog.setAttribute('aria-label', zh ? '图片预览' : 'Image preview');
    const close = document.createElement('button');
    close.type = 'button';
    close.className = 'scholar-lightbox__close';
    close.setAttribute('aria-label', zh ? '关闭图片' : 'Close image');
    close.textContent = '×';
    const full = document.createElement('img');
    const caption = document.createElement('p');
    caption.className = 'scholar-lightbox__caption';
    caption.id = 'image-preview-caption';
    dialog.append(close, full, caption);
    document.body.appendChild(dialog);
    let trigger = null;
    let previousOverflow = '';
    zoomables.forEach(img => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'scholar-image-trigger';
      button.setAttribute('aria-haspopup', 'dialog');
      button.setAttribute('aria-label', (zh ? '放大图片：' : 'Enlarge image: ') + (img.alt || (zh ? '文章配图' : 'Article image')));
      const figureCaption = img.closest('figure')?.querySelector('figcaption');
      const sibling = img.nextElementSibling;
      const captionText = figureCaption?.textContent.trim() ||
        (sibling && /^(P|EM|FIGCAPTION)$/.test(sibling.tagName) ? sibling.textContent.trim() : img.alt);
      // Preserve legacy authored widths when adding the button wrapper.
      const width = img.getAttribute('width');
      if (width?.endsWith('%')) {
        button.style.width = width;
        img.removeAttribute('width');
      }
      img.parentNode.insertBefore(button, img);
      button.appendChild(img);
      button.addEventListener('click', () => {
        trigger = button;
        full.src = img.dataset.fullSrc || img.currentSrc || img.src;
        full.alt = img.alt || '';
        caption.textContent = captionText || '';
        caption.hidden = !captionText;
        if (captionText) dialog.setAttribute('aria-describedby', caption.id);
        else dialog.removeAttribute('aria-describedby');
        previousOverflow = document.documentElement.style.overflow;
        document.documentElement.style.overflow = 'hidden';
        dialog.showModal();
        close.focus();
      });
    });
    close.addEventListener('click', () => dialog.close());
    dialog.addEventListener('keydown', event => {
      // There is one control in the preview; keep Tab and Shift+Tab on it.
      if (event.key === 'Tab') {
        event.preventDefault();
        close.focus();
      }
    });
    dialog.addEventListener('click', event => {
      if (event.target === dialog) dialog.close();
    });
    dialog.addEventListener('close', () => {
      document.documentElement.style.overflow = previousOverflow;
      trigger?.focus({ preventScroll: true });
      full.removeAttribute('src');
    });
  }

  // Retain both legacy full-image links and inline lightbox triggers on retry.
  if (article.dataset.variant === 'blogs') {
    article.querySelectorAll('.scholar-body__content img[src]').forEach(img => {
      const target = img.closest('a, .scholar-image-trigger') || img;
      let notice;
      function failed() {
        if (notice) return;
        notice = document.createElement('span');
        notice.className = 'scholar-image-error';
        // Keep the reading position stable while a missing screenshot recovers.
        const width = Number(img.getAttribute('width'));
        const height = Number(img.getAttribute('height'));
        if (width > 0 && height > 0) {
          notice.style.maxWidth = width + 'px';
          notice.style.aspectRatio = width + ' / ' + height;
        }
        const status = document.createElement('span');
        status.setAttribute('role', 'status');
        const retry = document.createElement('button');
        retry.type = 'button';
        retry.textContent = zh ? '重新加载' : 'Retry';
        function ready() {
          status.textContent = [img.alt, zh ? '图片暂时无法显示' : 'Image unavailable'].filter(Boolean).join(' · ');
          retry.removeAttribute('aria-disabled');
        }
        ready();
        retry.addEventListener('click', () => {
          if (retry.hasAttribute('aria-disabled')) return;
          retry.setAttribute('aria-disabled', 'true');
          status.textContent = zh ? '正在加载图片…' : 'Loading image…';
          // Hidden lazy images would otherwise wait indefinitely for visibility.
          img.loading = 'eager';
          // WebKit skips repeated assignments of the same failed source.
          const src = img.getAttribute('src');
          img.removeAttribute('src');
          img.setAttribute('src', src);
        });
        notice.append(status, retry);
        target.hidden = true;
        target.after(notice);
        img.addEventListener('error', ready);
        img.addEventListener('load', () => {
          img.removeEventListener('error', ready);
          target.hidden = false;
          if (document.activeElement === retry) target.focus({ preventScroll: true });
          notice.remove();
          notice = null;
        }, { once: true });
      }
      img.addEventListener('error', failed);
      if (img.complete && !img.naturalWidth) failed();
    });
  }

  /* ── Heading anchor links ── */
  const headings = document.querySelectorAll('.scholar-body__content h2[id], .scholar-body__content h3[id]');
  headings.forEach(h => {
    if (h.querySelector('.heading-anchor')) return;
    const a = document.createElement('a');
    a.className = 'heading-anchor';
    a.href = '#' + h.id;
    a.textContent = '#';
    a.title = zh ? '链接到此章节' : 'Link to this section';
    a.setAttribute('aria-label', a.title + ' · ' + h.textContent.trim());
    h.prepend(a);
  });
})();
