// Only the current build supplies URLs. Featured prints fill empty wall
// slots but never count as a visit or put a print under the camera.
export function photoSelection(photos,memory) {
  const known = id => photos && Object.hasOwn(photos.items,id);
  const recent = memory.photos().filter(known);
  const ids = [...new Set([...recent,...(photos?.featured || [])])].filter(known).slice(0,2);
  const prints = ids.map(id=>({...photos.items[id],path:photos.path+'#'+encodeURIComponent(id)}));
  return {prints,snapshot:recent.length ? prints[0] : null};
}

export function sceneMemory(catalog, memory) {
  function item(section, id) {
    const items = catalog[section]?.items;
    return items && id && Object.hasOwn(items,id) ? items[id] : null;
  }
  const mark = memory.book();
  const post = item('blogs',mark?.id);
  const note = item('moments',memory.moment());
  const finished = post && mark.progress === 1;
  const percent = post && Math.min(99,Math.round(mark.progress*100));
  return {
    reading:post && {
      progress:mark.progress, finished,
      path:post.path + (finished ? '' : '#xiaoman-resume'),
      label:(finished ? 'Read again' : 'Continue reading · '+percent+'%')+' · '+post.title
    },
    note, ...photoSelection(catalog.photos,memory)
  };
}
