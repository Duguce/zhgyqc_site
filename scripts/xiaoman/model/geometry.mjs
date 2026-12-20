import * as T from 'three';

export const vec=(...args)=>new T.Vector3(...args);
export const {PI,sin,cos}=Math;
export const ramp=(a,b,x)=>T.MathUtils.smoothstep((x-a)/(b-a),0,1);
export const blend=(a,b,t)=>new T.Color(a).lerp(new T.Color(b),t);
export const cream=0xffe9d2, white=0xfff6ea, gold=0xf7ad32, ink=0x2c1a24;

// Bake independent sculpted shapes into one indexed primitive per logical
// part. Preserve object names for the inspection modes and later rigging.
export function part(parent,name,roughness=.86) {
  const positions=[],colors=[],indices=[],normals=[],uv=[];
  function vertex(p,c,n,coords) {
    // Project the continuous undercoat without a longitude seam.
    uv.push(...(coords || [p.x*.71+p.z*.49,-p.y*.68+p.z*.12]));
    positions.push(p.x,p.y,p.z);
    const shade=new T.Color(c);
    colors.push(shade.r,shade.g,shade.b);
    normals.push(n);
    return normals.length-1;
  }
  function grid(rows,cols,callback,wrap=true,reverse=false) {
    const n=cols+(wrap?0:1);
    let previous;
    const tri=(a,b,c)=>{
      if(a!==b && b!==c && a!==c) indices.push(a,reverse?c:b,reverse?b:c);
    };
    for(let i=0;i<=rows;i++) {
      const ring=[];
      let first;
      for(let j=0;j<n;j++) {
        const [point,c,normal,coords]=callback(i/rows,j/cols);
        // Merge coincident tips into single vertices. Otherwise a whole
        // ring of zero-area triangles shades the tip like a pinhole.
        ring.push(first && first.distanceToSquared(point)<1e-14?ring[0]:vertex(point,c,normal,coords));
        first??=point;
      }
      if(previous) for(let j=0;j<cols;j++) {
        const k=(j+1)%n;
        tri(previous[j],ring[j],previous[k]);
        tri(previous[k],ring[j],ring[k]);
      }
      previous=ring;
    }
  }
  function finish() {
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    const normalsAttr=geometry.getAttribute('normal');
    normals.forEach((n,i)=>{ if(n) normalsAttr.setXYZ(i,n.x,n.y,n.z); });
    const material=new T.MeshStandardMaterial({vertexColors:true,roughness,side:T.DoubleSide});
    material.name=name;
    const mesh=new T.Mesh(geometry,material);
    mesh.name=name;
    parent.add(mesh);
    return mesh;
  }
  function oval(center,radii,color,around=12,rings=7,rot=[0,0,0]) {
    const rotation=new T.Euler(...rot);
    grid(rings,around,(t,v)=>{
      const a=(t-.5)*PI,b=v*2*PI;
      const p=vec(cos(a)*cos(b),sin(a),cos(a)*sin(b));
      const n=p.clone().divide(vec(...radii)).normalize().applyEuler(rotation);
      const q=p.multiply(vec(...radii)).applyEuler(rotation).add(vec(...center));
      return [q,typeof color==='function'?color(t,v,q):color,n];
    });
  }
  // Elliptical cross sections taper independently in width and depth.
  // Orient each elliptical section using the tangent and a reference pole.
  function sweep(points,radii,axis,color,rows=10,cols=8,ring=v=>v,transport=false) {
    const spine=new T.CatmullRomCurve3(points.map(p=>vec(...p)));
    const pole=vec(...axis).normalize();
    let c,w,h,rx,ry,previousTangent;
    grid(rows,cols,(t,v)=>{
      if(v===0) {
        c=spine.getPoint(t);
        const d=spine.getTangent(t);
        // For a curved tuft, carry the cross section through bends even
        // when its tangent briefly points at the reference pole.
        if(transport&&previousTangent) {
          w.applyQuaternion(new T.Quaternion().setFromUnitVectors(previousTangent,d));
        } else w=d.clone().cross(pole).normalize();
        previousTangent=d;
        h=w.clone().cross(d).normalize();
        [rx,ry]=radii(t);
      }
      v=ring(v);
      const a=v*PI*2;
      const p=c.clone().addScaledVector(w,cos(a)*rx).addScaledVector(h,sin(a)*ry);
      return [p,typeof color==='function'?color(t,v,p):color,undefined,[.5+.5*cos(a),t]];
    });
  }
  function lock(points,width,thick,axis,color,rows=9,cols=8) {
    sweep(points,t=>{
      const r=Math.pow(Math.max(0,sin(PI*t)),.59)*(1.33-.85*t);
      return [width*r,thick*r];
    },axis,color,rows,cols);
  }
  function line(points,width,axis,color,rows=14,cols=6) {
    sweep(points,t=>{
      const r=typeof width==='function'?width(t):width;
      return [r,r];
    },axis,color,rows,cols);
  }
  return {vertex,indices,grid,oval,sweep,lock,line,finish,get count(){return normals.length;}};
}

