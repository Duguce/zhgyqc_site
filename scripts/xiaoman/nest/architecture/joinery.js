import * as T from 'three';
import {PI,mesh,box,post,ring} from '../core/studio.js';

// Work in elevation with +Z towards the viewer. Bake the local axes before
// batching so all of the details share the existing wood and metal draws.
export function elevation(parent,x,y,z,angle,draw){
  const frame=new T.Group();
  frame.position.set(x,y,z);
  frame.rotation.y=angle;
  draw(frame);
  frame.updateMatrix();
  for(const child of [...frame.children]){
    child.applyMatrix4(frame.matrix);
    parent.add(child);
  }
}

// Cut the scroll and the raised ridges from the same blank. Carry the
// annual layers through the thickness, even along the pierced edges.
function grain(x,y,z,offset=0){
  return [.23+(x+.11*z)/1.85+offset,.47+(y+.62*z)/.96+.61*offset];
}

function board(p,mat,shape,depth,bevel,offset){
  const g=new T.ExtrudeGeometry(shape,{depth,steps:2,curveSegments:6,bevelSize:bevel,
    bevelThickness:bevel,bevelSegments:1});
  mesh(p,g,mat,0,0,-depth/2);
  const {position,normal,uv,timber}=g.attributes;
  for(let i=0;i<uv.count;i++){
    const x=position.getX(i),y=position.getY(i),z=position.getZ(i)-depth/2;
    const face=Math.abs(normal.getZ(i));
    uv.setXY(i,...grain(x,y,z,offset));
    const bevelLight=4*face*(1-face);
    // The middle row of the pierced edge receives less sky than the
    // bevels. A single extra station lets this survive oblique views.
    const bedding=offset==null?0:Math.max(0,1-Math.min(x,-y)/.045);
    const shadow=(1-face)*(.14+.56*(1-Math.min(1,2*Math.abs(z)/depth)))+.46*bedding;
    timber.setXYZW(i,0,0,bevelLight,Math.min(1,shadow));
  }
}

