import { deskReactions } from './reactions.mjs';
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
const bench = room.querySelector('.workbench');
const table = desk.querySelector('.table');
// The two planes are laid out at the endpoints during travel. Measure
// their responsive pitch only at entry and when the viewport changes.
function project() {
  if (!room.hasAttribute('data-moving')) return;
  const near = parseFloat(getComputedStyle(bench).height);
  const wide = parseFloat(getComputedStyle(table).height);
  if (wide && near) bench.style.setProperty('--pitch-ratio',wide/near);
}
const resize = new ResizeObserver(project);
resize.observe(room);
const reduced = matchMedia('(prefers-reduced-motion: reduce), (forced-colors: active)');
let wired, seated = false;
let frame, position = 0, speed = 0, stay;
let lastTick;
document.addEventListener('visibilitychange', () => { lastTick = undefined; });

// One reversible timeline drives every depth plane. Interruptions change
// direction without restarting the easing curve or duplicating Xiaoman.
function travel(forward, restore = false) {
  cancelAnimationFrame(frame);
  seated = forward;
  desk.hidden = false;
  const reversing = room.hasAttribute('data-moving');
  room.dataset.moving = forward ? 'approaching' : 'leaving';
  if (!reversing && !restore && !reduced.matches) project();
  for (const layer of [desk,remote,scenery,floor]) layer.inert = true;
  const perch = desk.querySelector('.perch-at-desk');
  // Lock the decision for a round trip, even if the camera reverses.
  if (position === 0 && forward) {
    stay = pet.classList.contains('resting') || pet.dataset.spot === 'bed' ||
      ['gate','bed'].includes(pet.dataset.walk) || pet.dataset.spot === 'gate';
    floor.classList.toggle('crossing',!stay);
  }
  function tick(now) {
    // A slow paint must never fast-forward the camera through the rail.
    const dt = document.hidden || lastTick == null ? 0 : Math.min(32, Math.max(0,now-lastTick));
    lastTick = now;
    if (restore || reduced.matches) position = +forward;
    else ({position,speed} = advance(position,speed,forward,dt));
    const pose = travelPose(position);
    const push = String(pose.push);
    if (room.style.getPropertyValue('--push') !== push) {
      room.style.setProperty('--push',push);
      room.style.setProperty('--background-push',pose.background);
      branch.style.setProperty('--push',push);
    }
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
  // Apply the current pose synchronously, then start the clock at the
  // first paint. Decode and initial compositing time are not travel time.
  lastTick = undefined;
  tick();
}

function connectObjects({catalog,pet:resident}) {
  const lamp = room.querySelector('.lamp');
  const folder = room.querySelector('.folder');
  const journal = document.getElementById('journal');
  const binder = desk.querySelector('.binder');
  const taskLight = desk.querySelector('.task-light');
  const hint = desk.querySelector('.desk-caption');
  const tea = desk.querySelector('.tea');
  const react = deskReactions(desk,resident,reduced,pet);
  let clearHint;
  const vapour = room.querySelector('.vapour');
  const cool = () => vapour.classList.remove('steeping');
  vapour.firstElementChild.addEventListener('animationend',cool);
  reduced.addEventListener('change',cool);
  function announce(text) {
    clearTimeout(clearHint);
    hint.textContent = text;
    clearHint = setTimeout(() => { hint.textContent = ''; }, 1800);
  }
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
    const lit = lamp.getAttribute('aria-pressed') === 'true';
    announce(lit ? 'Lamp on' : 'Lamp off');
    react(lit ? 'on' : 'off');
  };
  tea.onclick = () => {
    if (!reduced.matches) vapour.classList.add('steeping');
    announce('A quiet moment');
    react('tea');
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
}

function wire(sit,scene) {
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
  const paws = document.createElement('template');
  paws.innerHTML = PAWS;
  pet.shadowRoot.querySelector('.perch').append(paws.content);
  connectObjects(scene);
  wired = true;
}

export function enter(sit, scene, restore, surface) {
  if (seated || document.querySelector('dialog[open]')) return;
  // Both the base and the lamp reflection use the same decoded plate.
  for (const layer of room.querySelectorAll('.surface')) {
    if (layer.src !== surface.src) layer.src = surface.src;
  }
  if (!wired) wire(sit,scene);
  if (location.hash !== '#desk') history.pushState({...history.state,desk:true},'','#desk');
  sit.setAttribute('aria-expanded','true');
  travel(true,restore);
  exit.setAttribute('aria-label','Back to room');
  exit.title = 'Back to room (Esc)';
  exit.focus({preventScroll:true});
}
