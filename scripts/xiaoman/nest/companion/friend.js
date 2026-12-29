import {carpetHeight,landing,outing,walks} from './walks.mjs';
import {routine,habits} from './routine.mjs';
import * as T from 'three';
import {V,group,contact} from '../core/studio.js';
import {resident} from '../../renderer/actor.js';
import {journey,wrap} from '../../renderer/motion.mjs';
import {lighting} from '../../renderer/lighting.js';

// Local reflected light on the existing hand-painted surfaces. Keep the
// site portrait and camera inspector independent of the room materials.
function roomFill(lights){
  const tint={value:new T.Vector4()},target=new T.Vector4();
  const sky={value:new T.Vector4()},source=new T.Vector4();
  const silk={value:new T.Vector4(0,0,0,0)},dye=new T.Vector4(),pigment=new T.Color();
  let swatch;
  const ribbons=lights.art.ribbons.map(part=>[part,part.material]);
  for(const [part,mat] of [...lights.meshes,...ribbons]){
    const eye=/^Jade/.test(part.name);
    if(!eye&&!/^(Coat|Ruff|Cheeks|Down|Cloud_tail|Ear_fans|Paws|Wings|Kerchief)(Nap)?$/.test(part.name))continue;
    const compile=mat.onBeforeCompile;
    mat.onBeforeCompile=s=>{
      compile(s);
      s.uniforms.nestLight=tint;
      s.uniforms.nestSky=sky;
      if(part.name==='Kerchief'){
        s.uniforms.nestSilk=silk;
        s.fragmentShader='uniform vec4 nestSilk;\n'+s.fragmentShader;
      }
      const paint=eye?`
        // A curved reflection, with the muntin fading first at a distance.
        vec2 pane=(glass-vec2(.246+.089*nestSky.x,-.38+.044*nestSky.y))*vec2(1.,1.26);
        pane.x+=pane.y*pane.y;
        float bar=smoothstep(.012,.022+aa,abs(pane.x+.049));
        float disc=1.-smoothstep(.12-aa,.12+aa,length(pane));
        outgoingLight+=mix(vec3(.19,.33,.48),vec3(.56,.75,.91),smoothstep(-.09,.07,-pane.y))
          *nestLight.x*disc*irisMask*mix(.42,1.,bar);
        outgoingLight+=vec3(.36,.19,.064)*nestLight.y*exp(-14.*length(glass+vec2(.47,.18)));
      `:`
        ${part.name==='Kerchief'?`
        // Preserve the existing weave and the contrast of the dyed folds.
        vec3 fabric=nestSilk.rgb*(1.35*outgoingLight.r+.7*outgoingLight.g);
        outgoingLight=mix(outgoingLight,fabric,nestSilk.w*.96);`:''}
        vec3 axisN=normalize(normal*mat3(viewMatrix));
        float downLight=max(0.,-axisN.y);
        float edgeLight=1.-abs(dot(normal,normalize(vViewPosition)));
        float facing=axisN.y-.76*axisN.z+(.62*nestSky.x-.32)*axisN.x;
        float windowRim=edgeLight*edgeLight*smoothstep(-.57,.61,facing);
        float warmSide=max(0.,-axisN.x)*nestLight.y;
        outgoingLight*=mix(vec3(1.),vec3(.39,.485,.64)+vec3(.31,.15,.018)*warmSide,nestSky.z);
        vec3 local=vec3(.096,.157,.235)*windowRim*(nestLight.x+.31*nestSky.z);
        local+=nestSky.y*vec3(.17,.112,.05)*windowRim*abs(nestSky.x);
        local+=vec3(.039,.064,.097)*nestSky.w*nestLight.x*max(.0,.47-axisN.z);
        local+=vec3(.16,.081,.018)*warmSide*edgeLight;
        local+=vec3(.108,.051,.011)*max(0.,-axisN.x)*nestLight.y;
        local+=mix(vec3(.044,.026,.016),vec3(.015,.021,.032),nestLight.z)*downLight;
        outgoingLight+=local*sqrt(max(vec3(0.),diffuseColor.rgb));
        outgoingLight*=1.-(.115+.07*nestLight.w)*downLight;
        // Roll off all channels together so backlit fibres keep their tint.
        float peak=max(max(outgoingLight.r,outgoingLight.g),outgoingLight.b);
        float over=max(peak-.62,0.);
        outgoingLight*=1.-(over-over/(1.+2.94*over))/max(.001,peak);
      `;
      s.fragmentShader='uniform vec4 nestSky; uniform vec4 nestLight;\n'+s.fragmentShader.replace('#include <opaque_fragment>',
        '{\n'+paint+'\n}\n#include <opaque_fragment>');
    };
  }
  return (dt,e,z,x)=>{
    const floor=T.MathUtils.smoothstep(z,1.48,3.35);
    const lamp=Math.min(1.26,1.85/(.24+(x+1.28)**2+(z-1.25)**2));
    const light=lights.art.roomLight;
    if(swatch!==e.silk){
      swatch=e.silk;
      pigment.set(swatch||0);
      dye.set(pigment.r,pigment.g,pigment.b,swatch?1:0);
    }
    const k=1-Math.exp(-dt*4);
    silk.value.lerp(dye,k);
    sky.value.lerp(source.set((e.sun??.5)*2-1,e.direct||0,light.z,+e.snow),k);
    tint.value.lerp(target.set((1-light.z)*(.98-.54*light.w)*(1-.57*floor),
      light.x*(1-.83*floor)*lamp,floor,e.cold||0),1-Math.exp(-dt*5));
  };
}

