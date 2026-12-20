import {ramp,vec} from './geometry.mjs';

export function supports(model) {
  const surfaces=model.children.filter(m=>m.morphTargetDictionary&&
    m.morphTargetDictionary.Blink===undefined);
  const brush=surfaces.find(m=>m.userData.contacts);
  return {surfaces,brush,patches:[vec(),vec()]};
}

function load(mesh,weights) {
  for(const [name,i] of Object.entries(mesh.morphTargetDictionary))
    mesh.morphTargetInfluences[i]=weights[name]??0;
}

// Sample the deformed underside, not the centre of the last joint. A
// weighted patch stays continuous when the lowest point changes locks.
function footprint(mesh,indices,center) {
  const p=vec();
  let sum=0,low=Infinity;
  center.set(0,0,0);
  for(const i of indices) {
    mesh.getVertexPosition(i,p);
    low=Math.min(low,p.y);
    const w=Math.exp(-28*p.y);
    center.addScaledVector(p,w);
    sum+=w;
  }
  center.divideScalar(sum);
  center.y=low;
  return low;
}

// The trailing foot comes forward after the leading one has landed.
// Both phase offsets vanish at rest and have zero slope at their limits.
export const seatLoad=fold=>ramp(.365,.95,fold);
export function settleCoat(rig,{fold,reach,nod}) {
  const {surfaces,brush,patches}=rig.contact;
  const haunch=seatLoad(fold);
  const sit=ramp(.65,.99,fold),lie=ramp(.62,.985,reach);
  const weights={Haunch:haunch,
    FoldL:ramp(.085,.258,fold)*ramp(.685,.365,fold),
    FoldR:ramp(.318,.492,fold)*ramp(.735,.548,fold),
    Bib:lie*(.74+.26*nod),Chin:lie*ramp(.25,.99,nod),
    Brush:sit,Cloud:sit*lie};
  for(const mesh of surfaces) load(mesh,weights);
  if(!sit) return;
  const {tail}=rig;
  const [base,tip]=brush.userData.contacts;
  const h=footprint(brush,base,patches[0]);
  const end=footprint(brush,tip,patches[1]);
  // Lower the weight of the brush first. The tip is free until it
  // rolls towards the floor. Release in reverse order when rising.
  const drop=(.008-h)*sit;
  // The tip can reach the floor midway through the roll. Ease into
  // contact before that crossing, including interrupted sit-to-lie takes.
  const gap=end+drop-.009;
  // Complete the roll even for a taller plume. Fade the positional
  // constraint in with the pose, independently of which tuft lands first.
  const catchFloor=ramp(.135,.009,gap);
  const curl=-gap*(catchFloor+(1-catchFloor)*lie*sit);
  const adjust=(i,y)=>{
    const b=tail[i];
    const world=b.parent.matrixWorld.elements;
    b.position.add(vec(world[1],world[5],world[9]).multiplyScalar(y));
  };
  adjust(1,drop*.43);
  adjust(2,drop*.57);
  adjust(5,curl*.42);
  adjust(6,curl*.58);
  patches[0].y+=drop;
  patches[1].y+=drop+curl;
}
