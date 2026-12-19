import {detent} from './detent.mjs';
export {elementShader} from './element.js';
import {gallery} from './gallery.js';
import {cell,display} from './display.js';

// Keep the original roll available while the shooting module loads, or if
// the capture renderer isn't supported. Never replace an active selection.
export function camera(room,panel,catalog,reduced,on,queue,update,putDown) {
  const site = gallery(panel,catalog,reduced,update,putDown);
  let current = site, generation = 0;
  function cancel() {
    generation++;
    current.cancel();
    current = site;
  }
  function start(image,hash) {
    if (!site.start(image,hash)) return false;
    const session = ++generation;
    Promise.all([CAPTURE,LAB].map(url=>import(new URL(url,location.href).href))).then(([{capture},lab])=>{
      if (session!==generation) return;
      const fallback = ()=>{
        if (session!==generation) return;
        cancel();
        site.start(image,hash);
      };
      current = capture({lab,room,panel,reduced,update,queue,putDown,site,cell,display,image,hash,fallback});
      current.start();
    }).catch(()=>{
      if (session===generation) { cancel(); site.start(image,hash); }
    });
    return true;
  }
  on(document,'keyup',e=>current.up?.(e));
  const abort = ()=>current.abort?.();
  on(window,'blur',abort);
  on(window,'resize',abort);
  on(document,'visibilitychange',abort);
  return {start,cancel,abort,
    get settings(){ return current.settings; },
    get travel(){ return current.travel || 0; },
    key:e=>current.key?.(e),escape:()=>current.escape?.(),
    down:part=>current.down?.(part),move:(...args)=>current.move?.(...args),
    release:(...args)=>current.release?.(...args),
    adjust:(...args)=>current.adjust?.(...args),
    press(...args){ generation += +(current===site); current.press(...args); },
    step(n){ generation += +(current===site); current.step(n); }
  };
}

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
  let velocity=0;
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
    const settings = photos.settings;
    // The engraved A setting can select any actual f-number. The pupil
    // diameter is 35 / N mm, normalized to the 40 mm front glass.
    const pupil=model.pupil;
    const radius=.875/(settings?.f || 2);
    const remaining=radius-pupil.value;
    pupil.value+=reduced || Math.abs(remaining)<.0004 ? remaining : remaining*(1-Math.exp(-dt/42));
    moving ||= pupil.value!==radius;
    model.travel.value=(settings?.depth || 0)*.72;
    const rings=model.rings;
    for (const [axis,part,cycle] of [['x','ev',0],['y','speed',13],['z','aperture',8]]) {
      const held=drag?.hit?.part===part;
      let d=(settings?.[part] || 0)+(held?drag.travel:0)-rings[axis];
      if (cycle) d-=cycle*Math.round(d/cycle);
      const snap=reduced || Math.abs(d)<.002;
      const damping=part==='speed'?53:part==='ev'?24:36;
      rings[axis]+=snap?d:d*(1-Math.exp(-dt/(held?damping*.58:damping)));
      moving ||= !snap;
    }
    const button=model.shutter;
    const target=-photos.travel;
    // Integrate in short steps even after a slow texture upload.
    for (let t=dt;t>0;t-=5) {
      const h=Math.min(t,5)/1000;
      velocity+=((target-button.position.y)*3500-velocity*(target?95:79))*h;
      button.position.y+=velocity*h;
    }
    if (reduced || Math.abs(target-button.position.y)<.002 && Math.abs(velocity)<.12) {
      velocity=0;
      button.position.y=target;
    }
    button.material.uniforms.shine.value = +(hover==='shutter' || !!target);
    return moving || now<until || button.position.y!==target;
  }
  function release(project) {
    drag = hover = null;
    sending = project;
    canvas.style.cursor = '';
  }
  function reset() {
    release(false);
    velocity=0;
    model.rings.set(0,0,0);
    model.pupil.value=.4375;
    model.travel.value=0;
    model.shutter.position.y = model.shutter.material.uniforms.shine.value = 0;
    pressed = null;
    until = 0;
    for (const mesh of model.caps.values()) {
      mesh.position.z = mesh.material.uniforms.shine.value = 0;
    }
  }
  function turn(delta,end=false) {
    const part=drag.hit.part;
    const {steps,rest}=detent(drag.travel,delta,part==='ev'?photos.settings.ev:null,end);
    drag.travel=rest;
    if (steps) {
      if (part==='wheel') advance(steps);
      else photos.adjust(part,steps);
    }
    queue();
  }
  on(canvas,'pointerdown',e=>{
    if (e.button || !e.isPrimary || !interrupt()) return;
    canvas.setPointerCapture(e.pointerId);
    const hit = probe(e);
    drag = {id:e.pointerId,x:e.clientX,y:e.clientY,hit,travel:0};
    if (hit?.part==='wheel') drag.angle = probe(e,model.dial);
    photos.down(hit?.part);
    push(hit?.part);
  });
  on(canvas,'pointermove',e=>{
    if (!drag && ready() && e.pointerType!=='touch') return light(probe(e)?.part);
    if (drag?.id!==e.pointerId) return;
    const dx = e.clientX-drag.x, dy = e.clientY-drag.y;
    if (!drag.moved && Math.hypot(dx,dy)<5) return;
    drag.moved = true;
    if (photos.move(drag.hit?.part,dx,dy,canvas.clientWidth)) {
      if (drag.hit.part!=='shutter') {
        drag.x = e.clientX;
        drag.y = e.clientY;
      }
      return;
    }
    if (drag.angle!=null) {
      const angle = probe(e,model.dial);
      const d = angle-drag.angle;
      drag.angle = angle;
      turn(Math.atan2(Math.sin(d),Math.cos(d))/notch);
    } else if (photos.settings && ['speed','ev','aperture'].includes(drag.hit?.part)) {
      turn((dx-dy)/16);
      drag.x=e.clientX;
      drag.y=e.clientY;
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
    if (drag.travel) turn(0,true);
    drag = null;
    queue();
    const tap = !moved && Math.hypot(e.clientX-x,e.clientY-y)<5 && hit?.part===probe(e)?.part;
    if (photos.release(hit?.part,tap) || !tap) return;
    if (!hit) return putDown();
    if (hit.part==='wheel') return advance(hit.x<0 ? -1 : 1);
    photos.press(hit.part,hit);
  });
  const cancelDrag = ()=>{
    drag=null;
    photos.abort();
    queue();
  };
  for (const name of ['pointercancel','lostpointercapture']) on(canvas,name,e=>{
    if (drag?.id===e.pointerId) cancelDrag();
  });
  on(window,'blur',()=>{ if (drag) cancelDrag(); });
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
  return {feedback,reset,release,shortcut,get wheel(){ return drag?.angle!=null ? drag.travel : 0; }};
}
