// Only the current build supplies URLs. Featured prints fill empty wall
// slots but never count as a visit or put a print under the camera.
export function sceneMemory(catalog, memory) {
  function item(section, id) {
    const items = catalog[section]?.items;
    return items && id && Object.hasOwn(items,id) ? items[id] : null;
  }
  const mark = memory.book();
  const post = item('blogs',mark?.id);
  const note = item('moments',memory.moment());
  const recent = memory.photos().filter(id => item('photos',id));
  const prints = [...new Set([...recent,...(catalog.photos?.featured || [])])]
    .filter(id => item('photos',id)).slice(0,2)
    .map(id => ({...item('photos',id), path:catalog.photos.path+'#'+encodeURIComponent(id)}));
  const finished = post && mark.progress === 1;
  const percent = post && Math.min(99,Math.round(mark.progress*100));
  return {
    reading:post && {
      progress:mark.progress, finished,
      path:post.path + (finished ? '' : '#xiaoman-resume'),
      label:(finished ? 'Read again' : 'Continue reading · '+percent+'%')+' · '+post.title
    },
    note, prints, snapshot:recent.length ? prints[0] : null
  };
}
