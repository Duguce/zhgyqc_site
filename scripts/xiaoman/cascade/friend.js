import * as T from 'three';
import {V,group,contact} from './studio.js';
import {resident} from '../renderer/actor.js';
import {lighting} from '../renderer/lighting.js';

// Positions are in metres, while the gait solver runs in its original rig units.
export function friend(scene,asset,soft){
  const model=asset.getObjectByName('Xiaoman'),actor=resident(model);
  const root=group(scene),stage=group(root,0,0,0,'pet');
  const size=.168;
  stage.scale.setScalar(size);actor.loc.yaw=0;actor.speed=1.72;
  const lights=lighting(stage,model);
  lights.floor.visible=false;
  // The static sun pass excludes the moving rig. Soft paw shadows follow
  // the skeleton without rebuilding a depth map every frame.
  lights.key.castShadow=false;
  model.traverse(o=>{if(o.isMesh)o.castShadow=false});
  const paws=actor.rig.legs.map(()=>contact(root,soft,0,.004,0,.123,.11,.81));
  const shade=contact(root,soft,0,.002,0,.915,.622,.79);
  const table=V(0,.872,1.21),edge=V(-.392,.872,1.231),rug=V(-1.723,.012,3.55);
  const heading=Math.atan2(rug.x-edge.x,rug.z-edge.z);
  // Scale the flight to the distance, accounting for the rig's own .77-unit lift.
  const seconds=.76;
  const arc=.5*9.81*seconds**2-4*.77*size;
  actor.jumpDuration=seconds/.48;
  root.position.copy(table);
  let phase='table',age=0,offset=0;
  const begin=step=>{phase=step;age=0};
  function rest(){
    if(phase==='table'){
      // Approach along the back edge and clear the desk in a single bound.
      actor.move(edge.x/size,(edge.z-table.z)/size,heading);
      begin('approach');
    }else if(phase==='sleep'){
      actor.act('Stand');begin('wake');
    }
  }
  function travel(dt){
    age+=dt;
    if((phase==='up'||phase==='down')&&actor.jumpProgress>=.98){
      offset=0;
      if(phase==='up'){
        // Rebase only before the next solver tick, never between the
        // skeleton update and rendering the contact shadows.
        root.position.copy(table);
        actor.loc.x=edge.x/size;actor.loc.z=(edge.z-table.z)/size;
        actor.move(0,0,0);begin('finish');
      }else{
        actor.move(0,0,0);begin('settle');
      }
    }else if(phase==='approach'&&!actor.busy()){
      edge.copy(root.position).addScaledVector(V(actor.loc.x,0,actor.loc.z),size);
      actor.loc.x=actor.loc.z=0;root.position.copy(edge);
      actor.act('Jump');begin('down');
    }else if(phase==='wake'&&age>1){
      actor.move(0,0,Math.atan2(edge.x-rug.x,edge.z-rug.z));begin('turn');
    }else if(phase==='turn'&&!actor.busy()){
      actor.act('Jump');begin('up');
    }else if(phase==='settle'&&!actor.busy()){
      actor.act('Sleep');begin('sleep');
    }else if(phase==='finish'&&!actor.busy())begin('table');
  }
  function flight(){
    if(phase==='up'||phase==='down'){
      // Use the same 24–72% flight interval as the rig's Jump action.
      const up=phase==='up',u=Math.min(1,Math.max(0,(actor.jumpProgress-.24)/.48));
      root.position.lerpVectors(up?rug:edge,up?edge:rug,u);
      // Ballistic arc clears the tabletop in either direction.
      offset=arc*u*(1-u);
    }
  }
  const gaze={x:0,y:0};
  let subject,listened=false;
  function greet(t,eye){
    if(t===null||phase!=='table'){
      if(actor.target===gaze)actor.target=null;
      listened=false;
      return;
    }
    // Do not start a random idle gesture while the visitor is arriving.
    actor.idle=0;
    if(t<5.85)return;
    const follow=T.MathUtils.smoothstep(t,5.85,6.65);
    const turn=T.MathUtils.smoothstep(t,6.7,7.33);
    const visitor=T.MathUtils.smoothstep(t,9.05,10.27);
    const page=T.MathUtils.smoothstep(t,7.3,8.94);
    gaze.x=follow*T.MathUtils.lerp(-.92+.63*turn+.55*page,Math.tanh(eye.x*.51),visitor);
    gaze.y=follow*T.MathUtils.lerp(.28*turn-.09-.59*page,.08,visitor);
    actor.target=gaze;
    if(!listened&&t>=7.31){actor.act('Listen');listened=true}
  }
  return {
    root,model,actor,rest,pose(session){subject=session},get phase(){return phase},get asleep(){return phase==='sleep'},
    react(action){
      if(phase==='sleep'&&action==='Pet')rest();
      else if(phase==='table')actor.act(action);
    },
    tick(dt,e,entryTime=null,eye){
      travel(dt);
      greet(entryTime,eye);
      // The IK solver measures world coordinates in native rig units.
      // Isolate it from the lodge's metre scale until skinning and drawing.
      const parent=model.parent;
      model.parent=null;
      const shot=subject?.tick(dt,e.night,phase==='table');
      if(subject?.done)subject=null;
      try{actor.tick(dt,e,shot)}finally{model.parent=parent}
      flight();
      stage.position.y=offset;
      // Project onto the supporting surface, never onto a plane in midair.
      // Fade across the table lip as the shadow drops to the rug below.
      const z=root.position.z+actor.loc.z*size;
      const floor=z>2.395?rug.y:table.y;
      const lift=Math.max(0,root.position.y+offset-floor);
      shade.position.set(actor.loc.x*size,floor+.002-root.position.y,actor.loc.z*size);
      shade.scale.setScalar(1+lift*.52);
      const fade=offset>0?Math.min(1,Math.abs(z-2.395)/.42):1;
      shade.material.opacity=.79*fade/(1+lift*4);
      for(const [i,leg] of actor.rig.legs.entries()){
        const pad=paws[i];
        pad.position.setFromMatrixPosition(leg.toe.matrixWorld).multiplyScalar(size);
        pad.material.opacity=.8*Math.max(0,1-pad.position.y/.082);
        pad.position.y=.004;
        pad.visible=offset===0;
      }
      lights.illuminate(e,actor,actor.time<.05?2:dt);
      // Keep shadow and fill directions relative to the rig in the shared scene.
      lights.fill.target=lights.rim.target=lights.key.target;
      const attenuation=e.night?.32:.51;
      for(const light of stage.children)if(light.isLight)light.intensity*=attenuation;
    }
  };
}
