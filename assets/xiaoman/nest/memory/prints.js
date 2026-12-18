// Keep both frames, the print under the camera and their links in sync.
// Only the initial pair uses the hidden images started by the inline boot.
export function gallery(room, photos, link, reduced, deferUpdate) {
  if (!photos) return () => {};
  const frames = [...room.querySelectorAll('.print')];
  const cameras = [room.querySelector('.desk-camera'),room.querySelector('.camera')];
  let snapshot = room.querySelector('.snapshot');
  let current;

  async function develop(print, previous) {
    if (!print) return null;
    const same = previous.getAttribute('src') === print.src;
    if (same && previous.naturalWidth && !previous.hidden) return previous;
    const image = same ? previous : new Image();
    image.alt = '';
    image.style.objectPosition = print.focus || 'center';
    if (!same) image.src = print.src;
    try {
      await image.decode();
      return image;
    } catch { return null; }
  }

  function mount(old, image) {
    if (image.hidden) image.hidden = false;
    if (old === image) return;
    old.replaceWith(image);
    if (room.classList.contains('ready') && !reduced.matches) {
      image.animate([{opacity:.72},{opacity:1}],{duration:340,easing:'ease-out'});
    }
  }

  function display(prints, images, next) {
    const first = prints[0];
    for (const camera of cameras) {
      link(camera,new URL(first?.path || photos.path,location.href).href,
        first ? 'View photo · '+first.alt : 'Explore the photo wall');
    }
    frames.forEach((frame,i)=>{
      const image = images[i];
      const old = frame.querySelector('img');
      if (!image) {
        if (frame === document.activeElement) cameras[0].focus({preventScroll:true});
        frame.hidden = true;
        frame.removeAttribute('href');
        frame.classList.remove('mounted');
        old.removeAttribute('src');
        return;
      }
      link(frame,prints[i].path,'View photo · '+prints[i].alt);
      mount(old,image);
      frame.hidden = false;
      frame.classList.add('mounted');
    });
    if (next && images[0]) {
      if (next !== snapshot) next.className = 'snapshot';
      mount(snapshot,next);
      snapshot = next;
    } else {
      snapshot.hidden = true;
      snapshot.removeAttribute('src');
    }
  }

  return ({prints,snapshot:photo}) => {
    const key = JSON.stringify([photo?.path,...prints.map(p=>p.path)]);
    if (current?.key === key) {
      current.commit?.();
      return current.ready;
    }
    const request = current = {key};
    const pending = frames.map((frame,i)=>develop(prints[i],frame.querySelector('img')));
    pending.push(develop(photo,snapshot));
    request.ready = Promise.all(pending).then(images => {
      if (current !== request) return;
      // A late decode may finish mid-dolly. At rest, recheck the latest
      // selection before committing the images and their link targets.
      request.commit = () => {
        display(prints,images,images[frames.length]);
        request.commit = null;
      };
      if (!deferUpdate()) request.commit();
    });
    return request.ready;
  };
}
