import * as T from 'three';
import {roomOrbit,turnTo,detailView,wrapAngle} from './room-orbit.js';
import {guide} from './guide.js';
import {landing} from '../companion/walks.mjs';
import {V,PI,sin} from '../core/studio.js';

const curve=points=>new T.CatmullRomCurve3(points.map(p=>V(...p)),false,'catmullrom',.42);
export const clamp=x=>Math.min(1,Math.max(0,x));
const ease=x=>clamp(x)**2*(3-2*clamp(x));
const path=curve([[-3.6,1.8,-9.6],[-8.7,3.4,-11.6],[-15.4,5.2,-11.7],[-18.1,4.79,-5.15],
  [-14.63,2.32,2.32],[-10.2,1.49,2.8],[-6.8,1.48,2.8],[-4,1.51,2.8],
  [-1.71,1.62,3.59],[-.89,1.75,5.26],[0,1.78,5.99]]);
// Give the wider landing a moment of its own. Borrow time from the
// straight approach and the indoor glide, keeping the 12.2 s handoff.
function travel(t){
  const ramp=x=>x*x*(2-x);
  const p=t<.1?.1*ramp(t*10):t>.9?1-.1*ramp((1-t)*10):t;
  const landing=.012*ease((t-.385)/.145)-.026*ease((t-.521)/.145)+.014*ease((t-.65)/.179);
  return .46*p+.54*ease(t)+landing;
}
// Camera, doors, feather drift and gaze share the original cue sheet.
// Stretch only the arrival. The first glint and ambient motion use wall time.
const cueLength=10.6,entryDuration=12.2;
const cueAt=seconds=>seconds*cueLength/entryDuration;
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
  beams:[[0,1.36,5.99],[0,3.89,4.06],61],
  desk:[[0,1.96,3.79],[0,1.08,1.55],51],
  outside:[[.29,2.21,-2.87],[3.4,.28,-29],59],
  rest:[[-2.32,.721,5.17],[-1.723,.262,3.55],40]
};
// Drag limits in radians. The room can look up at the beams and down at
// the rug. At the desk the elevation moves the eye around the work surface.
const limits={
  room:[Infinity,-.82,.54],
  desk:[.88,-.29,.66],
  outside:[1.28,-.31,.4]
};

