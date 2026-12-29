const clamp = n => Math.min(1, Math.max(0, n));

// Use the block crossing the reading line so a different screen width or
// font size doesn't turn a pixel bookmark into a different paragraph.
export function trackReading(memory, entry) {
  const body = document.querySelector('.scholar-body__content');
  const end = body?.querySelector('.scholar-lastupdate');
  if (!end) return;
  const children = [...body.children];
  const blocks = children.slice(0, children.indexOf(end));
  // Include margins between paragraphs in the offsets.
  const bounds = i => {
    const top = blocks[i].getBoundingClientRect().top;
    const next = (blocks[i+1] || end).getBoundingClientRect().top;
    return {top, height:Math.max(1,next-top)};
  };
  const line = () => innerHeight * .3;
  const distance = () => end.getBoundingClientRect().top + scrollY - innerHeight;
  let timer, restoring = false, dirty = false;

  function save() {
    if (restoring || !dirty) return;
    dirty = false;
    clearTimeout(timer);
    const total = distance();
    const progress = total <= 1 || scrollY >= total - 2 ? 1 : clamp(scrollY / total);
    // A stray visit or a small scroll near the title should not erase
    // an unfinished bookmark. Once reading starts, track backtracking too.
    if (!started && scrollY < Math.min(96, Math.max(1, total))) return;
    started = true;
    const position = {progress};
    if (progress > 0 && progress < 1) {
      let block = blocks.length - 1;
      while (block >= 0 && blocks[block].getBoundingClientRect().top > line()) block--;
      if (block >= 0) {
        const rect = bounds(block);
        position.block = block;
        position.offset = clamp((line() - rect.top) / rect.height);
      }
    }
    memory.bookmark(entry, position);
  }
  function schedule() {
    if (restoring || body.hasAttribute('data-search-visit')) return;
    dirty = true;
    clearTimeout(timer);
    timer = setTimeout(save, 240);
  }
  window.addEventListener('scroll', schedule, {passive:true});
  window.addEventListener('pagehide', save);
  document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });

  const saved = memory.book();
  let started = false;
  if (location.hash === '#xiaoman-resume') {
    history.replaceState(history.state, '', location.pathname + location.search);
    if (saved?.id === entry && saved.progress > 0 && saved.progress < 1) {
      restoring = true;
      function align() {
        if (!restoring) return;
        const rect = blocks[saved.block] && bounds(saved.block);
        const top = rect ? scrollY + rect.top + rect.height * saved.offset - line()
          : saved.progress * distance();
        window.scrollTo({top, behavior:'instant'});
      }
      // Correct layout shifts during font/image loading, yielding immediately
      // when the reader takes control.
      const observer = new ResizeObserver(align);
      const stop = new AbortController();
      function finish() {
        restoring = false;
        observer.disconnect();
        stop.abort();
      }
      for (const event of ['wheel','pointerdown','touchstart','keydown','pagehide']) {
        window.addEventListener(event, finish, {passive:true, signal:stop.signal});
      }
      observer.observe(body);
      align();
      document.fonts.ready.then(align);
      setTimeout(finish, 1800);
    }
  }
  // A short post may already fit on screen. Give the reader time to
  // leave before treating a visible, full article as complete.
  if (distance() <= 1) setTimeout(() => {
    if (!document.hidden && !body.hasAttribute('data-search-visit') && distance() <= 1) {
      started = dirty = true;
      save();
    }
  }, 8000);
  return save;
}
