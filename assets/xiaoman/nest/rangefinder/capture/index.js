import {shutterSound} from './sound.js';
import {canvas,scene} from './scene.js';
import {clamp,stops,speeds} from './optics.mjs';
import {pan} from './tracking.mjs';
import {integration,cadence} from './exposure.mjs';

let selected,wallHash,lastWrite;
export function capture({lab,room,panel,reduced,update,queue,putDown,site,cell,display,image,hash,fallback}) {
  const sound = shutterSound(room.hasAttribute('data-silent'));
  const {count,list,read,save,decode,png,project,stocks,grade}=lab;
  const album=display(), studio=scene(room,lab.lightMeter(),reduced);
  const output = panel.querySelector('output');
  const view = studio.view;
  const state={info:1,film:0,grain:false};
  const drag=pan(view), clock=cadence();
  let sampling=0, busy=false, nextQuiet=0, panTime, finishExposure;
  let session = true,roll,photos=[],index=0,mode,prior,request=0;
  let frame,panFrame,sampleTimer,focusTimer,reviewTimer,hintTimer,pressTimer,thumbTimer,releaseTimer;
  let started,source,pending=false,full=false,distance=0;
  const live = ()=>session && roll==='live';
  const eye=lab.eyepiece(panel,reduced,{
    show:()=>{ stopPan(); show(); },
    drag:(dx,dy,width)=>move('display',dx,dy,width*3350/1500),
    release:()=>endDrag('display',false),
    point(u,v) {
      if (state.choosing) chooseAt(u,v);
      else if (state.review) endReview();
      else if (v<.1) press('info');
      else point(u,v);
    },
    shoot(){ if (state.choosing) choose(); else { begin('glass'); fire(); } },
    zoom(factor,u,v) {
      if (state.review || pending || state.choosing) return;
      stopPan();
      drag.zoom(factor,u,v);
      if (!state.down) studio.focus();
      draw();
    }
  });
  const lcd=lab.finder(update,eye,panel);
  const show = ()=>{ if (live() && frame) lcd(frame,state); };
  let original;
  function choose(revert=false) {
    if (!live() || state.down || state.review) return;
    if (!state.choosing) {
      original={film:state.film,grain:state.grain};
      state.choosing=true;
      panel.dataset.choosing='film';
    } else {
      if (revert) Object.assign(state,original);
      state.choosing=false;
      delete panel.dataset.choosing;
    }
    state.hint='';
    output.value=stocks[state.film]+(state.grain?' with grain':'');
    show();
  }
  function chooseAt(u,v) {
    if (v<.65 || v>.88) return choose();
    if (u<.32 || u>.68) return step(u<.5?-1:1);
    state.grain=!state.grain;
    show();
  }
  function hint(value,delay=1400) {
    clearTimeout(hintTimer);
    state.hint = value;
    output.value = value;
    show();
    hintTimer = setTimeout(()=>{ state.hint=''; show(); },delay);
  }
  function draw() {
    if (!live() || state.review) return;
    frame = studio.paint();
    show();
  }
  function stopPan() {
    cancelAnimationFrame(panFrame);
    panFrame=0;
    drag.stop();
  }
  function glide(now) {
    panFrame=0;
    if (!live() || state.review) return;
    const moving=drag.tick(Math.max(1,now-panTime),reduced.matches);
    panTime=now;
    if (!state.down) studio.focus();
    draw();
    if (moving) panFrame=requestAnimationFrame(glide);
  }
  async function sample(now=performance.now()) {
    if (!session || (roll && !live())) return;
    sampleTimer=requestAnimationFrame(sample);
    if (busy || document.hidden || state.review ||
        (reduced.matches ? now<nextQuiet : !clock.due(now))) return;
    nextQuiet=now+450;
    clock.begin(now);
    busy=true;
    const token=sampling, start=performance.now();
    try {
      await studio.sample(true);
      if (!session || token!==sampling || state.review) return;
      if (!roll) {
        studio.resetFocus();
        site.cancel();
        enter();
      }
      if (!panFrame) draw();
      clock.finish(performance.now()-start);
    } catch { if (session && token===sampling) fallback(); }
    finally { busy=false; }
  }
  let subject;
  function dismiss() {
    subject?.stop();
    subject=null;
  }
  function enter() {
    dismiss();
    subject=lab.sitting({
      get framed(){ return frame?.framed; },
      get finder(){ return eye.open; },
      get hold(){ return state.down || !!finishExposure; },
      get review(){ return state.review || state.choosing; }
    });
    room.dispatchEvent(new CustomEvent('camera-session',{detail:subject}));
    roll = 'live';
    panel.dataset.mode = 'live';
    panel.dataset.roll = 'live';
    output.value = 'Live view. Space to shoot. A for album.';
    show();
  }
  function resume() {
    request++;
    if (roll==='site' && panel.dataset.photo) wallHash = '#'+encodeURIComponent(panel.dataset.photo);
    site.cancel();
    enter();
    sample();
  }
  function abort(interrupt=true) {
    eye.clear();
    stopPan();
    finishExposure?.(true);
    if (interrupt) subject?.clear();
    studio.lock(null);
    clearTimeout(focusTimer);
    clearTimeout(pressTimer);
    clearTimeout(releaseTimer);
    state.dim=false;
    clearTimeout(thumbTimer);
    if (source==='pointer') { state.hint = ''; output.value = 'Live view'; }
    source = state.focus = null;
    pending = state.down = full = false;
    delete panel.dataset.focus;
    queue();
    show();
  }
  function endReview() {
    clearTimeout(reviewTimer);
    state.review = false;
    delete panel.dataset.review;
    draw();
  }
  function cancel() {
    session = false;
    dismiss();
    eye.dispose();
    delete panel.dataset.choosing;
    sound.close();
    request++;
    sampling++;
    cancelAnimationFrame(sampleTimer);
    clearTimeout(hintTimer);
    clearTimeout(reviewTimer);
    abort();
    site.cancel();
    delete panel.dataset.roll;
    delete panel.dataset.review;
  }
  function focus(manual=false) {
    clearTimeout(focusTimer);
    state.focus = panel.dataset.focus = 'seek';
    state.seeking=performance.now();
    studio.focus(manual);
    draw();
    focusTimer = setTimeout(()=>{
      state.focus = panel.dataset.focus = 'locked';
      sound.play('focus');
      show();
      if (pending) expose();
      else if (!state.down) focusTimer = setTimeout(()=>{
        state.focus=null;
        delete panel.dataset.focus;
        show();
      },760);
    },reduced.matches?30:view.plane===1?66:92);
  }
  function begin(input) {
    if (!live()) { if (roll) resume(); return; }
    if (source || pending || finishExposure) return;
    if (state.choosing) choose();
    stopPan();
    request++;
    if (state.review) endReview();
    sound.arm();
    source = input;
    started = performance.now();
    state.down = true;
    if (state.focus==='locked') { clearTimeout(focusTimer); show(); }
    else focus();
    studio.lock(frame.exposure);
    queue();
    if (input==='pointer') pressTimer = setTimeout(()=>hint('Slide down to shoot'),340);
  }
  function fire() {
    if (!live() || !state.down || pending) return;
    pending = true;
    if (state.focus==='locked') expose();
  }
  function release(input,tap) {
    if (source!==input) return;
    clearTimeout(pressTimer);
    if (pending) return;
    if (tap && input!=='f' && performance.now()-started<260) fire();
    else abort(false);
  }
  function expose() {
    stopPan();
    // The shutter may follow a focus tap before the next live-view refresh.
    if (studio.freeze() || frame.moving) frame=studio.paint(undefined,true);
    const {frame:raw,view,exposure,weather,period,lit}=frame;
    const start=performance.now(), interval=integration(start,exposure.denominator);
    const slow=exposure.denominator<=30;
    const print=canvas(), ctx=print.getContext('2d',slow?{colorType:'float16'}:{});
    // Record an optically corrected negative once. For slow shutters, wait
    // until all subframes have been integrated before applying the shoulder.
    ctx.drawImage(slow ? studio.paint(0).frame : grade(raw,{sensor:exposure}),0,0);
    const time = Date.now();
    const id = crypto.randomUUID?.() || Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-');
    const photo = {id,time,view,exposure,weather,period,lit,film:state.film,grain:state.grain,samples:1,
      caption:'QY 35   ·   '+exposure.label+'   ·   '+(weather || 'Clear')+' '+period};
    clearTimeout(pressTimer);
    clearTimeout(hintTimer);
    state.focus = source = null;
    delete panel.dataset.focus;
    pending = state.down = false;
    state.dim = !reduced.matches;
    full = state.writing = state.review = true;
    state.hint = '';
    panel.dataset.review = slow?'exposing':'writing';
    frame={...frame,frame:print,sensor:slow ? exposure : null,meter:null};
    output.value = slow ? 'Exposing' : 'Writing photo';
    queue();
    show();
    sound.play('shutter',1/exposure.denominator);
    let raf;
    function finish(cancelled=false) {
      if (finishExposure!==finish) return;
      finishExposure=null;
      if (!cancelled && !document.hidden) subject?.shot();
      cancelAnimationFrame(raf);
      studio.lock(null);
      if (slow) {
        const image=grade(print,{sensor:exposure});
        if (image!==print) {
          ctx.globalCompositeOperation='copy';
          ctx.globalAlpha=1;
          ctx.drawImage(image,0,0);
        }
        frame.sensor=null;
      }
      if (session) {
        output.value='Writing photo';
        panel.dataset.review='writing';
        if (slow) show();
        reviewTimer=setTimeout(endReview,850);
      }
      commit(photo,print);
    }
    async function integrate() {
      try {
        await studio.sample();
        if (finishExposure!==finish) return;
        const {seconds,weight,done}=interval(performance.now());
        // Trapezoidal integration. Weight by elapsed time, not frame count.
        // The previous raw canvas is still intact until paint() is called.
        ctx.globalAlpha=weight/(2-weight);
        ctx.drawImage(raw,0,0);
        ctx.globalAlpha=weight/2;
        ctx.drawImage(studio.paint(seconds).frame,0,0);
        photo.samples++;
        if (done) finish();
        else raf=requestAnimationFrame(integrate);
      } catch { finish(); }
    }
    finishExposure=finish;
    room.dispatchEvent(new Event('shutter'));
    clearTimeout(releaseTimer);
    releaseTimer=setTimeout(()=>{
      if (session) { full=state.dim=false; show(); queue(); }
    },85);
    if (slow) raf=requestAnimationFrame(integrate);
    else finish();
  }
  function commit(photo,print) {
    const thumb=canvas(360,240);
    thumb.getContext('2d').drawImage(grade(print,photo),0,0,360,240);
    const committing = Promise.all([png(print),png(thumb),lastWrite?.catch(()=>{})]).then(async ([blob,small])=>{
      photo.blob = blob;
      photo.thumb = small;
      return save(photo);
    });
    lastWrite = committing;
    committing.then(ok=>{
      if (committing!==lastWrite) return;
      selected = photo.id;
      if (!session) return;

      if (finishExposure) return;
      state.writing = false;
      if (!live()) return;
      if (state.review) panel.dataset.review = ok?'saved':'temporary';
      output.value = ok?'Photo saved':'Session only. Project to download.';
      if (!ok) hint('Session only · P to download',3000);
      else {
        show();
        count().then(n=>{ if (n===36 && live()) hint('36 frames on this device',3000); });
      }
    },()=>{
      if (session && live() && lastWrite===committing && !finishExposure) {
        state.writing=false;
        panel.dataset.review='failed';
        hint('Could not save photo');
      }
    });
  }

  async function refresh() {
    await lastWrite?.catch(()=>{});
    const items = await list();
    if (session) { photos=items; sheet=null; }
  }
  function leave() {
    dismiss();
    abort();
    sampling++;
    cancelAnimationFrame(sampleTimer);
    clearTimeout(reviewTimer);
    state.review = false;
    state.hint = '';
    delete panel.dataset.review;
    if (roll==='site' && panel.dataset.photo) wallHash = '#'+encodeURIComponent(panel.dataset.photo);
    site.cancel();
    request++;
  }
  async function openAlbum(switchRoll=false) {
    if (finishExposure || state.down) return;
    if (state.choosing) choose();
    if (eye.open) eye.toggle();
    const from = roll;
    const ticket = ++request;
    await refresh();
    if (!session || request!==ticket || from!==roll) return;
    const local = photos.length && (from==='site' || (from!=='nest' && !switchRoll));
    if (from==='site' && !local) return;
    leave();
    if (!local) {
      roll = panel.dataset.roll = 'site';
      site.start(image,hash);
      if (switchRoll) site.press('album');
      if (from==='nest' && wallHash) site.select(wallHash);
    } else {
      roll = panel.dataset.roll = 'nest';
      index = Math.max(0,photos.indexOf(selected));
      showLocal(switchRoll?'album':'single');
    }
  }
  let sheet;
  async function thumbnails(start) {
    const items=await Promise.all(photos.slice(start,start+6).map(id=>read(id,true).catch(()=>null)));
    const images=await Promise.all(items.map(p=>p && decode(p.thumb).catch(()=>null)));
    return {items,images};
  }
  async function showLocal(next) {
    mode = next;
    const ticket = ++request;
    const start=index-index%6;
    const grid=mode==='album';
    selected=photos[index];
    let photo,decoded;
    if (grid) {
      if (sheet?.start!==start) sheet={start,pending:thumbnails(start)};
      const {items,images}=await sheet.pending;
      photo=items[index-start];
      decoded=images;
    } else {
      photo=await read(selected).catch(()=>null);
      if (ticket!==request || !session) return;
      decoded=[photo && await decode(photo.blob).catch(()=>null)];
    }
    if (ticket!==request || !session) return;
    if (!photo) { output.value='Photo unavailable'; return; }
    if (!grid && decoded[0]) decoded[0]=grade(decoded[0],photo);
    panel.dataset.photo = photo.id;
    panel.dataset.mode = mode;
    panel.dataset.number = index+1;
    const count = (index+1)+' / '+photos.length;
    output.value = 'Nest '+count+' '+photo.caption;
    const meta = {local:true,taken:new Date(photo.time).toLocaleString('en-GB'),camera:'QY 35',iso:photo.exposure.iso};
    update(album.paint({mode,images:decoded,image:decoded[0],alpha:1,slot:index-start,
      meta,count,title:photo.caption,failed:!decoded[index-start] && mode==='album' || !decoded[0] && mode!=='album'}));
  }
  function step(delta) {
    if (roll==='site') return site.step(delta);
    if (roll==='nest') {
      index = (index+delta%photos.length+photos.length)%photos.length;
      return showLocal(mode);
    }
    if (!live() || state.down || state.review) return;
    sound.play('dial');
    if (state.choosing) {
      state.film=(state.film+delta%stocks.length+stocks.length)%stocks.length;
      output.value=stocks[state.film];
      return show();
    }
    view.aperture = view.speed = 0;
    view.shift = clamp(view.shift+delta,0,stops.length-1);
    draw();
    hint(frame.exposure.label,900);
  }
  function adjust(part,n) {
    if (!live() || state.down || state.review) return;
    if (part==='ev') {
      const next=clamp(view.ev+n,-6,6);
      if (next===view.ev) return;
      view.ev=next;
    }
    else {
      const total = (part==='speed'?speeds:stops).length+1;
      view[part]=((view[part]+n)%total+total)%total;
    }
    draw();
    sound.play(part);
    hint(part==='ev' ? (view.ev/3).toFixed(1)+' EV' : frame.exposure.label,950);
  }
  function point(u,v) {
    if (state.down || state.review) return;
    stopPan();
    view.fx=clamp(u,.06,.94);
    view.fy=clamp(v,.1,.88);
    focus(true);
  }
  async function projectLocal(id,ticket) {
    const photo=await read(id).catch(()=>null);
    if (!session || ticket!==request) return;
    const projection=photo && await project(photo).catch(()=>null);
    if (!session || ticket!==request) return;
    if (projection) putDown(projection);
    else output.value='Photo unavailable';
  }
  async function latest() {
    const ticket = ++request;
    await Promise.all([refresh(),eye.lower()]);
    if (!live() || ticket!==request || eye.open) return;
    if (photos.length) return projectLocal(photos[0],ticket);
    // With an empty local roll, retain the original desk print shortcut.
    site.start(image,hash);
    site.press('project');
  }
  function press(part,hit) {
    if (finishExposure) return;
    if (!roll) {
      if (part==='project') site.press(part);
      return;
    }
    if (live()) {
      if (state.down) return;
      if (state.choosing) {
        if (part==='display') return chooseAt((hit.u*1120-80)/960,hit.v);
        if (part==='back' || part==='ok') return choose(part==='back');
        if (part==='info') { state.grain=!state.grain; return show(); }
      }
      switch(part) {
        case 'ocular': return eye.toggle(hit);
        case 'album': return openAlbum();
        case 'back':
          if (eye.open) return eye.toggle();
          if (!eye.visible) return state.review ? endReview() : putDown();
          return;
        case 'project': return latest();
        case 'info': state.info = (state.info+1)%4; return show();
        case 'ok':
          if (state.review) endReview();
          stopPan();
          drag.zoom(1/view.zoom,.5,.5);
          Object.assign(view,{shift:0,speed:0,aperture:0,ev:0});
          studio.resetFocus();
          return focus();
        case 'display': return point((hit.u*1120-80)/960,hit.v);
        case 'ev': case 'speed': case 'aperture': return adjust(part,1);
      }
      return;
    }
    if (part==='back' && panel.dataset.mode==='single') return resume();
    if (roll==='site') return site.press(part,hit);
    if (part==='album') return showLocal(mode==='album'?'single':'album');
    if (part==='info') {
      if (mode==='info') return showLocal(prior);
      prior = mode;
      return showLocal('info');
    }
    if (part==='back') return showLocal(mode==='info'?prior:'single');
    if (part==='display' || part==='ok') {
      if (mode==='album') {
        if (hit) {
          const slot = cell(hit.u,hit.v);
          if (slot<0 || index-index%6+slot>=photos.length) return;
          index = index-index%6+slot;
        }
        return showLocal('single');
      }
    } else if (part!=='project') return;
    if (panel.dataset.photo) projectLocal(panel.dataset.photo,++request);
  }
  let switched;
  function move(part,dx,dy,size){
    clearTimeout(thumbTimer);
    if (part==='shutter') {
      if (source!=='pointer') return true;
      distance=clamp(dy,0,10);
      queue();
      if (dy>=10 && Math.abs(dx)<28) fire();
      else if (Math.abs(dx)>28 || dy< -12) abort();
      return true;
    }
    if (!live()) return false;
    if (part==='display') {
      if (state.review || pending || state.choosing) return true;
      const now=performance.now();
      drag.drag(-dx*3350/size/view.zoom,-dy*3350/size/view.zoom,now);
      if (!panFrame) { panTime=now-8; panFrame=requestAnimationFrame(glide); }
      return true;
    }
  }
  function endDrag(part,tap){
    clearTimeout(thumbTimer);
    if (part==='shutter') { release('pointer',tap); return true; }
    if (part==='display' && !tap && live() && !state.review && !reduced.matches) {
      drag.release(performance.now());
      if (!panFrame) panFrame=requestAnimationFrame(glide);
    }
    return switched;
  }
  return {
    async start(){
      if (studio.prepare) {
        try { await studio.prepare(()=>session); }
        catch { if (session) fallback(); return; }
      }
      if (session) sample();
    },cancel,abort,press,step,adjust,
    get travel(){ return full ? .83 : state.down ? .35+(source==='pointer'?distance*.035:0) : 0; },
    get settings(){ return view; },
    escape(){
      if (state.choosing) { choose(true); return true; }
      if (eye.open && !state.down) { eye.toggle(); return true; }
      if (eye.visible && !eye.open) return true;
      if (finishExposure) { finishExposure(true); subject?.clear(); return true; }
      if (state.down || state.focus) { abort(); return true; }
      if (state.review) { endReview(); return true; }
      if (roll==='nest' || roll==='site' && panel.dataset.mode!=='single') { press('back'); return true; }
    },
    down(part){
      distance=0;
      switched=false;
      if (part==='shutter') begin('pointer');
      if (part==='ok' && live() && !state.review)
        thumbTimer=setTimeout(()=>{ switched=true; choose(); },470);
      if (part==='info' && live()) thumbTimer = setTimeout(()=>{ switched=true; hint(sound.toggle()); },550);
      if (part==='album') thumbTimer = setTimeout(()=>{ switched=true; openAlbum(true); },550);
    },
    move,release:endDrag,
    key(e){
      const key = e.key.toLowerCase();
      if (key==='a' && e.shiftKey) { if (!e.repeat) openAlbum(true); return true; }
      if (!live()) return false;
      if (key==='v' || key==='c' || key==='g') {
        if (!e.repeat && !state.down && !finishExposure) {
          if (key==='v') eye.toggle();
          else if (key==='c') choose();
          else if (!state.review) {
            state.grain=!state.grain;
            hint(state.grain?'Grain on':'Grain off');
          }
        }
        return true;
      }
      if (state.choosing && ['arrowleft','arrowright'].includes(key)) {
        step(key==='arrowleft'?-1:1);
        return true;
      }
      if (key==='m') { if (!e.repeat) hint(sound.toggle()); return true; }
      if (key===' ' || key==='f') {
        if (!e.repeat) {
          if (key===' ' && source) fire();
          else begin(key);
        }
        return true;
      }
      const arrows={arrowleft:[-1,0],arrowright:[1,0],arrowup:[0,-1],arrowdown:[0,1]};
      if (Object.hasOwn(arrows,key) && !e.shiftKey) {
        const [dx,dy]=arrows[key];
        point(view.fx+.05*dx,view.fy+.05*dy);
        return true;
      }
    },
    up(e){ if (e.key===' ' || e.key.toLowerCase()==='f') release(e.key.toLowerCase(),true); }
  };
}
