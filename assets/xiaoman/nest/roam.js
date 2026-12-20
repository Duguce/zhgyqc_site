import { floorPlan, path, smooth } from './floor.mjs';
import { routine } from './routine.mjs';

// The core rig redraws these joints every frame. Compose a gait on top of
// that pose, leaving the site's own flight, drag and gesture clips untouched.
function gait(root) {
  const joints = new Map([...root.querySelectorAll('[id]')].map(el=>[el.id,el]));
  function shift(name, x, y, angle=0, cx=560, cy=1198) {
    const joint = joints.get(name);
    const base = joint.getAttribute('transform');
    joint.setAttribute('transform', 'translate('+x+' '+y+') rotate('+angle+' '+cx+' '+cy+') '+base);
  }
  return ({dir,turn,phase,stride,run,air,press}) => {
    const lean = dir*turn;
    const step = Math.sin(phase)*stride;
    const lift = step*step;
    const rise = lift * 40 * run + 310 * air;
    // Keep the supporting paw planted. The other follows a toe-first arc.
    for (const a of [-1,1]) {
      const side = a>0 ? 'R' : 'L';
      const swing = Math.max(0,a*step);
      shift('leg_'+side,-dir*Math.cos(phase)*stride*64*run,40*lift*run-86*swing-32*air,
        13*swing+10*air,670,1198);
      shift('ear_'+side,0,0,5*stride*Math.sin(phase*2-.82)-air*11,789,394);
    }
    shift('rig',step*13,-rise,0);
    shift('post',-step*16,-lift*13,step*3,560,921);
    shift('tail',-lean*53,39*stride*Math.sin(phase*2-1.1)+72*air, -7*lean,720,1110);
    shift('eyes',lean*44,0);
    shift('muzzle',lean*43,0);
    const shade = joints.get('shade').style;
    shade.opacity = +shade.opacity * (1-.86*air-.18*lift);
    shade.scale = (1-air*.52+.08*press)+' 1';
  };
}

