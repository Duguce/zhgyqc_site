import {clamp} from './optics.mjs';

// Derive every crop from the unmodified framing. Internal focus changes
// magnification around the optical axis, never the user's zoom setting.
export function crop({x,y,zoom=1,depth=0}) {
  const z=zoom*(1+.0038*depth+.003*Math.max(0,depth-2));
  const delta=1/zoom-1/z;
  return {x:x+750*delta,y:y+500*delta,z};
}

export function framed(view,eyes) {
  if (view.plane!==1 || eyes.length!==2) return false;
  const {x,y,z}=crop(view);
  const u=((eyes[0].x+eyes[1].x)/2-x)*z;
  const v=((eyes[0].y+eyes[1].y)/2-y)*z;
  const size=Math.hypot(eyes[0].x-eyes[1].x,eyes[0].y-eyes[1].y)*z;
  return size>49 && Math.hypot((u-750)/495,(v-500)/373)<1 &&
    (view.target!=='point' || Math.hypot(u-view.fx*1500,v-view.fy*1000)<size*1.85);
}

// Coordinates in the common 2600 px world. Keep a small dead band near the
// middle so an idle breath cannot switch between the two eyes every frame.
export function track(view,eyes,dt,immediate=false) {
  if (view.target==='point') return;
  const box=crop(view), z=box.z;
  const visible = eyes.map(p=>({...p,x:(p.x-box.x)*z,y:(p.y-box.y)*z}))
    .filter(p=>p.x>74 && p.x<1426 && p.y>68 && p.y<876);
  const score = p=>Math.hypot(p.x-750,p.y-500)-(view.target===p.id?36:0);
  const best = visible.filter(p=>p.open).sort((a,b)=>score(a)-score(b))[0];
  let aim = best;
  if (!aim && visible.length) {
    const [a,b=a] = visible;
    aim = {id:'face',x:(a.x+b.x)/2,y:(a.y+b.y)/2};
  }
  const k = immediate ? 1 : 1-Math.exp(-dt/(best ? 46 : 95));
  const x = aim ? aim.x/1500 : .5, y = aim ? aim.y/1000 : .43;
  view.fx = (view.fx ?? x)*(1-k)+x*k;
  view.fy = (view.fy ?? y)*(1-k)+y*k;
  view.target = aim?.id || 'center';
  view.plane = aim ? 1 : box.y+1000*y/z<760 ? 0 : 2;
}

// Follow the pointer with bounded momentum. No overshoot at the plate edge.
export function pan(view) {
  let x=view.x, y=view.y, vx=0, vy=0, last=0;
  function stop() { x=view.x; y=view.y; vx=vy=last=0; }
  const right=()=>2600-1500/(view.zoom ?? 1);
  const bottom=()=>1460-1000/(view.zoom ?? 1);
  return {stop,
    zoom(factor,u,v) {
      const before=view.zoom ?? 1;
      view.zoom=clamp(before*factor,.72,1.25);
      const diff=1/before-1/view.zoom;
      view.x=clamp(view.x+1500*u*diff,0,right());
      view.y=clamp(view.y+1000*v*diff,0,bottom());
      stop();
    },
    drag(dx,dy,now) {
      const dt=clamp(now-last,8,55);
      vx = last ? .6*vx+.4*dx/dt : 0;
      vy = last ? .6*vy+.4*dy/dt : 0;
      x=clamp(x+dx,0,right());
      y=clamp(y+dy,0,bottom());
      last=now;
    },
    release(now) {
      if (now-last<65) {
        x=clamp(x+clamp(vx*42,-70,70),0,right());
        y=clamp(y+clamp(vy*42,-44,44),0,bottom());
      }
      last=vx=vy=0;
    },
    tick(dt,reduced) {
      const k=reduced ? 1 : 1-Math.exp(-dt/(last?22:54));
      view.x=Math.abs(x-view.x)<.4 ? x : view.x+(x-view.x)*k;
      view.y=Math.abs(y-view.y)<.4 ? y : view.y+(y-view.y)*k;
      return view.x!==x || view.y!==y;
    }
  };
}
