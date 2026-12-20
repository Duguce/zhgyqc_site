import * as T from 'three'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js'
// Scene units are millimetres. A common orthographic rig keeps the two
// lighting passes pixel aligned and the hinge fixed on the leather pad.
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
function lamp(p,lit) {
 slab(p,black,106,4,71,18,0,2,0,.9)
 slab(p,bronze,111,2.1,76,20,0,5,0,.45)
 slab(p,slate,112,12,77,20,0,11,0,2)
 slab(p,edge,109,1.1,74,19,0,16.6,0,.45)
 slab(p,slate,108,1.5,73,18,0,17.1,0,.5)
 for (const [m,y,r,h] of [[black,18,11.2,2],[gold,23,9.6,8],[bronze,27,9,.45],[gold,27.4,8.5,.45]])knob(p,m,r,h,26,y,10)
 for(let i=0;i<44;i++)knob(p,bronze,.32,7.3,26+9.57*Math.sin(i*PI/22),23,10+9.57*Math.cos(i*PI/22))
 box(p,black,.8,.3,4,26,27.8,15)
 knob(p,lit?led:ash,1.3,.45,7,18,10)
 knob(p,black,15,3,-21,19,-6);knob(p,gold,14.3,2,-21,21,-6);knob(p,slate,13,13,-21,28,-6)
 const joint=(x,y,r,z)=>{
   knob(p,slate,r,18,x,y,z,true)
   knob(p,edge,r-.6,1,x,y,z+9,true)
   knob(p,black,r-1,1,x,y,z+9.6,true)
   knob(p,gold,r-2.4,2,x,y,z+10,true)
   band(p,bronze,r-3,.5,x,y,z+11)
   knob(p,bronze,r*.26,.4,x,y,z+11.15,true)
   box(p,black,r*.32,.6,.6,x,y,z+11.34).rotateZ(.38)
 }
 function arm(a,b,w,z) {
   const h=Math.hypot(b[0]-a[0],b[1]-a[1]), t=Math.atan2(a[0]-b[0],b[1]-a[1])
   const q=new T.Group();q.rotation.z=t;q.position.set((a[0]+b[0])/2,(a[1]+b[1])/2,z);p.add(q)
   box(q,slate,w,h,13,0,0,0,2.4)
   box(q,edge,1.2,h-8,1,-w*.38,0,6.15)
   box(q,black,w*.45,h-14,1.4,0,0,6.32)
   box(q,bronze,1.4,h-16,1,0,0,6.95)
 }
 arm([-21,34],[-51,125],15,-6)
 arm([-51,125],[28,219],13,-6)
 joint(-21,34,11,-6);joint(-51,125,12,-6);joint(28,219,10,-6)
 const head=new T.Group();p.add(head);head.position.set(29,219,-6);head.rotation.z=-.07;head.rotation.x=-.58
 slab(head,slate,150,12,40,15,78,0,0,2.9)
 slab(head,bronze,146,2,37,14,78,-5,0,.55)
 slab(head,black,144,3,36,13,78,-6.7,0,.7)
 slab(head,lit?new T.MeshBasicMaterial({color:0xfff5d9}):material(0xded9c7,.1),133,2,29,12,78,-8,0,.8)
}
// Bake both states together. The room can then blend them even on devices
// without WebGL, without changing the painted silhouette during a dolly.
export function render() {
  const renderer = new T.WebGLRenderer({alpha:true,antialias:true});
  const pm = new T.PMREMGenerator(renderer);
  const environment = pm.fromScene(new RoomEnvironment(),.065);
  const output = {};
  for (const computer of [false,true]) {
    const w = computer ? 162 : 280, h = computer ? 116 : 240;
    const cx = computer ? 0 : 70, base = computer ? -21 : -14;
    const camera = new T.OrthographicCamera(cx-w/2,cx+w/2,h+base,base,.01,2000);
    camera.position.z = 600;
    renderer.setSize(w*6,h*6);
    for (const lit of [false,true]) {
      const scene = new T.Scene(), body = new T.Group();
      scene.environment = environment.texture;
      scene.environmentIntensity = lit ? .69 : .87;
      scene.add(body);
      if (computer) mini(body);
      else lamp(body,lit);
      body.rotation.x = computer ? .318 : .258;
      function light(x,y,z,color,intensity) {
        const source = new T.DirectionalLight(color,intensity);
        source.position.set(x,y,z);
        scene.add(source);
      }
      light(1,3,-1,lit ? 0x9dbfff : 0xffebcf,lit ? 1.24 : 1.95);
      light(-3,2,1,lit ? 0xffc889 : 0xffebd5,lit ? 3.6 : 1.6);
      light(.5,1,2,lit ? 0xa6befc : 0xd9edff,lit ? .56 : .75);
      light(3,.7,-2,0xffddac,.62);
      renderer.render(scene,camera);
      output[(computer ? 'mini' : 'arm')+(lit ? '-lit' : '')] = renderer.domElement.toDataURL().split(',')[1];
    }
  }
  environment.dispose();
  pm.dispose();
  renderer.dispose();
  return output;
}
