// Author in metres. Store the reusable shades, rigging and knot as
// indexed primitives. No procedural joinery or curve tessellation at entry.
import * as T from 'three';
import {mergeGeometries,mergeVertices} from 'three/addons/utils/BufferGeometryUtils.js';
import {exportModel} from '../../build/output.mjs';
import {random} from '../../nest/core/studio.js';

const {PI,cos,sin}=Math;
const turn=PI/3;
const model=new T.Scene();
const materials={};
function part(name,build){
  const pieces=[];
  const kind=name.split('_')[0];
  const tinted=['Wood','Knot','Bronze','Inlay'].includes(kind);
  function add(geo,tint=0xffffff,yaw=0,x=0,y=0,z=0){
    geo.translate(x,y,z).rotateY(yaw);
    // Solid materials need no texture coordinates or duplicate UV seams.
    if(kind==='Chain'||kind==='Knot')geo.deleteAttribute('uv');
    if(tinted){
      const color=new T.Color(tint),rgb=[];
      for(let i=0;i<geo.attributes.position.count;i++)rgb.push(color.r,color.g,color.b);
      geo.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
    }
    pieces.push(geo);
  }
  build(add);
  const geo=mergeVertices(mergeGeometries(pieces),.000001);
  const mat=materials[kind]??=new T.MeshStandardMaterial({name:kind,vertexColors:tinted});
  const o=new T.Mesh(geo,mat);
  o.name=name;model.add(o);
}