export function union(d,e,k) {
  const u=Math.max(0,k-Math.abs(d-e));
  return Math.min(d,e)-.25*u*u/k;
}
export function ovalField(x,y,z,rx,ry,rz) {
  return (Math.sqrt((x/rx)**2+(y/ry)**2+(z/rz)**2)-1)*Math.min(rx,ry,rz);
}

// Surface nets. One shared vertex per intersected cell. Connect the four
// incident cells at every sign-changing edge and orient towards the exterior.
export function surface(mesh,field,bounds,step,color) {
  const [lo,hi]=bounds;
  const [nx,ny,nz]=hi.map((p,i)=>Math.ceil((p-lo[i])/step)+1);
  const delta=[1,nx,nx*ny];
  const f=new Float32Array(nx*ny*nz),ids=new Int32Array(f.length).fill(-1);
  const corner=[0,1,nx,nx+1].concat([0,1,nx,nx+1].map(i=>i+nx*ny));
  const edges=[];
  for(let i=0;i<8;i++) for(let j=0;j<3;j++) if(!(i&(1<<j))) edges.push([i,j]);
  const coord=(x,y,z)=>vec(lo[0]+step*x,lo[1]+step*y,lo[2]+step*z);
  for(let z=0;z<nz;z++) for(let y=0;y<ny;y++) for(let x=0;x<nx;x++){
    f[x+nx*(y+ny*z)]=field(lo[0]+step*x,lo[1]+step*y,lo[2]+step*z);
  }
  for(let z=0;z<nz-1;z++) for(let y=0;y<ny-1;y++) for(let x=0;x<nx-1;x++) {
    const i=x+nx*(y+ny*z);
    const inside=f[i]<0;
    if(corner.every(k=>(f[i+k]<0)===inside)) continue;
    const c=[0,0,0];
    let count=0;
    for(const [p,j] of edges) {
      const a=f[i+corner[p]],b=f[i+corner[p]+delta[j]];
      if((a<0)===(b<0)) continue;
      for(let k=0;k<3;k++) c[k]+=(p>>k)&1;
      c[j]+=a/(a-b);
      count++;
    }
    const q=coord(x+c[0]/count,y+c[1]/count,z+c[2]/count);
    const eps=step*.13;
    const sample=(a,b,d)=>field(q.x+a,q.y+b,q.z+d);
    const normal=vec(sample(eps,0,0)-sample(-eps,0,0),sample(0,eps,0)-sample(0,-eps,0),
      sample(0,0,eps)-sample(0,0,-eps)).normalize();
    ids[i]=mesh.vertex(q,color(q),normal);
    for(let k=0;k<3;k++) if((f[i+delta[k]]<0)!==inside) {
      const u=delta[(k+1)%3],v=delta[(k+2)%3];
      const a=ids[i],b=ids[i-u],d=ids[i-v],e=ids[i-u-v];
      if(!(Math.min(a,b,d,e)>=0)) throw Error('Surface outside bounds');
      if(inside) mesh.indices.push(a,b,e,a,e,d);
      else mesh.indices.push(a,d,e,a,e,b);
    }
  }
}
