import {canvas} from './scene.js';

// Serialize saves across camera sessions. A failed save must not block the next.
export let lastWrite;

export function saveFrame({grade,png,save},photo,print) {
  const thumb=canvas(360,240);
  thumb.getContext('2d').drawImage(grade(print,photo),0,0,360,240);
  const committing = Promise.all([png(print),png(thumb),lastWrite?.catch(()=>{})]).then(async ([blob,small])=>{
    photo.blob = blob;
    photo.thumb = small;
    return save(photo);
  });
  lastWrite = committing;
  return committing;
}
