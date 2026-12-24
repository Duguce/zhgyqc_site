import * as T from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {mesh,PI,surface,V} from '../core/studio.js';

// Sample the front, page edges and cloth separately. A volume can now
// lean or sit proud of its neighbour without stretching the backboard.
export function library(root,m,shade,[first,second,third,last]){
  const cloth=surface(0xfffbf5,{map:m.cabinet,roughness:.91,vertexColors:true});
  cloth.onBeforeCompile=s=>{
    s.uniforms.fibre={value:m.doorPaper.normalMap};
    s.fragmentShader='uniform sampler2D fibre;\n'+s.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
      float nap=texture2D(fibre,vMapUv*vec2(6.,26.)).b-.5;
      float page=smoothstep(.097,.26,diffuseColor.r);
      diffuseColor.rgb*=vec3(1.,1.-.046*page,1.-.14*page)+nap*(.18+.32*page);
      // Spiral edges around a hollow spindle. Resolve the winding only
      // when a turn covers several pixels, never along the long sides.
      vec2 coil=(vec2(vMapUv.x,1.-vMapUv.y)*vec2(1024.,1536.)-vec2(655.,800.))/vec2(.62,.72);
      float radius=length(coil),pitch=length(fwidth(coil));
      if(radius<32.){
        float angle=atan(coil.y,coil.x+.0001);
        float wind=cos(radius*1.03-angle+.31*nap);
        diffuseColor.rgb*=(.24+.76*smoothstep(4.,6.,radius))*
          (1.+.27*wind*(1.-smoothstep(1.,3.,pitch)));
      }`);
  };
  const blue=[130,1003,173,1072],paper=[370,1054,487,1065];
  const spines=[[62,885,110,1084],[126,885,179,1089],[204,934,244,1078],[904,373,942,563]];
  const edges=[[387,986,492,1012],[369,1021,502,1042],[355,1051,506,1068],[351,1077,510,1090]];
  function volume(x,y,z,w,h,d,front,standing=false,angle=0){
    const g=new RoundedBoxGeometry(w,h,d,1,2.2);
    const {position:p,uv,normal}=g.attributes;
    const colors=[],age=.5+.5*Math.sin(x*1.78+z);
    const side=standing?(front===spines[2]?front:blue):(front===edges[0]?blue:paper);
    const top=standing?paper:blue;
    for(let i=0;i<uv.count;i++){
      const face=Math.floor(i*3/uv.count),end=face===1;
      const u=.5+(face===0?p.getZ(i)/d:p.getX(i)/w);
      const v=.5-(end?p.getZ(i)/d:p.getY(i)/h);
      const [a,b,c,e]=face===2?front:end?top:side;
      uv.setXY(i,(a+u*(c-a))/1024,1-(b+v*(e-b))/1536);
      // Sun fades the exposed spines and wears the raised cloth folds.
      const edge=1-Math.abs(normal.getComponent(i,face));
      const fade=.83+.25*age+.37*edge+.1*normal.getZ(i);
      colors.push(fade,fade*(1-.056*age),fade*(1-.14*age));
    }
    g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    mesh(root,g,cloth,x,y,z).rotation.z=angle;
  }
  const thread=surface(0xbf9c72);
  function stack(x,floor,z,w,heights){
    let base=-floor;
    for(const [i,h] of heights.entries()){
      const offset=Math.sin(x+i*2.4);
      volume(x+offset*4,base+h/2,z+offset*5,w+offset*8,h,146,edges[heights.length-i-1]);
      if(i===heights.length-1){
        // Four short cotton stitches and the long thread along the fold.
        const edge=z+offset*5+73;
        const left=x-w/2+20,right=x+w/2-20;
        for(let k=0;k<4;k++){
          const u=left+(right-left)*k/3;
          mesh(root,new T.BoxGeometry(1.7,h,1.6),thread,u,base+h/2,edge);
          mesh(root,new T.BoxGeometry(1.7,1.6,16),thread,u,base+h,edge-7.5);
        }
        mesh(root,new T.BoxGeometry(right-left,1.6,1.6),thread,x,base+h,edge-15);
      }
      base+=h;
    }
    shade(x,floor,z,w*1.17,199,base+floor);
  }
  stack(373,first,5,225,[24,20,35]);
  stack(224,second,-26,214,[24,28,40]);
  stack(202,third,-29,225,[24,21,34]);
  stack(420,last,53,226,[26,25,33,40]);
  stack(791,last,40,247,[23,26,35]);
  function upright(x,floor,z,w,h,id,angle=0){
    // A rounded lower corner rests slightly below the sharp-box bound.
    const rise=(h/2-2.2)*Math.cos(angle)+(w/2-2.2)*Math.abs(Math.sin(angle))+2.2;
    volume(x,rise-floor,z,w,h,150,spines[id],true,angle);
    shade(x,floor,z,w*1.6,193,h*.72);
  }
  upright(814,first,19,57,236,0,-.14);
  upright(883,first,46,48,233,1);
  upright(955.6,first,41,53,219,2,-.19);
  upright(761,second,26,29,191,1,-.25);
  upright(825,second,17,51,216,2);
  upright(881,second,23,54,213,0);
  upright(956.2,second,45,62,212,3,-.146);
  upright(88,last,35,52,219,0,-.05);
  upright(150,last,47,58,222,1);
  upright(220,last,43,64,216,2,.06);

  // Rolled paper, two supporting a third. The axial offset reveals the
  // spiral ends as the camera passes the desk.
  const cord=surface(0x966039);
  // The bindings, rather than the paper, take the weight of the stack.
  const radius=32,pitch=radius+1.5;
  for(const [i,z] of [53-pitch,53+pitch,53].entries()){
    const y=pitch-third+(i===2?Math.sqrt(3)*pitch:0);
    const x=[814,837,816][i],w=[284,279,251][i];
    const g=new T.CylinderGeometry(radius,radius,w,24);
    const {position:p,uv,normal}=g.attributes;
    const tint=[];
    for(let j=0;j<uv.count;j++){
      const tone=.87+.065*i+.11*normal.getZ(j);
      tint.push(tone,tone*.975,tone*.91);
      if(Math.abs(normal.getY(j))>.9){
        uv.setXY(j,(655+p.getZ(j)*.62)/1024,1-(800+p.getX(j)*.72)/1536);
      }else{
        uv.setXY(j,(747+uv.getY(j)*72)/1024,1-(796+p.getX(j)*.55)/1536);
      }
    }
    g.setAttribute('color',new T.Float32BufferAttribute(tint,3));
    mesh(root,g,cloth,x,y,z).rotation.z=-PI/2;
    // Match the paper tessellation. Radii here are atlas pixels, not metres.
    for(const dx of [-2,2]){
      mesh(root,new T.TorusGeometry(radius+.15,1.35,5,24),cord,817+dx,y,z).rotation.y=PI/2;
    }
    if(i===2){
      for(const sign of [-1,1]){
        const loop=mesh(root,new T.TorusGeometry(7,1.3,5,16),cord,817+sign*8,y+37,z+6);
        loop.scale.x=1.35;loop.scale.y=.61;loop.rotation.z=.48*sign;
        const path=[V(817,y+35,z+6)];
        for(let k=1;k<=5;k++){
          const a=.17+k*(sign<0?.24:.18);
          path.push(V(817+sign*(4+3*k),y+33*Math.cos(a),z+33*Math.sin(a)));
        }
        mesh(root,new T.TubeGeometry(new T.CatmullRomCurve3(path),10,1.25,5),cord);
      }
    }
    if(i!==2)shade(x,third,z,w*1.15,82,i?0:105);
  }
}
