import {union,vec,blend,ramp,sin,PI,white} from './geometry.mjs';

function sweepField([soft,depth,...guide]) {
  const inv=1/depth;
  const segments=[];
  const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];
  for(let i=0;i<guide.length;i++) {
    const [x,y,z,r]=guide[i];
    for(let k=0;k<3;k++) {
      const ext=(r+soft+.12)*(k===2?depth:1);
      min[k]=Math.min(min[k],guide[i][k]-ext);
      max[k]=Math.max(max[k],guide[i][k]+ext);
    }
    if(!i) continue;
    const [a,b,c,s]=guide[i-1];
    const u=x-a,v=y-b,w=(z-c)*inv;
    const length=Math.hypot(u,v,w),slope=(r-s)/length;
    if(Math.abs(slope)>=1) throw Error('Fur radius changes faster than its guide');
    segments.push({a,b,c,s,u:u/length,v:v/length,w:w/length,length,slope,
      correction:slope/Math.sqrt(1-slope*slope)});
  }
  return {soft,min,max,inv,segments};
}

export function mantle(base,guides) {
  const locks=guides.map(sweepField);
  return (x,y,z)=>{
    x=Math.abs(x);
    let field=base(x,y,z);
    for(const {min,max,inv,segments,soft} of locks) {
      if(x<min[0]||x>max[0]||y<min[1]||y>max[1]||z<min[2]||z>max[2]) continue;
      let nearest=Infinity;
      for(const {a,b,c,u,v,w,s,length,slope,correction} of segments) {
        const dx=x-a,dy=y-b,dz=(z-c)*inv;
        const axial=dx*u+dy*v+dz*w;
        const radial2=Math.max(0,dx*dx+dy*dy+dz*dz-axial*axial);
        const at=Math.min(length,Math.max(0,axial+correction*Math.sqrt(radial2)));
        const distance=Math.sqrt(radial2+(at-axial)**2)-s-slope*at;
        nearest=Math.min(nearest,distance);
      }
      field=union(field,nearest/Math.max(1,inv),soft);
    }
    return field;
  };
}

// OPTIMIZED: Enhanced fur blending for more natural transitions
export function comb(mesh,field,amount,tint,start=0,end=mesh.geometry.attributes.position.count,preservePaint=false) {
  const {position,normal,color,uv}=mesh.geometry.attributes;
  const n=vec(),g=vec(),e=.008;
  const highlight=blend(0xffdfbb,0xfff9e7,.88),paint=highlight.clone();
  for(let i=start;i<end;i++) {
    const x=position.getX(i),y=position.getY(i),z=position.getZ(i);
    const height=field(x,y,z);
    const shade=tint(vec(x,y,z));
    const edge=ramp(.015,.110,height);
    shade.lerp(highlight,.48*edge);
    if(preservePaint) {
      shade.lerp(paint.fromBufferAttribute(color,i),ramp(.003,.160,height));
    } else uv.setXY(i,x*.71+z*.49,-y*.68+z*.12);
    color.setXYZ(i,shade.r,shade.g,shade.b);
    const w=amount*(1-ramp(.005,.142,height));
    if(!w) continue;
    g.set(field(x+e,y,z)-field(x-e,y,z),field(x,y+e,z)-field(x,y-e,z),
      field(x,y,z+e)-field(x,y,z-e)).normalize();
    n.fromBufferAttribute(normal,i);
    const facing=ramp(-1.02,-.54,n.dot(g));
    n.lerp(g,w*facing).normalize();
    normal.setXYZ(i,n.x,n.y,n.z);
  }
}

export function silkTip(mesh,path,width,depth,axis,rows=6,cols=6) {
  mesh.sweep(path,t=>{
    const r=sin(PI*t)**.66*(1.48-1.14*t);
    return [width*r,depth*r];
  },axis,white,rows,cols,undefined,true);
}