// Positions are in metres, while the gait solver runs in its original rig units.
export function friend(scene,asset,soft){
  const model=asset.getObjectByName('Xiaoman'),actor=resident(model);
  const root=group(scene),stage=group(root,0,0,0,'pet');
  const size=.168;
  stage.scale.setScalar(size);actor.loc.yaw=0;actor.speed=1.72;
  const lights=lighting(stage,model);
  const bounce=roomFill(lights);
  lights.floor.visible=false;
  // The static sun pass excludes the moving rig. Soft paw shadows follow
  // the skeleton without rebuilding a depth map every frame.
  lights.key.castShadow=false;
  model.traverse(o=>{if(o.isMesh)o.castShadow=false});
  const tail=contact(root,soft,0,.003,0,.39,.29,.42);
  const paws=actor.rig.legs.map(()=>contact(root,soft,0,.004,0,.123,.11,.81));
  const shade=contact(root,soft,0,.002,0,.915,.622,.79);
  const table=V(0,.872,1.21),rug=V(landing[0],.012,landing[1]);
  // Leave the rear margin of the mat clear even for the outside forepaw.
  // The shorter radius near the end brings the hips square to the book
  // without stopping to pivot or sliding the feet after the last step.
  const edge=V(-.28,table.y,1.306);
  const home=Math.atan2(edge.x-rug.x,edge.z-rug.z);
  const homeArc=(s,yaw)=>({
    x:edge.x/size*(1-s)**2*(1+1.42*s),
    z:(edge.z-table.z-.117*s)/size*(1-s),yaw
  });
  // Scale the flight to the distance, accounting for the rig's own .77-unit lift.
  const seconds=.76;
  const arc=.5*9.81*seconds**2-4*.77*size;
  actor.jumpDuration=seconds/.48;
  root.position.copy(table);
  let phase='table',age=0,offset=0;
  const begin=step=>{phase=step;age=0};
  let stretch=0,quiet=0,look=0,cycle=0;
  let clock=0,waiting=0,next=5.7,plan='',step,remaining,autoRest=false,pointer,tracking=0;
  const cooldown=new Map();
  let walk,excursion=0,nextWalk=52;
  const destinations=Object.keys(walks);
  const ready=name=>clock>=(cooldown.get(name)||0);
  function cue(){
    const beat=habits[plan][step++];
    if(!beat){release();return}
    const [action,duration,x=0,y=0]=beat;
    remaining=duration;
    interest.x=x;interest.y=y;actor.target=interest;
    actor.act(action);
  }
  const interest={x:0,y:0};
  function release(){
    if(plan){
      actor.mood='Calm';actor.act('Stand');plan='';
    }
    if(stretch&&actor.mode==='Stretch')actor.act('Stand');
    if(actor.target===interest)actor.target=null;
    stretch=quiet=look=0;
  }
  function attend(dt,e,t){
    if(pointer&&actor.target===pointer&&(tracking-=dt)<=0)actor.target=pointer=null;
    const input=actor.target&&actor.target!==interest;
    const busy=t!==null||subject||e.paused||e.scene!=='Room'||e.moving||input;
    if(!e.paused)clock+=dt;
    if(autoRest&&phase==='sleep'&&(age>52||busy||e.holo||e.reading)&&!e.paused)rest();
    if(e.paused||subject||e.scene==='Finder')actor.idle=0;
    if(walk){actor.idle=0;return}
    if(busy||phase!=='table'||actor.busy()){
      waiting=0;release();return;
    }
    waiting+=dt;
    const planned=e.explore&&e.requestWalk&&Object.hasOwn(walks,e.requestWalk);
    const rested=e.cold<=.51||!ready('rug');
    if((planned||e.explore&&clock>=nextWalk&&!e.night&&rested)&&!e.holo&&!e.reading&&!actor.gesture){
      const name=planned?e.requestWalk:destinations[excursion++%destinations.length];
      e.requestWalk=null;
      rest();walk=outing(name,actor,size);
      return;
    }
    if(plan){
      actor.idle=0;
      const follow=1-Math.exp(-dt*7);
      if(plan==='birds'&&e.bird!=null){
        interest.x+=(e.bird*.84-interest.x)*follow;
        interest.y+=(.56-.047*e.bird*e.bird+.042*Math.sin(3.14*e.bird)-interest.y)*follow;
      }
      if(plan==='reading'){
        // Follow a short line on the open page, then look back to
        // the left margin. The lids follow the lowered eyes in actor.
        const line=(waiting-9)%5.1;
        const read=T.MathUtils.smoothstep(line,.46,2.82)-T.MathUtils.smoothstep(line,3.44,3.98);
        interest.x+=(-.21+.39*read-interest.x)*follow;
        interest.y+=(-.46-.09*read-interest.y)*follow;
      }
      if(plan==='leaf'&&e.leaf){
        interest.x+=(Math.tanh(e.leaf.x)*.78-interest.x)*follow;
        interest.y+=(Math.tanh(e.leaf.y-1.3)*.72-interest.y)*follow;
      }
      if(plan==='rain'&&step===4){
        const drop=T.MathUtils.smoothstep(2.7-remaining,.5,2.4);
        interest.y=.46-.61*drop;
        interest.x=.82-.15*drop+.09*(e.gust||0)*drop;
      }
      if((plan==='reading'&&!e.reading)||(plan==='screen'&&!e.holo)||
         (e.holo&&plan!=='screen')||(e.reading&&plan!=='reading')){
        release();waiting=0;return;
      }
      if((remaining-=dt)<=0)cue();
      return;
    }
    if(e.reading||e.holo){
      if(look>0||stretch>0)release();
      actor.idle=0;
    }
    const choice=routine(e,waiting,ready);
    if(choice&&!actor.gesture){
      release();
      const [delay,mood]=habits[choice];
      cooldown.set(choice,clock+delay*(1+Math.random()*.25));
      if(choice==='rug'){rest();autoRest=true;return}
      plan=choice;step=2;actor.mood=mood;cue();return;
    }
    if(e.reading||e.holo)return;
    if(stretch>0){
      stretch-=dt;
      if(stretch<=0){stretch=0;actor.act('Stand')}
      return;
    }
    if(look>0){
      look-=dt;
      if(look<=0)actor.target=null;
      return;
    }
    quiet+=dt;
    if(actor.gesture||quiet<next||actor.mode!=='Stand')return;
    quiet=0;cycle++;next=5.7+Math.random()*1.34;
    if(cycle%4===0&&e.temp>=19&&!e.night&&e.cloud<.38){
      actor.act('Stretch');stretch=1.96;return;
    }
    // A glance, never a forced turn. Pointer or shutter input takes over
    // immediately, even in the middle of an idle cycle.
    const leaf=e.leaf;
    interest.x=leaf?Math.tanh(leaf.x)*.73:cycle%2?.56:-.42;
    interest.y=leaf?.46*(leaf.y-1.28):cycle%2?.17:-.41;
    look=leaf?1.29:.93;actor.target=interest;
  }
  function rest(){
    if(walk){walk.recall(true);return}
    autoRest=false;waiting=0;release();
    if(phase==='table'){
      // Approach along the back edge and clear the desk in a single bound.
      actor.move(edge.x/size,(edge.z-table.z)/size,home-Math.PI);
      begin('approach');
    }else if(phase==='sleep')wake();
  }
  function wake(){
    // move already raises a resting rig before starting its first step.
    // Avoid restarting the same Stand transition after a fixed delay.
    actor.speed=1.94;
    actor.move(0,0,home);begin('wake');
  }
  function travel(dt,e){
    age+=dt;
    if((phase==='up'||phase==='down')&&actor.jumpProgress>=.98){
      offset=0;
      if(phase==='up'){
        // Rebase only before the next solver tick, never between the
        // skeleton update and rendering the contact shadows.
        root.position.copy(table);
        actor.loc.x=edge.x/size;actor.loc.z=(edge.z-table.z)/size;
        actor.route=journey(actor.loc,.31/size,wrap(-actor.loc.yaw),actor.speed,homeArc);
        begin('finish');
      }else{
        actor.move(0,0,landing[2]);begin('settle');
      }
    }else if(phase==='approach'&&!actor.busy()){
      actor.loc.x=actor.loc.z=0;root.position.copy(edge);
      actor.act('Jump');begin('down');
    }else if(phase==='wake'&&(actor.gait||!actor.busy())){
      begin('turn');
    }else if(phase==='turn'&&!actor.busy()){
      actor.act('Jump');begin('up');
    }else if(phase==='wander'){
      if(walk.advance(dt)){
        const sleep=walk.rest;
        walk=null;actor.speed=1.72;nextWalk=clock+86;
        if(sleep)begin('settle');
        else wake();
      }
    }else if(phase==='settle'&&walk&&!actor.busy()){
      actor.speed=1.94;begin('wander');
    }else if(phase==='settle'&&!actor.busy()){
      actor.act(e.cold>.51?'Curl':'Sleep');begin('sleep');
    }else if(phase==='finish'&&!actor.busy()){
      actor.speed=1.72;begin('table');
    }
  }
  const rise={x:.46,y:.31},leap={fold:0};
  function preparation(dt,e){
    if(phase==='wake'&&!actor.target)actor.target=rise;
    else if(phase!=='wake'&&actor.target===rise)actor.target=null;
    if(phase!=='up'&&phase!=='down')return e;
    // Predict this tick's jump phase. Tuck the front feet first, then
    // reach them out before contact. The hind pads follow ~80 ms later.
    const q=actor.jumpProgress+dt/actor.jumpDuration;
    const smooth=T.MathUtils.smoothstep;
    leap.front=.48*smooth(q,.19,.37)*(1-smooth(q,.45,.67));
    leap.rear=.51*smooth(q,.29,.49)*(1-smooth(q,.6,.78));
    leap.cushion=.57*smooth(q,.72,.79)*(1-smooth(q,.79,.96));
    leap.pitch=(phase==='up'?-.075:.062)*leap.front+.12*leap.cushion;
    leap.spread=.46*leap.rear;
    return {...e,flight:leap};
  }
  function flight(){
    if(phase==='up'||phase==='down'){
      // Use the same 24–72% flight interval as the rig's Jump action.
      const up=phase==='up',u=Math.min(1,Math.max(0,(actor.jumpProgress-.24)/.48));
      root.position.lerpVectors(up?rug:edge,up?edge:rug,u);
      // Ballistic arc clears the tabletop in either direction.
      offset=arc*u*(1-u);
      // The plume trails the direction change and settles after the paws.
      const bend=(phase==='up'?-.036:.027)*Math.sin(2*Math.PI*u);
      for(const joint of actor.rig.tail)joint.rotateX(bend+.026*leap.cushion);
    }
  }
  const surface=p=>phase==='wander'?carpetHeight(root.position.x+p.x,root.position.z+p.z)-root.position.y:0;
  const gaze={x:0,y:0};
  let subject,listened=false,draft=0,plume=0;
  function greet(t,eye,feather){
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
    const visitor=T.MathUtils.smoothstep(t,8.94,10.36);
    const page=T.MathUtils.smoothstep(t,7.3,8.94);
    gaze.x=follow*T.MathUtils.lerp(-.92+.63*turn+.55*page,Math.tanh(eye.x*.51),visitor);
    gaze.y=follow*T.MathUtils.lerp(.28*turn-.09-.59*page,.12+.11*Math.sin(Math.PI*visitor),visitor);
    if(feather){
      // Anticipate the broad sweep, then settle on the bookmark.
      const lead=T.MathUtils.smoothstep(t,6.16,7.22)*(1-T.MathUtils.smoothstep(t,7.48,8.36));
      const tracking=follow*(1-visitor)*(.58+.26*T.MathUtils.smoothstep(t,6.78,7.87));
      gaze.x=T.MathUtils.lerp(gaze.x,Math.tanh((feather.x+.27*lead)*1.34),tracking);
      gaze.y=T.MathUtils.lerp(gaze.y,Math.tanh((feather.y-1.25-.045*lead)*1.82),tracking);
    }
    actor.target=gaze;
    if(!listened&&t>=7.31){actor.act('Listen');listened=true}
  }
  return {
    root,model,actor,rest,get destination(){return walk?.name},
    watch(p){pointer=actor.target=p;tracking=2.6},
    pose(session){if(session)walk?.recall();waiting=0;release();subject=session},get phase(){return phase},get asleep(){return phase==='sleep'},
    react(action){
      walk?.recall();
      waiting=0;release();
      if(phase==='sleep'&&action==='Pet')rest();
      else if(phase==='table'){
        // Tea and the lamp sit left of the book at different heights.
        // A live pointer and the viewfinder always own the gaze first.
        if(!subject&&!actor.target&&(action==='Sniff'||action==='Listen')){
          actor.target=pointer={x:-.82,y:action==='Sniff'?-.32:.46};tracking=1.32;
        }
        actor.act(action);
      }
    },
    tick(dt,e,entryTime=null,eye,feather){
      if(walk&&(!e.observe||e.paused||e.holo||e.reading||e.scene!=='Room'||entryTime!==null)&&!walk.rest)walk.recall();
      travel(dt,e);
      greet(entryTime,eye,feather);
      attend(dt,e,entryTime);
      // The IK solver measures world coordinates in native rig units.
      // Isolate it from the lodge's metre scale until skinning and drawing.
      const parent=model.parent;
      model.parent=null;
      const shot=subject?.tick(dt,e.night,phase==='table');
      if(subject?.done)subject=null;
      try{actor.tick(dt,preparation(dt,e),shot)}finally{model.parent=parent}
      // place() restores the bones each tick. Filter the gust seen in
      // the leaves outside, with the free end of the tail trailing it.
      const free=phase==='table'&&!subject&&!e.paused&&actor.mode==='Stand';
      const wind=free&&e.daylight?e.daylight.flutter.value.x*44:0;
      draft+=(wind-draft)*(1-Math.exp(-dt*7));
      plume+=(draft-plume)*(1-Math.exp(-dt*3.8));
      for(const tip of actor.rig.tips)tip.rotateZ(-.077*draft);
      for(const tuft of actor.rig.fringe)tuft.rotateZ(-.042*plume);
      actor.rig.tail[5].rotateY(.083*plume);
      actor.rig.tail[6].rotateZ(-.12*plume);
      // Rock the lying body over its near foreleg. Apply after the
      // isolated IK solve so the next step keeps its original anchors.
      if(walk?.rock>.0001){
        const a=walk.rock*.46;
        actor.travel.rotateZ(a);
        actor.travel.position.x-=.43*Math.sin(a);
        actor.travel.position.y+=.57*Math.sin(a);
        actor.travel.updateMatrixWorld(true);
      }
      flight();
      stage.position.y=offset;
      // Project onto the supporting surface, never onto a plane in midair.
      // Fade across the table lip as the shadow drops to the rug below.
      const z=root.position.z+actor.loc.z*size;
      const x=root.position.x+actor.loc.x*size;
      const ground=phase==='wander';
      if(ground)root.position.y=carpetHeight(x,z);
      const floor=ground?root.position.y:z>2.395?rug.y:table.y;
      const lift=Math.max(0,root.position.y+offset-floor);
      const lamp=lights.art.roomLight.x*(1-T.MathUtils.smoothstep(z,1.5,2.6));
      const direct=(e.direct||0)*(1-T.MathUtils.smoothstep(z,1.51,3.1));
      shade.position.set(actor.loc.x*size+.053*lamp+(.061-.084*(e.sun??.5))*direct,
        floor+.002-root.position.y,actor.loc.z*size+.087*direct);
      shade.scale.set(1+lift*.52+.12*lamp,1+lift*.52+.205*direct,1);
      const fade=offset>0?Math.min(1,Math.abs(z-2.395)/.42):1;
      shade.material.opacity=.79*fade/(1+lift*4);
      // Project the same body shadow onto the raised folios above the mat.
      e.deskShade?.set(root.position.x+shade.position.x,z+.135+direct*.136,
        23/(1+3*lift),floor===table.y?(.16+.22*direct)*shade.material.opacity:0);
      for(const [i,leg] of actor.rig.legs.entries()){
        const pad=paws[i];
        pad.position.setFromMatrixPosition(leg.toe.matrixWorld).multiplyScalar(size);
        // The neutral toe joint is 18.14 mm above the sole.
        const support=surface(pad.position);
        const contact=1-T.MathUtils.smoothstep(pad.position.y-support,.0182,.079);
        pad.material.opacity=.78*contact;
        pad.scale.setScalar(1.38-.46*contact);
        pad.position.x+=.005*lamp;
        pad.position.z+=.008*direct;
        pad.position.y=.004+support;
        pad.visible=offset===0&&contact>.005;
      }
      tail.position.setFromMatrixPosition(actor.rig.tail[5].matrixWorld).multiplyScalar(size);
      tail.material.opacity=.49*(1-T.MathUtils.smoothstep(tail.position.y-surface(tail.position),.047,.256));
      tail.visible=offset===0&&tail.material.opacity>.01&&
        (ground||floor===rug.y||root.position.z+tail.position.z>1.044);
      tail.position.y=.003+surface(tail.position);
      const mixTime=actor.time<.05?2:dt;
      lights.illuminate(e,actor,mixTime);
      bounce(mixTime,e,ground?3.55:z,x);
      // Keep shadow and fill directions relative to the rig in the shared scene.
      lights.fill.target=lights.rim.target=lights.key.target;
      // The portrait fill also reaches the room. Keep it below the
      // window on wet days and below the paper lamps after sundown.
      const {z:night,w:cloud}=lights.art.roomLight;
      const attenuation=.51-.19*night-(1-night)*(.081*cloud+.061*Math.abs(e.light||0));
      for(const light of stage.children)if(light.isLight)light.intensity*=attenuation;
    }
  };
}
