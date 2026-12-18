import {sequence,roll} from './roll.mjs';

export function gallery(panel,photos,layout,advance) {
  const button = panel.querySelector('.playback');
  const link = panel.querySelector('.view-photo');
  const controls = document.createElement('div');
  controls.className = 'roll';
  controls.hidden = true;
  controls.innerHTML = '<button aria-label="Previous photo" aria-keyshortcuts="PageUp">‹</button>'+
    '<output aria-live="polite"></output><button aria-label="Next photo" aria-keyshortcuts="PageDown">›</button>';
  button.before(controls);
  const position = controls.querySelector('output');
  let selection, pending;
  const [prev,next] = controls.querySelectorAll('button');

  function start(initial,update) {
    const ids = sequence(layout,matchMedia('(orientation:portrait)').matches);
    const first = decodeURIComponent(link.hash.slice(1));
    if (!ids.includes(first) || ids.length < 2) return;
    function load(id) {
      if (id === first) return initial;
      const image = pending = new Image();
      image.src = photos.items[id].src;
      return image.decode().then(()=>image);
    }
    function show(index,image,failed) {
      const id = ids[index];
      pending = null;
      controls.removeAttribute('aria-busy');
      position.textContent = String(index+1).padStart(2,'0')+' / '+ids.length;
      position.setAttribute('aria-label',failed ? 'Photo unavailable. Try again.' : photos.items[id].alt);
      controls.toggleAttribute('data-failed',!!failed);
      link.hash = encodeURIComponent(id);
      if (image) update(image);
    }
    selection = roll(ids,first,load,show);
    show(ids.indexOf(first));
  }
  function step(delta) {
    if (controls.hidden) return;
    if (pending) pending.removeAttribute('src');
    controls.setAttribute('aria-busy','true');
    selection.step(delta);
  }
  prev.onclick = () => advance(-1);
  next.onclick = () => advance(1);
  function visible(value) {
    const hide = !selection || !value;
    if (controls.hidden !== hide) controls.hidden = hide;
  }
  function cancel() {
    selection?.cancel();
    selection = null;
    pending?.removeAttribute('src');
    pending = null;
  }
  return {start,cancel,step,visible};
}
