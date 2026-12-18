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
  const item = (section, id) => {
    const items = catalog[section]?.items;
    return items && Object.hasOwn(items, id) ? items[id] : null;
  };
  function label(el, text) {
    el.setAttribute('aria-label', text);
  }

  function update() {
    refreshPapers();
    const mark = memory.book();
    const post = item('blogs', mark?.id);
    const finished = post && mark.progress === 1;
    book.querySelector('.bookmark').hidden = !post || finished;
    book.querySelector('.cover').hidden = !finished;
    if (post) {
      const insert = book.querySelector(finished ? '.cover' : '.bookmark');
      if (!insert.src) insert.src = insert.dataset.src;
      book.href = post.path + (finished ? '' : '#xiaoman-resume');
      book.removeAttribute('role');
      const percent = Math.min(99,Math.round(mark.progress * 100));
      book.querySelector('.bookmark').style.left = (14 + 32*mark.progress) + '%';
      label(book, (finished ? 'Read again' : 'Continue reading · ' + percent + '%') + ' · ' + post.title);
    } else {
      book.removeAttribute('href');
      book.setAttribute('role', 'button');
      label(book, 'Read with Xiaoman');
    }

    if (catalog.moments) {
      const note = item('moments', memory.moment());
      letter.hidden = false;
      letter.href = note?.path || catalog.moments.path;
      letter.querySelector('time').textContent = note?.date || '';
      letter.classList.toggle('sealed', !!note);
      label(letter, note ? 'Revisit · ' + note.date + ' · ' + note.title : 'Explore Moments');
    }
    if (catalog.photos) {
      // With empty history keep a pair of gallery prints on the wall.
      const ids = [...new Set([...memory.photos(), ...catalog.photos.featured])]
        .filter(id => item('photos', id));
      frames.forEach((frame, i) => {
        const photo = item('photos', ids[i]);
        const img = frame.querySelector('img');
        frame.hidden = !photo;
        frame.href = catalog.photos.path + (photo ? '#' + encodeURIComponent(ids[i]) : '');
        label(frame, photo ? 'View photo · ' + photo.alt : 'Explore the photo wall');
        if (i === 0) {
          camera.href = frame.href;
          label(camera, frame.getAttribute('aria-label'));
        }
        if (!photo) {
          img.hidden = true;
          img.removeAttribute('src');
          frame.classList.remove('mounted');
        } else if (img.getAttribute('src') !== photo.src) {
          img.hidden = true;
          frame.classList.remove('mounted');
          img.style.objectPosition = photo.focus || 'center';
          img.onload = () => {
            img.hidden = false;
            frame.classList.add('mounted');
          };
          img.onerror = () => {
            img.hidden = true;
            frame.hidden = true;
            frame.classList.remove('mounted');
          };
          img.src = photo.src;
        }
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
  // A quiet glance before a visitor opens a memento. Never delay navigation.
  for (const [object, action] of [[book,'study'],[letter,'inspect'],...frames.map(f => [f,'scan'])]) {
    let timer;
    object.addEventListener('pointerenter', e => {
      if (e.pointerType === 'mouse' && matchMedia('(prefers-reduced-motion: no-preference)').matches) {
        timer = setTimeout(() => {
          if (!document.querySelector('dialog[open]')) respond(action, true);
        }, 450);
      }
    });
    object.addEventListener('pointerleave', () => clearTimeout(timer));
  }
  // One transient caption, outside the moving scene. No permanent hotspots.
  const caption = document.querySelector('.caption');
  for (const object of document.querySelectorAll('.scenery a,.scenery button,.remote a,.remote button')) {
    const show = () => {
      caption.textContent = object.dataset.hint || object.getAttribute('aria-label');
    };
    const hide = () => { caption.textContent = ''; };
    object.addEventListener('focus', () => { if (object.matches(':focus-visible')) show(); });
    object.addEventListener('blur', hide);
    object.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') show(); });
    object.addEventListener('pointerleave', hide);
    object.addEventListener('click', hide);
  }
  window.addEventListener('storage', e => { if (memory.changed(e.key)) update(); });
  window.addEventListener('pageshow', e => { if (e.persisted) update(); });
  update();
}
