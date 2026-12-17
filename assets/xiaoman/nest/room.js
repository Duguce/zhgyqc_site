import { resident } from './resident.js';
import { furnish } from './objects.js';
import { environment } from './environment/index.js';

const room = document.querySelector('.room');
const exit = document.getElementById('exit');
const bough = document.querySelector('.bough');
const dust = document.querySelector('.dust');
const reduced = matchMedia('(prefers-reduced-motion: reduce), (forced-colors: active)');

// Keep the backlink in this history entry only. A direct visit always has
// a working home link, even with storage disabled or an external referrer.
const origin = document.referrer && new URL(document.referrer);
const hints = Object.fromEntries(new URLSearchParams(location.hash.slice(1)));
if (origin?.origin === location.origin && origin.pathname !== location.pathname) {
  exit.href = origin.href;
  exit.addEventListener('click', event => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || history.length < 2) return;
    event.preventDefault();
    history.back();
  });
}
const input = history.state?.visit || hints;
if (location.hash) history.replaceState({visit:hints},'',location.pathname + location.search);
const visit = {from:input.from,
  offset: Math.abs(Number(input.utcOffset)) <= 50400 ? Number(input.utcOffset) : 28800};
const pet = resident(document.getElementById('resident'),visit);
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !document.querySelector('dialog[open]')) exit.click(); });
pet.button.addEventListener('click', () => pet.respond('pet', reduced.matches));
const scene = environment(room, input, reduced, pet);
furnish((action, passive) => pet.respond(action, reduced.matches, passive));
document.querySelector('.basket').onclick = () => pet.respond('sleep', reduced.matches);
document.querySelector('.bell').onclick = () => pet.respond('spread', reduced.matches);

for (let i=0;i<26;i++) {
  const speck = document.createElement('i');
  const size = 1 + Math.random()*2;
  speck.style.cssText = `left:${17+Math.random()*62}%;top:${33+Math.random()*43}%;
    height:${size}px;width:${size}px;animation-duration:${6+Math.random()*9}s;
    animation-delay:-${Math.random()*15}s`;
  dust.append(speck);
}

let x=0, y=0, targetX=0, targetY=0;
function center() {
  targetX = targetY = 0;
  pet.gaze.fill(0);
}
window.addEventListener('pointermove', e => {
  if (reduced.matches) return;
  targetX = 2*e.clientX/innerWidth-1;
  targetY = 2*e.clientY/innerHeight-1;
  pet.gaze[0] = 1.35*targetX;
  pet.gaze[1] = targetY-.22;
}, {passive:true});
document.documentElement.addEventListener('pointerleave', center);
window.addEventListener('pointerup', e=>{ if (e.pointerType !== 'mouse') center(); });
window.addEventListener('pointercancel', center);
window.addEventListener('blur',center);
function camera(dt) {
  const k = 1-Math.exp(-5*dt);
  x += (targetX-x)*k;
  y += (targetY-y)*k;
  // Keep the feet and cast shadow in the same plane as the woven rug.
  room.style.transform = `translate3d(${-.8*x}vw,${-.65*y}vh,0)`;
  scene.ridge.style.transform = `translate3d(${.37*x}vw,${.27*y}vh,0)`;
  dust.style.transform = `translate3d(${-.6*x}vw,${-.55*y}vh,0)`;
  bough.style.transform = `translate3d(${-1.9*x}vw,${-1.8*y}vh,0)`;
}
let last, lastPose, frame;
function animate(now) {
  if (Math.abs(x-targetX) + Math.abs(y-targetY) > .0005) {
    camera(Math.min(.08,(now-last)/1000));
  }
  last = now;
  if (now-lastPose >= 1000/32) {
    const dt = Math.min(.08,(now-lastPose)/1000);
    pet.draw(dt);
    scene.draw(dt);
    lastPose = now;
  }
  frame = requestAnimationFrame(animate);
}
function resume() {
  cancelAnimationFrame(frame);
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
pet.greet(reduced.matches);
reduced.addEventListener('change',resume);
document.addEventListener('visibilitychange',resume);
resume();
