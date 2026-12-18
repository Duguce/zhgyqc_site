import { materialFeedback } from '../desk/materials.js';
import { wheelDistance, destination } from './motion.mjs';

// The room owns the animation clock. Input only updates its destination.
// A scroll never leaves the Nest, even at the end of a trackpad fling.
export function controls(main, rail, pet, reduced) {
  const room = main.querySelector('.room');
  materialFeedback(room,pet,reduced);
  let drag, blockClick = false, pending = 0, direction, timer;
  const busy = () => main.inert || document.hidden || document.querySelector('dialog[open]');
  const center = () => rail.look(0,0);
  window.addEventListener('pointermove', e => {
    if (reduced.matches || rail.pan || rail.projecting || e.pointerType !== 'mouse') return;
    const targetX = 2*e.clientX/innerWidth-1;
    const targetY = 2*e.clientY/innerHeight-1;
    rail.look(targetX,targetY);
    pet.gaze[0] = 1.35*targetX;
    pet.gaze[1] = targetY-.22;
  }, {passive:true});
  document.documentElement.addEventListener('pointerleave', center);
  window.addEventListener('pointerup', e=>{ if (e.pointerType !== 'mouse') center(); });
  window.addEventListener('pointercancel', center);
  window.addEventListener('blur',center);
  function clear() {
    clearTimeout(timer);
    pending = direction = 0;
  }
  function finish() {
    if (direction && rail.goal > 0 && rail.goal < 1) rail.move(destination(rail.goal,direction));
    clear();
  }
  function zoom(delta) {
    if (!delta) return;
    if (pending*delta < 0) pending = 0;
    pending += delta;
    clearTimeout(timer);
    timer = setTimeout(finish,190);
    if (Math.abs(pending) < (direction ? 4 : 18)) return;
    const sign = Math.sign(pending);
    // On reversal discard any untravelled portion of an automatic glide.
    const from = (rail.goal - rail.position)*sign < 0 ? rail.position : rail.goal;
    const goal = reduced.matches ? +(sign > 0) : Math.min(1,Math.max(0,from + pending/360));
    pending = 0;
    if (goal === rail.goal) return;
    direction = sign;
    rail.steering = true;
    rail.move(goal);
  }
  main.addEventListener('wheel', e => {
    if (busy() || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey || drag ||
        Math.abs(e.deltaX) >= Math.abs(e.deltaY)) return;
    e.preventDefault();
    zoom(wheelDistance(e.deltaY,e.deltaMode));
  },{passive:false});

  function release() {
    if (!drag) return;
    if (main.hasPointerCapture(drag.id)) main.releasePointerCapture(drag.id);
    if (rail.pan) rail.look(0,0);
    rail.pan = false;
    drag = null;
  }
  main.addEventListener('pointerdown', e => {
    if (!e.isPrimary) {
      if (drag) blockClick = true;
      release();
      return;
    }
    blockClick = false;
    const touch = e.pointerType === 'touch';
    if (busy() || e.button !== 0 || e.ctrlKey || e.metaKey || e.altKey ||
        (!touch && e.target.closest('#resident, .table, a:not(.outlook), button:not(#sit,.stand)'))) return;
    drag = {id:e.pointerId,x:e.clientX,y:e.clientY,touch};
  });
  main.addEventListener('pointermove', e => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX-drag.x, dy = e.clientY-drag.y;
    if (!drag.axis) {
      if (Math.hypot(dx,dy)<(drag.touch ? 10 : 6)) return;
      drag.axis = drag.touch && Math.abs(dy)>Math.abs(dx) ? 'zoom' : 'pan';
      blockClick = true;
      main.setPointerCapture(e.pointerId);
    }
    if (drag.axis === 'zoom') {
      zoom(-dy*2.5);
      drag.y = e.clientY;
    } else if (!reduced.matches && !rail.tick) {
      rail.pan = true;
      // The plates have 1.5% bleed per edge. Never expose the canvas.
      rail.look(-1.68*Math.tanh(dx/135),-1.8*Math.tanh(dy/105));
    }
  });
  main.addEventListener('click', e => {
    if (blockClick && e.detail) {
      e.preventDefault();
      e.stopImmediatePropagation();
      blockClick = false;
    }
  },true);
  for (const type of ['pointerup','pointercancel','lostpointercapture']) {
    window.addEventListener(type,e=>{
      // Touch transfers implicit capture from the tapped prop to the room.
      if (type==='lostpointercapture' && e.target!==main) return;
      if (drag?.id===e.pointerId) release();
    });
  }
  // Explicit navigation always wins over a delayed wheel snap.
  rail.cancelInput = () => { rail.steering = false; clear(); release(); };
  function stop() {
    release();
    finish();
  }
  window.addEventListener('blur',stop);
  window.addEventListener('pagehide',stop);
  document.addEventListener('visibilitychange',stop);
  reduced.addEventListener('change',stop);
  main.dataset.controls = 'ready';
}
