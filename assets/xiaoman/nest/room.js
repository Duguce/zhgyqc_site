import { rememberView } from './arrival/return.js';
import { prepareMatte } from './environment/matte.js';
import { pages } from './desk/pages.js';
import { stage } from './stage.js';
import { resident } from './resident.js';
import { furnish } from './objects.js';
import { environment } from './environment/index.js';

export function prepare({drawing, hints, reduced, connect, progress, catalog, memory}) {
  const room = document.querySelector('.room');
  const bough = document.querySelector('.bough');
  const dust = document.querySelector('.dust');
  prepareMatte(room);
  // Both planes retain their backing size, including at either endpoint.
  const pitch = room.querySelector('.pitch');
  const bench = room.querySelector('.workbench');
  function project() {
    const near = parseFloat(getComputedStyle(bench).height);
    const wide = parseFloat(getComputedStyle(pitch).height);
    if (wide && near) room.style.setProperty('--pitch-ratio',wide/near);
  }
  const resize = new ResizeObserver(project);
  resize.observe(pitch);
  resize.observe(bench);
  window.addEventListener('resize',project);
  const visit = {from:hints.from,
    offset: Math.abs(Number(hints.utcOffset)) <= 50400 ? Number(hints.utcOffset) : 28800};
  const pet = resident(document.getElementById('resident'),visit,drawing);
  const scene = environment(room, hints, reduced, pet, connect);
  const prints = furnish(catalog,memory,(action, passive) => pet.respond(action,reduced.matches,passive),reduced);
  pet.button.addEventListener('click', () => pet.respond('pet', reduced.matches));
  document.querySelector('.basket').onclick = () => pet.respond('sleep', reduced.matches);
  let swing;
  room.querySelector('.bell').onclick = () => {
    pet.respond('spread', reduced.matches);
    if (reduced.matches) return;
    swing?.cancel();
    const chime = [...room.querySelectorAll('.pendant .plate')].find(el=>el.offsetWidth);
    if (!chime) return;
    swing = chime.animate([0, -12, 9, -6, 4, -2, 1, 0].map(angle => ({
      transform: 'rotate(' + angle + 'deg)', easing:'ease-in-out'
    })), {duration: 2800});
  };
  reduced.addEventListener('change', () => swing?.cancel());
  pet.greet(reduced.matches);
  if (!reduced.matches) pet.draw(0);
  progress(5);
  const {engine,gait,prepared} = pet.explore(reduced);
  const rail = {};
  function prime() {
    scene.draw(0);
    return pet.prime();
  }
  // Warm the leaf renderer without starting the clock or turning the page.
  const ink = !reduced.matches && !navigator.connection?.saveData
    ? import(room.querySelector('.spread').dataset.ink).catch(() => null) : null;
  const input = import(room.closest('main').dataset.input).catch(() => null);
  function start(animate) {
    const main = stage(room);
    room.classList.add('ready');
    room.dispatchEvent(new Event('ready'));
    // Click, keyboard and history navigation also work if this enhancement fails.
    input.then(m => m?.controls(main,rail,pet,reduced));
    animateRoom(room, bough, dust, scene, pet, reduced, main, animate, rail);
  }
  return {catalog,prints,pet,prime,start,rail,rememberView,engine,
    ready:Promise.all([
      prepared.then(() => progress(15)),
      Promise.all([input,gait,ink]).then(() => progress(2))
    ])
  };
}

function animateRoom(room, bough, dust, scene, pet, reduced, main, animateEntry, rail) {
  for (let i=0;i<26;i++) {
    const speck = document.createElement('i');
    const depth = i % 3;
    const size = .85 + depth*.9 + Math.random()*.55;
    speck.className = ['far','mid','near'][depth];
    speck.style.cssText = `left:${17+Math.random()*62}%;top:${33+Math.random()*43}%;
      height:${size}px;width:${size}px;animation-duration:${14-4*depth+Math.random()*5}s;
      animation-delay:-${Math.random()*15}s`;
    dust.append(speck);
  }

  const turn = pages(room,reduced);
  const plane = room.querySelector('.furniture').style;
  let x=0, y=0, targetX=0, targetY=0;
  function center() {
    targetX = targetY = 0;
    pet.gaze.fill(0);
  }
  rail.look = (dx,dy) => {
    targetX = dx;
    targetY = dy;
    pet.gaze[0] = dx;
    pet.gaze[1] = dy;
  };
  function camera(dt) {
    if (room.hasAttribute('data-moving')) {
      dt *= 2;
    }
    const k = 1-Math.exp(-(rail.pan ? 12 : 5)*dt);
    x += (targetX-x)*k;
    y += (targetY-y)*k;
    plane.setProperty('--view-x',x.toFixed(3));
    plane.setProperty('--view-y',y.toFixed(3));
    // Keep the feet and cast shadow in the same plane as the woven rug.
    room.style.transform = `translate3d(${-.8*x}vw,${-.65*y}vh,0)`;
    scene.ridge.style.transform = `translate3d(${.37*x}vw,${.27*y}vh,0)`;
    dust.style.transform = `translate3d(${-.6*x}vw,${-.55*y}vh,0)`;
    bough.style.transform = `translate3d(${-1.9*x}vw,${-1.8*y}vh,0)`;
  }
  let last, lastPose, frame, settle = animateEntry ? .8 : 0;
  const engage = () => { settle = 0; };
  for (const type of ['pointerdown','keydown']) main.addEventListener(type,engage,{once:true});

  function animate(now) {
    // Project the room before drawing the paws and the head. A second
    // animation callback would leave the rig one camera sample behind.
    const elapsed = Math.max(0,now-last);
    const travelling = !!rail.tick;
    rail.tick?.(elapsed);
    const mode = main.dataset.stage;
    const moving = travelling || !!room.dataset.moving;
    if (moving || mode === 'reading') center();
    if (!rail.projecting && Math.abs(x-targetX) + Math.abs(y-targetY) > .0005) {
      camera(Math.min(moving ? .032 : .08,elapsed/1000));
    }
    last = now;
    if (moving || now-lastPose >= (pet.activeModel ? 1000/66 : 1000/32)) {
      const dt = Math.min(moving ? .05 : .08,Math.max(0,now-lastPose)/1000);
      settle = moving ? 0 : Math.max(0,settle-dt);
      const leaf = turn(dt,mode);
      if (!settle && (mode !== 'reading' || rail.projecting || room.hasAttribute('data-posing'))) pet.draw(dt,leaf);
      scene.draw(mode === 'reading' ? dt*.3 : dt);
      lastPose = now;
    }
    frame = requestAnimationFrame(animate);
  }
  function resume() {
    cancelAnimationFrame(frame);
    document.documentElement.toggleAttribute('data-paused', document.hidden);
    if (document.hidden) return;
    if (reduced.matches) {
      center();
      x = y = 0;
      camera(0);
      return;
    }
    lastPose = last = performance.now();
    frame = requestAnimationFrame(animate);
  }
  reduced.addEventListener('change',resume);
  document.addEventListener('visibilitychange',resume);
  window.addEventListener('pagehide', () => cancelAnimationFrame(frame));
  window.addEventListener('pageshow', e => { if (e.persisted) resume(); });
  resume();
}
