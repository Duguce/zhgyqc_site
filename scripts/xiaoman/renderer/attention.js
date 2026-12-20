import * as T from 'three';
import {blinkAt,emote,expression,idleLength,moods,ease} from '../model/feeling.mjs';

// The mixer can skip writing identical values on subsequent frames. Restore
// the unmodified skeleton before seeking, switching clips or adding a look.
export function attention(rig,camera,request) {
  const find=name=>rig.getObjectByName(name);
  const pair=name=>['R','L'].map(s=>find(name+'_'+s));
  const parts={neck:find('Neck'),head:find('Head'),ears:pair('Ear'),fringe:pair('Fringe'),wings:pair('Wing'),
    tail:Array.from({length:7},(_,i)=>find('Brush_'+i))};
  const bones=Object.values(parts).flat().map(b=>[b,b.quaternion.clone()]);
  const {meshes,paint}=expressionPainter(rig);
  function restore() {
    for(const [bone,q] of bones) bone.quaternion.copy(q);
    for(const mesh of meshes) mesh.morphTargetInfluences.fill(0);
  }
  const canvas=document.querySelector('canvas'),follow=document.querySelector('#follow');
  const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
  let tracking=!reduce,pointer=null;
  follow.setAttribute('aria-pressed',tracking);
  function release() {pointer=null;request();}
  follow.onclick=()=>{
    tracking=!tracking;
    follow.setAttribute('aria-pressed',tracking);
    release();
  };
  canvas.addEventListener('pointermove',e=>{
    if(!tracking||e.buttons||e.pointerType==='touch') return;
    pointer={x:e.clientX,y:e.clientY};
    request();
  });
  for(const event of ['pointerdown','pointerleave','pointercancel']) canvas.addEventListener(event,release);
  window.addEventListener('blur',release);
  const buttons=document.querySelectorAll('[data-mood]');
  let name='Calm',blend=1;
  let weights=moods.map(()=>0),start=weights.slice();
  const secondary=weights.slice();
  for(const b of buttons) b.onclick=()=>{
    if(name===b.dataset.mood) return;
    name=b.dataset.mood;
    start=weights.slice();
    blend=reduce?1:0;
    for(const btn of buttons) btn.setAttribute('aria-pressed',btn===b);
    request();
  };
  const eye=new T.Vector2(),head=new T.Vector2(),trail=new T.Vector2(),target=new T.Vector2();
  const pivot=new T.Vector3(),dir=new T.Vector3(),rot=new T.Quaternion(),cam=new T.Quaternion();
  function aim() {
    target.set(0,0);
    if(!pointer) return;
    const box=canvas.getBoundingClientRect();
    camera.updateMatrixWorld();
    parts.head.localToWorld(pivot.set(0,.415,.77)).project(camera);
    parts.head.getWorldQuaternion(rot).premultiply(cam.copy(camera.quaternion).invert());
    const dx=2*(pointer.x-box.left)/box.width-1-pivot.x;
    const dy=1-2*(pointer.y-box.top)/box.height-pivot.y;
    const front=ease((dir.set(0,0,1).applyQuaternion(rot).z-.05)/.61);
    dir.set(dx*box.width/box.height,dy,0).applyQuaternion(rot.invert());
    target.set(Math.tanh(dir.x*1.45),Math.tanh(dir.y*1.8)).multiplyScalar(front);
  }
  function update(dt,time,playing,body) {
    for(const [bone,q] of bones) q.copy(bone.quaternion);
    blend=Math.min(1,blend+dt/(name==='Surprised'?.185:.46));
    weights=moods.map((m,i)=>T.MathUtils.lerp(start[i],Number(m===name),ease(blend)));
    const [happy,,shy,sleep,wow]=weights;
    const pose=expression(weights,time);
    // Let the ears and tail catch up after a change of expression.
    let settling=false;
    for(let i=0;i<weights.length;i++) {
      secondary[i]+=(weights[i]-secondary[i])*(reduce?1:-Math.expm1(-13*dt));
      if(Math.abs(secondary[i]-weights[i])<.0005) secondary[i]=weights[i];
      else settling=true;
    }
    const delayed=expression(secondary,time);
    pose.ear=delayed.ear;
    pose.flap=delayed.flap;
    pose.tail=delayed.tail*(1-ease(body.fold/.65));
    aim();
    // Short fixations lead the slower neck response. Do not drift during
    // frame-by-frame inspection, even if the pointer is stationary.
    const s=time%idleLength;
    const glance=(a,b)=>ease((s-a)/.108)*ease((b-s)/.18);
    if(!pointer) target.set(.27*glance(1.72,3.85)-.22*glance(5.32,6.6),.17*glance(1.92,4.23));
    target.multiplyScalar((1-.85*sleep-.67*happy-.48*shy)*(1-.8*body.nod)*(1-.8*Math.abs(body.focus)));
    const relax=(v,rate)=>{
      v.lerp(target,reduce?1:-Math.expm1(-rate*dt));
      if(v.distanceToSquared(target)<1e-6) v.copy(target);
    };
    relax(eye,23);
    relax(head,5.8);
    // Follow the neck instead of the raw pointer. An exponential
    // follower returns to neutral at rest, even after a rapid reversal.
    trail.lerp(head,reduce?1:-Math.expm1(-11*dt));
    if(trail.distanceToSquared(head)<1e-6) trail.copy(head);
    else settling=true;
    emote(parts,pose,head.x,head.y);
    for(const [i,bone] of parts.fringe.entries()) {
      bone.rotateY(.17*(trail.x-head.x));
      bone.rotateZ((i?1:-1)*.114*(trail.y-head.y));
    }
    const rest=name==='Calm'?body.nod:0;
    const closure=Math.max(playing||!reduce?blinkAt(time):0,rest);
    const blink=(1-happy)*(1-wow*.96)*Math.max(closure,sleep*glance(3.08,4.44));
    paint(weights,blink,pose,body,head,eye);
    rig.updateMatrixWorld(true);
    return settling||blend<1||!head.equals(target)||!eye.equals(target);
  }
  return {restore,update};
}

