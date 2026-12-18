import { rig } from './render.js';

const clamp = (x,min,max) => Math.max(min,Math.min(max,x));
const smooth = t => t*t*(3-2*t);

export async function mount(room,link,reduced) {
  const panel = document.getElementById('inspect');
  const canvas = panel.querySelector('canvas');
  const desk = link.closest('#desk');
  const lens = room.querySelector('.lens');
  const plate = document.createElement('canvas');
  const photo = panel.querySelector('a');
  const print = document.createElement('a');
  const model = await rig(canvas,room);
  const scope = new AbortController();
  const on = (el,name,fn) => el.addEventListener(name,fn,{signal:scope.signal});
  let active = false, refreshTimer, frame, drag;
  let lift = 0, goal = 0, last = 0, yaw, pitch, zoom;
  let dx, dy, scale, outside, targetZoom;
  const home = () => { yaw = -.34; pitch = .21; targetZoom = zoom = .8; };

  function stop() {
    cancelAnimationFrame(frame);
    frame = lift = goal = last = 0;
    drag = null;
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
  function putDown() {
    if (!goal) return;
    drag = null;
    goal = 0;
    yaw = Math.atan2(Math.sin(yaw),Math.cos(yaw));
    // Return along the shortest arc, even after multiple revolutions.
    if (lift < 1) home();
    targetZoom = zoom;
    queue();
  }
  function queue() {
    if (!frame) frame = requestAnimationFrame(paint);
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
    if (!lift && !goal) { stop(); return; }
    const t = smooth(lift);
    const arc = Math.sin(t*Math.PI)*panel.clientHeight*.064;
    panel.style.setProperty('--lift',t);
    canvas.style.transform = 'translate3d('+dx*(1-t)+'px,'+(dy*(1-t)-arc)+'px,0) scale('+(scale+(1-scale)*t)+')';
    try { model.draw(yaw*t,.12+(pitch-.12)*t,1+(zoom-1)*t,t); }
    catch { fallback(); return; }
    if (lift !== goal || zoom !== targetZoom) queue();
    else last = 0;
  }

  on(canvas,'pointerdown',e => {
    if (e.button || !e.isPrimary || lift !== 1 || !goal) return;
    const rect = canvas.getBoundingClientRect();
    outside = !model.hits((e.clientX-rect.left)/rect.width,(e.clientY-rect.top)/rect.height);
    canvas.setPointerCapture(e.pointerId);
    drag = {id:e.pointerId,x:e.clientX,y:e.clientY};
  });
  on(canvas,'pointermove',e => {
    if (drag?.id !== e.pointerId) return;
    if (outside && Math.hypot(e.clientX-drag.x,e.clientY-drag.y) < 5) return;
    outside = false;
    const delta = 5/canvas.clientWidth;
    yaw += (e.clientX-drag.x)*delta;
    pitch = clamp(pitch+(e.clientY-drag.y)*delta,-1.54,1.54);
    drag.x = e.clientX;
    drag.y = e.clientY;
    queue();
  });
  on(canvas,'pointerup',e => { if (outside && drag?.id === e.pointerId) putDown(); });
  on(canvas,'lostpointercapture',() => { drag = null; });
  on(panel,'wheel',e => {
    if (e.ctrlKey || e.metaKey) return;
    e.preventDefault();
    if (lift !== 1 || !goal) return;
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
    e.preventDefault();
    queue();
  });
  on(panel,'cancel',e => { e.preventDefault(); putDown(); });
  on(panel,'click',e => { if (e.target === panel || e.target.closest('button')) putDown(); });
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
