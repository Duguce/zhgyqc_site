import {sequence,roll} from './roll.mjs';
import {cell,display} from './display.js';

const layout = JSON.parse(FILM);
const frames = new Map(layout.frames.map(frame=>[frame.id,frame]));

export function gallery(panel,photos,reduced,update,putDown) {
  const lcd = display();
  const output = panel.querySelector('output');
  let ids, index, image, mode, selection, previous, failed, alpha, timer;
  let page = -1, opening = -1;
  const images = new Map();
  const id = () => ids[index];
  const url = () => new URL(photos.path+'#'+encodeURIComponent(id()),location.href);
  const number = n => String(n).padStart(2,'0');

  function paint() {
    const visible = mode==='album' ? ids.slice(page,page+6).map(key=>images.get(key)?.image) : [];
    update(lcd.paint({mode,image,alpha,images:visible,slot:index-page,
      count:number(index+1)+' / '+number(ids.length),meta:frames.get(id()),title:photos.items[id()].alt,failed}));
  }
  function render() {
    clearTimeout(timer);
    const title = photos.items[id()].alt;
    panel.dataset.mode = mode;
    panel.dataset.photo = id();
    panel.dataset.number = index+1;
    output.value = failed ? 'Photo unavailable. Try again.' :
      mode+', '+(index+1)+' of '+ids.length+'. '+title;
    alpha = 1;
    paint();
    if (mode!=='single' && !failed) return;
    timer = setTimeout(function fade() {
      failed = false;
      alpha = reduced.matches ? 0 : Math.max(0,alpha-.2);
      paint();
      if (alpha>0) timer = setTimeout(fade,40);
    },2500);
  }
  function load(key) {
    if (images.has(key)) return images.get(key).ready;
    const entry = {};
    const img = new Image();
    img.src = photos.items[key].src;
    entry.ready = img.decode().then(()=>entry.image=img).catch(error=>{
      if (images.get(key)===entry) images.delete(key);
      throw error;
    });
    images.set(key,entry);
    return entry.ready;
  }
  // Discard off-page thumbnails. Late decodes cannot paint a different
  // page, a new session, or a screen that has already been put away.
  function populate() {
    page = index-index%6;
    const keys = ids.slice(page,page+6);
    for (const key of images.keys()) if (!keys.includes(key)) images.delete(key);
    for (const key of keys) {
      if (images.has(key)) continue;
      const ready = load(key);
      ready.then(()=>{
        if (mode==='album' && images.get(key)?.ready===ready) paint();
      },()=>{});
    }
  }
  function show(n,next,error) {
    index = n;
    if (n===opening && !error) mode = 'single';
    opening = -1;
    failed = !!error;
    if (next) image = next;
    if (mode==='album' && index-index%6!==page) populate();
    if (mode!=='album') for (const key of images.keys()) if (key!==id()) images.delete(key);
    render();
  }
  function start(initial,hash) {
    ids = sequence(layout,matchMedia('(orientation:portrait)').matches);
    index = ids.indexOf(decodeURIComponent(hash.slice(1)));
    if (index<0 || !initial?.naturalWidth) return false;
    image = initial;
    images.set(id(),{image,ready:Promise.resolve(image)});
    mode = 'single';
    selection = roll(ids,id(),load,show);
    show(index);
    return true;
  }
  function change(next) {
    selection.cancel();
    selection = roll(ids,id(),load,show);
    mode = next;
    if (mode==='album') populate();
    else page = -1;
    show(index);
  }
  function press(key,hit) {
    if (key==='back' && (!selection || mode==='single')) return putDown();
    if (!selection) return;
    switch (key) {
      case 'album': return change(mode==='album' ? 'single' : 'album');
      case 'info':
        if (mode==='info') return change(previous);
        previous = mode;
        return change('info');
      case 'back': return change(mode==='info' ? previous : 'single');
      case 'project': return putDown(url());
      case 'display':
      case 'ok':
        if (mode==='album') {
          if (key==='ok') return change('single');
          const slot = cell(hit.u,hit.v);
          if (slot<0 || page+slot>=ids.length) return;
          // A tapped thumbnail may still be decoding. Select it by
          // absolute slot, independent of pending wheel detents.
          selection.cancel();
          selection = roll(ids,id(),load,show);
          opening = page+slot;
          return selection.step(opening-index);
        }
        if (mode==='info' && frames.get(id()).moment)
          return putDown(new URL(frames.get(id()).moment,location.href));
        return putDown(url());
    }
  }
  function cancel() {
    clearTimeout(timer);
    selection?.cancel();
    selection = image = mode = null;
    images.clear();
    page = opening = -1;
    delete panel.dataset.mode;
    delete panel.dataset.number;
    delete panel.dataset.photo;
    output.value = '';
  }
  function step(delta) {
    opening = -1;
    selection?.step(delta);
  }
  function select(hash) {
    const n = ids.indexOf(decodeURIComponent(hash.slice(1)));
    if (n>=0) step(n-index);
  }
  return {start,press,cancel,step,select};
}
