// Build-time only. Sculpt in the loaded pose, then undo the blended joint
// rotation per vertex so glTF can apply the offsets before skinning.
import * as T from 'three';
import {ramp,vec} from './geometry.mjs';
import {coatBinding} from './haunch.mjs';
import {seatLoad} from './contact.mjs';
import {upright,place} from './postures.mjs';

function shape(mesh,name,offset,fit) {
  const g=mesh.geometry,{position,skinWeight,skinIndex}=g.attributes;
  const sk=mesh.skeleton;
  const rotations=sk.bones.map((b,i)=>new T.Matrix3().setFromMatrix4(
    new T.Matrix4().multiplyMatrices(b.matrixWorld,sk.boneInverses[i])));
  const skin=new T.Matrix3(),base=vec(),posed=vec();
  const delta=new T.Float32BufferAttribute(new Float32Array(position.count*3),3);
  delta.name=name;
  const fittedNormals=[];
  for(let i=0;i<position.count;i++) {
    mesh.getVertexPosition(i,posed);
    const v=fit?.[i];
    const d=fit?v?.p.clone().sub(posed):offset(posed,base.fromBufferAttribute(position,i),i);
    if(!d||!d.lengthSq()) continue;
    skin.elements.fill(0);
    for(let j=0;j<4;j++) {
      const w=skinWeight.getComponent(i,j);
      if(!w) continue;
      const r=rotations[skinIndex.getComponent(i,j)].elements;
      for(let k=0;k<9;k++) skin.elements[k]+=w*r[k];
    }
    skin.invert();
    d.applyMatrix3(skin).clampLength(0,.29);
    if(v?.blend) {
      // Match lighting on both sides of the root in the posed frame.
      // The in-between keys store only what the broad seated key lacks.
      const n=vec().fromBufferAttribute(g.attributes.normal,i);
      mesh.morphTargetInfluences?.forEach((w,j)=>{
        if(w) n.addScaledVector(vec().fromBufferAttribute(g.morphAttributes.normal[j],i),w);
      });
      fittedNormals[i]=v.n.clone().applyMatrix3(skin).normalize().sub(n);
    }
    delta.setXYZ(i,d.x,d.y,d.z);
  }
  // Keep the combed normals. Only add the change in surface slope.
  const patch=new T.BufferGeometry();
  patch.setIndex(g.index);
  patch.setAttribute('position',position.clone());
  patch.computeVertexNormals();
  const normal=patch.attributes.normal.clone();
  for(let j=0;j<delta.array.length;j++) patch.attributes.position.array[j]+=delta.array[j];
  patch.computeVertexNormals();
  for(let j=0;j<normal.array.length;j++)
    normal.array[j]=.78*(patch.attributes.normal.array[j]-normal.array[j]);
  fittedNormals.forEach((n,i)=>{
    n.lerp(vec().fromBufferAttribute(normal,i),1-fit[i].blend);
    normal.setXYZ(i,n.x,n.y,n.z);
  });
  g.morphTargetsRelative=true;
  (g.morphAttributes.position??=[]).push(delta);
  (g.morphAttributes.normal??=[]).push(normal);
  mesh.updateMorphTargets();
}

const bell=x=>Math.exp(-x*x);
function bib({x,y,z},rest) {
  const load=ramp(.26,.54,rest.y)*ramp(-.02,.42,rest.z)*ramp(.53,.09,y);
  // Sideways parting is greatest along the flanks of the bib. Keep
  // the innermost tips above the support plane even at full exhale.
  // The lower chest rotates through the floor before the chin settles.
  // Compress only low bib fibres, including when a rise is interrupted.
  const cushion=.034*ramp(.18,.035,y);
  return vec(.136*Math.tanh(3.3*x),(.022-y)*.72-.004+cushion,
    .068*ramp(.35,1.18,z)).multiplyScalar(load);
}
function cheek({x,y,z}) {
  const load=ramp(.68,.34,y)*ramp(.91,1.4,z)*ramp(2.05,1.71,z);
  const pad=bell((Math.abs(x)-.43)/.29);
  return vec(.086*Math.tanh(3*x),-.064+.032*pad,.033).multiplyScalar(load);
}

export function sculpt(rig) {
  const saved=rig.bones.map(b=>[b,b.position.clone(),b.quaternion.clone()]);
  const mesh=name=>rig.model.getObjectByName(name);
  const brush=mesh('Cloud tail');
  const seat=[mesh('Coat'),mesh('Down')];
  const fit=coatBinding(...seat);
  const contacts=[[],[]];
  for(const down of [0,1]) {
    place(rig,{...upright,fold:1,reach:down,nod:down});
    rig.model.updateMatrixWorld(true);
    if(!down) fit(0).forEach((patch,i)=>shape(seat[i],'Haunch',null,patch));
    else {
      for(const m of [...seat,mesh('Ruff')]) shape(m,'Bib',bib);
      shape(mesh('Cheeks'),'Chin',cheek);
    }
    // The coil and its tip touch at different times. Save only the low
    // vertices for the live solver, including the fine trailing locks.
    shape(brush,down?'Cloud':'Brush',({x,y,z},_,i)=>{
      const u=brush.geometry.attributes.uv.getY(i)/brush.userData.stemFraction;
      const cap=i>=brush.userData.curlStart||u>=1;
      if(cap!==!!down) return;
      if(y<.34&&u>.25) contacts[down].push(i);
      const flat=ramp(.39,.065,y);
      return down?vec(.119*(x-1.7),.077,.19*(z-.51)).multiplyScalar(flat):
        vec(.065*(x-1.29),.084,.143*(z+1.13)).multiplyScalar(flat*ramp(.18,.39,u));
    });
  }
  for(const [name,side,fold] of [['FoldL',1,.29],['FoldR',-1,.53]]) {
    place(rig,{...upright,fold});
    rig.model.updateMatrixWorld(true);
    for(const m of seat) m.morphTargetInfluences[0]=seatLoad(fold);
    fit(side).forEach((patch,i)=>shape(seat[i],name,null,patch));
  }
  brush.userData.contacts=contacts;
  for(const [b,p,q] of saved) {b.position.copy(p);b.quaternion.copy(q)}
  rig.model.updateMatrixWorld(true);
  return [...seat,mesh('Ruff'),mesh('Cheeks'),brush];
}
