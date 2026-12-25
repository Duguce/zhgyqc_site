import * as T from 'three';
import {bays,bend,landing,nearestPath,platformEnd,platformHalf,steps,trestle} from '../architecture/trail.js';
import {mesh,random,sin,cos} from '../core/studio.js';

// Sample the same moving cloud field along each view ray. Blending
// into the surfaces avoids a hard plane cutting across trees and rock.
export const cloudField=`
  uniform sampler2D grain;
  uniform float mistTime,advection;
  uniform vec3 basinLight;
  vec3 seaLight(float wave){
    return basinLight*mix(vec3(.6,.71,.84),vec3(1.22,1.19,1.14),smoothstep(-.66,.6,wave));
  }
  float layer(vec2 p){
    vec2 f=fract(p);
    return texture2D(grain,(floor(p)+f*f*(3.-2.*f)+.5)/256.).r-.5;
  }
  float curls(vec3 p){
    return texture2D(grain,vec2(p.x+.64*p.z,p.y)*.067-vec2(.06*advection,.002*mistTime)).g-.5;
  }
  float stratus(vec3 place){
    vec3 ray=place-cameraPosition;
    // Anchor the sample to the terrain until the ray actually enters
    // the cloud deck. Extrapolating beyond a near ledge makes mist swim.
    float reach=clamp((cameraPosition.y+4.)/max(-ray.y,.001),0.,1.);
    vec2 bank=cameraPosition.xz+ray.xz*reach;
    vec2 drift=bank*vec2(.12,.21)+vec2(.071,.114)*max(place.y+4.,0.)-vec2(.013*mistTime+advection,.01*mistTime);
    // A low slow river of cloud follows the gorge. Shear the faster
    // filaments around its bends, using the same coordinates on every surface.
    float ribbon=layer(bank*vec2(.043,.096)+vec2(.004*mistTime,-.29*advection));
    drift.y+=.69*ribbon+.19*sin(bank.x*.31);
    // The lower stratum travels more slowly. Sample the second octave
    // field with its own parallax, through the openings in the upper bank.
    vec2 floorUV=(cameraPosition.xz+ray.xz*clamp((cameraPosition.y+8.)/max(-ray.y,.001),0.,1.))*.038;
    float lower=texture2D(grain,floorUV-vec2(advection*.024,.0007*mistTime)).g-.5;
    float roll=texture2D(grain,drift*.39+.072*lower).g-.5;
    float crest=layer(drift)+.48*layer(drift*2.53+vec2(.014,-.008)*mistTime);
    return .53*ribbon+.71*crest+1.19*roll+.91*lower*(1.-smoothstep(-.18,.38,crest));
  }
  // One lower bank for the rock, foliage and the timber footings.
  // Keep the leading edge below the deck, lifting it in wet weather.
  float cloudBank(vec3 p,float wave,float range,float humidity){
    float distanceFade=smoothstep(2.,18.,range);
    // The bank curls around the spur. Thin the upper fringe in its lee
    // for the rock, timbers and foliage together, never in screen space.
    float lee=1.-smoothstep(1.,3.9,max(abs(p.x+1.5)-4.4,abs(p.z-1.)));
    float level=p.y-wave*(1.79+.73*humidity)+lee*(1.21-.48*humidity);
    // Wind opens small windows in the upper layer while the ravine
    // stays filled. Ground and vegetation share this world-space boundary.
    float gap=smoothstep(.09,.73,-wave+.18*sin(p.x*.21+p.z*.13));
    float bank=1.-smoothstep(-7.8,-.92+humidity*.82,level+gap*1.37);
    float wisp=1.-smoothstep(-3.45,.11+.32*humidity,level+.38*wave+.82*gap);
    return mix(bank,wisp,(.17+.21*humidity)*distanceFade)*(.77+.23*distanceFade);
  }
`;

export const lowMist=`
  float density=0.;
  if(place.y<.95){
    float wave=stratus(place);
    // At grazing angles a second, vertical sample keeps mist from
    // stretching into horizontal stripes along the cliff face.
    float curl=curls(place);
    density=cloudBank(place,wave*.79+curl*.81,length(place-cameraPosition),smoothstep(.011,.036,fogDensity));
    density*=1.-smoothstep(.48,.95,place.y);
    vec3 vapourTint=mix(vec3(.72,.82,.94),vec3(1.14,1.12,1.07),smoothstep(-.73,.63,.48*wave+1.38*curl));
    // At the base of the cliff the same ray must resolve to the same
    // colour as the open valley, including in the camera's sRGB target.
    float deep=1.-smoothstep(-8.,-3.1,place.y);
    vec3 lower=linearToOutputTexel(vec4(seaLight(wave),1.)).rgb;
    vec3 tint=mix(fogColor*vapourTint,lower,deep);
    gl_FragColor.rgb=mix(gl_FragColor.rgb,tint,mix(density,1.,deep));
  }
`;

