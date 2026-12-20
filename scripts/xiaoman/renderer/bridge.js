import {arrival} from './arrival.mjs';
import {response} from '../../../assets/xiaoman/core/repertoire.mjs';
import {clamp,follow,wrap} from './motion.mjs';
import {supportGoal} from '../model/postures.mjs';

// The room already moves the host. Animate relative to that moving footprint
// so the root displacement is applied exactly once, including on reversals.
export function floorStep(frame,yaw,body) {
  const {phase,stride,turn,dir,run,press=0,air=0}=frame;
  const u=frame.cycle??phase/(2*Math.PI),load=stride*(1-air);
  return {
    advance:()=>({x:0,z:0,yaw,u,load,diagonal:clamp((run-1)*2,0,1),
      steer:dir*turn,lead:turn,accel:0,push:press,braking:press}),
    step(leg) {
      const goal=supportGoal(leg,body);
      const t=(u+(leg.front?.25:0)+(leg.side>0?.5:0))%1;
      const swing=clamp(t/.4,0,1),arc=16*swing*swing*(1-swing)*(1-swing);
      const reach=load*(frame.length||1.22);
      // During stance the negative linear term exactly cancels the room's travel.
      const offset=(swing*swing*(3-2*swing)-t-.3)*reach;
      goal.p.z+=offset;
      goal.arc=arc*load;
      goal.shift=offset;
      goal.p.y+=goal.arc*(leg.front?.19:.15)+air*(leg.front?.18:.24);
      goal.roll+=goal.arc*(.58-.96*swing);
      return goal;
    }
  };
}

export function director(actor,host) {
  const room=host.closest('.room');
  let turn,previous,flightAge,near,restTime=0,spin=0;
  const num=name=>Number(host.style.getPropertyValue('--'+name))||0;
  return (s,v,frame,sky)=>{
    const desk=host.classList.contains('at-desk');
    if(desk) frame=null;
    const initial=previous===undefined;
    // On dismissal the controller is frozen. Its flight phase runs in
    // reverse, so keep advancing the secondary springs on that clock.
    const age=s.action==='fly'?s.time-s.start:undefined;
    const elapsed=previous===s.time && age!=null && flightAge!=null?
      Math.abs(age-flightAge):s.time-(previous??s.time-.016);
    const dt=clamp(elapsed,0,.1);
    flightAge=age;
    previous=s.time;
    const w=s.weather;
    const cue=response(s,desk,frame);
    const change=turn!==s.turn;
    turn=s.turn;
    const sleeping=cue.pose==='Curl';
    restTime=!s.action&&!frame&&!desk?restTime+dt:0;
    const site=!room&&!desk&&!frame;
    const flight=site && age!=null?arrival(age):null;
    // Retain the front-facing seated silhouette through short reactions.
    const sit=site && cue.pose==='Stand' &&
      !['drag','vault','twirl','chase','circle','seek','tumble'].includes(s.action);
    const pose=restTime>16&&s.rest>.9?'Lie':sit?'Sit':cue.pose;
    if(pose!==actor.mode) actor.act(pose);
    if(change && cue.gesture && !flight) actor.act(cue.gesture,s.mirror?-1:1);
    actor.mood=cue.mood;
    const sign=s.mirror?-1:1;
    actor.target={x:clamp(v.gx*sign,-1,1),y:clamp(-v.gy,-1,1)};
    actor.grab=+(s.action==='drag');
    actor.height=.21;
    const yaw=desk?0:frame?Math.sign(frame.dir)*frame.turn*1.47:site?-.055:-.21*sign;
    actor.loc.yaw=near!==desk?yaw:follow(actor.loc.yaw,yaw,frame?21:8,dt);
    near=desk;
    // Turn in the airborne part of the existing twirl. Interrupted
    // turns settle by the shorter arc instead of snapping to the front.
    if(!desk&&!frame&&s.action==='twirl'){
      const t=clamp((s.time-s.start-.24)/1.26,0,1);
      spin=sign*2*Math.PI*t*t*(3-2*t);
    } else spin=follow(wrap(spin),0,16,dt);
    const temp=w.temperature??(16+w.warmth*22);
    const env={scene:desk?'Desk':room?'Room':'Site',alive:false,temp,night:w.night,
      sky:w.rain||sky==='rain'?'Rain':'Clear',snow:+(w.snow||sky==='snow'),wind:w.wind,
      outside:w.outside,cloud:w.fog||sky==='fog'?.92:sky==='overcast'?.8:w.cloudy?.55:0,light:w.light,cold:clamp((9-temp)/18,0,1),
      lamp:room?.classList.contains('lit')?(desk?.84:num('near-lamp')):0,
      holo:host.classList.contains('beside-screen'),ledge:+desk,
      flight,site,spread:flight?.spread??v.open,vault:frame?.air*.96||0,
      path:frame?floorStep(frame,actor.loc.yaw,actor.body):null};
    if(desk) {
      env.grip=['left','right'].map(key=>({land:num(key+'-paw'),lift:num('grip-'+key)}));
      env.lean=num('grip-lean');
      env.rest=num('grip-rest');
    }
    // A wag should leave the eyes readable. The full happy morph is a
    // closed-eye smile, reserved for deliberate play and affection.
    if(cue.gesture==='Swish')env.smile=.26;
    // Use a single sampling clock for the viewfinder, desk contact and lids.
    const shot={x:0,y:0,bite:s.action==='feed'?v.bite:undefined,paw:v.paw,joy:v.joy,nod:v.nod,ear:v.flick,roll:-v.roll,
      wink:v.wink,lids:sleeping?Math.max(v.close,s.curl):v.close};
    if(flight) shot.lids=0;
    // A saved sleeping companion should already be curled up when the
    // model arrives. Only new sleep requests play the full descent.
    if(initial&&sleeping&&s.curl>.9)actor.tick(3.5,env,shot);
    // Keep the secondary springs stable after a delayed frame. The room
    // supplies an absolute foot phase, so substeps cannot advance it twice.
    const steps=Math.max(1,Math.ceil(dt*30));
    for(let i=0;i<steps;i++) actor.tick(dt/steps,env,shot);
    if(Math.abs(spin)>.0001){
      actor.travel.rotation.y+=spin;
      actor.travel.updateMatrixWorld(true);
    }
    return {desk,env,dt,peek:desk?num('peek'):0};
  };
}
