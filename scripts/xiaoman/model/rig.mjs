import {tieLength} from './pleat.mjs';
import * as T from 'three';
import {vec,ramp} from './geometry.mjs';
import {headField} from './face.mjs';
import {tailAxis} from './plumes.mjs';

export function bind(model) {
  const bones=[];
  function joint(name,parent,at) {
    const bone=new T.Bone();
    bone.name=name;
    bone.position.copy(at);
    if(parent) bone.position.sub(parent.rest);
    bone.rest=at;
    bone.slot=bones.length;
    bones.push(bone);
    (parent||model).add(bone);
    return bone;
  }
  const travel=joint('Travel',null,vec());
  const hips=joint('Pelvis',travel,vec(0,1.067,-.74));
  const chest=joint('Chest',hips,vec(0,1.12,.687));
  const neck=joint('Neck',chest,vec(0,1.51,.8));
  const head=joint('Head',neck,vec(0,1.91,1.018));
  const ears=[],fringe=[],tips=[],wings=[],legs=[],tail=[];
  for(const side of [-1,1]) {
    const suffix=side===1?'L':'R';
    fringe.push(joint('Fringe_'+suffix,head,vec(.782*side,2.268,1.091)));
    ears.push(joint('Ear_'+suffix,head,vec(.59*side,2.95,1)));
    tips.push(joint('Plume_'+suffix,ears.at(-1),vec(.9*side,3.32,.904)));
    wings.push(joint('Wing_'+suffix,chest,vec(.45*side,1.47,.51)));
    for(const front of [false,true]) {
      const id=(front?'Fore':'Hind')+suffix;
      const p=(y,z)=>vec(.39*side,y,z);
      const upper=joint((front?'Shoulder_':'Hip_')+suffix,front?chest:hips,
        front?p(1.171,.765):p(1.124,-.812));
      const lower=joint((front?'Elbow_':'Stifle_')+suffix,upper,
        front?p(.705,.519):p(.808,-.54));
      const hock=front?null:joint('Hock_'+suffix,lower,p(.456,-.94));
      const paw=joint('Pad_'+id,hock||lower,front?p(.245,.772):p(.232,-.856));
      const toe=joint('Toe_'+id,paw,p(.108,front?1.049:-.571));
      legs.push({front,side,id,upper,lower,hock,paw,toe});
    }
  }
  for(let i=0;i<=6;i++) tail.push(joint('Brush_'+i,tail.at(-1)||hips,tailAxis(i/6)));
  model.updateMatrixWorld(true);
  const skeleton=new T.Skeleton(bones);
  const sideBone=(pair,x)=>pair[x>0?1:0];
  function influences(mesh,p,i) {
    const {x,y,z}=p;
    const one=bone=>[[bone,1]];
    const leg=legs[(x>0?2:0)+(z>0?1:0)];
    if(mesh.name==='Paws') return one(leg.toe);
    if(mesh.name==='Ear fans') {
      // Lock the buried quills to the same surface as the temples. Only
      // exposed lengths should follow a flick of the ear.
      const lift=ramp(-.026,.226,headField(x,y,z));
      const bend=ramp(.41,1.074,Math.hypot(Math.abs(x)-.575,y-2.91));
      return [[head,1-lift],[sideBone(ears,x),lift*(1-bend)],[sideBone(tips,x),lift*bend]];
    }
    if(mesh.name==='Wings') {
      const free=ramp(0,.31,mesh.geometry.attributes.uv.getY(i));
      return [[chest,1-free],[sideBone(wings,x),free]];
    }
    if(mesh.name==='Cheeks') {
      // Keep the mask rigid. The mantle and its wisps share these weights.
      // Fade the cheek follow-through into the fixed nape. Neighbours
      // on the shell and the overlapping locks use the same falloff.
      const flex=ramp(.815,1.211,Math.abs(x))*ramp(1.55,1.899,y)*
        ramp(2.85,2.389,y)*ramp(.27,.96,z);
      return [[head,1-flex],[sideBone(fringe,x),flex]];
    }
    if(mesh.name==='Kerchief') {
      // The knot, loops and tucked ends must turn as one. Down the
      // spine transfer the support to the rib cage, then the pelvis.
      const {collarCount,ties}=mesh.userData;
      if(i>=collarCount){
        const loose=ties.some(([a,b])=>i>=a&&i<b)?ramp(.115,.84,tieLength(mesh,i)):0;
        const nape=.88*(1-loose),back=.61*loose*ramp(-.09,-.63,z);
        return [[neck,nape],[chest,1-nape-back],[hips,back]];
      }
      const collar=T.MathUtils.lerp(ramp(1.29,1.68,y),.88,ramp(.45,.12,z));
      return [[chest,1-collar],[neck,collar]];
    }
    if(mesh.name==='Cloud tail') {
      // Use longitudinal ring coordinates. Proximity weights would cross
      // the inside of the hook and pull the two sides together.
      const {stemFraction,curlStart}=mesh.userData;
      const u=mesh.geometry.attributes.uv.getY(i)/stemFraction;
      if(i>=curlStart||u>=1) return one(tail.at(-1));
      const s=u*6,k=Math.floor(s);
      return [[tail[k],1-s+k],[tail[k+1],s-k]];
    }
    if(mesh.name!=='Coat'&&mesh.name!=='Down'&&mesh.name!=='Ruff') return one(head);
    const {front,upper,lower,hock,paw}=leg;
    const shoulder=ramp(-.51,.59,z);
    const throat=ramp(1.26,1.73,y)*ramp(.04,.66,z);
    const torso=[[hips,(1-shoulder)*(1-throat)],[chest,shoulder*(1-throat)],[neck,throat]];
    // Fade from the moving girdle into the limb on its outer surface
    // first. The midline of the belly must never follow either swing.
    const out=ramp(.08,.47,Math.abs(x))*ramp(.12,.67,Math.abs(z));
    const limb=ramp(1.055+.195*out,.382+.238*out,y)*
      Math.max(out,ramp(.74,.368,y)*ramp(.026,.14,Math.abs(x))*ramp(.12,.426,Math.abs(z)));
    const elbow=ramp(lower.rest.y+.172,lower.rest.y-.144,y);
    const heel=hock?ramp(.579,.357,y):0;
    const pad=ramp(front?.407:.34,.211,y);
    return [...torso.map(([b,w])=>[b,w*(1-limb)]),
      [upper,limb*(1-elbow)],[lower,limb*(elbow-heel)*(1-pad)],
      [hock,limb*heel*(1-pad)],[paw,limb*pad]];
  }
  for(const mesh of [...model.children].filter(m=>m.isMesh)) {
    const g=mesh.geometry,indices=[],weights=[],p=vec();
    for(let i=0;i<g.attributes.position.count;i++) {
      const entries=influences(mesh,p.fromBufferAttribute(g.attributes.position,i),i)
        .filter(([,w])=>w>0).sort((a,b)=>b[1]-a[1]).slice(0,4);
      const total=entries.reduce((sum,[,w])=>sum+w,0);
      for(let k=0;k<4;k++) {
        indices.push(entries[k]?.[0].slot??0);
        weights.push((entries[k]?.[1]??0)/total);
      }
    }
    g.setAttribute('skinIndex',bones.length<=256?new T.Uint8BufferAttribute(indices,4):new T.Uint16BufferAttribute(indices,4));
    g.setAttribute('skinWeight',new T.Float32BufferAttribute(weights,4));
    const skin=new T.SkinnedMesh(g,mesh.material);
    skin.name=mesh.name;
    skin.userData=mesh.userData;
    skin.bind(skeleton,new T.Matrix4());
    model.remove(mesh);
    model.add(skin);
  }
  return {model,bones,travel,hips,chest,neck,head,legs,tail,ears,tips,fringe,wings};
}
