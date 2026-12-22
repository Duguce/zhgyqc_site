// Separate keys so activity on one page cannot overwrite another section.
// Never persist URLs, article text, image data, or the visitor's timeline.
const prefix = 'xiaoman.nest.v1.';
const id = value => typeof value === 'string' && value.length > 0 && value.length <= 256;
const ratio = value => Number.isFinite(value) && value >= 0 && value <= 1;

export function keepsakes(storage) {
  function read(name) {
    try { return JSON.parse(storage.getItem(prefix + name)); } catch { return null; }
  }
  function save(name, value) {
    try { storage.setItem(prefix + name, JSON.stringify(value)); return true; }
    catch { return false; }
  }
  function photos() {
    const items = read('photos');
    return Array.isArray(items) ? [...new Set(items.filter(id))].slice(0, 2) : [];
  }
  function book() {
    const item = read('blogs');
    if (!id(item?.id) || !ratio(item.progress)) return null;
    const {block, offset} = item;
    if (!Number.isSafeInteger(block) || block < 0 || !ratio(offset)) {
      return {id:item.id, progress:item.progress};
    }
    return {id:item.id, progress:item.progress, block, offset};
  }
  return {
    book, photos,
    age(key, now = Date.now()) {
      const stamp = read(key);
      return Number.isSafeInteger(stamp) && stamp > 0 && stamp <= now ? (now-stamp)/1000 : null;
    },
    stamp(key, now = Date.now()) {
      if (key === 'tea' || key === 'visit') return save(key, now);
      return false;
    },
    forget() {
      // Scope this to the study. Keep camera rolls, theme and lamp settings.
      try {
        for (const key of ['blogs','photos','moments','papers','lastPaper','visit','tea']) {
          storage.removeItem(prefix + key);
        }
        return true;
      } catch { return false; }
    },
    papers() {
      const items = read('papers');
      return Array.isArray(items) ? [...new Set(items.filter(id))] : [];
    },
    savePapers(items) {
      return save('papers', [...new Set(items.filter(id))]);
    },
    lastPaper() {
      const last = read('lastPaper');
      return id(last) ? last : null;
    },
    openPaper(entry) {
      if (id(entry)) save('lastPaper', entry);
    },
    moment() {
      const last = read('moments');
      return id(last) ? last : null;
    },
    bookmark(entry, position) {
      if (id(entry)) save('blogs', {id:entry, ...position});
    },
    letter(entry) {
      if (id(entry)) save('moments', entry);
    },
    print(entry) {
      if (!id(entry)) return;
      const recent = photos();
      if (entry !== recent[0]) save('photos', [entry, ...recent.filter(key => key !== entry)].slice(0, 2));
    },
    changed(key) { return key === null || key.startsWith(prefix); }
  };
}

export function localKeepsakes() {
  let storage;
  try { storage = window.localStorage; } catch { /* Private browsing. */ }
  return keepsakes(storage);
}
