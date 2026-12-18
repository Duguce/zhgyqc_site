import { sceneMemory } from './memory/state.mjs';
import { library } from './papers.js';
import { localKeepsakes } from '../core/keepsakes.mjs';

export function furnish(respond) {
  const memory = localKeepsakes();
  const refreshPapers = library(memory, respond);
  const catalog = JSON.parse(document.getElementById('catalog').textContent);
  const book = document.querySelector('.book');
  const letter = document.querySelector('.letter');
  const camera = document.querySelector('.desk-camera');
  const frames = [...document.querySelectorAll('.print')];
  const room = document.querySelector('.room');
  const resume = document.querySelector('#journal .resume');
  const snapshot = room.querySelector('.snapshot');
  function link(el, path, label) {
    el.href = path;
    el.setAttribute('aria-label',label);
  }

  function update() {
    if (room.hasAttribute('data-moving')) {
      room.addEventListener('settled',update,{once:true});
      return;
    }
    refreshPapers();
    const {reading, note, prints, snapshot:photo} = sceneMemory(catalog,memory);
    const feather = book.querySelector('.bookmark');
    const cover = book.querySelector('.cover');
    feather.hidden = !reading || reading.finished;
    cover.hidden = !reading?.finished;
    if (resume) {
      resume.hidden = !reading;
      room.querySelector('.journal').classList.toggle('marked',!!reading);
    }
    if (reading) {
      const insert = reading.finished ? cover : feather;
      if (!insert.src) insert.src = insert.dataset.src;
      feather.style.left = (8 + 51*reading.progress) + '%';
      link(book,reading.path,reading.label);
      book.removeAttribute('role');
      resume.href = reading.path;
      resume.textContent = reading.label;
    } else {
      resume?.removeAttribute('href');
      book.removeAttribute('href');
      book.setAttribute('role','button');
      book.setAttribute('aria-label','Read with Xiaoman');
    }

    if (catalog.moments) {
      letter.hidden = false;
      for (const el of [letter,room.querySelector('.mail')]) {
        link(el,note?.path || catalog.moments.path,
          note ? 'Revisit · '+note.date+' · '+note.title : 'Explore Moments');
      }
      letter.querySelector('time').textContent = note?.date || '';
    }
    if (catalog.photos) {
      const first = prints[0];
      for (const el of [camera,room.querySelector('.camera')]) {
        link(el,new URL(first?.path || catalog.photos.path,location.href).href,first ? 'View photo · '+first.alt : 'Explore the photo wall');
      }
      if (!photo) snapshot.hidden = true;
      frames.forEach((frame,i) => {
        const print = prints[i];
        const img = frame.querySelector('img');
        frame.hidden = !print;
        if (!print) {
          frame.removeAttribute('href');
          img.removeAttribute('src');
          return;
        }
        link(frame,print.path,'View photo · '+print.alt);
        function mount() {
          frame.classList.add('mounted');
          img.hidden = false;
          if (!i && photo) {
            if (snapshot.src !== img.src) snapshot.src = img.src;
            snapshot.style.objectPosition = img.style.objectPosition;
            snapshot.hidden = false;
          }
        }
        img.onload = mount;
        if (img.getAttribute('src') === print.src && img.naturalWidth) {
          mount();
          return;
        }
        if (!i) snapshot.hidden = true;
        img.hidden = true;
        frame.classList.remove('mounted');
        img.style.objectPosition = print.focus || 'center';
        img.onerror = () => { frame.hidden = true; };
        img.src = print.src;
      });
    }
  }

  book.addEventListener('click', () => { if (!book.hasAttribute('href')) respond('study'); });
  book.addEventListener('keydown', e => {
    if (!book.hasAttribute('href') && ['Enter',' '].includes(e.key)) {
      e.preventDefault();
      book.click();
    }
  });
  window.addEventListener('storage', e => { if (memory.changed(e.key)) update(); });
  window.addEventListener('pageshow', e => { if (e.persisted) update(); });
  update();
  return catalog;
}
