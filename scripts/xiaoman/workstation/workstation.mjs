import * as T from 'three'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
// Scene units are millimetres.
const PI=Math.PI;
function shape(w,d,r){
 const q=new T.Shape(),x=-w/2,y=-d/2
 q.moveTo(x+r,y); q.lineTo(-x-r,y);q.absarc(-x-r,y+r,r,-PI/2,0)
 q.lineTo(-x,-y-r);q.absarc(-x-r,-y-r,r,0,PI/2)
 q.lineTo(x+r,-y);q.absarc(x+r,-y-r,r,PI/2,PI)
 q.lineTo(x,y+r);q.absarc(x+r,y+r,r,PI,PI*1.5)
 return q
}
const material=(color,metalness=.65,roughness=.34)=>new T.MeshStandardMaterial({color,metalness,roughness})
const slate=material(0x3d4349),edge=material(0x575758,.75,.26),black=material(0x17181b,.26,.54),
gold=material(0xe8ad65,.83,.26),bronze=material(0xa66a3a),alu=material(0xb5bbc2,.74,.39),
rim=material(0xeceff2,.8,.25),ash=material(0x353436,.14),hole=material(0x090910,0,.7)
for(const metal of [slate,edge,bronze,gold,alu,rim,ash]){
 metal.onBeforeCompile=shader=>{
  shader.vertexShader='varying vec3 mill;\n'+shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nmill=position;')
  shader.fragmentShader='varying vec3 mill;\n'+shader.fragmentShader.replace('#include <opaque_fragment>', [
    'float dust=fract(sin(dot(floor(mill*3.7),vec3(31.3,67.88,123.6)))*43758.54);',
    'outgoingLight*=.82+.12*dust+.15*pow(.5+.5*sin(mill.x*.055+mill.y*.017),4.);',
    'outgoingLight+=vec3(.077,.056,.033)*pow(.5+.5*sin(.061*mill.x+.025*mill.z+.4),5.);',
    '#include <opaque_fragment>'
   ].join('\n'))
 }
}
// Separate machined rims, contact pads and inlaid slots survive a close crop.
const led=new T.MeshBasicMaterial({color:0xffeed8})
function add(g,m,x,y,z,parent){const obj=new T.Mesh(g,m);obj.position.set(x,y,z);parent.add(obj);return obj}
function box(p,m,w,h,d,x,y,z,r=.6){return add(new RoundedBoxGeometry(w,h,d,3,r),m,x,y,z,p)}
function slab(p,m,w,h,d,r,x,y,z,b=.6){
 const g=new T.ExtrudeGeometry(shape(w-2*b,d-2*b,r-b),{depth:h-2*b,bevelEnabled:true,bevelSize:b,bevelThickness:b,bevelSegments:5,curveSegments:12})
 g.center();g.rotateX(-PI/2);return add(g,m,x,y,z,p)
}
function knob(p,m,r,h,x,y,z,front=false){
 const a=add(new T.CylinderGeometry(r,r,h,80),m,x,y,z,p);if(front)a.rotateX(PI/2);return a
}
function band(p,m,r,t,x,y,z){return add(new T.TorusGeometry(r,t,8,80),m,x,y,z,p)}
function apple(p){
 const a=new T.Shape()
 a.moveTo(0,9);a.bezierCurveTo(3,9,7,13,11,7);a.bezierCurveTo(6,4,7,-2,12,-4);a.bezierCurveTo(6,-17,5,-9,0,-11)
 a.bezierCurveTo(-4,-10,-6,-15,-10,-8);a.bezierCurveTo(-18,4,-10,15,0,9)
 const l=new T.Shape();l.moveTo(.2,10.4);l.bezierCurveTo(.1,14.3,4,17.1,6,17);l.bezierCurveTo(6,14,4,10.4,.2,10.4)
 const g=new T.ShapeGeometry([a,l]);g.rotateX(-PI/2);add(g,material(0x07090a,.65,.17),0,50.05,1,p)
}
export function mini(p){
 knob(p,black,56,5,0,2.5,0)
 knob(p,ash,55,2,0,4,0)
 for(let i=-16;i<=16;i++){
   const t=i*.075
   box(p,hole,2.4,2.3,1,56*Math.sin(t),2,56*Math.cos(t)).rotation.y=t
 }
 slab(p,alu,127,45,127,19,0,27.5,0,1.5)
 apple(p)
 for(const x of [-38,-16]){
   box(p,edge,10,4.4,1,x,25,63.35,2);box(p,hole,9.3,3.7,1,x,25,63.7,1.7)
   box(p,ash,6.7,.97,1,x,25,64,0.35)
 }
 knob(p,edge,3.2,1,38,25,63.25,true);knob(p,hole,2.4,1,38,25,63.45,true)
 knob(p,rim,1.45,.7,21,25,63.45,true)
 knob(p,led,.93,1,21,25,63.56,true)
 p.rotation.y=-.105
}