export function expressionPainter(rig) {
  const find=name=>rig.getObjectByName(name);
  const meshes=rig.children.filter(m=>m.morphTargetDictionary?.Blink!==undefined);
  const eyes=['JadeL','JadeR'].map((name,i)=>{
    const mesh=find(name),{geometry,material}=mesh;
    material.map.wrapS=material.map.wrapT=T.ClampToEdgeWrapping;
    material.map.needsUpdate=true;
    return {mesh,side:i?1:-1,base:geometry.attributes.uv.clone()};
  });
  const {position,color}=find('Cheeks').geometry.attributes;
  const cheeks=[];
  for(let i=0;i<position.count;i++) {
    if(position.getZ(i)<1.35) continue;
    const d=Math.hypot((Math.abs(position.getX(i))-.55)/.241,(position.getY(i)-2.038)/.109);
    if(d<1.8) cheeks.push([i,color.getY(i),color.getZ(i),Math.exp(-d*d)]);
  }
  let flush=-1;
  function paint(weights,blink,pose,body,head,eye,wink=0,second=blink) {
    for(const m of meshes) {
      const shut=m.name==='ExpressionMouth'?0:(m.name.endsWith('L')?Math.max(second,wink):blink);
      const keys=m.morphTargetDictionary;
      moods.forEach((key,i)=>m.morphTargetInfluences[keys[key]]=weights[i]*(1-shut));
      if(keys.Blink!==undefined) m.morphTargetInfluences[keys.Blink]=shut;
    }
    // Project the iris through the moving aperture rather than stretching
    // a texture between the two lids as they close.
    const x=pose.gazeX+.41*body.focus+eye.x-.47*head.x,y=pose.gazeY+eye.y-.51*head.y;
    for(const {mesh,side,base} of eyes) {
      const {attributes:{uv,position},morphAttributes}=mesh.geometry;
      const influence=mesh.morphTargetInfluences;
      for(let i=0;i<uv.count;i++) {
        let h=position.getY(i);
        for(let k=0;k<influence.length;k++) h+=influence[k]*morphAttributes.position[k].getY(i);
        uv.setXY(i,.454+(base.getX(i)-.454-side*x*.129)/pose.focus,
          .564+((2.59-h)/.48-.564+y*.12)/pose.focus);
      }
      uv.needsUpdate=true;
    }
    if(flush!==pose.blush) {
      flush=pose.blush;
      for(const [i,g,b,f] of cheeks) {
        color.setY(i,g*(1-f*flush*.56));
        color.setZ(i,b*(1-f*flush*.42));
      }
      color.needsUpdate=true;
    }
  }
  return {meshes,paint};
}
