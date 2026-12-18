import { advance, travelPose } from './travel.mjs';

// Loaded on the first approach. All controls use the live room's records.
const room = document.querySelector('.room');
const desk = document.getElementById('desk');
const exit = document.getElementById('exit');
const pet = document.getElementById('resident');
const floor = room.querySelector('.floor');
const remote = room.querySelector('.remote');
const scenery = room.querySelector('.scenery');
const branch = document.querySelector('.bough');
const reduced = matchMedia('(prefers-reduced-motion: reduce), (forced-colors: active)');
let styled, wired, seated = false;
let frame, position = 0, speed = 0, stay;

function stylesheet(url) {
  if (!styled) styled = new Promise((resolve,reject) => {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = url;
    link.onload = resolve;
    link.onerror = () => {
      link.remove();
      styled = null;
      reject(new Error('Desk style unavailable'));
    };
    document.head.append(link);
  });
  return styled;
}

// The two resolutions have identical registration. Keep the original
// visible while decoding, and reuse the sharper surface on the way back.
async function compose(sit, signal) {
  const surfaces = room.querySelectorAll('.surface');
  const src = sit.dataset.surface;
  if (surfaces[0].getAttribute('src') === src) return;
  const image = new Image();
  image.src = src;
  await image.decode();
  if (!signal.aborted) for (const layer of surfaces) layer.src = src;
}

// One reversible timeline drives every depth plane. Interruptions change
// direction without restarting the easing curve or duplicating Xiaoman.
function travel(forward) {
  cancelAnimationFrame(frame);
  seated = forward;
  desk.hidden = false;
  room.setAttribute('data-moving','');
  for (const layer of [desk,remote,scenery,floor]) layer.inert = true;
  const perch = desk.querySelector('.perch-at-desk');
  // Lock the decision for a round trip, even if the camera reverses.
  if (position === 0 && forward) {
    stay = pet.classList.contains('resting') || pet.dataset.spot === 'bed' ||
      ['gate','bed'].includes(pet.dataset.walk) || pet.dataset.spot === 'gate';
    floor.classList.toggle('crossing',!stay);
  }
  let last = performance.now();
  function tick(now) {
    const dt = Math.min(64, Math.max(0,now-last));
    last = now;
    if (reduced.matches) position = +forward;
    else ({position,speed} = advance(position,speed,forward,dt));
    const pose = travelPose(position);
    room.style.setProperty('--push',pose.push);
    room.style.setProperty('--background-push',pose.background);
    branch.style.setProperty('--push',pose.push);
    if (!stay) {
      const parent = position >= .52 ? perch : floor;
      if (pet.parentElement !== parent) {
        parent.append(pet);
        pet.classList.toggle('at-desk',parent === perch);
      }
      if (parent === floor) {
        floor.style.setProperty('--run',pose.run);
        floor.style.setProperty('--vault',pose.vault);
        floor.style.setProperty('--occlude',pose.occlude);
      } else {
        perch.style.setProperty('--peek',pose.peek);
        perch.style.setProperty('--left-paw',pose.left);
        perch.style.setProperty('--right-paw',pose.right);
      }
      pet.dispatchEvent(new CustomEvent('crossing',{detail:
        position > 0 && position < 1 ? {...pose,facing:Math.max(-1,Math.min(1,speed*1580))} : null}));
    }
    if (position !== +forward) {
      frame = requestAnimationFrame(tick);
      return;
    }
    speed = 0;
    room.removeAttribute('data-moving');
    document.documentElement.classList.toggle('seated',forward);
    desk.inert = !forward;
    desk.hidden = !forward;
    for (const layer of [remote,scenery,floor]) layer.inert = forward;
    if (!forward) {
      floor.classList.remove('crossing');
      document.getElementById('sit').focus({preventScroll:true});
    }
    room.dispatchEvent(new Event('settled'));
  }
  tick(last);
}

