// Build-time coat fit. Each tuft is mapped to the same triangles for
// every bend, so a lock can't jump across the crease as the leg closes.
import {Triangle} from 'three';
import {ramp,vec} from './geometry.mjs';

const bell=x=>Math.exp(-x*x);
function seated(p,rest) {
  const {x,y,z}=rest;
  const side=Math.abs(x),h=y-.81,l=z+.76;
  const thigh=ramp(.15,.4,side)*ramp(.24,.365,y)*ramp(1.46,1.04,y)
    *ramp(-.15,-.51,z)*ramp(-1.41,-1.08,z);
  // A broad gluteal arc rolls into a narrower hock. Keep the crease
  // slightly oblique so the folded thigh reads separately from the heel.
  const dome=bell((h-.025)/.49)*bell((l-.014)/.56);
  const hollow=bell((h+.37+.17*l)/.12)*bell((l+.07)/.31);
  // Round the top of the foot into the shin. Keep heights increasing
  // across the tightest fold instead of pushing the shin into the paw.
  const cuff=bell((h+.417)/.211)*bell((l-.107)/.27);
  const instep=ramp(-.82,-.52,z)*bell((y-.342)/.174);
  const target=vec(x+Math.sign(x)*(.224*dome-.02*hollow+.026*cuff),
    .509+.57*h-.062*l+.066*cuff+.059*instep,-.249+.93*l-.082*h+.026*cuff-.016*instep);
  const seat=ramp(.28,.56,y)*ramp(-.09,-.55,z)*ramp(.38,.09,p.y)*ramp(.45,.12,side);
  p.x+=.43*p.x*seat;
  p.y+=(.055-p.y)*.64*seat;
  p.z-=.035*seat;
  p.lerp(target,thigh);
}

function mask(p,side) {
  return ramp(.226,.356,p.y)*ramp(1.38,1.01,p.y)*ramp(-.14,-.45,p.z)*
    ramp(.055,.32,side?side*p.x:Math.abs(p.x));
}

// Only the underside of the fold needs relaxation. Neighbor averaging
// takes place on the coat topology, never between the thigh and the paw.
function sculptSkin(vertices,side) {
  const patch=vertices.filter(v=>v.k>0);
  for(let pass=0;pass<12;pass++) {
    for(const {neighbors,mean} of patch) {
      mean.set(0,0,0);
      for(const v of neighbors) mean.add(v.p);
      mean.divideScalar(neighbors.length);
    }
    for(const v of patch) v.p.lerp(v.mean,.48*v.k);
  }
  for(const v of patch) {
    // Retain the loft above the compressed edge.
    const {x,y,z}=v.base;
    const lift=bell((y-.82)/.38)*bell((z+.72)/.36);
    v.p.x+=Math.sign(x)*v.k*(side?.028:.021)*lift;
  }
}

export function coatBinding(coat,down) {
  const {index,attributes:{position}}=coat.geometry;
  const vertices=Array.from({length:position.count},(_,i)=>({
    base:vec().fromBufferAttribute(position,i),p:vec(),n:vec(),mean:vec(),neighbors:[]
  }));
  const faces=[];
  for(let i=0;i<index.count;i+=3) {
    const a=vertices[index.getX(i)],b=vertices[index.getX(i+1)],c=vertices[index.getX(i+2)];
    a.neighbors.push(b);
    b.neighbors.push(c);
    c.neighbors.push(a);
    if(Math.min(a.base.z,b.base.z,c.base.z)<-.1)
      faces.push({a,b,c,tri:new Triangle(a.base,b.base,c.base)});
  }
  const {position:locks}=down.geometry.attributes;
  const roots=Array.from({length:locks.count},(_,i)=>{
    const base=vec().fromBufferAttribute(locks,i);
    if(!mask(base,0)) return;
    let best=Infinity,face;
    const point=vec(),nearest=vec();
    for(const f of faces) {
      f.tri.closestPointToPoint(base,point);
      const d=point.distanceToSquared(base);
      if(d<best) {best=d;face=f;nearest.copy(point)}
    }
    const weights=face.tri.getBarycoord(nearest,vec());
    const height=base.clone().sub(nearest).dot(face.tri.getNormal(vec()));
    return {face,weights,height};
  });

  return side=>{
    vertices.forEach((v,i)=>{
      coat.getVertexPosition(i,v.p);
      v.n.set(0,0,0);
      v.k=mask(v.base,side);
      if(!side) seated(v.p,v.base);
    });
    sculptSkin(vertices,side);
    const ab=vec(),ac=vec();
    for(const {a,b,c} of faces) {
      const n=ab.subVectors(b.p,a.p).cross(ac.subVectors(c.p,a.p));
      a.n.add(n);b.n.add(n);c.n.add(n);
    }
    for(const v of vertices) v.n.normalize();
    const skin=vertices.map(({p,n,k,base:{x,y,z}})=>{
      const cuff=ramp(.13,.24,y)*ramp(.48,.31,y)*ramp(-.36,-.55,z)
        *ramp(.11,.38,side?side*x:Math.abs(x));
      return {p,n,blend:Math.max(k*.9,.89*cuff)};
    });
    const fur=roots.map((root,i)=>{
      if(!root) return;
      const {face:{a,b,c},weights:{x,y,z},height}=root;
      const k=x*a.k+y*b.k+z*c.k;
      if(!k) return;
      const interpolate=key=>a[key].clone().multiplyScalar(x)
        .addScaledVector(b[key],y).addScaledVector(c[key],z);
      const n=interpolate('n').normalize();
      // Sink the roots, let the tips clear the surface. Flatten the
      // underside a little more as the shin tucks underneath the thigh.
      const tuft=ramp(.003,.065,height);
      const clearance=height<0?height-.008:height*(side?.84:.71)-.005*(1-tuft);
      const target=interpolate('p').addScaledVector(n,clearance);
      // Lay exposed ends along the tangent rather than radiating out
      // from the knee. The slight back-comb fades into the buried roots.
      const grain=vec(0,-1,-.4).projectOnPlane(n);
      target.addScaledVector(grain,tuft*(side?.013:.028));
      const p=down.getVertexPosition(i,vec()).lerp(target,k);
      return {p,n,blend:k*(.99-.21*tuft)};
    });
    return [skin,fur];
  };
}
