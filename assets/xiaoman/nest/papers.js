export function library(memory, respond) {
  const dialog = document.getElementById('papers');
  if (!dialog) return () => {};
  const folder = document.querySelector('.folder');
  const filter = dialog.querySelector('.filters button');
  const status = dialog.querySelector('[role=status]');
  const entries = [...dialog.querySelectorAll('article')];
  const known = new Set(entries.map(row => row.dataset.paper));
  const empty = dialog.querySelector('p');
  let saved, recent, temporary = false, onlySaved = false;
  function paint() {
    recent = memory.lastPaper();
    folder.classList.toggle('filled', saved.size > 0);
    folder.classList.toggle('recent',known.has(recent));
    document.querySelector('.binder').classList.toggle('saved',saved.size > 0);
    filter.setAttribute('aria-pressed', String(onlySaved));
    filter.querySelector('span').textContent = saved.size;
    empty.hidden = !onlySaved || saved.size > 0;
    for (const row of entries) {
      const key = row.dataset.paper;
      const marked = saved.has(key);
      row.querySelector('button').setAttribute('aria-pressed', String(marked));
      row.querySelector('em').hidden = recent !== key;
      row.hidden = onlySaved && !marked;
    }
  }
  function sync() {
    const next = temporary ? saved : new Set(memory.papers().filter(id => known.has(id)));
    if (saved?.size === next.size && recent === memory.lastPaper() &&
        [...next].every(key=>saved.has(key))) return;
    saved = next;
    paint();
  }
  folder.onclick = () => {
    respond('study', true);
    sync();
    dialog.showModal();
    const current = entries.find(row => !row.hidden && row.dataset.paper === recent);
    const list = empty.parentElement;
    list.scrollTop = current ? current.getBoundingClientRect().top - list.getBoundingClientRect().top + list.scrollTop : 0;
  };
  dialog.addEventListener('click', e => {
    if (e.target !== dialog) return;
    const r = dialog.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) dialog.close();
  });
  filter.onclick = () => {
    onlySaved = !onlySaved;
    paint();
    empty.parentElement.scrollTop = 0;
  };
  for (const row of entries) {
    const key = row.dataset.paper;
    row.querySelector('button').onclick = () => {
      // Another tab may have edited the list while this dialog was open.
      const remove = saved.has(key);
      if (!temporary) saved = new Set(memory.papers().filter(id=>known.has(id)));
      if (remove) saved.delete(key);
      else saved.add(key);
      temporary = !memory.savePapers([...saved]);
      status.textContent = temporary ? 'Storage unavailable · this visit only' : 'Saved on this device';
      paint();
      if (row.hidden) filter.focus();
    };
    row.querySelectorAll('a').forEach(link => {
      link.addEventListener('click', () => {
        memory.openPaper(key);
        paint();
      });
    });
  }
  sync.clear = () => {
    temporary = onlySaved = false;
    saved = new Set();
    status.textContent = 'Saved on this device';
    paint();
  };
  return sync;
}
