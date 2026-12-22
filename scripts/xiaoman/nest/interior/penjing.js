import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {mesh,V} from '../core/studio.js';

// Trace the living wood in image coordinates. A tapered core under the
// bark gives the trunk and its two main limbs real thickness in profile.
export function penjing(alcove,material){
  const point=(x,y,z)=>V(1.29*(x/1254-.32),.987+1.48*(1-y/1254),z);
  const parts=[];
  function add(g,tone,flex,alpha){
    const colors=[],weights=[];
    for(let i=0;i<g.attributes.position.count;i++){
      colors.push(tone,tone,tone);
      weights.push(flex(i));
    }
    g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    g.setAttribute('flex',new T.Float32BufferAttribute(weights,1));
    g.setAttribute('coverage',new T.Float32BufferAttribute(alpha??new Float32Array(weights.length).fill(1),1));
    parts.push(g);
  }
  function bough(knots){
    const axis=new T.CatmullRomCurve3(knots.map(([x,y,r])=>point(x,y,-r*.00067)));
    const g=new T.TubeGeometry(axis,knots.length*4,1,10);
    const {position,normal,uv}=g.attributes;
    for(let i=0;i<uv.count;i++){
      const t=axis.getUtoTmapping(uv.getX(i)),j=t*(knots.length-1),k=Math.min(Math.floor(j),knots.length-2);
      const r=T.MathUtils.lerp(knots[k][2],knots[k+1][2],j-k);
      const p=axis.getPoint(t).addScaledVector(V().fromBufferAttribute(normal,i),r*.00086);
      position.setXYZ(i,p.x,p.y,p.z);
      // Unwrap around the tube. A front projection smears to a line
      // on the grazing edges visible when looking past the lamp.
      const wrap=1-Math.abs(2*uv.getY(i)-1);
      const along=1-Math.abs(2*(uv.getX(i)*3%1)-1);
      uv.setXY(i,(268+106*wrap+66*along)/1254,1-(853+141*along)/1254);
    }
    add(g,.75,()=>0);
  }
  bough([[389,1195,96],[357,1015,90],[327,898,90],[212,720,76],[268,575,58],[427,418,39],[396,215,22],[344,94,12]]);
  bough([[262,590,36],[449,559,31],[574,648,21],[729,659,14],[925,562,9]]);
  bough([[400,423,27],[522,355,18],[694,270,8]]);
  const sheet=new T.PlaneGeometry(1,1,36,36);
  const {uv,position}=sheet.attributes;
  for(let i=0;i<uv.count;i++){
    const x=1254*uv.getX(i),y=1254*(1-uv.getY(i));
    // Broad, shallow pads preserve the contour even at the orbit limits.
    const z=.021*Math.sin(x*.008+y*.004)*T.MathUtils.smoothstep(950-y,0,600)+.014;
    const p=point(x,y,z);
    position.setXYZ(i,p.x,p.y,p.z);
  }
  add(sheet,1,i=>T.MathUtils.smoothstep(uv.getY(i),.5,.94));
  // Bring forward selected tufts with feathered margins. Use the same
  // needle detail on both sides of the crown and keep all layers batched.
  for(const [x,y,w,h,z] of [[310,139,208,79,.108],[612,336,155,65,.083],
    [729,574,154,62,.119],[1020,615,118,49,.084],[129,501,78,38,.066]]){
    const tuft=new T.PlaneGeometry(1,1,10,6);
    const a=tuft.attributes;
    const coverage=[];
    for(let i=0;i<a.uv.count;i++){
      const u=2*a.uv.getX(i)-1,v=1-2*a.uv.getY(i),f=Math.max(0,1-u*u-v*v);
      const p=point(x+u*w,y+v*h,.044+(z-.044)*f);
      a.position.setXYZ(i,p.x,p.y,p.z);
      a.uv.setXY(i,(x+.9*u*w)/1254,1-(y+.86*v*h)/1254);
      coverage.push(T.MathUtils.smoothstep(f,.12,.76));
    }
    add(tuft,1.03,i=>1.2*coverage[i],coverage);
  }
  const pine=mesh(alcove,mergeGeometries(parts),material);
  pine.rotation.y=.245;
  pine.renderOrder=-1;
  const drift={value:0};
  material.vertexColors=true;
  material.onBeforeCompile=s=>{
    s.uniforms.drift=drift;
    s.vertexShader='attribute float flex,coverage; varying float veil; uniform float drift;\n'+
      s.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
        veil=coverage;
        transformed.x+=drift*flex*(.72+.28*sin(uv.x*15.+uv.y*7.));`);
    s.fragmentShader='varying float veil;\n'+s.fragmentShader.replace('#include <alphatest_fragment>',
      '#include <alphatest_fragment>\nif(veil<.01) discard; diffuseColor.a*=veil;');
  };
  return drift;
}
