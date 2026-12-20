import * as T from 'three';
import {V,group,mesh,glow,PI,sin} from './studio.js';

const curve=points=>new T.CatmullRomCurve3(points.map(p=>V(...p)),false,'catmullrom',.42);
export const clamp=x=>Math.min(1,Math.max(0,x));
const ease=x=>clamp(x)**2*(3-2*clamp(x));
const path=curve([[-3.6,1.8,-9.6],[-8.7,3.4,-11.6],[-14.4,4.9,-11.7],[-15.2,3.45,-4.9],
  [-13,1.65,2.55],[-10.2,1.49,2.8],[-6.8,1.48,2.8],[-4,1.51,2.8],
  [-1.71,1.62,3.59],[-.89,1.75,5.26],[0,1.78,5.99]]);
// Ease the first and last metre without speeding up the threshold crossing.
function travel(t){
  const ramp=x=>x*x*(2-x);
  const p=t<.1?.1*ramp(t*10):t>.9?1-.1*ramp((1-t)*10):t;
  return .46*p+.54*ease(t);
}
const seenKey='xm.retreat.arrived.v1';
function firstVisit(){
  try{return sessionStorage.getItem(seenKey)!=='1'}catch{return true}
}
function remember(){
  try{sessionStorage.setItem(seenKey,'1')}catch{}
}
const positions={
  room:[[0,1.78,5.99],[0,1.47,.7],49],
  door:[[-.62,1.59,3.36],[-4.5,1.67,2.8],54],
  beams:[[0,1.73,5.85],[0,3.65,1.92],65],
  desk:[[0,1.96,3.79],[0,1.08,1.55],51],
  outside:[[.29,2.21,-2.87],[3.4,.28,-29],59],
  rest:[[-2.32,.721,5.17],[-1.723,.262,3.55],40]
};
// Drag limits in radians. The room can look up at the beams and down at
// the rug. At the desk the elevation moves the eye around the work surface.
const limits={
  room:[1.46,-.49,.54],
  desk:[.88,-.29,.66],
  outside:[1.28,-.31,.4]
};

function guide(scene,soft,m){
  const feather=group(scene);
  mesh(feather,new T.PlaneGeometry(.246,.155),new T.MeshBasicMaterial({
    map:m.feather,transparent:true,depthWrite:false,side:T.DoubleSide
  }));
  glow(feather,soft,0,0,0,.69,.46);
  return feather;
}