export function roam(host, behavior, visit, continuity) {
  const state = behavior.state;
  const room = document.querySelector('.room');
  const layer = room.querySelector('.floor');
  const root = host.shadowRoot;
  const step = gait(root);
  const habits = routine();
  let crossing;
  host.addEventListener('crossing', e => {
    crossing = e.detail && crossingStep(e.detail);
    if (!crossing) habits.pause(state.time,true);
  });
  // A discarded document can restore a floor anchor, never a half-step.
  const anchor = ['window','lamp','desk','sun'].includes(visit.perch) ? visit.perch : 'rug';
  let place = state.action === 'sleep' ? 'bed' : anchor;
  let plan, aspect, size, route, frame, intent, pending, watchStart, lastClip;
  let sky, sun, baskAt = .5, hovered = false;
  const modal = document.getElementById('papers');
  const button = root.getElementById('messenger');
  function stand(at, behind) {
    const [x,y,k] = at;
    host.style.left = x+'%';
    host.style.top = y+'%';
    host.style.setProperty('--from-x',host.style.left);
    host.style.setProperty('--from-y',host.style.top);
    // Resize the SVG viewport rather than magnifying a rasterized pet.
    host.style.setProperty('--depth',k);
    const clip = behind ? plan.bed : '';
    if (lastClip !== clip) layer.style.clipPath = lastClip = clip;
    host.style.setProperty('--near-lamp',Math.max(0,1-Math.abs(31-x)/22));
  }
  function layout() {
    if (host.classList.contains('at-desk') && plan) return;
    const style = getComputedStyle(room);
    const crop = style.getPropertyValue('--crop').trim();
    const pan = 100 * (parseFloat(style.left) - innerWidth/2) / room.clientWidth;
    aspect = room.clientWidth/room.clientHeight;
    size = !host.classList.contains('at-desk') ? host.offsetWidth/room.clientWidth : .1;
    plan = floorPlan(crop,innerWidth/room.clientWidth,baskAt,size,pan);
    // Reconstruct the current step at the same point in the new composition.
    if (route) {
      const progress = route.elapsed/route.path.duration;
      const brake = route.brake;
      start(route.to,route.origin);
      route.brake = brake;
      route.elapsed = progress*route.path.duration;
      frame = route.path.sample(route.elapsed);
      stand(frame.point,frame.behind);
    } else stand(plan.points[place],place==='bed');
  }
  function start(to,origin) {
    const jump = place === 'bed' || to === 'bed';
    const track = path(origin || plan.points[place],plan.points[to],aspect,size,jump,intent.call);
    route = {to, origin, path:track, elapsed:0};
    host.dataset.walk = to;
  }
  function arrive() {
    if (place !== intent.to) {
      start(place==='bed' || (intent.to==='bed' && place!=='gate') ? 'gate' : intent.to);
      return;
    }
    const {action} = intent;
    intent = route = frame = null;
    delete host.dataset.walk;
    if (action==='watch') watchStart = state.time;
    behavior.act(action==='watch' ? 'breath' : action, action==='sleep' ? 'direct' : 'idle');
  }
  function go(to,action,call=false) {
    // Follow the light on the next walk. Sunset must never slide a
    // seated resident across the rug when the solar arc resets.
    if (to==='sun' && place!=='sun') {
      baskAt = sun;
      layout();
    }
    if (intent?.action==='sleep') continuity.note('wake');
    if (action==='sleep') continuity.note('sleep');
    watchStart = null;
    intent = {to,action,call};
    behavior.interact('move');
    if (!route) arrive();
    // Finish a leap, but brake on the ground when the bell redirects us.
    else if (!route.path.jump && route.to!==to) route.brake = .18;
  }
  function input(name,passive) {
    if (host.classList.contains('at-desk')) return false;
    if (passive) return !!(route || place==='bed' || pending);
    habits.pause(state.time,true);
    watchStart = null;
    const asleep = state.action==='sleep' || state.action==='yawn';
    const call = name==='spread';
    if (asleep) {
      behavior.interact('wake');
      pending = [state.time+.91,call ? 'spread' : 'wag'];
    } else if (name==='sleep' && intent?.to!=='bed') {
      pending = null;
      go('bed','sleep');
    } else if (call || name==='sleep') {
      pending = null;
      go('rug',call ? 'spread' : 'wag',true);
    } else if (route) {
      // A tap during a jump lands safely before the cuddle.
      go(route.to,name);
    } else if (pending) {
      pending[1] = name;
    } else return false;
    return true;
  }
  const seat = document.getElementById('sit');
  let waiting = 0;
  function tick(dt) {
    const look = seat.hasAttribute('aria-busy') && !layer.inert && !route && !pending &&
      state.action !== 'yawn' && state.action !== 'sleep' && place !== 'bed' && watchStart == null;
    waiting = Math.max(0, Math.min(.72, waiting + (look ? dt : -dt*3)));
    if (host.classList.contains('at-desk')) return;
    // Finish an existing basket trip even while the desk owns focus.
    if (layer.inert && (!route || layer.classList.contains('crossing'))) return;
    if (state.action==='yawn' && !route && place!=='bed') go('bed','yawn');
    if (pending && state.time>=pending[0]) {
      const action = pending[1];
      pending = null;
      go('rug',action,true);
    }
    if (route) {
      const brake = route.brake!=null;
      const pace = brake ? smooth(route.brake/.18) : 1;
      route.elapsed += dt*pace;
      frame = route.path.sample(route.elapsed);
      frame.stride *= pace;
      frame.turn *= pace;
      stand(frame.point,frame.behind);
      if (route.elapsed>=route.path.duration) {
        place = route.to;
        host.dataset.spot = place;
        route = null;
        arrive();
      } else if (brake && (route.brake-=dt)<=0) {
        start(intent.to==='bed' ? 'gate' : intent.to,frame.point);
      }
    } else if (!pending && !modal?.open && !hovered && !button.matches(':focus-visible')) {
      const choice = habits.choose(state,place,sky,room.classList.contains('lit'),visit.from);
      if (choice) go(...choice);
    }
  }
  // A desk visit borrows the gait without advancing or replacing the
  // paused route. Short approaches take fewer steps than a full rug run.
  function crossingStep(sample) {
    const distance = 43 - parseFloat(host.style.left || 43);
    const bodies = Math.abs(distance)/(100*(size || .1));
    const dir = Math.sign(distance)*sample.facing;
    const steps = Math.max(1,Math.min(5,Math.round(bodies/.52)));
    const cycles=Math.max(1,Math.ceil(bodies*4.32/1.18));
    return {...sample, dir, cycle:cycles*sample.run,length:bodies*4.32/cycles, phase:Math.PI*steps*sample.run,
      stride:sample.stride*Math.min(1,bodies/.45,Math.abs(sample.facing)*1.4), run:1.24};
  }
  function pose(p) {
    if (crossing) {
      const {turn,press,air,dir,tilt,nod,ears} = crossing;
      p.aim = [dir*1.45,-1.3,turn];
      p.roll += tilt + dir*turn*5;
      p.detail.squash = .84*press;
      p.nodY += nod + 44*press - 24*air;
      p.flutter += .52*air;
      p.flick += ears;
      p.lids = Math.max(p.lids,crossing.blink);
      return;
    }
    if (host.classList.contains('at-desk')) return;
    if (frame) {
      const {dir,turn,stride,phase,air,press} = frame;
      p.aim = [dir*1.65,-.27-air,turn];
      p.roll += dir*turn*6 + 2.6*stride*Math.sin(phase-.46);
      p.detail.squash = .63*press;
      p.nodY += 20*stride*Math.sin(2*phase-.82)+28*press;
      p.flutter += .44*air+.12*stride;
      p.joy += turn*.23;
    } else if (waiting > .2) {
      const weight = smooth((waiting-.2)/.52);
      p.aim = [0,1.2,weight];
      p.nodY += 15*weight;
    } else if (watchStart!=null) {
      const t = state.time-watchStart;
      const weight = smooth(t/.45)*smooth((5-t)/.6);
      const snow = sky==='snow';
      const phase = t*(snow ? .69 : 1.34);
      p.aim = [-.67+.55*Math.sin(phase*3),-1.8+1.32*Math.sin(phase)**2,weight];
      p.nodY += weight*(snow ? -56 : 23);
      if (!snow) {
        p.detail.squash = .45*weight;
        p.lids = Math.max(p.lids,.31*weight);
      }
      p.roll += weight*(7+8*Math.sin(phase*2));
      if (t>=5) watchStart = null;
    }
  }
  function reset(finish=false) {
    if (finish && intent?.action==='sleep') behavior.act('sleep');
    place = state.action==='sleep' ? 'bed' : 'rug';
    intent = route = frame = pending = watchStart = null;
    delete host.dataset.walk;
    host.dataset.spot = place;
    habits.pause(state.time,true);
    if (plan) stand(plan.points[place],place==='bed');
  }
  function climate(weather,progress) {
    if (place === 'sun' && sky == null) {
      baskAt = progress;
      layout();
    }
    sky = weather;
    sun = progress;
  }
  button.addEventListener('pointerenter',e=>{hovered=e.pointerType==='mouse';});
  button.addEventListener('pointerleave',()=>{hovered=false;});
  new ResizeObserver(layout).observe(room);
  room.addEventListener('settled',layout);
  window.addEventListener('resize',layout);
  host.dataset.spot = place;
  layout();
  function draw() {
    if (host.classList.contains('at-desk')) return;
    if (crossing) step(crossing);
    else if (frame) step(frame);
  }
  return {input, tick, reset, climate, pose, draw, get step(){return crossing || frame}};
}
