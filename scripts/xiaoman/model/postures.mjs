import {settleCoat,supports} from './contact.mjs';
import {vec,sin,PI,ramp} from './geometry.mjs';
import {orientation,solve} from './support.mjs';

// Transitions happen in support space. Sit and lie share the same
// hind anchors, lie and stretch the same two outstretched forepaws.
export const postures={Sit:6.4,Lie:8.4,Stretch:5.2,Observe:5.6};
export const upright={settle:0,fold:0,reach:0,look:0,turn:0,nod:0,focus:0,breath:0,sway:0};
const mix=(a,b,t)=>a+(b-a)*t;
const windowed=(t,a,b,c,d)=>ramp(a,b,t)*ramp(d,c,t);

export function sample(name,t,start=upright) {
  const length=postures[name]||5;
  const sit=name==='Sit'||name==='Lie',down=name==='Lie'||name==='Stretch';
  const watch=name==='Observe';
  const delay=name==='Lie'?.87*(1-start.fold)*(1-start.reach):0;
  const fold=mix(start.fold,+sit,ramp(0,1.51,t))*ramp(length,length-1.51,t);
  const reach=mix(start.reach,+down,ramp(delay,delay+1.58,t))*
    ramp(length-(name==='Lie'?.82:0),length-(name==='Lie'?2.4:1.58),t);
  const wake=windowed(t,.06,.94,length-1.17,length);
  const lead=windowed(t,.09,.4,2.15,2.56)-.82*windowed(t,2.56,2.87,4.49,4.95);
  const tilt=windowed(t,.4,1.17,2.03,2.89)-.68*windowed(t,2.91,3.52,4.27,5.27);
  const breathe=sin(4*PI*t/length-.65);
  const build=(key,target,duration=.92)=>mix(start[key],target,ramp(0,duration,t));
  const settle=(sit-start.fold)*windowed(t,.34,1.07,1.19,1.8)
    +(Number(down)-start.reach)*windowed(t,delay+.5,delay+1.25,delay+1.45,delay+1.98);
  return {fold,reach,settle:build('settle',settle,.42),
    look:build('look',watch?tilt:0),focus:build('focus',watch?lead:0,.35),
    turn:build('turn',watch?windowed(t,.19,.73,2.16,2.84)-.79*windowed(t,2.72,3.21,4.36,5.21):0,.68),
    nod:build('nod',name==='Stretch'?windowed(t,1.28,2.06,2.67,3.61):
      name==='Lie'?windowed(t,2.14,3.04,5.49,6.46):0),
    breath:build('breath',wake*breathe),sway:build('sway',wake*sin(2*PI*t/length))};
}

// Rebuild joint references for live retargeting from the loaded bind pose.
export function postureRig(model) {
  model.updateMatrixWorld(true);
  const get=name=>{
    const bone=model.getObjectByName(name);
    bone.rest=bone.getWorldPosition(vec());
    return bone;
  };
  const pair=name=>['R','L'].map(s=>get(name+'_'+s));
  const legs=[];
  for(const side of [-1,1]) for(const front of [false,true]) {
    const suffix=side<0?'R':'L',id=(front?'Fore':'Hind')+suffix;
    legs.push({id,side,front,upper:get((front?'Shoulder_':'Hip_')+suffix),
      lower:get((front?'Elbow_':'Stifle_')+suffix),hock:front?null:get('Hock_'+suffix),
      paw:get('Pad_'+id),toe:get('Toe_'+id)});
  }
  return {model,legs,contact:supports(model),hips:get('Pelvis'),chest:get('Chest'),neck:get('Neck'),head:get('Head'),
    ears:pair('Ear'),tips:pair('Plume'),fringe:pair('Fringe'),wings:pair('Wing'),
    tail:Array.from({length:7},(_,i)=>get('Brush_'+i))};
}

export function supportGoal(leg,{fold,reach}) {
  const {side,front,paw}=leg;
  const phase=front?reach:fold;
  const delay=(side>0)===front?.345:0;
  const t=ramp((front?.221:.015)+delay,(front?.559:.352)+delay,phase);
  const arc=16*t*t*(1-t)*(1-t);
  const p=paw.rest.clone();
  p.z+=t*(front?.823:.632);
  p.x+=side*(t*(front?.033:.147)+.032*arc);
  p.y+=arc*(front?.121:.109);
  return {p,arc,roll:arc*(.29-.48*t),yaw:side*t*(front?.067:.16),
    fold:phase,ankle:-.94*ramp(.21,.99,fold)+.11*arc};
}

