// Author in metres. Store the two reusable shades, rigging and knot as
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
    if(kind==='Chain'||kind==='Knot'||kind==='Cane')geo.deleteAttribute('uv');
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

// A shaded study lamp. Split cane follows the curved silk in meridians.
const ribs=[[.091,-.175],[.127,-.137],[.151,-.073],[.156,0],[.151,.073],[.127,.137],[.091,.175]];
part('Plain',add=>{
  const shape=new T.CatmullRomCurve3(ribs.map(([x,y])=>new T.Vector3(x,y,0)));
  const g=new T.LatheGeometry(shape.getPoints(18),12,0,turn);
  const uv=g.attributes.uv;
  for(let i=0;i<uv.count;i++)uv.setX(i,(6.01+.98*uv.getX(i))/7);
  for(let i=0;i<6;i++)add(g.clone(),0xffffff,i*turn);
});
part('Cane',add=>{
  for(let i=0;i<18;i++)add(thread(ribs.map(([r,y])=>[0,y,r+.001]),.0025),0xffffff,i*PI/9);
  for(const s of [-1,1]){
    const cap=[[0,-.21],[.076,-.21],[.094,-.193],[.094,-.177],[.1,-.17],[0,-.168]]
      .map(([x,y])=>[x,y*s]);
    profile(add,s===1?cap:cap.reverse(),24);
    add(loop(.121,.003,48).rotateX(PI/2),0xffffff,0,0,s*.146);
  }
});
part('Bronze_study',add=>{
  profile(add,[[0,.207],[.046,.209],[.024,.225],[.015,.238],[0,.239]],12);
  add(loop(.017,.004),0xffffff,0,0,.25);
  profile(add,[[0,-.244],[.014,-.24],[.026,-.223],[.05,-.21],[0,-.206]],12);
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
for(const [key,length,count] of [['gate',1.696-.303-.052,37],['window',.92-.303*.78-.049,19],['study',.991-.25-.05,21]]){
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
