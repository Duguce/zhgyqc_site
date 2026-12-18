export {gallery} from './gallery.js';

const notch = Math.PI/4;
const keys = {a:'album',i:'info',p:'project',Backspace:'back',Enter:'ok',' ':'ok'};

export function controls({model,canvas,on,queue,photos,ready,advance,putDown,rotate,interrupt}) {
  let drag, hover, pressed, until = 0, sending = false;
  function probe(e,fn=model.pick) {
    const rect = canvas.getBoundingClientRect();
    return fn((e.clientX-rect.left)/rect.width,(e.clientY-rect.top)/rect.height,e.pointerType==='touch');
  }
  function light(part) {
    if (hover===part) return;
    hover = part;
    canvas.style.cursor = !part ? 'default' : part==='body' ? 'grab' : 'pointer';
    queue();
  }
  function push(part) {
    if (!model.caps.has(part)) return;
    pressed = part;
    until = performance.now()+65;
    queue();
  }
  function feedback(now,dt,reduced) {
    let moving = false;
    for (const [part,mesh] of model.caps) {
      const down = pressed===part && (now<until || drag?.hit?.part===part && !drag.moved);
      const target = down && !reduced ? .52 : 0;
      const shine = mesh.material.uniforms.shine;
      const lit = +(down || hover===part || sending && part==='project');
      const step = reduced ? 1 : dt/(down ? 60 : 110);
      const approach = (x,y) => x+Math.sign(y-x)*Math.min(Math.abs(y-x),step);
      mesh.position.z = .52*approach(mesh.position.z/.52,target/.52);
      shine.value = approach(shine.value,lit);
      moving ||= mesh.position.z!==target || shine.value!==lit;
    }
    return moving || now<until;
  }
  function release(project) {
    drag = hover = null;
    sending = project;
    canvas.style.cursor = '';
  }
  function reset() {
    release(false);
    pressed = null;
    until = 0;
    for (const mesh of model.caps.values()) {
      mesh.position.z = mesh.material.uniforms.shine.value = 0;
    }
  }
  on(canvas,'pointerdown',e=>{
    if (e.button || !e.isPrimary || !interrupt()) return;
    canvas.setPointerCapture(e.pointerId);
    const hit = probe(e);
    drag = {id:e.pointerId,x:e.clientX,y:e.clientY,hit,travel:0};
    if (hit?.part==='wheel') drag.angle = probe(e,model.dial);
    push(hit?.part);
  });
  on(canvas,'pointermove',e=>{
    if (!drag && ready() && e.pointerType!=='touch') return light(probe(e)?.part);
    if (drag?.id!==e.pointerId) return;
    const dx = e.clientX-drag.x, dy = e.clientY-drag.y;
    if (!drag.moved && Math.hypot(dx,dy)<5) return;
    drag.moved = true;
    if (drag.angle!=null) {
      const angle = probe(e,model.dial);
      const d = angle-drag.angle;
      drag.angle = angle;
      drag.travel += Math.atan2(Math.sin(d),Math.cos(d));
      const steps = Math.trunc(drag.travel/notch);
      if (steps) {
        drag.travel -= steps*notch;
        advance(steps);
      }
    } else if (drag.hit) {
      light('body');
      rotate(dx*5/canvas.clientWidth,dy*5/canvas.clientWidth);
      drag.x = e.clientX;
      drag.y = e.clientY;
    }
  });
  on(canvas,'pointerup',e=>{
    if (drag?.id!==e.pointerId) return;
    const {hit,moved,x,y} = drag;
    drag = null;
    queue();
    if (moved || Math.hypot(e.clientX-x,e.clientY-y)>=5 || hit?.part!==probe(e)?.part) return;
    if (!hit) return putDown();
    if (hit.part==='wheel') return advance(hit.x<0 ? -1 : 1);
    photos.press(hit.part,hit);
  });
  on(canvas,'lostpointercapture',e=>{
    if (drag?.id===e.pointerId) { drag=null; queue(); }
  });
  on(canvas,'pointerleave',()=>light(null));
  function shortcut(e) {
    if (e.key==='PageUp' || e.key==='PageDown') advance(e.key==='PageUp' ? -1 : 1);
    else {
      const part = keys[e.key.length===1 ? e.key.toLowerCase() : e.key];
      if (!part || e.repeat) return;
      push(part);
      photos.press(part);
    }
    e.preventDefault();
  }
  return {feedback,reset,release,shortcut};
}