// A shallow knife ridge, sunk into the stock on both flanks. Its crest
// tapers towards the ends. Grain follows the board, even around a curl.
function fillet(p,mat,points,z,r,stock){
  const path=new T.CatmullRomCurve3(points.map(([x,y])=>new T.Vector3(x,y,z)));
  const pos=[],uv=[],idx=[],wear=[],side=z<0?-1:1;
  const steps=points.length*3;
  for(let i=0;i<=steps;i++){
    const t=i/steps,c=path.getPoint(t),dir=path.getTangent(t);
    let taper=Math.min(1,.03+6*Math.min(t,1-t));
    // Where a cloud tip turns back tightly the inner edge can fold
    // onto itself. Stop short of the intersection of adjacent normals.
    if(stock!=null)for(const j of [i-1,i+1]){
      if(j<0||j>steps)continue;
      const next=path.getTangent(j/steps),delta=path.getPoint(j/steps).sub(c);
      const turn=Math.abs(dir.x*next.y-dir.y*next.x);
      taper=Math.min(taper,.85*Math.abs(delta.dot(next))/(r*turn+1e-8));
    }
    for(const [offset,lift] of [[-1,-.13],[-.36,.42],[.24,.53],[1,-.13]]){
      const x=c.x-dir.y*r*taper*offset,y=c.y+dir.x*r*taper*offset;
      const j=pos.length/3;
      pos.push(x,y,z+side*r*lift*taper);
      uv.push(...grain(x,y,z,stock));
      // Darken only the two feet of the ridge, leaving the crown rubbed.
      wear.push(lift>0?lift*taper:0,lift<0?.88*taper:0);
      if(i&&offset>-1)idx.push(j-5,j-1,j,j-5,j,j-4);
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  g.setIndex(side<0?idx.reverse():idx);g.computeVertexNormals();
  mesh(p,g,mat);
  const {timber}=g.attributes;
  if(timber)for(let i=0;i<timber.count;i++){
    timber.setXYZW(i,0,0,wear[i*2],wear[i*2+1]);
  }
}

// A flower boss sits slightly proud of the ground. The petals share a
// single indexed surface with a convex centre and fluted outer edge.
export function blossom(p,mat,x,y,z,r,count=8){
  const pos=[0,0,.19*r],tex=[.45,.52],idx=[],n=count*4;
  for(const [step,height] of [[.26,.2],[.34,.09],[.7,.15],[1,0]]){
    for(let i=0;i<n;i++){
      const a=2*PI*i/n,bloom=.5+.5*Math.cos(count*a);
      const k=r*step*(1-.26*step*(1-bloom)),j=pos.length/3;
      const u=k*Math.cos(a),v=k*Math.sin(a);
      pos.push(u,v,r*height*(1-.94*step*(1-bloom)));
      tex.push(.45+u,.52+v);
      const next=i===n-1?j-n+1:j+1;
      if(j<=n)idx.push(0,j,next);
      else idx.push(j-n,j,next,next,next-n,j-n);
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(tex,2));
  g.setIndex(idx);g.computeVertexNormals();
  mesh(p,g,mat,x,y,z);
  const {timber,position}=g.attributes;
  if(timber)for(let i=0;i<timber.count;i++){
    const crest=position.getZ(i)/r;
    timber.setXYZW(i,0,0,crest*4,.68*(1-5*crest));
  }
}

// Queti: the solid shoulder beds against the beam, the lower scroll turns
// back into the post. Leave a web of timber around the pierced leaf.
export function spandrel(p,m,x,y,z,dir,w,h,depth,outside=false){
  const stock=outside?m.exterior:m.wood;
  const shade=outside?m.externalOak:m.oak;
  const scale=Math.min(1,h/.4);
  elevation(p,x,y,z,dir>0?0:PI,b=>{
    const cut=new T.Shape();
    cut.moveTo(0,0);cut.lineTo(w,0);cut.lineTo(w,-.104*h);
    if(outside){
      cut.bezierCurveTo(.94*w,-.23*h,.87*w,-.17*h,.82*w,-.27*h);
      cut.bezierCurveTo(.76*w,-.4*h,.64*w,-.33*h,.59*w,-.423*h);
      cut.quadraticCurveTo(.55*w,-.526*h,.435*w,-.51*h);
      cut.bezierCurveTo(.288*w,-.55*h,.376*w,-.818*h,.207*w,-.828*h);
    }else{
      // Three rounded cloud lobes with a re-entrant cut at each throat.
      // Keep a generous heel so the toe can bear into the post.
      cut.bezierCurveTo(.97*w,-.23*h,.926*w,-.176*h,.856*w,-.243*h);
      cut.bezierCurveTo(.896*w,-.39*h,.731*w,-.426*h,.708*w,-.335*h);
      cut.bezierCurveTo(.627*w,-.337*h,.652*w,-.53*h,.523*w,-.535*h);
      cut.bezierCurveTo(.418*w,-.55*h,.334*w,-.494*h,.332*w,-.698*h);
      cut.bezierCurveTo(.333*w,-.844*h,.254*w,-.91*h,.207*w,-.828*h);
    }
    cut.quadraticCurveTo(.14*w,-h,.061*w,-h);cut.lineTo(0,-h);cut.closePath();
    const leaf=new T.Path();
    leaf.moveTo(.328*w,-.3*h);
    leaf.bezierCurveTo(.41*w,-.21*h,.457*w,-.222*h,.576*w,-.248*h);
    leaf.bezierCurveTo(.478*w,-.27*h,.445*w,-.4*h,.328*w,-.3*h);
    cut.holes.push(leaf);
    if(w>.33){
      const bud=new T.Path();
      bud.moveTo(.318*w,-.127*h);
      bud.quadraticCurveTo(.37*w,-.042*h,.482*w,-.082*h);
      bud.quadraticCurveTo(.39*w,-.125*h,.318*w,-.127*h);
      cut.holes.push(bud);
    }
    // Take a different length of stock at each bearing. The raised
    // ridges keep the same cut as the face below them.
    const offset=outside?undefined:x*.29+z*.37;
    board(b,stock,cut,depth,.004*scale,offset);
    // Both faces of the freestanding shoulders are seen from the room.
    for(const side of (outside?[dir]:[-1,1])){
      const face=side*(depth/2+.004*scale);
      const trace=(coords,r,mat)=>fillet(b,mat,coords.map(([u,v])=>[u*w,-v*h]),face,r*scale*1.4,offset);
      trace(outside?[[.064,.94],[.15,.805],[.247,.737],[.303,.507],[.41,.443],[.53,.441],
        [.605,.34],[.756,.297],[.838,.191],[.974,.085]]:
        [[.064,.94],[.154,.786],[.215,.68],[.281,.527],[.41,.443],[.53,.441],
        [.605,.34],[.723,.266],[.821,.176],[.974,.085]],.009,shade);
      trace([[.094,.773],[.169,.649],[.199,.476],[.317,.226],[.465,.154],[.701,.173],
        ...(outside?[[.847,.104]]:[[.813,.123],[.81,.069]]),[.682,.093],[.524,.116]],.01,m.lacquer);
      trace([outside?[.286,.237]:[.26,.214],[.235,.119],[.128,.147],[.075,.297],[.112,.433],
        [.201,.377],[.2,.262],[.145,.279],[.155,.34]],.011,m.lacquer);
      trace([[.342,.365],[.414,.397],[.492,.345],[.55,.32]],.005,m.lacquer);
      trace([[.078,.446],[.102,.542],[.09,.668],[.148,.59],[.18,.447]],.006,m.lacquer);
      if(outside){
        trace([[.798,.192],[.68,.24],[.602,.212],[.644,.162]],.006,shade);
        for(const [a,d] of [[.065,.096],[.066,.804],[.908,.078]]){
          const peg=post(b,m.brass,a*w,-d*h,face,.009*scale,.009*scale,.007,10);
          peg.rotation.x=PI/2;
        }
      }else{
        trace([[.846,.212],[.822,.31],[.76,.342],[.758,.311],[.781,.297]],.008,m.lacquer);
        trace([[.308,.613],[.285,.778],[.233,.792],[.236,.756]],.007,m.lacquer);
        // A single hardwood pin spans both faces at each joint. The
        // narrow dark collars reuse the cut oak on the beam underside.
        for(const [a,d] of [[.052,.681],[.89,.064]]){
          const r=.011*scale;
          post(b,shade,a*w,-d*h,face,r+.003,r+.003,.002,12).rotation.x=PI/2;
          if(side>0)post(b,stock,a*w,-d*h,0,r,r,face*2+.006,12).rotation.x=PI/2;
        }
      }
    }
  });
}

// Raised shoulders frame the plain heart of a tie beam. The narrow lines
// turn down at each end; the inset is cut in the same walnut as the dado.
export function frieze(p,m,carving,y,z,w,h,pattern){
  const span=Math.min(h*2.8,w*.2),edge=w/2;
  for(const k of [-1,1])box(p,m.lacquer,0,y+k*h*.468,z,w,.012,.015);
  for(const s of [-1,1]){
    const x=s*(edge-span/2);
    const a=s*(edge-span);
    for(const k of [-1,1]){
      box(p,m.brass,x,y+k*h*.355,z+.003,span,.005,.008);
    }
    carving.insert(p,x,y,z+.002,span-.022,h*.69,pattern,1,s>0);
    for(const u of [a,a-s*.025,s*(edge-.006)])
      box(p,m.lacquer,u,y,z+.006,.012,h*.89,.012);
  }
  const r=h*.36;
  for(const s of [-1,1]){
    const line=(points,radius,mat)=>fillet(p,mat,points.map(([x,v])=>[s*x*h,y+v*h]),z,radius);
    line([[.35,0],[.64,.22],[1.25,.23],[1.66,.12],[2.23,0],[1.63,-.09],
      [1.29,-.185],[.66,-.226],[.35,0]],.007,m.lacquer);
    line([[.39,0],[.66,-.105],[.88,.083],[1.14,.071],[1.41,0],[1.81,0]],.005,m.brass);
  }
  post(p,m.oak,0,y,z,r,r,.009,24).rotation.x=PI/2;
  ring(p,m.oak,0,y,z+.004,r,.007);
  blossom(p,m.lacquer,0,y,z+.004,r*.9);
}

// Suspended finial over the ridge purlin. The two short wings follow the
// pitch while the central leaf projects beyond the cut end of the timber.
export function pendant(p,m){
  const a=new T.Shape();
  a.moveTo(0,.104);
  a.lineTo(.432,-.055);a.lineTo(.432,-.129);
  a.quadraticCurveTo(.36,-.104,.321,-.179);
  a.bezierCurveTo(.29,-.235,.228,-.154,.18,-.23);
  a.bezierCurveTo(.12,-.29,.205,-.4,.072,-.432);
  a.quadraticCurveTo(.067,-.527,0,-.591);
  a.quadraticCurveTo(-.067,-.527,-.072,-.432);
  a.bezierCurveTo(-.205,-.4,-.12,-.29,-.18,-.23);
  a.bezierCurveTo(-.228,-.154,-.29,-.235,-.321,-.179);
  a.quadraticCurveTo(-.36,-.104,-.432,-.129);
  a.lineTo(-.432,-.055);a.closePath();
  board(p,m.externalOak,a,.05,.006);
  for(const s of [-1,1]){
    const trace=(coords,r,mat)=>fillet(p,mat,coords.map(([x,y])=>[s*x,y]),.031,r);
    trace([[.01,.069],[.188,0],[.41,-.081]],.008,m.lacquer);
    trace([[.01,-.539],[.053,-.405],[.117,-.345],[.123,-.204],[.207,-.135],
      [.295,-.152],[.321,-.088],[.268,-.069],[.253,-.104]],.013,m.exterior);
    trace([[.118,-.189],[.174,-.068],[.222,-.069],[.208,-.113]],.008,m.lacquer);
    trace([[.014,-.403],[.08,-.316],[.052,-.259],[.015,-.28]],.009,m.lacquer);
  }
  ring(p,m.lacquer,0,-.116,.032,.111,.01);
  ring(p,m.brass,0,-.116,.035,.092,.004);
  blossom(p,m.exterior,0,-.116,.031,.09);
  post(p,m.brass,0,-.116,.054,.014,.018,.012,12).rotation.x=PI/2;
}

// Expose the end of a rectangular tenon at a post centre. A narrow
// recessed shoulder surrounds the flush cut. Both faces share the
// existing material batches and stay attached to their elevation.
export function tenon(p,m,x,y,z,scale=1){
  const rim=new T.PlaneGeometry(1,1,3,3);
  mesh(p,rim,m.oak,x,y,z+.001);
  box(p,m.wood,x,y,z+.003-.054*scale,.075*scale,.099*scale,.108*scale,.002*scale,scale<1?1:2);
  // Feather the mortise shadow into the bearing face over the outer
  // few millimetres. Keep the exposed end grain bright at its centre.
  rim.userData.handCut=true;
  const {position,uv,timber}=rim.attributes;
  for(let i=0;i<position.count;i++){
    const a=position.getX(i),b=position.getY(i);
    const u=Math.sign(a)*scale*(Math.abs(a)>.4?.046:.039);
    const v=Math.sign(b)*scale*(Math.abs(b)>.4?.058:.051);
    position.setXY(i,u,v);
    uv.setXY(i,x+u,y+v);
    timber.setW(i,Math.max(Math.abs(a),Math.abs(b))>.4?0:1);
  }
}
