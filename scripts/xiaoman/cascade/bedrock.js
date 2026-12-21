import * as T from 'three';
import {mesh,random,sin,cos} from './studio.js';

// Sample the same moving cloud field along each view ray. Blending
// into the surfaces avoids a hard plane cutting across trees and rock.
export const cloudField=`
  uniform sampler2D grain;
  uniform float mistTime;
  float layer(vec2 p){
    vec2 f=fract(p);
    return texture2D(grain,(floor(p)+f*f*(3.-2.*f)+.5)/256.).r-.5;
  }
  float stratus(vec3 place){
    vec3 ray=place-cameraPosition;
    // Anchor the sample to the terrain until the ray actually enters
    // the cloud deck. Extrapolating beyond a near ledge makes mist swim.
    float reach=clamp((cameraPosition.y+4.)/max(-ray.y,.001),0.,1.);
    vec2 bank=cameraPosition.xz+ray.xz*reach;
    vec2 drift=bank*vec2(.12,.21)-mistTime*vec2(.013,.01);
    return layer(drift)+.48*layer(drift*2.53)+.21*layer(drift*6.7)+.09*layer(drift*16.);
  }
  // One lower bank for the rock, foliage and the timber footings.
  // Keep the leading edge below the deck, lifting it in wet weather.
  float cloudBank(vec3 p,float wave,float range,float humidity){
    float distanceFade=smoothstep(2.,18.,range);
    float level=p.y-wave*(1.31+.72*humidity);
    float bank=1.-smoothstep(-7.8,-.92+humidity*.82,level);
    float wisp=1.-smoothstep(-3.45,.11+.32*humidity,level+.38*wave);
    return mix(bank,wisp,(.17+.21*humidity)*distanceFade)*(.77+.23*distanceFade);
  }
`;

export const lowMist=`
  float density=0.;
  if(place.y<.95){
    float wave=stratus(place);
    density=cloudBank(place,wave,vFogDepth,smoothstep(.011,.036,fogDensity));
    gl_FragColor.rgb=mix(gl_FragColor.rgb,fogColor*(1.+.15*wave),density);
  }
`;

function inMist(mat,landscape){
  const finish=mat.onBeforeCompile;
  mat.onBeforeCompile=shader=>{
    finish(shader);
    Object.assign(shader.uniforms,{grain:landscape.grain,mistTime:landscape.mistTime});
    shader.fragmentShader=cloudField+shader.fragmentShader.replace(
      '#include <fog_fragment>',`#include <fog_fragment>
      vec3 place=housePos;
      ${lowMist}`);
  };
}

// World metres. Masonry and the sockets cut into the cliff use the same
// bearing lines. The bridge group's local origin is one metre west.
export const piers=[-3.96,-1.17,1.17,3.96];
export const trestle=i=>-5.03-i*1.315;
const smooth=T.MathUtils.smoothstep;
const bearings=piers.concat(Array.from({length:6},(_,i)=>trestle(2*i+1)));

