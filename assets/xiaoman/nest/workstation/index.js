import { projection } from './motion.mjs';
import { browser } from './browser.js';

export function workstation(room,rail,reduced,catalog) {
  const panel = document.getElementById('projector');
  panel.innerHTML = SCREEN;
  const monitor = panel.querySelector('.monitor');
  const display = panel.querySelector('.display');
  const spill = panel.querySelector('.spill');
  const beam = panel.querySelector('.beam');
  const emitter = panel.querySelector('.emitter');
  const expand = panel.querySelector('.expand');
  const mini = room.querySelector('.mini');
  const backdrop = room.querySelector('.scenery');
  const portrait = matchMedia('(max-aspect-ratio:39/50)');
  const pet = document.getElementById('resident');
  const trigger = room.querySelector('#desk .computer');
  const site = browser(panel,catalog,dismiss);
  let sizing, opener;
  let time = 0, target = 0, last = 0, frame = 0, geometry, offset = 0;

  // Measure the actual lid after travel and on resize only. The room
  // retains its current parallax until the beam has fully disappeared.
  function measure() {
    const lid = mini.getBoundingClientRect();
    const y = lid.top + .41*lid.height - offset;
    const x = lid.left + .5*lid.width;
    geometry = {x,y,drop:panel.clientHeight*.78-y,diameter:lid.width*.68,
      width:monitor.offsetWidth,left:monitor.offsetLeft,bottom:monitor.offsetTop+monitor.offsetHeight};
    panel.style.setProperty('--x',x+'px');
    panel.style.setProperty('--diameter',geometry.diameter+'px');
  }
  function draw() {
    const pose = projection(time);
    const {x,y,drop,diameter,width,left,bottom} = geometry;
    offset = pose.shift*drop;
    const base = y+offset;
    room.style.translate = '-50% calc(-50% + '+offset+'px)';
    // The portrait crop has less sky above the sill. Extend only the
    // scenery around its existing pivot so the top edge stays covered.
    backdrop.style.scale = portrait.matches ? String(1+.15*pose.shift) : '';
    panel.style.setProperty('--y',base+'px');
    spill.style.opacity = pose.power;
    emitter.style.opacity = pose.power;
    beam.style.opacity = pose.beam;
    const sx = .04+.96*pose.spread, sy = .012+.988*pose.rise;
    const dx = (x-left)*(1-sx), dy = base-bottom-(y+drop-bottom)*pose.rise;
    const a = left+dx, b = bottom+dy;
    const point = (u,v)=>u+'px '+v+'px';
    beam.style.clipPath = 'polygon('+[point(x-diameter*.2,base),point(a+8,b-1),
      point(a+width*sx-8,b-1),point(x+diameter*.2,base)].join(',')+')';
    monitor.style.opacity = pose.opacity;
    // Resolve the page only once the glass is tall enough for the text.
    display.style.opacity = pose.content;
    monitor.style.transform = time === 1 ? 'none'
      : 'translate3d('+dx+'px,'+dy+'px,0) scale('+sx+','+sy+')';
    if (pet.classList.contains('at-desk')) {
      // Change perch only while the head and both paws are below the rail.
      pet.classList.toggle('beside-screen',pose.side);
      pet.style.setProperty('--peek',pose.duck);
      pet.style.setProperty('--left-paw',pose.left);
      pet.style.setProperty('--right-paw',pose.right);
    }
  }
  function tick(now) {
    frame = 0;
    if (!panel.open) return;
    const dt = last ? Math.min(50,now-last) : 0;
    last = now;
    time = reduced.matches ? target : Math.max(0,Math.min(1,time+dt*(target ? 1/890 : -1/720)));
    draw();
    if (time !== target) frame = requestAnimationFrame(tick);
    else if (!target) stop();
    else panel.dataset.phase = 'open';
  }
  function enlarge(value) {
    const from = monitor.getBoundingClientRect();
    sizing?.cancel();
    panel.classList.toggle('large',value);
    expand.setAttribute('aria-pressed',String(value));
    expand.setAttribute('aria-label',value ? 'Restore screen' : 'Expand screen');
    measure();
    if (!time || reduced.matches) return;
    // Reflow the embedded document once. Animate the visual rectangle,
    // keeping its lower edge attached and allowing a mid-resize reversal.
    const to = monitor.getBoundingClientRect();
    const dx = from.left-to.left, dy = from.bottom-to.bottom;
    const start = 'translate('+dx+'px,'+dy+'px) scale('+from.width/to.width+','+from.height/to.height+')';
    sizing = monitor.animate([{transform:start},{transform:'none'}],
      {duration:310,easing:'cubic-bezier(.22,.7,.24,1)'});
  }
  async function dismiss() {
    if (!target) return;
    panel.dataset.phase = 'closing';
    target = 0;
    if (panel.classList.contains('large')) enlarge(false);
    if (sizing?.playState === 'running') await sizing.finished.catch(()=>{});
    if (!panel.open || target) return;
    last = performance.now();
    if (!frame) frame = requestAnimationFrame(tick);
  }
  let closePrint;
  function stop() {
    if (!rail.projecting) return;
    cancelAnimationFrame(frame);
    sizing?.cancel();
    sizing = null;
    frame = time = target = last = 0;
    draw();
    room.style.removeProperty('translate');
    backdrop.style.removeProperty('scale');
    rail.projecting = false;
    closePrint?.();
    closePrint = null;
    site.reset();
    panel.classList.remove('large');
    delete panel.dataset.phase;
    if (panel.open) panel.close();
    if (!opener.closest('[inert]')) opener.focus({preventScroll:true});
  }
  function open(url,source = trigger) {
    if (rail.projecting || trigger.closest('[inert]') || document.querySelector('dialog[open]')) return;
    rail.cancelInput?.();
    opener = source;
    rail.projecting = true;
    target = 1;
    panel.dataset.phase = 'opening';
    panel.showModal();
    panel.focus({preventScroll:true});
    enlarge(false);
    tick(performance.now());
    if (url?.showPrint) closePrint = url.showPrint(panel);
    else site.start(url);
  }
  expand.onclick = () => {
    if (time === 1 && target) enlarge(!panel.classList.contains('large'));
  };
  panel.querySelector('.close').onclick = dismiss;
  panel.addEventListener('cancel',e=>{ e.preventDefault(); dismiss(); });
  panel.addEventListener('click',e=>{ if (e.target === panel) dismiss(); });
  panel.addEventListener('close',()=>{ if (!panel.open) stop(); });
  window.addEventListener('pagehide',stop);
  window.addEventListener('resize',()=>{
    if (!panel.open) return;
    sizing?.cancel();
    measure();
    draw();
  });
  trigger.onclick = () => open();
  if (document.querySelector('meta[data-preview]') && new URLSearchParams(location.search).get('projector') === 'open') {
    room.addEventListener('ready',()=>{ if (!trigger.closest('[inert]')) open(); },{once:true});
  }
  room.addEventListener('settled',()=>{
    if (rail.wake) {
      rail.wake = false;
      open();
    }
  });
  return open;
}