export function journey(camera,scene,soft,m,door,options){
  const feather=guide(scene,soft,m),target=V(),ahead=V(),from=V();
  // A straight line from an oblique orbit crosses the wall or the lamp.
  // Bend into the clear space above the desk before crossing the moon gate.
  const inside=V(),outside=V(),direction=V(),endDirection=V();
  const passage=new T.CubicBezierCurve3(inside,V(0,2.83,3.16),V(0,2.13,-.38),outside);
  const reduced=options.reduced;
  let through=false,outbound=false;
  let view='room',elapsed=0,duration=0,startFov=47,u=1;
  let yaw=0,pitch=0,pan=0,tilt=0;
  function approach(u,point){
    path.getPoint(u,point);
    // Ease out the lateral drift before the railing and stay on the
    // centre line through the sill. The guide follows the very same arc.
    const straight=ease((u-.347)/.085)*(1-ease((u-.671)/.106));
    point.z+=(2.8-point.z)*straight;
  }
  function flight(u,t){
    approach(u,camera.position);
    // Pan independently of forward speed. Frame the waterfall, then the
    // facade and the open doors, finally settle on the desk's exact axis.
    const turn=-1.215+1.85*ease(u/.222)-.635*ease((u-.222)/.216)
      -Math.PI/2*ease((u-.615)/.355);
    const down=.018+.23*ease(u/.21)-.248*ease((u-.21)/.19)
      +.108*ease((u-.61)/.185)-(.108-.31/5.29)*ease((u-.795)/.205);
    target.set(Math.cos(turn),-down,sin(turn)).add(camera.position);
    camera.fov=58-9*ease((u-.68)/.32);
    door(ease((u-.518)/.112)*(1-ease((u-.77)/.17)));
    feather.visible=u>.362&&u<.714;
    if(feather.visible){
      approach(u+.078,ahead);
      feather.position.copy(ahead);
      feather.position.y+=.14*sin(t*3)-.12;
      feather.position.z+=.142*sin(t*3.5);
      feather.lookAt(camera.position);
      feather.rotateZ(.32*sin(t*3.6)+.09*sin(t*2.1));
      feather.scale.setScalar(ease((u-.362)/.08)*ease((.714-u)/.078));
    }
  }
  function orient(){
    camera.fov+=Math.max(0,1.48-camera.aspect)*26;
    camera.lookAt(target);camera.updateProjectionMatrix();camera.updateMatrixWorld();
  }
  const api={
    get view(){return view},get moving(){return elapsed<duration||view==='entry'},
    // Upload the facade, entrance and guide behind the loading veil. The
    // caller restores the opening pose before the first visible paint.
    prime(render){
      if(view!=='entry')return;
      for(const u of [.264,.575]){
        flight(u,0);orient();render();
      }
    },
    go(next,instant=false){
      // Only the final frame can complete a journey, including a replay.
      if(view==='entry')return;
      if(next==='entry'){
        if(reduced.matches)next=options.desk?'desk':'room';
      }else if(!Object.hasOwn(positions,next))return;
      through=(view==='outside')!==(next==='outside');
      outbound=next==='outside';
      if(through){
        (outbound?inside:outside).copy(camera.position);
        (outbound?outside:inside).set(...positions[next][0]);
      }
      if(next!=='entry'){
        // Blend unit sight lines so the longer room sight line cannot
        // delay the turn until the last part of a move to the desk.
        direction.subVectors(target,camera.position).normalize();
        endDirection.set(...positions[next][1]).sub(ahead.set(...positions[next][0])).normalize();
      }
      from.copy(camera.position);startFov=camera.fov-Math.max(0,1.48-camera.aspect)*26;
      duration=next==='entry'?10.6:instant||reduced.matches?0:
        through?2.36:1.23;
      elapsed=0;view=next;
      pan=tilt=yaw=pitch=0;
    },
    drag(x,y){
      if(api.moving)return;
      const [span,low,high]=limits[view]??[.76,-.31,.4];
      pan=T.MathUtils.clamp(pan+x,-span,span);
      tilt=T.MathUtils.clamp(tilt+y*(view==='room'?.64:1),low,high);
    },
    update(dt,t){
      elapsed=Math.min(duration,elapsed+dt);
      const progress=duration?elapsed/duration:1;
      feather.visible=false;
      if(view==='entry'){
        u=travel(progress);
        flight(u,t);
        if(progress===1){
          view='room';remember();options.arrived();
          if(options.desk)api.go('desk');
        }
      }else{
        door(0);
        const [pos,look,fov]=positions[view],k=ease(progress);
        camera.position.set(...pos);target.set(...look);
        if(k<1){
          camera.fov=startFov+(fov-startFov)*k;
          if(through)passage.getPoint(outbound?k:1-k,camera.position);
          else camera.position.lerp(from,1-k);
          target.lerpVectors(direction,endDirection,k).normalize().add(camera.position);
        }else{
          camera.fov=fov;
          const speed=reduced.matches?1:1-Math.exp(-dt*12);
          yaw+=(pan-yaw)*speed;pitch+=(tilt-pitch)*speed;
          if(view==='room'){
            // Orbit just in front of the desk rather than the window.
            // This shorter arc stays inside both walls and below the lantern.
            const radius=3.55;
            const down=Math.atan2(pos[1]-look[1],pos[2]-look[2])+pitch;
            camera.position.x+=radius*sin(yaw);
            camera.position.z-=radius*(1-Math.cos(yaw));
            camera.position.y+=pitch*.74;
            target.set(-sin(yaw),-Math.tan(down),-Math.cos(yaw)).add(camera.position);
          }else if(view==='outside'||view==='door'){
            target.sub(camera.position).applyEuler(new T.Euler(pitch,yaw,0,'YXZ')).add(camera.position);
          }else{
            const arm=ahead.subVectors(camera.position,target);
            // Ease the centre towards the front edge to keep the nearest
            // camera or cup within reach when looking along the desk.
            if(view==='desk'){
              const side=sin(yaw)**2;
              target.z+=.38*side;
              target.y-=.11*side;
            }
            const angle= Math.atan2(arm.x,arm.z)+yaw;
            const radius=Math.hypot(arm.x,arm.z);
            camera.position.x=target.x+sin(angle)*radius;
            camera.position.z=target.z+Math.cos(angle)*radius;
            camera.position.y+=pitch*1.3;
          }
        }
      }
      orient();
    }
  };
  const direct=Object.hasOwn(positions,options.direct);
  if(options.replay||(!direct&&firstVisit()))api.go('entry');
  else api.go(direct?options.direct:options.desk?'desk':'room',true);
  return api;
}
