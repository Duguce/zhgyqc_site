// Millimetres. The body faces +Z. All meshes share the same local space so
// the glass, lettering and fine grain stay registered from every angle.
import { BufferGeometry, Float32BufferAttribute, Group, Mesh, MeshStandardMaterial,
  TorusGeometry, SphereGeometry } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const pi = Math.PI;
const palette = {
  leather:0x262125, gunmetal:0x998370, brass:0xc39659, enamel:0x19181c,
  edge:0x544b48, steel:0xd8c9ae, glass:0x173652, finder:0x153335,
  knurl:0x867262, rubber:0x201e20, display:0x17222f, engraving:0x111015,
  dial:0x63564d, marks:0xd9b47c
};

// Connect a series of concentric loops. Duplicate vertices at the seam
// only where a flat cap needs an independent normal.
function shell(loops,n) {
  const positions = [], indices = [];
  for (let j=0;j<loops.length;j++) {
    for (let i=0;i<n;i++) {
      positions.push(...loops[j](i));
      if (!j) continue;
      const a=(j-1)*n+i, b=(j-1)*n+(i+1)%n;
      indices.push(a,a+n,b, b,a+n,b+n);
    }
  }
  for (const [j,flip] of [[0,false],[loops.length-1,true]]) {
    const offset = positions.length/3;
    for (let i=0;i<n;i++) positions.push(...loops[j](i));
    for (let i=1;i<n-1;i++) {
      const b=offset+i;
      indices.push(offset,flip?b+1:b,flip?b:b+1);
    }
  }
  const g=new BufferGeometry();
  g.setAttribute('position',new Float32BufferAttribute(positions,3));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

function bevel(h,b) {
  return [[b,-h/2],[.28*b,-h/2+.28*b],[0,-h/2+b],
          [0,h/2-b],[.28*b,h/2-.28*b],[b,h/2]];
}
function housing(w,h,d,r,b) {
  const q = r>3 ? 9 : 4;
  return shell(bevel(h,b).map(([inset,y])=>i=>{
    const side=Math.floor(i/q), angle=(side+(i%q)/(q-1))*pi/2;
    return [(side===0||side===3?1:-1)*(w/2-r)+Math.cos(angle)*(r-inset),y,
      (side<2?1:-1)*(d/2-r)+Math.sin(angle)*(r-inset)];
  }),4*q);
}
function barrel(r,h,b,n) {
  return shell(bevel(h,Math.min(h*.46,b)).map(([inset,y])=>i=>{
    const angle=i*2*pi/n;
    return [(r-inset)*Math.cos(angle),y,(r-inset)*Math.sin(angle)];
  }),n);
}

export function camera() {
  const parts = new Map();
  function put(kind,g,x,y,z,axis='y') {
    if (axis==='z') g.rotateX(pi/2);
    if (axis==='x') g.rotateZ(-pi/2);
    g.translate(x,y,z);
    g.deleteAttribute('uv');
    if (!parts.has(kind)) parts.set(kind,[]);
    parts.get(kind).push(g);
  }
  function box(kind,x,y,z,w,h,d,r,b=.25) {
    put(kind,housing(w,h,d,r,b),x,y,z);
  }
  function panel(kind,x,y,z,w,h,d,r,b=.2) {
    put(kind,housing(w,d,h,r,b),x,y,z,'z');
  }
  function disc(kind,x,y,z,r,h,axis='z',b=.25) {
    put(kind,barrel(r,h,b,r>20?96:r>4?40:16),x,y,z,axis);
  }
  function ring(kind,x,y,z,r,t) {
    put(kind,new TorusGeometry(r,t,6,r>20?96:32),x,y,z);
  }

  // Folded metal cap, recessed seams and a single wrap of leather.
  box('enamel',0,0,0,119.6,75.8,33.8,9);
  box('leather',0,-9.6,0,120,48.6,34,9,.65);
  box('gunmetal',0,26.6,0,120,22.8,34.2,9,.9);
  box('gunmetal',0,-36.2,0,120,4.8,34.2,9,.7);
  box('brass',0,-34,0,119.6,.38,34.3,9,.09);
  for (const sign of [-1,1]) {
    disc('edge',sign*60,23,0,3.8,2,'x');
    disc('brass',sign*61.5,23,0,2.7,2.6,'x');
    put('brass',new TorusGeometry(4.2,1,8,36).scale(.69,1.45,1),sign*64.8,19.2,0);
    for (const z of [-10,10]) {
      disc('edge',sign*51,38,z,1.05,.22,'y',.05);
      box('engraving',sign*51,38.13,z,1.35,.12,.22,.08,.03);
      disc('rubber',sign*47,-38.8,z,2.45,.9,'y');
    }
  }
  // Winding and exposure dials, shutter release, shoe and contacts.
  for (const x of [-40,-14]) {
    disc('enamel',x,38.6,-2,10.4,1.6,'y');
    const id=x===-40?'ev_':'speed_';
    disc(id+'knurl',x,41.7,-2,10,5.1,'y',.48);
    disc(id+'dial',x,44.35,-2,9.35,.42,'y',.12);
    disc(id+'gunmetal',x,44.6,-2,4.4,.5,'y',.12);
  }
  disc('edge',-55,38.8,-5,5,1.8,'y');
  // Rolled brass lip around a shallow, dished release.
  const profile=[[4.2,-2.3],[4.7,-1.8],[4.7,1.75],[4.54,2.12],[4.26,2.28],
    [3.96,2.3],[3.3,2.06],[2,1.86],[.5,1.75]];
  put('shutter',shell(profile.map(([r,y])=>i=>{
    const a=2*pi*i/64;
    return [r*Math.cos(a),y,r*Math.sin(a)];
  }),64),-55,41.3,-5);
  box('edge',12,38.6,-3,19,1.5,16,1);
  for (const x of [4,20]) box('gunmetal',x,40,-3,3,2.6,15,.7);
  for (const x of [8,12,16]) disc('brass',x,39.5,-3,1,.4,'y',.1);
  panel('edge',46,26.8,17.3,17,13,1.6,1.4);
  panel('enamel',46,26.8,18,15.8,12,1.2,1);
  panel('finder',46,26.8,18.68,12.2,9,.45,1.3,.1);
  for (const x of [-28,-14]) {
    disc('steel',x,25.8,17.18,x===-28?3.15:1.9,.6);
    disc('enamel',x,25.8,17.46,x===-28?2.85:1.6,.5);
  }
  // Concentric lens steps with an inset front element and a rolled rim.
  for (const [kind,r,z,h] of [
    ['edge',32.1,18.1,3.8],['brass',31.6,20.3,1.2],['enamel',31.4,22,3],
    ['focus_rubber',30.9,26,6],['gunmetal',30.3,29.3,1],['enamel',30,31,3],
    ['aperture_rubber',29.6,36.3,8],['edge',29.5,40.7,1.2],['enamel',29.2,42.1,2.2],
    ['marks',28.5,43.5,1.5],['engraving',23.5,44.1,1.1]
  ]) disc(kind,10,-6,z,r,h,'z',.35);
  ring('gunmetal',10,-6,44.4,28.4,.42);
  ring('brass',10,-6,44.4,23.7,.2);
  for (const r of [22.65,21.5,20.3]) ring('edge',10,-6,44.55,r,.36);
  put('glass',new SphereGeometry(1,72,14,0,2*pi,0,pi/2)
    .scale(20,3.6,20),10,-6,44.45,'z');

  // Back plate, recessed LCD, ocular, thumb wheel and small push buttons.
  panel('edge',12,-9.5,-17.3,77,46.6,2.4,2.8);
  panel('enamel',12,-9.5,-18.65,75.6,45.6,2.2,2.5);
  panel('display',12,-9.5,-19.8,70,40.5,.6,1.4);
  panel('rubber',43,26.4,-18.8,22,16,4.6,3,.72);
  panel('finder',43,26.4,-21.2,16,11,.65,2);
  disc('enamel',-40,-9,-17.6,10.3,2.2);
  disc('knurl',-40,-9,-19,9.5,2.8);
  disc('edge',-40,-9,-20.5,5.8,1.6);
  // The five movable caps retain the same millimetre coordinates as
  // the body. Each cap travels independently towards +Z on press.
  disc('ok',-40,-9,-21.4,4.9,1.5);
  for(const x of [-47,-33]) for(const y of [-26,8]) {
    disc('gunmetal',x,y,-17.4,5.05,1);
    disc('rubber',x,y,-18,4.65,.8);
    const key = y>0 ? (x>-40?'album':'project') : (x>-40?'back':'info');
    disc(key,x,y,-18.95,4.22,2.1,'z',.42);
  }
  box('edge',-29,-38.55,0,39,.55,23,3,.1);
  disc('brass',10,-38.65,0,4.7,.8,'y');
  disc('engraving',10,-39.1,0,3.3,.35,'y',.1);
  const model = new Group();
  for (const [kind,geometries] of parts) {
    const surface=kind.split('_').at(-1);
    const finish = kind==='shutter' ? 'brass' : Object.hasOwn(palette,surface) ? surface : 'enamel';
    const material = new MeshStandardMaterial({color:palette[finish]});
    material.name = finish;
    const mesh = new Mesh(mergeGeometries(geometries),material);
    mesh.name = kind;
    model.add(mesh);
  }
  return model;
}