export function place(rig,state) {
  const {hips,chest,neck,head,legs,tail,wings,ears,tips,fringe}=rig;
  const {fold,reach,turn,look,nod,breath,sway,settle}=state;
  const sit=ramp(.18,.965,fold),bow=ramp(.003,.87,reach);
  const curl=sit*bow,stretch=bow*(1-sit),uprightSit=sit*(1-bow);
  const sink=.019*windowed(fold,.6,.92,.925,1);
  const lean=.047*sin(PI*fold)-.044*sin(PI*reach);
  const shift=.027*(sin(PI*2*fold)-sin(PI*2*reach))+.031*turn;
  hips.position.copy(hips.rest).add(vec(shift,.005*breath-.507*sit-sink+.035*stretch,
    .435*sit-.09*stretch+lean));
  hips.rotation.set(-.17*uprightSit+.079*stretch,.015*sway,.022*shift);
  const rib=chest.rest.clone().add(vec(-.62*shift+.023*turn,
    .016*breath*(1-.65*bow)+.028*uprightSit-.422*bow-.027*nod-.035*sin(PI*fold),
    -.119*uprightSit+.147*bow+lean+.052*sin(PI*reach)));
  const pitch=-.208*uprightSit+.218*bow+.038*nod;
  const chestWorld=orientation(pitch,.031*turn,-.55*shift);
  chest.position.copy(rib).sub(hips.position).applyQuaternion(hips.quaternion.clone().invert());
  chest.quaternion.copy(hips.quaternion).invert().multiply(chestWorld);
  // Fold the neck forward, then settle the chin over the paws. Offset the
  // head in world space so it never inherits the full shoulder rotation.
  const throat=rib.clone().add(vec(.015*turn,.39-.304*bow,.113+.105*bow-.073*uprightSit));
  const skull=throat.clone().add(vec(.025*turn,.40-.295*bow-.136*nod+.007*breath,
    .218+.099*bow-.078*uprightSit+.035*nod));
  neck.position.copy(throat).sub(rib).applyQuaternion(chestWorld.invert());
  const neckWorld=orientation(.19*bow+.02*breath,.081*turn,.094*look);
  neck.quaternion.copy(chestWorld).multiply(neckWorld);
  head.position.copy(skull).sub(throat).applyQuaternion(neckWorld.clone().invert());
  head.quaternion.copy(neckWorld).invert().multiply(orientation(.013*breath-.04*uprightSit+
    .052*bow+.099*nod-.062*look+.042*settle,.235*turn+.04*sway,.334*look+.019*sway-.047*curl));
  for(let i=0;i<2;i++) {
    const side=i?1:-1;
    const listen=state.focus*side;
    ears[i].rotation.set(.09*listen-.08*bow,.06*listen,
      side*(.052*listen-.122*curl+.08*stretch)+.06*look);
    tips[i].rotation.set(.028*breath-.049*settle,.035*turn,side*(.044*look-.048*bow)+.019*sway);
    fringe[i].rotation.set(.013*breath,.031*turn,side*.023*breath-.067*look);
    wings[i].rotation.set(-.112*uprightSit+.138*bow,.038*side*sway,
      side*(.082*stretch-.04*curl+.046*uprightSit+.013*breath));
  }
  tail.forEach((b,i)=>{
    const u=i/6;
    if(i) b.position.copy(b.rest).sub(tail[i-1].rest);
    const free=1-.91*ramp(.54,.99,fold);
    // Open the arc at the base, then lay the last two joints on their side.
    const lift=(i===0?.35*uprightSit+.211*curl:0)+.009*breath*free+.025*stretch;
    const wrap=(.239*uprightSit+.294*curl)*(1-.19*u);
    const roll=(i===0?.198*sit:0)-(i===5?.33:i===6?.834:0)*curl;
    b.rotation.set(lift,.022*sway*free-wrap+.013*u*settle,roll+.013*breath*free+.038*stretch);
  });
  rig.model.updateMatrixWorld(true);
  for(const leg of legs) solve(leg,supportGoal(leg,state));
  if(rig.contact) settleCoat(rig,state);
}