function connectObjects() {
  const catalog = JSON.parse(document.getElementById('catalog').textContent);
  const lamp = room.querySelector('.lamp');
  const folder = room.querySelector('.folder');
  const book = room.querySelector('.book');
  const journal = document.getElementById('journal');
  const binder = desk.querySelector('.binder');
  const taskLight = desk.querySelector('.task-light');
  const mail = desk.querySelector('.mail');
  const camera = desk.querySelector('.camera');
  const hint = desk.querySelector('.desk-caption');
  const tea = desk.querySelector('.tea');
  let clearHint;
  function announce(text) {
    clearTimeout(clearHint);
    hint.textContent = text;
    clearHint = setTimeout(() => { hint.textContent = ''; }, 1800);
  }
  const label = (el,text) => el.setAttribute('aria-label',text);
  const sync = () => {
    taskLight.setAttribute('aria-pressed',lamp.getAttribute('aria-pressed'));
    label(taskLight,lamp.dataset.hint);
    binder?.classList.toggle('saved',folder.classList.contains('filled'));
    if (mail) {
      const letter = room.querySelector('.letter');
      mail.href = letter.href;
      label(mail,letter.getAttribute('aria-label'));
    }
    if (camera) {
      const print = room.querySelector('.desk-camera');
      camera.href = print.getAttribute('href') || catalog.photos.path;
      label(camera,print.getAttribute('aria-label') || 'Photo wall');
    }
    if (journal) {
      const resume = journal.querySelector('.resume');
      resume.hidden = !book.hasAttribute('href');
      resume.textContent = book.getAttribute('aria-label');
      if (!resume.hidden) resume.href = book.href;
      desk.querySelector('.journal').classList.toggle('marked',!resume.hidden);
    }
  };
  if (journal) {
    const list = journal.querySelector('ul');
    const posts = Object.values(catalog.blogs.items).sort((a,b)=>b.date.localeCompare(a.date));
    for (const post of posts.slice(0,5)) {
      const li = document.createElement('li');
      const link = document.createElement('a');
      const date = document.createElement('time');
      date.textContent = post.date;
      link.href = post.path;
      link.textContent = post.title;
      li.append(date,link);
      list.append(li);
    }
    desk.querySelector('.journal').onclick = () => {
      sync();
      journal.showModal();
      journal.scrollTop = 0;
    };
    journal.onclick = e => {
      if (e.target !== journal) return;
      const r = journal.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) journal.close();
    };
  }
  if (binder) binder.onclick = () => folder.click();
  taskLight.onclick = () => {
    lamp.click();
    sync();
    announce(lamp.getAttribute('aria-pressed') === 'true' ? 'Lamp on' : 'Lamp off');
  };
  tea.onclick = () => {
    tea.classList.remove('steeping');
    void tea.offsetWidth;
    tea.classList.add('steeping');
    announce('A quiet moment');
    desk.dispatchEvent(new Event('tea'));
  };
  for (const el of desk.querySelectorAll('a,button')) {
    const show = () => { clearTimeout(clearHint); hint.textContent = el.getAttribute('aria-label'); };
    const hide = () => { clearTimeout(clearHint); hint.textContent = ''; };
    el.onpointerenter = e => { if (e.pointerType === 'mouse') show(); };
    el.onfocus = () => { if (el.matches(':focus-visible')) show(); };
    el.onblur = hide;
    el.onpointerleave = e => { if (e.pointerType === 'mouse') hide(); };
    el.addEventListener('click',hide,true);
  }
  const observer = new MutationObserver(sync);
  for (const el of room.querySelectorAll('.book,.lamp,.letter,.folder,.desk-camera')) {
    observer.observe(el,{attributes:true});
  }
  sync();
}

function wire(sit) {
  const title = exit.title;
  const original = exit.getAttribute('aria-label');
  function leave() {
    document.querySelector('dialog[open]')?.close();
    travel(false);
    exit.title = title;
    exit.setAttribute('aria-label',original);
    sit.setAttribute('aria-expanded','false');
    desk.querySelector('.desk-caption').textContent = '';
  }
  exit.addEventListener('click', e => {
    if (!seated && !room.hasAttribute('data-moving')) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (!seated) return;
    leave();
    if (history.state?.desk) history.back();
    else history.replaceState(history.state,'',location.pathname + location.search);
  },true);
  window.addEventListener('popstate', () => {
    if (location.hash !== '#desk' && seated) leave();
  });
  const paws = document.getElementById('desk-paws');
  pet.shadowRoot.querySelector('.perch').append(paws.content);
  connectObjects();
  wired = true;
}

export async function enter(sit, signal) {
  await Promise.all([stylesheet(sit.dataset.style), compose(sit,signal)]);
  if (signal.aborted || seated || document.querySelector('dialog[open]')) return;
  if (!wired) wire(sit);
  if (location.hash !== '#desk') history.pushState({...history.state,desk:true},'','#desk');
  sit.setAttribute('aria-expanded','true');
  travel(true);
  exit.setAttribute('aria-label','Back to room');
  exit.title = 'Back to room (Esc)';
  exit.focus({preventScroll:true});
}