// A folded moulding. Keep the six arrises sharp, with a separate normal
// on each chamfer. Raise only the last section of a projecting eave.
function profile(add,rows,sides=6,curve=0){
  const p=[],uv=[],idx=[],angle=2*PI/sides,n=curve?6:1;
  for(let i=1;i<rows.length;i++){
    for(let j=0;j<sides;j++){
      const start=p.length/3;
      for(let k=0;k<=n;k++){
        const t=k/n;
        for(const [r,y] of [rows[i-1],rows[i]]){
          const x=(2*t-1)*r*sin(angle/2),z=r*cos(angle/2);
          const a=angle*j;
          p.push(x*cos(a)+z*sin(a),y+curve*(2*t-1)**4*(r/.2)**4,z*cos(a)-x*sin(a));
          uv.push(.17*j+t*.39,y*2);
        }
        const a=start+k*2;
        if(k<n&&rows[i-1][0])idx.push(a,a+2,a+1);
        if(k<n&&rows[i][0])idx.push(a+2,a+3,a+1);
      }
    }
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(p,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geo.setIndex(idx);geo.computeVertexNormals();
  add(mergeVertices(geo));
}
function loop(r,t,n=12){return new T.TorusGeometry(r,t,5,n)}
function thread(points,r){
  return new T.TubeGeometry(new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p))),points.length*2,r,5);
}
function bar(w,h,d){
  const g=new T.BoxGeometry(w,h,d);
  const {uv,position}=g.attributes;
  for(let i=0;i<uv.count;i++){
    const x=position.getX(i),y=position.getY(i);
    uv.setXY(i,.31+2*(h>w?y:x),.5+4*((h>w?x:y)+position.getZ(i)));
  }
  return g;
}
part('Wood',add=>{
  profile(add,[[0,.173],[.168,.173],[.173,.177],[.173,.181],[.163,.184],
    [.163,.208],[.192,.21],[.2,.215],[.2,.222],[.173,.223],[.121,.234],
    [.067,.252],[.049,.263],[0,.263]],6,.016);
  profile(add,[[0,-.245],[.066,-.237],[.139,-.219],[.17,-.216],[.178,-.211],
    [.178,-.205],[.163,-.202],[.163,-.184],[.172,-.181],[.172,-.176],[.165,-.173],[0,-.173]]);
  for(let i=0;i<6;i++){
    const a=i*turn;
    add(bar(.014,.354,.016),0xffffff,a+turn/2,0,0,.164);
    for(const s of [-1,1]){
      add(bar(.006,.344,.006),0xe6c4ab,a,s*.069,0,.141);
      // A stepped, pierced fret returns into each pair of uprights.
      for(const b of [-1,1]){
        add(bar(.042,.006,.008),0xf9d1b0,a,s*.051,b*.15,.142);
        add(bar(.006,.022,.008),0xffebd8,a,s*.033,b*.164,.142);
        add(bar(.0175,.005,.006),0xffdeb9,a,s*.05725,b*.136,.141);
        add(bar(.005,.009,.006),0xffdeb9,a,s*.051,b*.143,.141);
      }
    }
  }
});
part('Bronze',add=>{
  profile(add,[[0,.256],[.054,.262],[.049,.269],[.025,.275],[.019,.283],[.022,.288],[0,.291]],12);
  add(loop(.019,.004),0xffffff,0,0,.303);
  profile(add,[[0,-.282],[.012,-.279],[.019,-.27],[.014,-.263],[.039,-.254],
    [.052,-.244],[.051,-.235],[0,-.234]],12);
  for(const y of [-.201,.187])profile(add,[[.163,y],[.165,y+.001],[.165,y+.004],[.163,y+.005]]);
  for(let i=0;i<6;i++){
    const a=i*turn+turn/2;
    for(const s of [-1,1]){
      add(bar(.015,.019,.018),0xcaa678,a,0,s*.166,.164);
      add(new T.SphereGeometry(.004,6,4),0xffdfa3,a,0,s*.164,.173);
    }
    add(new T.SphereGeometry(1,8,5).scale(.013,.014,.009).rotateX(.64),0xdab480,a,0,-.248,.036);
    add(thread([[0,.263,.046],[0,.244,.099],[0,.235,.158],[0,.237,.198]],.003),0xc59766,a);
  }
});
part('Inlay',add=>{
  for(let i=0;i<6;i++){
    const a=i*turn;
    for(const s of [-1,1]){
      // Repeating key fret above, paired cloud heads below.
      const stroke=(line,y)=>add(thread(line.map(([x,h])=>[x*s/1000,y+h/1000,.1416]),.00165),0xe4b878,a);
      stroke([[0,5],[12,5],[12,-5],[38,-5],[38,5],[23,5],[23,1]],.2);
      stroke([[38,-5],[54,-5],[54,5],[78,5]],.2);
      stroke([[0,3],[7,6],[18,0],[12,-4],[9,-1],[28,-3],[47,3],[63,2],[72,-3]],-.192);
    }
  }
});
part('Silk',add=>{
  for(let i=0;i<6;i++){
    const g=new T.PlaneGeometry(.16,.35,4,6),{position,uv}=g.attributes;
    for(let j=0;j<uv.count;j++){
      const x=uv.getX(j),y=uv.getY(j);
      position.setZ(j,-.0025*sin(PI*x)*sin(PI*y));
      uv.setXY(j,(i+.013+.974*x)/7,.006+.988*y);
    }
    g.computeVertexNormals();
    add(g,0xffffff,i*turn,0,0,.13856);
  }
});

// Map the grain along each sconce member, including the short returns.
function member(w,h,d){
  const g=new T.BoxGeometry(w,h,d);
  const {position,uv}=g.attributes;
  const axis=h>=Math.max(w,d)?1:d>w?2:0;
  for(let i=0;i<uv.count;i++){
    const face=Math.floor(i/8);
    const u=axis===face?(face+1)%3:axis;
    const v=3-u-face;
    uv.setXY(i,.37+position.getComponent(i,u)*1.24,.52+position.getComponent(i,v)*2.41);
  }
  return g;
}
// Short returning keys mirror the rails of the sliding screens.
function fret(add,a,z,half,height){
  for(const s of [-1,1]){
    const rail=(x,y,w,h)=>add(member(w,h,.005),0xf5cfaa,a,s*x,y,z);
    for(const k of [-1,1]){
      const top=k*(height-.022);
      rail(half-.018,top,.031,.004);
      rail(half-.0315,top+k*.012,.004,.02);
      rail(half-.012,top-k*.0075,.004,.011);
      rail(half-.007,top-k*.015,.014,.004);
    }
  }
}
function pane(add,a,r,h,tile,offset=0){
  const g=new T.PlaneGeometry(r,h*2,4,6);
  const {position,uv}=g.attributes;
  for(let j=0;j<uv.count;j++){
    const u=uv.getX(j),v=uv.getY(j);
    position.setZ(j,-.0014*sin(PI*u)*sin(PI*v));
    uv.setXY(j,(tile+.015+.97*u)/7,.012+.976*v);
  }
  g.computeVertexNormals();
  add(g.translate(0,0,r*cos(turn/2)).rotateY(a),0xffffff,0,0,0,offset);
}