function inMist(mat,landscape){
  const finish=mat.onBeforeCompile;
  mat.onBeforeCompile=shader=>{
    finish(shader);
    Object.assign(shader.uniforms,{basinLight:landscape.basinLight,grain:landscape.grain,advection:landscape.advection,mistTime:landscape.mistTime});
    shader.fragmentShader=cloudField+shader.fragmentShader.replace(
      '#include <fog_fragment>',`#include <fog_fragment>
      vec3 place=housePos;
      ${lowMist}`);
  };
}

// World metres. Masonry and the sockets cut into the cliff use the same
// bearing lines.
export const piers=[-3.96,-1.17,1.17,3.96];
const smooth=T.MathUtils.smoothstep;
const bearings=piers.concat(Array.from({length:Math.floor(bays/2)},(_,i)=>trestle(2*i+1)));

// Projecting beds break along slanted joints. The dark underside and the
// narrow top of each ledge share vertices with the continuous shelf.
export function foundation(scene,m,landscape){
  const rand=random(911),positions=[],colors=[],indices=[];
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
  // Carve the same bed into the continuous slope and the individual
  // boulders. Keep the rim clear of the kerb even on the tight bend.
  const summit=steps.at(-1);
  function seatRock(x,y,z){
    // Dress the high side of the shelf below the bridge crossbeams.
    // Keep the natural lip on either side of each stone cap.
    if(x>landing&&x<-5&&z>4&&y>-.8){
      const cut=Math.min(Math.abs(x-trestle(1)),Math.abs(x-trestle(3)));
      y=T.MathUtils.lerp(Math.min(y,-.71),y,smooth(Math.max(cut,Math.abs(z-4.79)),.56,1.03));
    }
    if(x>landing+1.4||z>8.5||y<-.8)return y;
    const {distance,height}=nearestPath(x,z);
    const limit=height-.29;
    return T.MathUtils.lerp(Math.min(y,limit),y,smooth(distance,1.08,1.62));
  }
  // Return the top course into the hillside. The bank under the last
  // steps rises to a walkable shoulder, then disappears into the pines.
  function shoulder(x,y,z){
    const along=(z-summit.z)*summit.dx-(x-summit.x)*summit.dz;
    const across=(x-summit.x)*summit.dx+(z-summit.z)*summit.dz;
    const weight=smooth(along,-2.2,-.68)*(1-smooth(Math.abs(across),1.4,2.14));
    const bed=summit.y-.158+.375*Math.min(0,along)+.15*Math.max(0,along);
    return T.MathUtils.lerp(y,bed,weight);
  }
  const capRows=9;
  for(let row=-capRows;row<beds.length;row++){
    const [depth,step,tone,toe=0]=beds[Math.max(0,row)];
    for(let j=0;j<=count;j++){
      const {x,support}=columnsAt[j];
      const house=smooth(x,-6.1,-4.53);
      // Grow a shoulder under the path, breaking away below the first
      // timber bay. Round the outer spur back into the forested bank.
      const spur=1-smooth(x,landing-.1,landing+1.26);
      const slope=Math.max(0,bend-x);
      const crest=-1.19+.397*house+.043*sin(x*5)-Math.max(0,x-4.76)*1.2;
      const edge=4.36-2.98*house+4*smooth(x,4.6,9)
        -spur*(3.4+.28*sin(x*2.9)+.48*cos(x*1.25))+7*(1-smooth(x,-22,-17));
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
      // Expose a broken lower course beyond the masonry, with a flat
      // top right under each sill and a receding seam below it.
      const heel=house*smooth(depth,1.89,2.17)*(1-smooth(depth,2.4,3.18));
      const shelf=(toe+heel*(.46+.12*sin(5*x)))*bearing*(1+.09*cos(8*x)+.045*sin(19*x));
      const reach=7.62+2.3*smooth(-row,1,9)*smooth(slope,0,1.55);
      const z=row<0?lip-row*reach/capRows:edge+(step*relief+lip-edge)*(1-.94*seat)-shelf;
      // Leave a flat bedding under the pier feet. In the open bays
      // the upper surface is weathered down between harder seams.
      const crown=(1-support)*(.18*sin(3.1*x+.74*z)+.08*cos(8.3*x)-.11);
      // Keep the crest just below the treads and cut it down into
      // the mist beyond the bend, even on ultrawide screens.
      const rise=.94+.31*Math.min(slope,3.3)+smooth(slope,1.4,2.9)*
        (.31*Math.max(z-3.7,0)+1.64*smooth(z,6.24,8.24));
      const top=spur*(rise+.07*sin(3.7*x+z)*smooth(slope,.3,1.4));
      const skirt=1-smooth(x,-21.9,-17.85);
      const ridge=bedY+crown*(1-smooth(depth,0,1))+top*(1-smooth(depth,2,8))-12*skirt;
      const cut=seatRock(x,ridge,z);
      const y=row<0?shoulder(x,cut,z):cut;
      positions.push(x,y,z);
      const shelter=(1-smooth(depth,0,2.44))*house*(1-smooth(x,4.1,5));
      const shadow=1-.51*seat*(1-smooth(Math.abs(y-foot-.15),.16,.61))*
        (.47+.53*smooth(z,.52,1.08));
      // The north edge of each seat traps damp fines at the stone / rock
      // seam. Fade with distance from the actual two masonry courses.
      const toeGap=house>.5?Math.min(Math.abs(z-2.24),Math.abs(z-6.66)):Math.abs(z-4.79);
      const socket=seat*(1-smooth(toeGap,.34,.93))*(1-smooth(Math.abs(y+.84),.16,.62));
      const value=(1+(tone-1)*Math.min(1,relief))*(.94-.44*shelter)*(1-.97*crack)*shadow*(1-.61*socket);
      const moss=(heel*support+.69*socket)*smooth(4*knuckle+crack,-.24,.66);
      colors.push(value*(.97-.21*moss),value,value*(1.03-.21*knuckle-.36*moss));
      if(row>-capRows&&j){
        const i=positions.length/3-1;
        indices.push(i-columns-1,i-columns,i,i-columns-1,i,i-1);
      }
    }
  }
  // Preserve the seated vertices. Break only the exposed planes, using
  // a separate sequence so existing tree roots stay on their ledges.
  const chip=random(386),roots=[];
  function block(x,y,z,w,h,d){
    const n=9,lean=rand()*.29-.14;
    const buttress=z<3.1||x<-18;
    let rim,previous;
    function course(layer){
      const start=positions.length/3;
      for(let j=0;j<n;j++){
        const [px,py,pz,tone]=layer[j];
        positions.push(px,py,pz);
        colors.push(tone,tone,tone*.93);
        if(previous!==undefined){
          const k=(j+1)%n;
          indices.push(previous+j,start+j,previous+k,previous+k,start+j,start+k);
        }
      }
      previous=start;
    }
    for(const [level,radius,light] of [[-.94,.83,.21],[-.21,1,.78],[.36,.74,1.14]]){
      const foot=buttress&&level<-.9;
      const layer=[];
      for(let j=0;j<n;j++){
        const a=(j/n+.25)*2*Math.PI,r=(.77+.3*rand())*radius;
        const dx=w*(cos(a)*r+lean*(level+1))+(foot?.45:0);
        const dz=d*sin(a)*r+(foot?1.13:0);
        const dy=h*(level+.17*rand()+.12*dx/w);
        const py=foot?-7.3+dy*.37:seatRock(x+dx,y+dy,z+dz);
        layer.push([x+dx,py,z+dz,light*(.71+.38*rand())]);
      }
      if(rim){
        // A narrow darker band beneath each projecting lip suggests
        // a softer seam eroded between two harder layers.
        const split=layer.map(([px,py,pz],j)=>{
          const [ax,ay,az]=rim[j],u=.58+.19*chip();
          const r=.86+.14*chip();
          const bx=T.MathUtils.lerp(ax,px,u),bz=T.MathUtils.lerp(az,pz,u);
          return [x+(bx-x)*r,T.MathUtils.lerp(ay,py,u),z+(bz-z)*r,.32+.24*chip()];
        });
        course(split);
        course(split.map(([px,py,pz],j)=>{
          const r=1.05+.17*chip();
          return [x+(px-x)*r,py+.12*(layer[j][1]-py),z+(pz-z)*r,.71+.25*chip()];
        }));
      }
      course(layer);
      rim=layer;
    }
    course(rim.map(([px,py,pz,tone])=>{
      const r=.68+.23*chip();
      const a=x+(px-x)*r,b=z+(pz-z)*r;
      const height=seatRock(a,py+.08*h*chip(),b);
      // Use exact rim vertices. Keep the full spread of the leaves
      // outside the steps, the bridge and the building footprint.
      const gap=a>platformEnd-.37?platformHalf+.37:1.36;
      if(a<-5.3 && height> -3.3 && (a<landing?nearestPath(a,b).distance>1.31:Math.abs(b-2.8)>gap)){
        const slope=Math.abs(py-height)/Math.max(.02,Math.hypot(px-a,pz-b));
        roots.push([a,height,b,slope,(b-z)/d]);
      }
      return [a,height,b,tone*.95];
    }));
    for(let j=1;j<n-1;j++)indices.push(previous,previous+j+1,previous+j);
  }
  for(const args of [
    [-12.39,-.85,1.55,.92,1.47,.71],[-13.56,-.81,1.28,.85,.94,.85],
    [-14.69,-.62,1.17,1.15,1.12,.76],[-15.9,-.31,1.17,.91,1.69,.83],
    [-17.3,-.05,1.47,1.12,1.92,1.14],[-18.8,.69,2.79,1.19,1.87,1.23],
    [-18.84,1.23,4.64,1.16,2.42,1.54],[-18.39,1.73,6.11,.85,1.98,.83],[-15.13,.35,4.55,.78,1.31,.65],
    [-13.82,.02,4.59,.68,.94,.58],[-11.72,-1.79,1.82,.83,1.78,1.07],
    [-14.32,-2.81,.95,1.35,2.72,1.11],[-16.35,-2.26,.48,1.04,3.14,1.19],
    [-8.64,-.94,5.16,1.04,1.38,.89],[-7.45,-.76,5.54,.83,1.51,.91],
    [-6.56,-2.66,.03,1.43,2.24,1.37],[-6.19,-2.89,.99,1.75,2.44,1.31],
    [-6.76,-2.75,-.62,.72,1.48,.87],
    [-6.06,-3.49,-.57,.86,2.05,.72],[-7.14,-3.43,-.34,.84,1.7,.87],
    [-5.14,-2.85,.39,1.14,2.92,1.1],[-4.13,-3.61,.22,1.17,2.55,1.08],
    [-8.91,-1.3,5.4,1.61,2.44,1.25],[-6.43,-1.04,5.23,.93,1.53,.87]
  ])block(...args);
  // Back the lower stone shoes with a projecting spur of rock, well
  // below the brace so that the timber is not buried in the hillside.
  for(let i=1;i<bays;i+=2){
    // Darker toe extends through the mist beneath the outer lip. Keep
    // its broken upper course below the load-bearing stone.
    block(trestle(i),-3.59,4.23,.81,1.04,.83);
    block(trestle(i)+.09,-4.19,3.93,1.07,1.69,1.23);
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  // Runoff continues vertically across ledges and separately cut
  // blocks, independent of the three projections used for the grain.
  const runoff=new T.BufferAttribute(new Float32Array(positions.length/3*2),2);
  for(let i=0;i<runoff.count;i++){
    const j=i*3;
    runoff.setXY(i,.45*(positions[j]-.72*positions[j+2]),.084*positions[j+1]);
  }
  g.setAttribute('uv',runoff);
  g.setIndex(indices);g.computeVertexNormals();
  const granite=m.finish(m.rock.clone(),'granite',1.27,.56,'',true);
  granite.vertexColors=true;
  for(const mat of [granite,m.paving,m.sill,m.exterior,m.externalOak])inMist(mat,landscape);
  mesh(scene,g,granite).name='CliffShelf';

  // Sample the built shelf, including its faults and socket clearances.
  // Each plant is rooted in the same edge that is visible in the mesh.
  function edge(x,row){
    const j=Math.round((x+22)*count/34);
    const i=(row+capRows)*columns+j;
    return new T.Vector3().fromBufferAttribute(g.attributes.position,i);
  }
  return {edge,roots};
}
