// Keep both endpoints mounted through a reversible transition. The inset
// always contains a complete sensor frame before the first visible pixel.
export function eyepiece(panel,reduced,actions) {
  const shell=document.createElement('div');
  const glass=document.createElement('div');
  const screen=document.createElement('canvas');
  shell.className='eyepiece';
  glass.className='ground-glass';
  screen.width=1500;
  screen.height=1000;
  glass.append(screen);
  shell.append(glass);
  const caption=document.createElement('div');
  caption.className='finder-guide';
  caption.textContent='Tap to focus   ·   Hold to shoot   ·   Tap outside to return';
  shell.append(caption);
  let open=false, anim, timer, zoomFrame, magnify=1, origin, held, moved, previous;
  const points=new Map();
  const listen=(name,fn)=>shell.addEventListener(name,fn);
  const measure=()=>glass.getBoundingClientRect();
  function clear() {
    clearTimeout(timer);
    cancelAnimationFrame(zoomFrame);
    zoomFrame=0;
    magnify=1;
    points.clear();
    held=false;
  }
  function dispose() {
    clear();
    open=false;
    if (anim) for (const a of anim) { a.onfinish=null; a.cancel(); }
    anim=null;
    shell.remove();
    delete panel.dataset.finder;
  }
  function toggle(hit) {
    clear();
    open=!open;
    if (!anim && open) {
      const rect=panel.querySelector('canvas').getBoundingClientRect();
      panel.append(shell);
      const box=measure();
      const x=rect.left+rect.width*(hit?.u ?? .22)-box.left-box.width/2;
      const y=rect.top+rect.height*(hit?.v ?? .36)-box.top-box.height/2;
      const duration=reduced.matches ? 0 : 365;
      const timing={duration,fill:'both',easing:'cubic-bezier(.3,0,.18,1)'};
      anim=[
        shell.animate([{opacity:0},{opacity:1,offset:.82},{opacity:1}],timing),
        glass.animate([{transform:'translate3d('+x+'px,'+y+'px,0) scale(.1)',opacity:.15},
          {opacity:1,offset:.48},{transform:'none',opacity:1}],timing)
      ];
      anim[1].onfinish=()=>{
        if (open) panel.dataset.finder='open';
        else dispose();
      };
    }
    panel.dataset.finder=open?'entering':'leaving';
    actions.show();
    if (reduced.matches) {
      if (!open) dispose();
      else panel.dataset.finder='open';
      return;
    }
    // play() can seek to the opposite end when reversed at exactly 0 or
    // duration. A second input in the same frame must not flash that endpoint.
    for (const a of anim) {
      const end=a.effect.getComputedTiming().endTime;
      a.currentTime=Math.max(.01,Math.min(end-.01,a.currentTime || 0));
      a.playbackRate=open ? 1 : -1;
      a.play();
    }
  }
  async function lower() {
    if (open) toggle();
    if (anim) await anim[1].finished.catch(()=>{});
  }
  function zoom(factor,x,y) {
    const rect=measure();
    origin=[Math.max(0,Math.min(1,(x-rect.left)/rect.width)),Math.max(0,Math.min(1,(y-rect.top)/rect.height))];
    magnify*=factor;
    if (!zoomFrame) zoomFrame=requestAnimationFrame(function step(){
      const delta=magnify**(reduced.matches?1:.42);
      actions.zoom(delta,...origin);
      magnify/=delta;
      zoomFrame=Math.abs(magnify-1)>.0004?requestAnimationFrame(step):0;
    });
  }
  listen('wheel',e=>{
    e.stopPropagation();
    if (e.ctrlKey || e.metaKey) return;
    e.preventDefault();
    zoom(Math.exp(-Math.min(.22,Math.max(-.22,e.deltaY*(e.deltaMode?.04:.0016)))),e.clientX,e.clientY);
  });
  listen('click',e=>{
    e.stopPropagation();
    if (open && e.target!==screen && !points.size) toggle();
  });
  listen('pointerdown',e=>{
    if (!open || e.button || e.target!==screen) return;
    screen.setPointerCapture(e.pointerId);
    points.set(e.pointerId,{x:e.clientX,y:e.clientY});
    clearTimeout(timer);
    if (points.size>1) { moved=true; return; }
    previous={x:e.clientX,y:e.clientY};
    moved=held=false;
    timer=setTimeout(()=>{
      held=true;
      actions.shoot();
    },460);
  });
  listen('pointermove',e=>{
    const p=points.get(e.pointerId);
    if (!p || held) return;
    const x=e.clientX,y=e.clientY;
    if (!moved && Math.hypot(x-previous.x,y-previous.y)<5) return;
    moved=true;
    clearTimeout(timer);
    const q=[...points.values()].find(item=>item!==p);
    if (q) {
      const before=Math.hypot(p.x-q.x,p.y-q.y);
      if (before>12) zoom(Math.hypot(x-q.x,y-q.y)/before,(x+q.x)/2,(y+q.y)/2);
    } else actions.drag(x-p.x,y-p.y,measure().width);
    p.x=x; p.y=y;
  });
  listen('pointerup',e=>{
    if (!points.delete(e.pointerId) || points.size) return;
    clearTimeout(timer);
    if (moved) actions.release();
    else if (!held) {
      const box=measure();
      actions.point((e.clientX-box.left)/box.width,(e.clientY-box.top)/box.height);
    }
    held=false;
  });
  listen('pointercancel',clear);
  return {toggle,lower,dispose,clear,screen,get open(){return open;},get visible(){return shell.isConnected;}};
}
