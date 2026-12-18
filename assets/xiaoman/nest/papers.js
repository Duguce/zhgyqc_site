export function library(memory, respond) {
  const dialog = document.getElementById('papers');
  if (!dialog) return () => {};
  const folder = document.querySelector('.folder');
  const filter = dialog.querySelector('.filters button');
  const status = dialog.querySelector('[role=status]');
  const entries = [...dialog.querySelectorAll('article')];
  const known = new Set(entries.map(row => row.dataset.paper));
  const empty = dialog.querySelector('p');
  let saved, temporary = false, onlySaved = false;
  function paint() {
    const last = memory.lastPaper();
    folder.classList.toggle('filled', saved.size > 0);
    folder.classList.toggle('recent',known.has(last));
    document.querySelector('.binder').classList.toggle('saved',saved.size > 0);
    filter.setAttribute('aria-pressed', String(onlySaved));
    filter.querySelector('span').textContent = saved.size;
    empty.hidden = !onlySaved || saved.size > 0;
    for (const row of entries) {
      const key = row.dataset.paper;
      const marked = saved.has(key);
      row.querySelector('button').setAttribute('aria-pressed', String(marked));
      row.querySelector('em').hidden = last !== key;
      row.hidden = onlySaved && !marked;
    }
  }
  function sync() {
    if (!temporary) saved = new Set(memory.papers().filter(id => known.has(id)));
    paint();
  }
  folder.onclick = () => {
    respond('study', true);
    sync();
    dialog.showModal();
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
      if (!saved.delete(key)) saved.add(key);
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
  return sync;
}
