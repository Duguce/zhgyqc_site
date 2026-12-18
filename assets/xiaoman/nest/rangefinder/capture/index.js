import {shutterSound} from './sound.js';
import {canvas,scene} from './scene.js';
import {clamp,stops,speeds} from './optics.mjs';
import {finder} from './finder.js';
import {count,list,save,decode,png,project} from './album.js';

let selected,wallHash,lastWrite;
export function capture({room,panel,reduced,update,queue,putDown,site,cell,display,image,hash,fallback}) {
  const sound = shutterSound();
  const lcd = finder(update), album = display(), studio = scene(room);
  const output = panel.querySelector('output');
  const view = studio.view;
  const state = {info:1};
  let sampling = 0;
  let session = true,roll,photos=[],index=0,mode,prior,request=0;
  let frame,panFrame,sampleTimer,focusTimer,reviewTimer,hintTimer,pressTimer,thumbTimer;
  let started,source,pending=false,full=false,distance=0;
  const live = ()=>session && roll==='live';
  const show = ()=>{ if (live() && frame) lcd(frame,state); };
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
  async function sample(token=sampling) {
    if (!session || (roll && !live())) return;
    try {
      if (!document.hidden && !state.review) {
        await studio.sample();
        if (!session || token!==sampling || (roll && !live())) return;
        if (!roll) {
          studio.resetFocus();
          site.cancel();
          enter();
        }
        draw();
      }
    } catch { return fallback(); }
    if (session && token===sampling && (live() || !roll))
      sampleTimer = setTimeout(()=>sample(token),reduced.matches?450:100);
  }
  function enter() {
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
  function abort() {
    clearTimeout(focusTimer);
    clearTimeout(pressTimer);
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
    sound.close();
    request++;
    sampling++;
    cancelAnimationFrame(panFrame);
    panFrame = 0;
    clearTimeout(sampleTimer);
    clearTimeout(hintTimer);
    clearTimeout(reviewTimer);
    abort();
    site.cancel();
    delete panel.dataset.roll;
    delete panel.dataset.review;
  }
  function focus() {
    clearTimeout(focusTimer);
    state.focus = panel.dataset.focus = 'seek';
    if (studio.focus()===1) room.dispatchEvent(new Event('focus-subject'));
    draw();
    focusTimer = setTimeout(()=>{
      state.focus = panel.dataset.focus = 'locked';
      show();
      if (pending) expose();
      else if (!state.down) focusTimer = setTimeout(abort,760);
    },reduced.matches?30:135);
  }
  function begin(input) {
    if (!live()) { if (roll) resume(); return; }
    if (source || pending) return;
    request++;
    if (state.review) endReview();
    sound.arm();
    source = input;
    started = performance.now();
    state.down = true;
    focus();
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
    else abort();
  }
  function expose() {
    // Snapshot the last complete frame before any reaction, overlays or
    // asynchronous storage. A committed exposure survives putting it down.
    const {frame:raw,view,exposure,weather,period,lit} = frame;
    const print = canvas(), thumb = canvas(360,240);
    print.getContext('2d').drawImage(raw,0,0);
    thumb.getContext('2d').drawImage(print,0,0,360,240);
    const time = Date.now();
    const id = crypto.randomUUID?.() || Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-');
    const photo = {id,time,view,exposure,weather,period,lit,
      caption:'QY 35   ·   '+exposure.label+'   ·   '+(weather || 'Clear')+' '+period};
    clearTimeout(pressTimer);
    clearTimeout(hintTimer);
    state.focus = source = null;
    delete panel.dataset.focus;
    pending = state.down = false;
    state.dim = !reduced.matches;
    full = state.writing = state.review = true;
    state.hint = '';
    panel.dataset.review = 'writing';
    output.value = 'Writing photo';
    queue();
    show();
    sound.play();
    room.dispatchEvent(new Event('shutter'));
    setTimeout(()=>{
      if (session) { full=state.dim=false; show(); queue(); }
    },105);
    const committing = Promise.all([png(print),png(thumb)]).then(async ([blob,small])=>{
      photo.blob = blob;
      photo.thumb = small;
      return save(photo);
    });
    lastWrite = committing;
    committing.then(ok=>{
      if (committing!==lastWrite) return;
      selected = photo.id;
      if (!session) return;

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
      if (session && live()) {
        state.writing=false;
        panel.dataset.review='failed';
        hint('Could not save photo');
      }
    });
    reviewTimer = setTimeout(endReview,850);
  }

  async function refresh() {
    await lastWrite?.catch(()=>{});
    const items = await list();
    if (session) photos = items;
  }
  function leave() {
    abort();
    sampling++;
    cancelAnimationFrame(panFrame);
    panFrame = 0;
    clearTimeout(sampleTimer);
    clearTimeout(reviewTimer);
    state.review = false;
    state.hint = '';
    delete panel.dataset.review;
    if (roll==='site' && panel.dataset.photo) wallHash = '#'+encodeURIComponent(panel.dataset.photo);
    site.cancel();
    request++;
  }
  async function openAlbum(switchRoll=false) {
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
      index = Math.max(0,photos.findIndex(p=>p.id===selected));
      showLocal(switchRoll?'album':'single');
    }
  }
  async function showLocal(next) {
    mode = next;
    const ticket = ++request;
    const photo = photos[index];
    const start = index-index%6;
    selected = photo.id;
    const images = mode==='album' ? photos.slice(start,start+6).map(p=>p.thumb) : [photo.blob];
    const decoded = await Promise.all(images.map(blob=>decode(blob).catch(()=>null)));
    if (ticket!==request || !session) return;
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
    view.aperture = view.speed = 0;
    view.shift = clamp(view.shift+delta,0,stops.length-1);
    draw();
    hint(frame.exposure.label,900);
  }
  function adjust(part,n) {
    if (!live() || state.down || state.review) return;
    if (part==='ev') view.ev=clamp(view.ev+n,-6,6);
    else {
      const total = (part==='speed'?speeds:stops).length+1;
      const current = view[part] || (part==='speed' && n>0 ? 8 : 0);
      view[part] = clamp(current+n,0,total-1);
    }
    draw();
    hint(part==='ev' ? (view.ev/3).toFixed(1)+' EV' : frame.exposure.label,950);
  }
  function point(u,v) {
    if (state.down || state.review) return;
    view.fx=clamp(u,.06,.94);
    view.fy=clamp(v,.1,.88);
    focus();
  }
  async function latest() {
    const ticket = ++request;
    await refresh();
    if (!live() || ticket!==request) return;
    if (photos.length) return putDown(project(photos[0]));
    // With an empty local roll, retain the original desk print shortcut.
    site.start(image,hash);
    site.press('project');
  }
  function press(part,hit) {
    if (!roll) {
      if (part==='project') site.press(part);
      return;
    }
    if (live()) {
      if (state.down) return;
      switch(part) {
        case 'album': return openAlbum();
        case 'back': return state.review ? endReview() : putDown();
        case 'project': return latest();
        case 'info': state.info = (state.info+1)%3; return show();
        case 'ok':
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
    const current = photos.find(p=>p.id===panel.dataset.photo);
    if (current) putDown(project(current));
  }
  let switched;
  return {
    start(){ sample(); },cancel,abort,press,step,
    get travel(){ return full ? .83 : state.down ? .35 : 0; },
    get settings(){ return view; },
    escape(){
      if (state.down || state.focus) { abort(); return true; }
      if (state.review) { endReview(); return true; }
      if (roll==='nest' || roll==='site' && panel.dataset.mode!=='single') { press('back'); return true; }
    },
    down(part){
      distance=0;
      switched=false;
      if (part==='shutter') begin('pointer');
      if (part==='info' && live()) thumbTimer = setTimeout(()=>{ switched=true; hint(sound.toggle()); },550);
      if (part==='album') thumbTimer = setTimeout(()=>{ switched=true; openAlbum(true); },550);
    },
    move(part,dx,dy,size){
      clearTimeout(thumbTimer);
      if (part==='shutter') {
        if (dy>=10 && Math.abs(dx)<28) fire();
        else if (Math.abs(dx)>28 || dy< -12) abort();
        return true;
      }
      if (!live()) return false;
      if (part==='display') {
        view.x=clamp(view.x-dx*3350/size,0,1100);
        view.y=clamp(view.y-dy*3350/size,0,460);
        if (!state.down) studio.focus();
        if (!panFrame) panFrame = requestAnimationFrame(()=>{ panFrame=0; draw(); });
        return true;
      }
      if (['speed','ev','aperture'].includes(part)) {
        distance+=dx-dy;
        const n = Math.trunc(distance/16);
        if (n) { adjust(part,n); distance-=16*n; }
        return true;
      }
    },
    release(part,tap){
      clearTimeout(thumbTimer);
      if (part==='shutter') { release('pointer',tap); return true; }
      return switched;
    },
    key(e){
      const key = e.key.toLowerCase();
      if (key==='a' && e.shiftKey) { if (!e.repeat) openAlbum(true); return true; }
      if (!live()) return false;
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
