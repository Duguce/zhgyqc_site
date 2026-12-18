import { rig } from './render.js';
import { gallery } from './gallery.js';

const clamp = (x,min,max) => Math.max(min,Math.min(max,x));
const smooth = t => t*t*(3-2*t);

export async function mount(room,link,reduced,project,catalog,layout) {
  const panel = document.getElementById('inspect');
  const canvas = panel.querySelector('canvas');
  const desk = link.closest('#desk');
  const lens = room.querySelector('.lens');
  const plate = document.createElement('canvas');
  const photo = panel.querySelector('a');
  const playback = panel.querySelector('.playback');
  const print = document.createElement('a');
  const model = await rig(canvas,room);
  const photos = gallery(panel,catalog,layout,advance);
  const scope = new AbortController();
  const on = (el,name,fn) => el.addEventListener(name,fn,{signal:scope.signal});
  let active = false, refreshTimer, frame, drag;
  let lift = 0, goal = 0, last = 0, yaw, pitch, zoom;
  let dx, dy, scale, targetZoom, turn, destination;
  let wheel = 0, detent = 0;
  const notch = Math.PI/4;
  const home = () => { yaw = -.34; pitch = .21; targetZoom = zoom = .8; };

  function stop() {
    cancelAnimationFrame(frame);
    frame = lift = goal = last = 0;
    drag = turn = destination = null;
    photos.cancel();
    photos.visible(false);
    photo.href = link.href;
    wheel = detent = 0;
    model.preview(null);
    room.classList.remove('holding');
    if (panel.open) panel.close();
    // The desk uses its own small plate. Retire the large MSAA buffer.
    if (!scope.signal.aborted) model.size(1);
  }

  function fallback() {
    scope.abort();
    clearTimeout(refreshTimer);
    observer.disconnect();
    stop();
    plate.remove();
    print.remove();
    lens.classList.remove('rendered');
    link.removeAttribute('aria-haspopup');
    link.removeAttribute('aria-controls');
    if (active) link.setAttribute('aria-label',print.getAttribute('aria-label'));
    model.dispose();
  }

  // Only commit a decoded frame at rest. Keep the old plate throughout
  // a dolly, even if loading or a weather update finishes mid-flight.
  const observer = new MutationObserver(records => {
    if (records.some(r => r.target === link)) syncPhoto();
    if (records.some(r => r.target !== link)) schedule();
  });
  function syncPhoto() {
    const label = link.getAttribute('aria-label');
    if (label !== 'Inspect camera') {
      print.setAttribute('aria-label',label);
      link.setAttribute('aria-label','Inspect camera');
    }
    photo.href = print.href = link.href;
    print.hidden = room.querySelector('.snapshot')?.hidden ?? true;
  }
  function refresh() {
    if (panel.open || document.hidden || desk.inert || room.hasAttribute('data-moving')) return;
    if (!plate.isConnected) lens.append(plate);
    if (!plate.clientWidth) return;
    try { model.snapshot(plate); } catch { fallback(); return; }
    if (active) return;
    active = true;
    lens.classList.add('rendered');
    if (!reduced.matches) {
      // Retain a complete silhouette while the original plate fades out.
      lens.querySelector('img').animate([{visibility:'visible',opacity:1},
        {visibility:'visible',opacity:0}],{duration:230,easing:'ease-out'});
    }
    link.setAttribute('aria-haspopup','dialog');
    link.setAttribute('aria-controls','inspect');
    print.className = 'print-link';
    link.after(print);
    syncPhoto();
    observer.observe(link,{attributeFilter:['href','aria-label']});
    on(link,'click',pickUp);
  }
  function schedule() {
    clearTimeout(refreshTimer);
    refreshTimer = setTimeout(refresh,140);
  }

  function measure() {
    const rect = lens.getBoundingClientRect();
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
      playback.hidden = !image?.naturalWidth || !photo.hash;
      model.preview(playback.hidden ? null : image);
      if (!playback.hidden) photos.start(image,next=>{ model.preview(next); queue(); });
      panel.showModal();
      canvas.focus({preventScroll:true});
      measure();
      goal = 1;
      paint(performance.now());
      if (!panel.open) return;
      room.classList.add('holding');
      e.preventDefault();
    } catch { fallback(); }
  }
  function putDown(url = null) {
    // Escape can cancel the handoff until the camera reaches the desk.
    destination = url;
    if (!goal) return;
    photos.cancel();
    drag = turn = null;
    goal = 0;
    yaw = Math.atan2(Math.sin(yaw),Math.cos(yaw));
    // Return along the shortest arc, even after multiple revolutions.
    if (lift < 1) home();
    targetZoom = zoom;
    queue();
  }
  function review() {
    if (!goal || lift !== 1 || playback.hidden || turn) return;
    if (playback.hasAttribute('data-ready')) return putDown(new URL(photo.href));
    // Turn towards the nearest rear-facing pose, even after several spins.
    turn = {yaw,pitch,zoom,arc:Math.atan2(Math.sin(Math.PI-yaw),Math.cos(Math.PI-yaw)),elapsed:0};
    queue();
  }
  function queue() {
    if (!frame) frame = requestAnimationFrame(paint);
  }
  function advance(steps) {
    if (!goal || !playback.hasAttribute('data-ready') || playback.hidden) return;
    detent += steps;
    photos.step(steps);
    queue();
  }
  function paint(now) {
    frame = 0;
    if (!panel.open) return;
    const dt = last ? clamp(now-last,0,48) : 0;
    const step = dt/460;
    if (reduced.matches || Math.abs(targetZoom-zoom) < .001) zoom = targetZoom;
    else zoom += (targetZoom-zoom)*(1-Math.exp(-dt/48));
    lift = reduced.matches ? goal : clamp(lift + (goal ? step : -step),0,1);
    last = now;
    if (!lift && !goal) {
      const url = destination;
      stop();
      if (url && !document.hidden) project(url,link);
      return;
    }
    if (turn) {
      turn.elapsed += dt;
      const u = reduced.matches ? 1 : smooth(Math.min(1,turn.elapsed/540));
      yaw = turn.yaw+turn.arc*u;
      pitch = turn.pitch+(.055-turn.pitch)*u;
      targetZoom = zoom = turn.zoom+(.94-turn.zoom)*u;
      if (u === 1) turn = null;
    }
    const rear = !turn && Math.cos(yaw)*Math.cos(pitch) < -.54;
    playback.toggleAttribute('data-turning',!!turn);
    if (playback.hasAttribute('data-ready') !== rear) {
      playback.toggleAttribute('data-ready',rear);
      playback.textContent = rear ? 'Project photo' : 'View back';
    }
    if (goal) photos.visible(rear);
    const target = detent*notch;
    if (reduced.matches || Math.abs(target-wheel)<.002) wheel = target;
    else wheel += (target-wheel)*(1-Math.exp(-dt/45));
    const t = smooth(lift);
    const arc = Math.sin(t*Math.PI)*panel.clientHeight*.064;
    panel.style.setProperty('--lift',t);
    canvas.style.transform = 'translate3d('+dx*(1-t)+'px,'+(dy*(1-t)-arc)+'px,0) scale('+(scale+(1-scale)*t)+')';
    try { model.draw(yaw*t,.12+(pitch-.12)*t,1+(zoom-1)*t,t,wheel); }
    catch { fallback(); return; }
    if (lift !== goal || zoom !== targetZoom || turn || wheel !== target) queue();
    else last = 0;
  }

  function pick(e,probe = model.pick) {
    const rect = canvas.getBoundingClientRect();
    return probe((e.clientX-rect.left)/rect.width,(e.clientY-rect.top)/rect.height);
  }
  on(canvas,'pointerdown',e => {
    if (e.button || !e.isPrimary || lift !== 1 || !goal) return;
    turn = null;
    canvas.setPointerCapture(e.pointerId);
    drag = {id:e.pointerId,x:e.clientX,y:e.clientY,part:pick(e)};
    if (drag.part === 'wheel' && playback.hasAttribute('data-ready')) {
      drag.angle = pick(e,model.dial);
      drag.travel = 0;
    }
  });
  on(canvas,'pointermove',e => {
    if (drag?.id !== e.pointerId) return;
    if (!drag.moved && Math.hypot(e.clientX-drag.x,e.clientY-drag.y) < 5) return;
    drag.moved = true;
    if (drag.angle != null) {
      const angle = pick(e,model.dial);
      const d = angle-drag.angle;
      drag.angle = angle;
      drag.travel += Math.atan2(Math.sin(d),Math.cos(d));
      const steps = Math.trunc(drag.travel/notch);
      if (steps) {
        drag.travel -= steps*notch;
        advance(steps);
      }
      return;
    }
    const delta = 5/canvas.clientWidth;
    yaw += (e.clientX-drag.x)*delta;
    pitch = clamp(pitch+(e.clientY-drag.y)*delta,-1.54,1.54);
    drag.x = e.clientX;
    drag.y = e.clientY;
    queue();
  });
  on(canvas,'pointerup',e => {
    if (drag?.id !== e.pointerId || drag.moved || Math.hypot(e.clientX-drag.x,e.clientY-drag.y)>=5 ||
        drag.part !== pick(e)) return;
    if (drag.angle != null) advance(drag.angle<0 ? -1 : 1);
    else if (!drag.part) putDown();
    else if (drag.part === 'display' && !playback.hidden) putDown(new URL(photo.href));
  });
  on(canvas,'lostpointercapture',() => { drag = null; });
  on(panel,'wheel',e => {
    if (e.ctrlKey || e.metaKey) return;
    e.preventDefault();
    if (lift !== 1 || !goal) return;
    turn = null;
    targetZoom = clamp(targetZoom-clamp(e.deltaY*(e.deltaMode ? .04 : .001),-.12,.12),.55,.96);
    queue();
  });
  on(canvas,'keydown',e => {
    if (e.metaKey || e.ctrlKey || e.altKey || lift !== 1 || !goal) return;
    switch (e.key) {
      case 'ArrowLeft': yaw -= .2; break;
      case 'ArrowRight': yaw += .2; break;
      case 'ArrowUp': pitch = Math.max(-1.54,pitch-.2); break;
      case 'ArrowDown': pitch = Math.min(1.54,pitch+.2); break;
      case '+': case '=': targetZoom = Math.min(.96,targetZoom+.06); break;
      case '-': targetZoom = Math.max(.55,targetZoom-.06); break;
      case 'Home': home(); break;
      default: return;
    }
    turn = null;
    e.preventDefault();
    queue();
  });
  on(panel,'cancel',e => { e.preventDefault(); putDown(); });
  on(panel,'keydown',e => {
    if (!playback.hasAttribute('data-ready') || e.ctrlKey || e.altKey || e.metaKey) return;
    if (e.key !== 'PageUp' && e.key !== 'PageDown') return;
    e.preventDefault();
    advance(e.key === 'PageUp' ? -1 : 1);
  });
  on(playback,'click',review);
  on(panel,'click',e => { if (e.target === panel || e.target.matches('#inspect > button')) putDown(); });
  on(panel,'close',() => { if (!panel.open) { stop(); schedule(); } });
  on(canvas,'webglcontextlost',fallback);
  on(window,'pagehide',stop);
  on(window,'pageshow',schedule);
  on(window,'resize',() => {
    if (!panel.open) return schedule();
    try { measure(); queue(); } catch { fallback(); }
  });
  on(room,'settled',schedule);
  on(document,'visibilitychange',schedule);
  observer.observe(room,{attributeFilter:['class']});
  observer.observe(document.documentElement,{attributeFilter:['data-period','data-sky','style']});
  plate.setAttribute('aria-hidden','true');
  refresh();
}