export function journey(camera,scene,soft,m,door,options){
  const {feather,fly}=guide(scene,soft,m,options.bookmark),target=V(),ahead=V(),from=V();
  // A straight line from an oblique orbit crosses the wall or the lamp.
  // Bend into the clear space above the desk before crossing the moon gate.
  const inside=V(),outside=V(),direction=V(),endDirection=V(),orbit=new T.Euler();
  const passage=new T.CubicBezierCurve3(inside,V(0,2.83,3.16),V(0,2.13,-.38),outside);
  const reduced=options.reduced;
  let through=false,outbound=false;
  let view='room',elapsed=0,duration=0,startFov=47;
  const detail=detailView(camera,reduced);
  let yaw=0,pitch=0,pan=0,tilt=0;
  let glance=0,lower=0,manual=false;
  function approach(u,point){
    path.getPoint(u,point);
    // One continuous cross-valley sweep. Interpolating the individual
    // Z knots here would accelerate twice before braking over the steps.
    const sweep=-11.7+14.5*ease((u-.17)/.281);
    const weight=ease((u-.15)/.049)*(1-ease((u-.671)/.106));
    point.z+=(sweep-point.z)*weight;
  }
  function flight(seconds){
    // Blend neighbouring rail samples around the valley bend. The
    // camera keeps moving through each knot without changing the cues.
    const u=travel(seconds/entryDuration);
    approach(u,camera.position);
    // Slide out from the near bank, returning to the original centreline
    // well before the bridge. No change to the guide or door timings.
    const arc=ease((u-.044)/.148)*(1-ease((u-.192)/.187));
    if(options.env)options.env.veil=1-ease((u-.014)/.247);
    const sweep=ease((u-.034)/.123)*(1-ease((u-.395)/.115));
    if(sweep){
      approach(u-.013,from);approach(u+.013,ahead);
      camera.position.lerp(from.add(ahead).multiplyScalar(.5),sweep*.59);
    }
    // Gain a little altitude over the near pines, then settle before
    // reaching the bridge. Keep the doorway and landing rails unchanged.
    camera.position.x-=.51*arc;
    camera.position.y+=.26*arc;
    // Pan independently of forward speed. Frame the waterfall, then the
    // facade and the open doors, finally settle on the desk's exact axis.
    // Let narrow viewports see the bend before we align with the rails.
    const bend=.247*(1-ease((camera.aspect-.46)/.95))*ease((u-.173)/.105)*(1-ease((u-.278)/.133));
    // Start following the vane after clearing the jamb. Ease the lead
    // back out before the stationary room pose.
    const lead=.128*ease((u-.66)/.098)*(1-ease((u-.758)/.19));
    const turn=bend-lead-1.215+2.192*ease(u/.248)-.977*ease((u-.248)/.194)
      -Math.PI/2*ease((u-.655)/.328);
    // Hold a little more sky over the roofline until the rail takes over.
    const reveal=ease((u-.07)/.17)*(1-ease((u-.26)/.19));
    const sky=.068*(1-ease((u-.033)/.124));
    // The framed painting is just above eye level on the bridge axis.
    // Keep it in sight until the jamb passes, then follow the feather.
    const painting=ease((u-.49)/.093)*(1-ease((u-.657)/.107));
    const down=.018-sky-.062*reveal+.386*ease(u/.31)-.404*ease((u-.31)/.17)
      -.026*painting+.108*ease((u-.66)/.158)-(.108-.31/5.29)*ease((u-.818)/.182);
    // Lead the feather into the open valley, easing off as it turns
    // toward the eaves. No look-at feedback from a moving screen point.
    const breath=.008*sweep*sin(u*15.3)-.012*arc+.019*ease(u/.086)*(1-ease((u-.09)/.093));
    target.set(Math.cos(turn),-down+breath,sin(turn)).add(camera.position);
    camera.fov=58+2.1*reveal-1.35*ease((u-.34)/.15)*(1-ease((u-.53)/.15))-2.2*painting-9*ease((u-.68)/.32);
    door(ease((u-.51)/.13)*(1-ease((u-.77)/.17)));
    approach(clamp(u+.078),ahead);
    fly(camera,target,ahead,cueAt(seconds),options.env?.gust??options.env?.wind??0,seconds);
  }
  function orient(){
    camera.fov+=Math.max(0,1.48-camera.aspect)*26;
    camera.lookAt(target);
    if(view==='entry'){
      const u=travel(elapsed/entryDuration);
      camera.rotateZ(.009*sin(14*u)*ease(u/.16)*(1-ease((u-.28)/.15)));
    }
    camera.updateProjectionMatrix();camera.updateMatrixWorld();
  }
  const api={
    get view(){return view},get entryTime(){return view==='entry'?elapsed:null},
    get focused(){return detail.active},
    focus(point){
      if(view!=='room'||api.moving)return;
      manual=true;pan=yaw;tilt=pitch;detail.focus(point);
    },
    get feather(){return feather.visible?feather.position:null},
    get entryCue(){return view==='entry'?cueAt(elapsed):null},
    get moving(){return elapsed<duration||view==='entry'},
    // Upload the facade, entrance and guide behind the loading veil. The
    // caller restores the opening pose before the first visible paint.
    prime(render){
      if(view!=='entry')return;
      for(const cue of [2.65,5.9]){
        flight(cue*entryDuration/cueLength);orient();render();
      }
    },
    go(next,instant=false){
      // Only the final frame can complete a journey, including a replay.
      if(view==='entry')return;
      if(next==='entry'){
        if(reduced.matches)next=options.desk?'desk':'room';
      }else if(!Object.hasOwn(positions,next))return;
      // A replay follows the arrival path, which has no fixed destination pose.
      through=next!=='entry'&&((view==='outside')!==(next==='outside'));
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
      // A full upward glance adds half a radian to the return to the desk.
      // Allow time to lower the gaze without speeding up the usual trip.
      duration=next==='entry'?entryDuration:instant||reduced.matches?0:
        through?2.36:1.23+(view==='room'?.32*ease((direction.y-.42)/.4):0);
      if(direction.dot(endDirection)<-.5&&duration>0&&next!=='entry')duration=Math.max(duration,2.1);
      detail.reset();
      elapsed=0;view=next;
      pan=tilt=yaw=pitch=glance=lower=0;manual=false;
    },
    drag(x,y){
      if(api.moving)return;
      if(detail.active)return detail.drag(x,y);
      const [span,low,high]=limits[view]??[.76,-.31,.4];
      // Let the framing offset decay in place, independently of the orbit.
      manual=true;
      pan=T.MathUtils.clamp(pan+x,-span,span);
      tilt=T.MathUtils.clamp(tilt+y*(view==='room'?.64:1),low,high);
    },
    update(dt,t){
      elapsed=Math.min(duration,elapsed+dt);
      const progress=duration?elapsed/duration:1;
      feather.visible=false;
      if(view==='entry'){
        flight(elapsed);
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
          if(direction.dot(endDirection)<-.5)turnTo(target,direction,endDirection,k);
          else target.lerpVectors(direction,endDirection,k).normalize();
          target.add(camera.position);
        }else{
          camera.fov=fov;
          const speed=reduced.matches?1:1-Math.exp(-dt*12);
          yaw+=(pan-yaw)*speed;pitch+=(tilt-pitch)*speed;
          if(view==='room'){
            if(Math.abs(yaw)>PI){
              const next=wrapAngle(yaw);pan+=next-yaw;yaw=next;
            }
            // Only reframe the untouched, centred room. The landing falls
            // below the normal crop. Keep the camera on its safe arc and
            // let the gaze follow at walking speed, never chase a jump.
            const pet=options.pet;
            const follow=pet?.destination&&!reduced.matches&&!manual;
            const walk=follow&&pet.phase==='wander';
            const landingSoon=follow&&pet.phase==='approach';
            const x=walk?pet.root.position.x+.168*pet.actor.loc.x:landing[0];
            const z=walk?pet.root.position.z+.168*pet.actor.loc.z:landing[1];
            const narrow=1-ease((camera.aspect-.54)/.73);
            const k=1-Math.exp(-dt*(1.84+narrow));
            const weight=follow?(landingSoon?.28:1):0;
            glance+=(-Math.atan2(x,pos[2]-z)*(.47+.46*narrow)*weight-glance)*k;
            lower+=(.265*weight-lower)*k;
            // Above the window, let the gaze travel farther than the eye.
            // Keep both reliefs inside the frame and the flower tips just
            // below the intervening beam, without moving the orbit back.
            const up=ease((-pitch-.2)/.62);
            const down=Math.atan2(pos[1]-look[1],pos[2]-look[2])+pitch+lower-.215*up;
            roomOrbit(camera.position,yaw);
            camera.position.y+=pitch*.74+.105*up;
            camera.fov+=3*up;
            target.set(-sin(yaw+glance),-Math.tan(down),-Math.cos(yaw+glance)).add(camera.position);
            detail.frame(target,dt);
          }else if(view==='outside'||view==='door'){
            target.sub(camera.position).applyEuler(orbit.set(pitch,yaw,0,'YXZ')).add(camera.position);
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
  const rear=options.direct==='rear';
  const direct=rear||Object.hasOwn(positions,options.direct);
  if(options.replay||(!direct&&firstVisit()))api.go('entry');
  else if(rear){
    api.go('room',true);
    api.drag(PI,.25);api.update(1,0);
  }
  else api.go(direct?options.direct:options.desk?'desk':'room',true);
  return api;
}
