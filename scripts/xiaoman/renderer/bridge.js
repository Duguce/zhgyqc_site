import {arrival} from './arrival.mjs';
import {response} from '../../../assets/xiaoman/core/repertoire.mjs';
import {clamp,follow,wrap} from './motion.mjs';

export function director(actor) {
  let turn,previous,flightAge,restTime=0,spin=0;
  return (s,v,sky)=>{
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
    const cue=response(s);
    const change=turn!==s.turn;
    turn=s.turn;
    const sleeping=cue.pose==='Curl';
    restTime=!s.action?restTime+dt:0;
    const flight=age!=null?arrival(age):null;
    // Retain the front-facing seated silhouette through short reactions.
    const sit=cue.pose==='Stand' &&
      !['drag','vault','twirl','chase','circle','seek','tumble'].includes(s.action);
    const pose=restTime>16&&s.rest>.9?'Lie':sit?'Sit':cue.pose;
    if(pose!==actor.mode) actor.act(pose);
    if(change && cue.gesture && !flight) actor.act(cue.gesture,s.mirror?-1:1);
    actor.mood=cue.mood;
    const sign=s.mirror?-1:1;
    actor.target={x:clamp(v.gx*sign,-1,1),y:clamp(-v.gy,-1,1)};
    actor.grab=+(s.action==='drag');
    actor.height=.21;
    actor.loc.yaw=initial?-.055:follow(actor.loc.yaw,-.055,8,dt);
    // Turn in the airborne part of the existing twirl. Interrupted
    // turns settle by the shorter arc instead of snapping to the front.
    if(s.action==='twirl'){
      const t=clamp((s.time-s.start-.24)/1.26,0,1);
      spin=sign*2*Math.PI*t*t*(3-2*t);
    } else spin=follow(wrap(spin),0,16,dt);
    const temp=w.temperature??(16+w.warmth*22);
    const env={scene:'Site',alive:false,temp,night:w.night,
      sky:w.rain||sky==='rain'?'Rain':'Clear',snow:+(w.snow||sky==='snow'),wind:w.wind,
      outside:w.outside,cloud:w.fog||sky==='fog'?.92:sky==='overcast'?.8:w.cloudy?.55:0,light:w.light,cold:clamp((9-temp)/18,0,1),
      lamp:0,holo:false,ledge:0,flight,site:true,spread:flight?.spread??v.open,vault:0};
    // A wag should leave the eyes readable. The full happy morph is a
    // closed-eye smile, reserved for deliberate play and affection.
    if(cue.gesture==='Swish')env.smile=.26;
    const shot={x:0,y:0,bite:s.action==='feed'?v.bite:undefined,paw:v.paw,joy:v.joy,nod:v.nod,ear:v.flick,roll:-v.roll,
      wink:v.wink,lids:sleeping?Math.max(v.close,s.curl):v.close};
    if(flight) shot.lids=0;
    // A saved sleeping companion should already be curled up when the
    // model arrives. Only new sleep requests play the full descent.
    if(initial&&sleeping&&s.curl>.9)actor.tick(3.5,env,shot);
    // Keep the secondary springs stable after a delayed frame.
    const steps=Math.max(1,Math.ceil(dt*30));
    for(let i=0;i<steps;i++) actor.tick(dt/steps,env,shot);
    if(Math.abs(spin)>.0001){
      actor.travel.rotation.y+=spin;
      actor.travel.updateMatrixWorld(true);
    }
    return {env,dt};
  };
}
