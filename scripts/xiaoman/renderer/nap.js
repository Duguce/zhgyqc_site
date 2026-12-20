import * as T from 'three';
import {ramp,vec} from '../model/geometry.mjs';
import {tailAxis,stemFraction} from '../model/plumes.mjs';

// Build one tangent field in rest space. Both the surface and the short
// silhouette ribbons use it, so the nap follows skinned, compressed fur.
function guide(name,p,n,v,out) {
  const side=p.x<0?-1:1;
  if(name==='Cheeks') {
    const cheek=ramp(.24,.95,Math.abs(p.x)),brow=ramp(2.45,3.04,p.y);
    out.set(side*(.19+cheek*.94),-.8+cheek*(.65+.39*Math.sin(12*(p.y-1.96)))+.53*brow,
      -.16-.28*cheek-.37*brow);
    // Continue the cheek comb around the skull and turn up at the nape.
    // Blend in rest space so both sides keep their grain through a nod.
    const wrap=ramp(.65,1,Math.abs(p.x))*ramp(1.48,1.07,p.z)*ramp(2.85,2.48,p.y);
    out.x+=(side*(p.z-.79)*.86-out.x)*wrap;
    out.y+=((.78-p.z)*.76-out.y)*wrap;
    out.z+=(-1-out.z)*wrap;
  } else if(name==='Cloud_tail') {
    const t=Math.min(1,v/stemFraction);
    out.subVectors(tailAxis(Math.min(1,t+.012)),tailAxis(Math.max(0,t-.012))).normalize();
    if(v>stemFraction)out.lerp(vec(-n.y,n.x,.08),ramp(stemFraction,1,v));
  } else {
    const back=ramp(.8,-.42,p.z)*ramp(.54,1.37,p.y);
    out.set(.22*side,-1+.67*back,-.21-.95*back);
  }
  out.addScaledVector(n,-out.dot(n));
  if(out.lengthSq()<.00001) out.set(1,0,0);
  return out.normalize();
}

function lengthAt(name,p,n,v) {
  if(name==='Cheeks') {
    const side=ramp(.68,1.04,Math.abs(p.x));
    const nape=ramp(.68,.18,p.z);
    // Tuck the longest fibres underneath the jaw. Leave the nap full on
    // the back of the skull, away from the inked cheek and temple turns.
    const tuck=ramp(.69,1.11,p.z)*ramp(.69,1.02,Math.abs(p.x));
    return (.043+.032*side)*Math.max(side,nape)*ramp(3.2,2.79,p.y)*(1-.46*tuck);
  }
  if(name==='Ruff') return .099;
  if(name==='Cloud_tail') return (.096+.021*ramp(.38,.64,v))*ramp(.085,.29,v)*ramp(.97,.79,v);
  if(name==='Down') return .071*ramp(.25,.52,p.y);
  if(name==='Coat')return .077*ramp(.24,.55,p.y)*ramp(1.65,1.34,p.y);
  return 0;
}

export function groom(mesh) {
  const g=mesh.geometry,{position,normal,uv}=g.attributes;
  const axis=[],roots=[],corners=[],coords=[],indices=[],lengths=[];
  const p=vec(),n=vec(),flow=vec(),width=vec(),q=vec();
  const {columns,stemRows}=mesh.userData;
  // Redistribute the fine pile from cheek tips to the broad tail.
  const cheek=mesh.name==='Cheeks',brush=mesh.name==='Cloud_tail';
  const coverage=cheek?.335:brush?.63:.455;
  let seed=137;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  for(let i=0;i<position.count;i++){
    p.fromBufferAttribute(position,i);
    n.fromBufferAttribute(normal,i);
    guide(mesh.name,p,n,uv.getY(i),flow);
    // In the bend the outer fibres travel farther than the inner
    // ones. Use the actual ring tangent before blending into the curl.
    if(mesh.name==='Cloud_tail'&&i>columns){
      const row=1+Math.floor((i-1)/columns);
      if(row<=stemRows+5){
        q.fromBufferAttribute(position,i+columns)
          .sub(width.fromBufferAttribute(position,i-columns));
        q.addScaledVector(n,-q.dot(n)).normalize();
        flow.lerp(q,ramp(8,16,row)*ramp(stemRows+6,stemRows,row)).normalize();
      }
    }
    axis.push(flow.x,flow.y,flow.z);
    const len=lengthAt(mesh.name,p,n,uv.getY(i))*(.58+rand()*.73);
    if(len<.036||rand()>coverage)continue;
    width.crossVectors(n,flow).normalize();
    flow.addScaledVector(width,(rand()-.5)*.29).normalize();
    const wide=len*(.055+.074*rand()),arc=(.14+rand()*.22)*(cheek?.27:brush?.64:1);
    const bend=(rand()-.5)*.52,root=roots.length,phase=rand()*6.283;
    // Two tapered segments per lock. The buried root carries the same
    // weights, morph offsets, pigment and normal as its supporting skin.
    for(const [t,w] of [[0,-.86],[0,.86],[.57,-.68],[.57,.68],[1,0]]){
      q.copy(p).addScaledVector(flow,t*len).addScaledVector(width,wide*w+bend*t*t*len*.46)
        .addScaledVector(n,len*(t*arc-.08+.126*Math.sin(t*Math.PI)));
      roots.push(i);corners.push(q.x,q.y,q.z);coords.push(t,phase);
      lengths.push(brush?.42:cheek?.38:.76);
    }
    for(const j of [0,2,1,1,2,3,2,4,3])indices.push(root+j);
  }
  g.setAttribute('comb',new T.Float32BufferAttribute(axis,3));
  if(!roots.length)return;
  const hair=new T.BufferGeometry();
  const copy=attr=>{
    const count=attr.itemSize,data=new attr.array.constructor(roots.length*count);
    for(let i=0;i<roots.length;i++) for(let j=0;j<count;j++)data[i*count+j]=attr.array[roots[i]*count+j];
    return new T.BufferAttribute(data,count,attr.normalized);
  };
  for(const k of ['normal','color','skinIndex','skinWeight','uv','comb']) hair.setAttribute(k,copy(g.attributes[k]));
  hair.setAttribute('position',new T.Float32BufferAttribute(corners,3));
  hair.setAttribute('strand',new T.Float32BufferAttribute(coords,2));
  hair.setAttribute('softness',new T.Float32BufferAttribute(lengths,1));
  hair.setIndex(indices);
  for(const [k,attrs] of Object.entries(g.morphAttributes))hair.morphAttributes[k]=attrs.map(copy);
  hair.morphTargetsRelative=g.morphTargetsRelative;
  const coat=new T.SkinnedMesh(hair,mesh.material.clone());
  coat.name=mesh.name+'Nap';
  coat.bind(mesh.skeleton,mesh.bindMatrix);
  coat.morphTargetInfluences=mesh.morphTargetInfluences;
  coat.frustumCulled=false;
  coat.receiveShadow=true;
  coat.raycast=()=>{};
  mesh.add(coat);
  return coat;
}