// A half-hexagonal wall light. The flat back bears directly against the
// plaster. Only the forward three leaves and the two end caps project.
part('Wood_wall',add=>{
  add(member(.195,.352,.02),0xc59b78,0,0,0,.009);
  for(const k of [-1,1]){
    for(const [w,y,depth] of [[.099,.134,.018],[.106,.149,.012]]){
      const g=new T.CylinderGeometry(w,w,depth,3,1,false,-PI/2,PI);
      add(g,0xffffff,0,0,k*y,.018);
    }
    for(const j of [.5,1.5]){
      const post=member(.011,.253,.012).translate(0,0,.092).rotateY(k*j*turn);
      add(post,0xffe7c8,0,0,0,.018);
    }
  }
  fret(add,0,.099,.046,.125);
});
part('Bronze_wall',add=>{
  for(const k of [-1,1]){
    for(const a of [-turn,0,turn]){
      const band=member(.099,.003,.002).translate(0,0,.086).rotateY(a);
      add(band,0xe2bd8d,0,0,k*.137,.018);
    }
    for(const s of [-1,1])add(new T.SphereGeometry(.004,6,4),0xe5c18e,0,s*.079,k*.164,.019);
  }
});
part('Silk_wall',add=>{
  for(const i of [-1,0,1])pane(add,i*turn,.09,.127,i?6:0,.018);
});
part('Knot',add=>{
  const rand=random(218);
  add(new T.CylinderGeometry(.004,.004,.053,7),0x973c1c,0,0,-.022);
  for(const s of [-1,1]){
    add(loop(.007,.0028).scale(1,1.34,1).rotateZ(s*.68),0xc7471e,0,s*.007,-.023);
  }
  add(new T.SphereGeometry(.009,10,6),0xe1ae5a,0,0,-.042);
  add(new T.CylinderGeometry(.008,.015,.082,10),0x782412,0,0,-.086);
  for(let i=0;i<32;i++){
    const h=.074+rand()*.015;
    add(new T.CylinderGeometry(.0013,.0019,h,4,1,true).rotateX(-.09-rand()*.04),rand()<.35?0x922717:0xbc4521,
      i*PI/16,0,-.045-h*.5,.013);
  }
  add(loop(.009,.0023).rotateX(PI/2),0xe6b356,0,0,-.055);
});
// Alternate the planes of adjoining oval links. One pitch includes
// the overlap of two wire radii at each bearing surface.
for(const [key,length,count] of [['gate',1.696-.303-.052,37],['window',.92-.303*.78-.049,19]]){
  part('Chain_'+key,add=>{
    const pitch=length/count;
    for(let i=0;i<count;i++){
      const g=loop(.011,.0025,12).rotateZ(PI/12),p=g.attributes.position;
      for(let j=0;j<p.count;j++)p.setY(j,p.getY(j)+Math.sign(p.getY(j))*(pitch/2+.0025-.011));
      g.computeVertexNormals();
      add(g,0xffffff,i*PI/2+PI/2,0,-.039-pitch*(i+.5));
    }
  });
}
await exportModel('xiaoman/nest/cascade/lanterns.glb',model);
