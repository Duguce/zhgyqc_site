import { sceneMemory } from './memory/state.mjs';
import { gallery } from './memory/prints.js';
import { library } from './papers.js';

export function furnish(catalog, memory, respond, reduced) {
  const refreshPapers = library(memory, respond);
  const book = document.querySelector('.book');
  const letter = document.querySelector('.letter');
  const room = document.querySelector('.room');
  const resume = document.querySelector('#journal .resume');
  const showPhotos = gallery(room,catalog.photos,link,reduced,deferUpdate);
  const leaf = room.querySelector('.page-turn');
  let lastReading, lastNote;
  function link(el, path, label) {
    if (el.getAttribute('href') !== path) el.href = path;
    if (el.getAttribute('aria-label') !== label) el.setAttribute('aria-label',label);
  }

  function markBook(reading) {
    const feather = book.querySelector('.bookmark');
    const cover = book.querySelector('.cover');
    const insert = reading && (reading.finished ? cover : feather);
    if (insert && !insert.src) {
      insert.src = insert.dataset.src;
      // Arrival has its own decode gate. Later changes retain the old
      // insert until the new artwork can be painted, even on a slow link.
      if (room.classList.contains('ready')) {
        insert.decode().then(update,update);
        return;
      }
    }
    if (insert && !insert.complete && room.classList.contains('ready')) return;
    lastReading = reading;
    const missing = insert?.complete && !insert.naturalWidth;
    feather.hidden = insert !== feather || missing;
    cover.hidden = insert !== cover || missing;
    if (resume) {
      resume.hidden = !reading;
      room.querySelector('.journal').classList.toggle('marked',!!reading);
    }
    if (reading) {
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
  }

  // Read the latest state once the camera, open dialog and page have
  // settled. Repeated storage events collapse into one pending refresh.
  function deferUpdate() {
    if (room.hasAttribute('data-moving')) {
      room.addEventListener('settled',update,{once:true});
      return true;
    }
    const dialog = document.querySelector('dialog[open]');
    if (dialog) {
      dialog.addEventListener('close',update,{once:true});
      return true;
    }
    return false;
  }

  function update() {
    if (deferUpdate()) return;
    const state = sceneMemory(catalog,memory);
    const {reading,note} = state;
    refreshPapers();
    if (reading?.path !== lastReading?.path || reading?.progress !== lastReading?.progress) {
      if (leaf.hidden) markBook(reading);
      else room.addEventListener('landed',update,{once:true});
    }
    if (catalog.moments && note !== lastNote) {
      lastNote = note;
      letter.hidden = false;
      for (const el of [letter,room.querySelector('.mail')]) {
        link(el,note?.path || catalog.moments.path,
          note ? 'Revisit · '+note.date+' · '+note.title : 'Explore Moments');
      }
      letter.querySelector('time').textContent = note?.date || '';
    }
    return showPhotos(state);
  }

  book.addEventListener('click', () => { if (!book.hasAttribute('href')) respond('study'); });
  book.addEventListener('keydown', e => {
    if (!book.hasAttribute('href') && ['Enter',' '].includes(e.key)) {
      e.preventDefault();
      book.click();
    }
  });
  window.addEventListener('storage', e => {
    if (!memory.changed(e.key)) return;
    if (room.classList.contains('ready')) update();
    else room.addEventListener('ready',update,{once:true});
  });
  window.addEventListener('pageshow', e => { if (e.persisted) update(); });
  return update();
}
