import { workstation } from '../workstation/index.js';
import { deskReactions } from './reactions.mjs';
import { advance, travelPose, cameraStep } from './travel.mjs';

// Loaded on the first approach. All controls use the live room's records.
const room = document.querySelector('.room');
const desk = document.getElementById('desk');
const sit = document.getElementById('sit');
const stand = desk.querySelector('.stand');
const pet = document.getElementById('resident');
const floor = room.querySelector('.floor');
const remote = room.querySelector('.remote');
const scenery = room.querySelector('.scenery');
const branch = document.querySelector('.bough');
const reduced = matchMedia('(prefers-reduced-motion: reduce), (forced-colors: active)');
let wired;
let rail, position = 0, speed = 0, stay, cadence = 0;
reduced.addEventListener('change', () => {
  if (reduced.matches) rail?.tick?.(0);
});

// One reversible timeline drives every depth plane. Interruptions change
// direction without restarting the easing curve or duplicating Xiaoman.
export function travel(goal, restore = false) {
  if (!rail.tick && goal === position) return;
  if (rail.tick && goal === rail.tick.goal && !restore) return;
  const forward = goal === 1 || goal > position;
  if (forward && location.hash !== '#desk') history.pushState({...history.state,desk:true},'','#desk');
  if (!forward) desk.querySelector('.desk-caption').textContent = '';
  desk.hidden = false;
  const reversing = room.hasAttribute('data-moving');
  room.dataset.moving = forward ? 'approaching' : 'leaving';
  if (!reversing) {
    cadence = 0;
    pet.classList.toggle('travelling',!restore && !reduced.matches);
  }
  for (const layer of [desk,remote,scenery,floor]) layer.inert = true;
  // Lock the decision for a round trip, even if the camera reverses.
  if (!reversing && position === 0 && forward) {
    stay = pet.classList.contains('resting') || pet.dataset.spot === 'bed' ||
      ['gate','bed'].includes(pet.dataset.walk) || pet.dataset.spot === 'gate';
    floor.classList.toggle('crossing',!stay);
  }
  function tick(ms) {
    if (restore || reduced.matches) position = +forward;
    else if (ms > 0) {
      cadence = cameraStep(cadence,ms);
      ({position,speed} = advance(position,speed,forward,cadence,goal));
    }
    rail.position = position;
    const pose = travelPose(position);
    const push = String(pose.push);
    if (room.style.getPropertyValue('--push') !== push) {
      room.style.setProperty('--push',push);
      room.style.setProperty('--background-push',pose.background);
      branch.style.setProperty('--push',push);
    }
    if (!stay) {
      // The foreground edge hides the change of coordinates. Keep the live
      // SVG, focus, and animation timeline in one persistent parent.
      const near = position >= .52;
      if (near !== pet.classList.contains('at-desk')) {
        floor.classList.toggle('perched',near);
        pet.classList.toggle('at-desk',near);
      }
      if (!near) {
        floor.style.setProperty('--run',pose.run);
        floor.style.setProperty('--vault',pose.vault);
        floor.style.setProperty('--occlude',pose.occlude);
      } else {
        pet.style.setProperty('--peek',pose.peek);
        pet.style.setProperty('--left-paw',pose.left);
        pet.style.setProperty('--right-paw',pose.right);
      }
      pet.dispatchEvent(new CustomEvent('crossing',{detail:
        position > 0 && position < 1 ? {...pose,facing:Math.max(-1,Math.min(1,speed*1580))} : null}));
    }
    if (position !== +forward || (goal !== +forward && !reduced.matches)) return;
    rail.goal = position;
    sit.setAttribute('aria-expanded',String(forward));
    rail.tick = null;
    speed = 0;
    pet.classList.remove('travelling');
    room.removeAttribute('data-moving');
    document.documentElement.classList.toggle('seated',forward);
    desk.inert = !forward;
    desk.hidden = !forward;
    remote.inert = scenery.inert = forward;
    floor.inert = forward && stay;
    // A swipe or wheel gesture has no focused trigger to restore. Moving
    // focus here can draw a full-window keyboard outline on touch devices.
    if (forward && !restore && !rail.steering) stand.focus({preventScroll:true});
    if (!forward) {
      floor.classList.remove('crossing');
      if (location.hash === '#desk') {
        if (history.state?.desk) history.back();
        else history.replaceState(history.state,'',location.pathname + location.search);
      }
      if (!rail.steering) sit.focus({preventScroll:true});
    }
    rail.steering = false;
    room.dispatchEvent(new Event('settled'));
  }
  // Apply the current pose synchronously, then start the clock at the
  // first paint. Decode and initial compositing time are not travel time.
  tick.goal = goal;
  rail.tick = tick;
  tick(0);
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
  for (const el of desk.querySelectorAll('.table a,.table button')) {
    const show = () => { clearTimeout(clearHint); hint.textContent = el.getAttribute('aria-label'); };
    const hide = () => { clearTimeout(clearHint); hint.textContent = ''; };
    el.onpointermove = e => { if (e.pointerType === 'mouse' && hint.textContent !== el.getAttribute('aria-label')) show(); };
    el.onfocus = () => { if (el.matches(':focus-visible')) show(); };
    el.onblur = hide;
    el.onpointerleave = e => { if (e.pointerType === 'mouse') hide(); };
    el.addEventListener('click',hide,true);
  }
}

function wire(scene) {
  rail = scene.rail;
  stand.onclick = () => { rail.cancelInput?.(); rail.move(0); };
  const paws = document.createElement('template');
  paws.innerHTML = PAWS;
  pet.shadowRoot.querySelector('.perch').append(paws.content);
  connectObjects(scene);
  const project = workstation(room,rail,reduced,scene.catalog);
  const camera = desk.querySelector('.camera');
  if (camera) offerInspection(camera,project,scene.catalog.photos);
  wired = true;
}

// Decode both actual DOM images before starting the clock. A cancelled
// approach keeps the sharper plate but never moves the camera.
export async function prepare(scene, surface) {
  if (!wired) wire(scene);
  const layers = [...room.querySelectorAll('.surface')];
  await Promise.all(layers.map(layer => {
    if (layer.src !== surface.src) layer.src = surface.src;
    return layer.decode();
  }));
  rail.travel = travel;
}

// Keep the original photo link until the model is usable. No 3D request
// during arrival, speculative prefetch, travel or a cancelled approach.
function offerInspection(link,project,photos) {
  if (navigator.connection?.saveData || matchMedia('(forced-colors: active)').matches) return;
  const scope = new AbortController();
  const { signal } = scope;
  let timer;
  function schedule() {
    clearTimeout(timer);
    if (document.hidden || desk.inert || !room.classList.contains('ready')) return;
    timer = setTimeout(async () => {
      if (document.hidden || desk.inert || document.querySelector('dialog[open]')) return;
      scope.abort();
      try {
        const { mount } = await import(new URL(INSPECT,location.href).href);
        await mount(room,link,reduced,project,photos,JSON.parse(FILM));
      } catch { /* Keep the original illustration and photo link. */ }
    },400);
  }
  room.addEventListener('settled',schedule,{signal});
  room.addEventListener('ready',schedule,{signal});
  document.addEventListener('visibilitychange',schedule,{signal});
  document.addEventListener('close',schedule,{capture:true,signal});
}
