export { finishes, vertexShader, fragmentShader, lettering } from './optics.js';
export const mechanics = () => import(new URL(CONTROLS,location.href).href);
import { rig } from './render.js';

const clamp = (x,min,max) => Math.max(min,Math.min(max,x));
const smooth = t => t*t*(3-2*t);

export async function mount(room,link,reduced,project,catalog,signal) {
  const panel = document.getElementById('inspect');
  const canvas = panel.querySelector('canvas');
  const desk = link.closest('#desk');
  const stage = room.cameraStage;
  const model = await rig(canvas,room,signal);
  if (signal.aborted) return model.dispose();
  const {camera,controls} = model.controls;
  const scope = new AbortController();
  const on = (el,name,fn) => el.addEventListener(name,fn,{signal:scope.signal});
  const photos = camera(room,panel,catalog,reduced,on,queue,image=>{
    model.preview(image);
    if (panel.open) queue();
  },putDown);
  let frame, hold = 0;
  let lift = 0, goal = 0, last = 0, yaw, pitch, zoom;
  let dx, dy, scale, targetZoom, destination, returning;
  let wheel = 0, detent = 0;
  const notch = Math.PI/4;
  const home = () => { yaw = -Math.PI; pitch = .24; targetZoom = zoom = .94; };
  const ready = () => goal && lift===1;
  const keys = controls({model,canvas,on,queue,photos,ready,advance,putDown,
    interrupt() {
      if (!goal || lift<.5) return false;
      lift = 1;
      queue();
      return true;
    },
    rotate(dx,dy) {
      yaw += dx;
      pitch = clamp(pitch+dy,-1.54,1.54);
      queue();
    }
  });

  function stop() {
    cancelAnimationFrame(frame);
    frame = lift = goal = last = 0;
    destination = null;
    keys.reset();
    photos.cancel();
    wheel = detent = 0;
    model.preview(null);
    room.classList.remove('holding');
    stage.hold(false);
    if (panel.open) panel.close();
    // Retire the inspection buffer when the camera returns to the 3D desk.
    if (!scope.signal.aborted) model.size(1);
  }

  function fallback() {
    scope.abort();
    stop();
    link.removeAttribute('aria-haspopup');
    link.removeAttribute('aria-controls');
    model.dispose();
  }

  function measure() {
    const rect = stage.bounds();
    dx = rect.left + rect.width/2 - panel.clientWidth/2;
    dy = rect.top + rect.height/2 - panel.clientHeight*.49;
    scale = rect.width / canvas.clientWidth;
    model.size(canvas.clientWidth*devicePixelRatio);
    model.illuminate();
  }
  function pickUp(e) {
    if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey || e.defaultPrevented || desk.inert) return;
    try {
      home();
      const image = room.querySelector('.print.first:not([hidden]) img');
      if (!photos.start(image,link.hash)) return;
      panel.showModal();
      canvas.focus({preventScroll:true});
      measure();
      goal = 1;
      paint(performance.now());
      if (!panel.open) return;
      room.classList.add('holding');
      stage.hold(true);
      e.preventDefault();
    } catch { fallback(); }
  }
  function putDown(url = null) {
    // Escape can cancel the handoff until the camera reaches the desk.
    destination = url;
    if (!goal) return;
    photos.cancel();
    keys.release(!!url);
    goal = 0;
    hold = url && !reduced.matches ? performance.now()+145 : 0;
    // An interrupted lift retraces the same curve. A hand-rotated body
    // instead follows the shortest way home from its current pose.
    returning = lift===1;
    yaw = Math.atan2(Math.sin(yaw),Math.cos(yaw));
    targetZoom = zoom;
    queue();
  }
  function queue() {
    if (!frame) frame = requestAnimationFrame(paint);
  }
  function advance(steps) {
    if (!ready()) return;
    detent += steps;
    photos.step(steps);
    queue();
  }
  function paint(now) {
    frame = 0;
    if (!panel.open) return;
    const dt = last ? clamp(now-last,0,48) : 0;
    const step = goal ? dt/1020 : now<hold ? 0 : -dt/700;
    if (reduced.matches || Math.abs(targetZoom-zoom) < .001) zoom = targetZoom;
    else zoom += (targetZoom-zoom)*(1-Math.exp(-dt/48));
    const lastLift = lift;
    lift = reduced.matches ? goal : clamp(lift + step,0,1);
    last = now;
    if (!lift && !goal) {
      const url = destination;
      stop();
      if (url && !document.hidden) project(url,link);
      return;
    }
    const returningPose = !goal && returning;
    const t = smooth(returningPose ? lift : Math.min(1,lift*2));
    if (!returningPose && lift<1) {
      const u = smooth(clamp((lift-.32)/.68,0,1));
      yaw = -.34-(Math.PI-.34)*u;
      pitch = .21+.03*u;
      targetZoom = zoom = .8+.14*u;
    } else if (goal && lastLift<1) home();
    const feedback = keys.feedback(now,dt,reduced.matches);
    const target = (detent+keys.wheel)*notch;
    if (reduced.matches || Math.abs(target-wheel)<.002) wheel = target;
    else wheel += (target-wheel)*(1-Math.exp(-dt/21));
    const arc = Math.sin(t*Math.PI)*panel.clientHeight*.064;
    panel.style.setProperty('--lift',smooth(lift));
    canvas.style.transform = 'translate3d('+dx*(1-t)+'px,'+(dy*(1-t)-arc)+'px,0) scale('+(scale+(1-scale)*t)+')';
    try { model.draw(yaw*t,.12+(pitch-.12)*t,1+(zoom-1)*t,t,wheel); }
    catch { fallback(); return; }
    if (lift !== goal || zoom !== targetZoom || feedback || wheel !== target) queue();
    else last = 0;
  }

  on(panel,'wheel',e => {
    if (e.ctrlKey || e.metaKey) return;
    e.preventDefault();
    if (lift !== 1 || !goal) return;
    targetZoom = clamp(targetZoom-clamp(e.deltaY*(e.deltaMode ? .04 : .001),-.12,.12),.55,.96);
    queue();
  });
  // WebKit can move focus to the body after a canvas drag or zoom.
  // Only handle shortcuts while this modal owns the scene.
  on(document,'keydown',e => {
    if (!panel.open || !ready() || e.metaKey || e.ctrlKey || e.altKey || e.defaultPrevented) return;
    // A second native dialog cancel may be non-cancelable. Unwind one layer per press.
    if (e.key==='Escape') {
      e.preventDefault();
      if (!e.repeat && !photos.escape()) putDown();
      return;
    }
    if (photos.key(e)) return e.preventDefault();
    switch (e.key) {
      case 'ArrowLeft': yaw -= .2; break;
      case 'ArrowRight': yaw += .2; break;
      case 'ArrowUp': pitch = Math.max(-1.54,pitch-.2); break;
      case 'ArrowDown': pitch = Math.min(1.54,pitch+.2); break;
      case '+': case '=': targetZoom = Math.min(.96,targetZoom+.06); break;
      case '-': targetZoom = Math.max(.55,targetZoom-.06); break;
      case 'Home': home(); break;
      default: return keys.shortcut(e);
    }
    e.preventDefault();
    queue();
  });
  on(panel,'cancel',e => { e.preventDefault(); if (!goal || !photos.escape()) putDown(); });
  on(panel,'click',e => { if (e.target===panel) putDown(); });
  on(panel,'close',() => { if (!panel.open) stop(); });
  on(canvas,'webglcontextlost',fallback);
  on(window,'pagehide',stop);
  on(window,'resize',() => {
    if (!panel.open) return;
    try { measure(); queue(); } catch { fallback(); }
  });
  link.setAttribute('aria-haspopup','dialog');
  link.setAttribute('aria-controls','inspect');
  on(link,'click',pickUp);
}
