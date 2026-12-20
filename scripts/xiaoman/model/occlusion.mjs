import {vec,ramp} from './geometry.mjs';

// Integrate nearby patches once, in bind space. Exclude moving neighbours
// (wings, jaw, scarf, tail) so contact shadows can travel with the pose.
const cell=.22;
const key=(x,y,z)=>x+128*y+16384*z;
function bake(mesh) {
  const {geometry,name}=mesh;
  const {position,normal,color}=geometry.attributes;
  const groups=new Map(),index=geometry.index.array;
  const a=vec(),b=vec(),c=vec(),axis=vec(),p=vec(),n=vec();
  const coords=v=>[Math.floor(v.x/cell),Math.floor(v.y/cell),Math.floor(v.z/cell)];
  for(let i=0;i<index.length;i+=3){
    a.fromBufferAttribute(position,index[i]);
    b.fromBufferAttribute(position,index[i+1]);
    c.fromBufferAttribute(position,index[i+2]);
    const center=a.clone().add(b).add(c).multiplyScalar(1/3);
    axis.crossVectors(b.sub(a),c.sub(a));
    const area=axis.length()*.5;
    if(area<1e-8) continue;
    const k=key(...coords(center));
    if(!groups.has(k)) groups.set(k,[]);
    groups.get(k).push({center,area});
  }
  const v=vec();
  for(let i=0;i<position.count;i++){
    p.fromBufferAttribute(position,i);n.fromBufferAttribute(normal,i);
    const [x,y,z]=coords(p);
    let sum=0;
    for(let j=-1;j<=1;j++) for(let k=-1;k<=1;k++) for(let l=-1;l<=1;l++){
      const patches=groups.get(key(x+j,y+k,z+l));
      if(!patches)continue;
      for(const patch of patches){
        v.subVectors(patch.center,p);
        const d2=v.lengthSq();
        if(d2>cell*cell||d2<1e-7)continue;
        const cosine=Math.max(0,n.dot(v)/Math.sqrt(d2)-.11);
        sum+=cosine*(1-d2/(cell*cell))**2*patch.area/(Math.PI*d2+patch.area);
      }
    }
    // Warm, soft ink in the recesses. Fade across the mask where animated
    // lashes and facial colours already model the eye socket.
    const mask=name==='Cheeks'?1-.7*ramp(1.29,1.63,p.z)*ramp(.86,.49,Math.abs(p.x)):1;
    const shade=mask*(1-Math.exp(-sum*1.95));
    color.setXYZ(i,color.getX(i)*(1-.24*shade),color.getY(i)*(1-.40*shade),color.getZ(i)*(1-.42*shade));
  }
}
export function occlusion(model) {
  for(const m of model.children)if(/^(Cheeks|Coat|Ruff|Down|Wings|Ear fans|Cloud tail)$/.test(m.name)) bake(m);
}