// Projecting beds break along slanted joints. The dark underside and the
// narrow top of each ledge share vertices with the continuous shelf.
export function foundation(scene,m,landscape){
  const rand=random(911),positions=[],colors=[],uv=[],indices=[];
  const count=214,columns=count+1;
  const beds=[[0,0,.68],[.27,.03,.55],[.63,-.02,.8],[.92,-.06,.9],
    [1,.01,.66],[1.46,.08,.69],[1.84,.045,.75],[1.88,.03,.83,.43],[2.07,-.14,1,.48],
    [2.19,-.24,1,.39],[2.24,.08,.42,.22],[2.41,.19,.6,.15],[2.98,.12,.95],
    [3.26,-.03,1],[3.31,-.24,.92],[3.57,-.3,.78],[3.63,.05,.47],
    [3.82,.08,.66],[4.46,-.14,.94],[5.31,-.28,.81],[5.47,.17,.46],
    [6.39,.11,.78],[8,-.34,.91],[11,-.51,.84],[35,-2,.7]];
  // Offset successive faults so the breaks don't form a picket fence.
  const faults=[];
  for(let x=-23;x<13;x+=.57+rand()*1.37)faults.push([x,.09+rand()*.19,.12+rand()*.21]);
  const columnsAt=Array.from({length:columns},(_,j)=>{
    const x=j*34/count-22;
    const distance=Math.min(...bearings.map(a=>Math.abs(a-x)));
    return {x,support:1-smooth(distance,.43,.81)};
  });
  for(let row=-3;row<beds.length;row++){
    const [depth,step,tone,toe=0]=beds[Math.max(0,row)];
    for(let j=0;j<=count;j++){
      const {x,support}=columnsAt[j];
      const house=smooth(x,-6.1,-4.53);
      const crest=-1.19+.397*house+.043*sin(x*5)-Math.max(0,x-4.76)*1.2;
      const edge=4.36-2.98*house+4*smooth(x,4.6,9);
      const dip=.23*sin(x*1.62)+.31*sin(x*.74+.23*depth)+.083*cos(x*4.9);
      const relief=.74+.38*sin(x*1.83+depth*.51)+.21*cos(x*4.35);
      const drift=x+.15*depth+.22*sin(.81*depth+x*.45);
      let crack=0;
      for(const [u,w,d] of faults)crack+=d*Math.max(0,1-Math.abs(drift-u)/w);
      const knuckle=.24*cos(drift*3.2)+.123*sin(drift*6.1+.29*depth)+.065*cos(drift*13.4);
      const lip=edge+knuckle+crack;
      // Hold the load-bearing face at the actual elevation of the
      // masonry. Bed depth alone varies with the dip of each stratum.
      const natural=crest-depth+dip*smooth(depth,0,1.94);
      const foot=-3.062+.28*house;
      const bearing=support*(1-smooth(x,4.42,4.76))*smooth(depth,1.02,1.85)*(1-smooth(depth,2.28,3.55));
      const bedY=T.MathUtils.lerp(natural,foot+1.94-depth,bearing);
      const seat=support*smooth(bedY,-3.87,-3.12);
      const shelf=toe*bearing*(1+.09*cos(8*x)+.045*sin(19*x));
      const z=row<0?lip-row*2.54:edge+(step*relief+lip-edge)*(1-.94*seat)-shelf;
      // Leave a flat bedding under the pier feet. In the open bays
      // the upper surface is weathered down between harder seams.
      const crown=(1-support)*(.18*sin(3.1*x+.74*z)+.08*cos(8.3*x)-.11);
      const y=bedY+crown*(1-smooth(depth,0,1));
      positions.push(x,y,z);
      // Texture coordinates follow the change of plane, including the
      // exposed horizontal caps and return faces at the joints.
      uv.push(x*.47+z*.14,(y+(row<0?z-lip:0))*.51);
      const shelter=(1-smooth(depth,0,2.44))*house*(1-smooth(x,4.1,5));
      const shadow=1-.47*seat*(1-smooth(Math.abs(y-foot-.15),.16,.61));
      const value=(1+(tone-1)*Math.min(1,relief))*(.94-.44*shelter)*(1-.97*crack)*shadow;
      colors.push(value*.97,value,value*(1.03-.21*knuckle));
      if(row>-3&&j){
        const i=positions.length/3-1;
        indices.push(i-columns-1,i-columns,i,i-columns-1,i,i-1);
      }
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  g.setIndex(indices);g.computeVertexNormals();
  const granite=m.finish(m.rock.clone(),'granite',1.27,.56,'',true);
  granite.vertexColors=true;
  for(const mat of [granite,m.sill,m.exterior,m.externalOak])inMist(mat,landscape);
  mesh(scene,g,granite).name='CliffShelf';

  // Sample the built shelf, including its faults and socket clearances.
  // Each plant is rooted in the same edge that is visible in the mesh.
  return (x,row)=>{
    const j=Math.round((x+22)*count/34);
    const i=(row+3)*columns+j;
    return new T.Vector3().fromBufferAttribute(g.attributes.position,i);
  };
}
