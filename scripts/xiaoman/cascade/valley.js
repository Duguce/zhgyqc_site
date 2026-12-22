import * as T from 'three';
import {cloudField,lowMist,foundation} from './bedrock.js';
import {stands,canopy,foliage,boughs} from './canopy.js';
import {sin,cos,group,mesh,batch,random} from './studio.js';

// An irregular profile and shallow relief give the forested ledges
// parallax. Only the two banks at the falls recede past the gorge sides.
function outcrop(parent,mat,x,top,z,w,h,yaw,depth,flip=false,crest){
  const g=new T.PlaneGeometry(w,h,48,32);
  const {position,uv}=g.attributes;
  for(let i=0;i<uv.count;i++){
    const u=uv.getX(i),v=uv.getY(i);
    const fold=.17*sin(14*u+1.2*v+x)+.09*sin(33*u-2*v)+.044*cos(47*u+4*v);
    const dz=depth*(sin(u*Math.PI)+fold*.35-.3*v);
    // Continue beneath the cloud deck, even when looking steeply down.
    position.setY(i,position.getY(i)-36*(1-T.MathUtils.smoothstep(v,0,.08)));
    // Break up the edge without stretching the tree line or waterfall.
    const edge=Math.pow(Math.abs(2*u-1),4)*(1-T.MathUtils.smoothstep(v,.65,.92));
    const ledge=.52*sin(18*v+x)+.31*sin(48*v+x)+.15*cos(91*v);
    position.setX(i,position.getX(i)+edge*ledge*Math.min(1.4,w*.058));
    position.setZ(i,dz+edge*.24*ledge);
    // Vary the saddle and exposure of whole ridges in metres. Only the
    // upper slope changes, keeping the gorge and the bridge clear.
    if(crest){
      const across=(flip?1-u:u)-.8;
      const rise=T.MathUtils.smoothstep(v,.36,.81);
      const saddle=crest.bowl*Math.exp(-26*(across+.31)**2);
      position.setY(i,position.getY(i)+rise*(across*crest.slope+saddle));
      position.setX(i,position.getX(i)+crest.lean*T.MathUtils.smoothstep(v,.72,1));
    }
    if(flip)uv.setX(i,1-u);
  }
  const rock=mesh(parent,g,mat,x,top-h/2,z);
  rock.rotation.y=yaw;
  // Anchor the tree's root ball to the deformed ledge, before batching.
  // The trunk and the rock then have independent parallax.
  if(crest?.tree){
    const [u,v,height,angle,broad,reverse]=crest.tree;
    const {widthSegments,heightSegments}=g.parameters;
    const i=Math.round((1-v)*heightSegments)*(widthSegments+1)+Math.round((flip?1-u:u)*widthSegments);
    const anchor=new T.Vector3().fromBufferAttribute(position,i);
    anchor.z+=.31;
    anchor.applyQuaternion(rock.quaternion).add(rock.position);
    grove(parent,crest.pines,anchor.x,anchor.y-height*.39,anchor.z,height,yaw+angle,broad,reverse);
  }
}

// Roots and hanging ivy are part of each stand. Use the two silhouettes
// at different scales and angles, keeping the bridge corridor unobstructed.
function grove(parent,mat,x,y,z,h,yaw,shrub=false,flip=false,rootScale=1){
  const g=new T.PlaneGeometry(1,1,22,18);
  const {position,uv}=g.attributes,light=foliage(g);
  const seed=sin(x*2.13-z*1.87);
  for(let i=0;i<uv.count;i++){
    const u=uv.getX(i),v=uv.getY(i);
    const a=flip?1-u:u;
    const crown=T.MathUtils.smoothstep(v,shrub?.39:.56,shrub?.66:.9);
    const lobe=sin(13*a+3*v+seed)*cos(14*v+seed);
    const relief=.044*sin(8*u+v*2)*sin(v*8+u)+crown*(.053*lobe+.032*seed);
    const tip=Math.min(1,Math.abs(a-(shrub?.43:.61))*2.1);
    light.setXYZ(i,.32+.37*crown+.18*lobe,crown*(.31+.68*tip),1);
    const root=1-T.MathUtils.smoothstep(v,0,.29);
    // Fold the base back into the rock while keeping the crown clear.
    // A pine's root fan hugs the rock instead of cutting through the
    // adjacent footpath. Shrubs retain their broad crown at ground level.
    const breadth=shrub?.81:.66*(T.MathUtils.lerp(rootScale,1,T.MathUtils.smoothstep(v,.19,.59)));
    position.setXYZ(i,(u-.5)*h*breadth,v*h,relief*h-root*Math.min(1.48,h*.31));
    uv.setY(i,.006+.988*v);
    uv.setX(i,(shrub?.472:.005)+(flip?1-u:u)*(shrub?.522:.427));
  }
  mesh(parent,g,mat,x,y,z).rotation.y=yaw;
  boughs(parent,mat,g,x,y,z,h,yaw,shrub,flip);
}

// Trailing vines share the pine draw. Below the atlas (negative V),
// U stores the leaf hue and -V the light on each side of the fold.
function understory(land,mat,{edge,roots}){
  const patches=[
    [-4.45,1,1.12,.76,.23],[-3.14,3,.95,.77,-.11],[-2.52,3,1.28,.94,.15],
    [-1.8,8,.66,.75,-.13],[-.23,1,1.43,1.11,-.1],[.47,2,.77,.54,.32],
    [1.96,3,1.28,1.21,-.23],[2.75,8,1.16,.83,.08],[3.48,1,.62,.49,.1],
    [4.47,2,1.08,1.02,-.35],[-5.9,1,.74,.65,.08],[-7.87,2,1.29,1.12,.21],
    [-10.19,2,1.45,.81,.17],[-13.1,1,1.26,.96,-.12],[-15.5,4,1.63,1.03,.09],
    [-12.37,1,.88,1.45,-.16],[-13.89,2,1.14,1.74,.19],[-16.62,1,2.15,1.82,-.11]
  ];
  const rand=random(794),points=[],uv=[],indices=[];
  const flex=[];
  let bend=0;
  function vertex(x,y,z,hue,light){
    flex.push(bend);
    points.push(x,y,z);
    uv.push(hue,-light);
    return points.length/3-1;
  }
  for(const [x,row,w,h,angle] of patches){
    for(let k=0;k<Math.ceil(w*5);k++){
      const root=edge(x+(rand()-.5)*w*.8,row);
      const length=h*(.46+.66*rand()),steps=Math.ceil(length/.083);
      const lean=angle+.37*(rand()-.5),hue=.08+.34*rand(),phase=rand()*6.28;
      let last;
      for(let j=0;j<=steps;j++){
        const t=j/steps;
        bend=.44*t*t;
        const a=root.x+lean*t+.037*(sin(phase+5*t)-sin(phase));
        const b=root.y-length*t;
        const c=root.z+.055-(.22+.045*cos(phase))*(1-Math.exp(-12*t))+.024*sin(7*t);
        const stem=vertex(a-.005,b,c,hue,.034);
        vertex(a+.005,b,c,hue,.027);
        if(j){
          indices.push(last,last+1,stem,last+1,stem+1,stem);
          const l=(.071+.067*rand())*(1-.34*t),side=j%2?1:-1;
          const dx=side*l,dy=-l*(.27+.74*rand()),dz=l*(rand()-.65);
          const light=(.043+.084*rand())*(1-.28*t);
          const leaf=vertex(a,b,c,hue,light*.48);
          vertex(a+dx*.56,b+dy*.56,c+dz*.56-.026,hue,light*1.29);
          vertex(a+dx*.46-dy*.31,b+dy*.46+dx*.31,c+dz*.46,hue,light*.95);
          vertex(a+dx*.46+dy*.31,b+dy*.46-dx*.31,c+dz*.46,hue,light*.65);
          vertex(a+dx,b+dy,c+dz,hue,light*.77);
          indices.push(leaf,leaf+1,leaf+2,leaf,leaf+3,leaf+1,
            leaf+2,leaf+1,leaf+4,leaf+1,leaf+3,leaf+4);
        }
        last=stem;
      }
    }
  }
  // Clumps of arching blades grow out of the broken lips of the rock.
  // They share the vine batch, including its seasonal and mist response.
  for(const [x,y,z,slope,aspect] of roots){
    const shelter=T.MathUtils.clamp(.61-.21*aspect-.23*slope-.04*z,0,1);
    if(rand()>.31+.59*shelter)continue;
    if(shelter>.51){
      // Ferns emerge from the sheltered rim. Pin each pinna to the
      // curved rachis, tapering both rows of leaflets toward the tip.
      const a=rand()*6.28,c=cos(a),s=sin(a);
      const tip=t=>[x+c*t*.23,y-.016+.22*t*(2.-1.32*t),z+s*t*.23];
      let prev;
      for(let i=0;i<=10;i++){
        const t=i/10,p=tip(t);
        bend=.14*t*t;
        const j=vertex(...p,.16,.053);
        vertex(p[0]-.004*s,p[1]+.002,p[2]+.004*c,.18,.071);
        if(i){
          indices.push(prev,prev+1,j,j,prev+1,j+1);
          for(const side of [-1,1]){
            const r=side*(.017+.052*sin(3*t));
            const k=vertex(p[0]-s*r+.018*c,p[1]+.009,p[2]+c*r+.018*s,.24,.114);
            indices.push(prev,j,k);
          }
        }
        prev=j;
      }
    }
    const size=.08+.16*rand(),hue=.16+.31*rand();
    for(let i=0;i<13;i++){
      const angle=2.4*i+.58*rand(),c=cos(angle),s=sin(angle);
      const reach=size*(.33+.68*rand()),height=size*(.77+.54*rand())-.55*reach;
      const width=size*(.033+.069*rand()),light=.075+.108*rand();
      bend=0;
      const base=vertex(x,y-.025,z,hue,.013);
      for(const t of [.27,.68]){
        bend=.29*t*t;
        const r=reach*t*t,h=height*(1-(1-t)**3);
        const w=width*(1.15-t);
        vertex(x+c*r-s*w,y+h,z+s*r+c*w,hue,light*t);
        vertex(x+c*r+s*w,y+h,z+s*r-c*w,hue,light*t*1.36);
      }
      bend=.29;
      vertex(x+reach*c,y+height-.31*reach,z+reach*s,hue,light*.79);
      indices.push(base,base+1,base+2,base+1,base+2,base+3,
        base+2,base+3,base+4,base+3,base+4,base+5);
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(points,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  const light=foliage(g);
  // Keep each blade fixed at its socket. Neighbouring vertices on a
  // stem bend together even where the leaf colours are very different.
  for(let i=0;i<light.count;i++)light.setXYZ(i,.5,flex[i],1);
  g.setIndex(indices);
  g.computeVertexNormals();
  mesh(land,g,mat);
}

// Integrate a shallow, humid layer over the sight line. Unlike view Z,
// the path length stays the same when the camera pans past a ridge.
// Evaluate at vertices: no depth target, blur pass or extra noise reads.
const airPath=`
  uniform float humidity;
  varying vec2 air;
  float vapour(float y){return 1.-smoothstep(-3.,9.,y);}
  vec2 pathTo(vec3 p){
    float range=length(p-cameraPosition);
    float layer=(vapour(cameraPosition.y)+4.*vapour(.5*(p.y+cameraPosition.y))+vapour(p.y))/6.;
    float d=max(0.,range-5.);
    float tau=d*(.0035+.0057*layer+.008*humidity)+.00049*humidity*d*d;
    // The first bend rises out of suspended spray. Only the far bank
    // scatters this light, keeping the near silhouette and the guide crisp.
    float spray=(1.-smoothstep(-11.,-5.,cameraPosition.z))*
      (1.-smoothstep(1.7,4.3,cameraPosition.y))*smoothstep(8.,27.,range);
    tau+=spray*(.061+.083*humidity)*layer;
    return vec2(1.-exp(-tau),layer);
  }
`;

function bank(scene,maps,landscape,anchor){
  const land=group(scene);
  const leaves=map=>new T.MeshBasicMaterial({map,side:T.DoubleSide,alphaTest:.21});
  const granite=leaves(maps.crag),pines=leaves(maps.ledge);
  const breeze={value:new T.Vector2()};
  // Batching retains the height of each tree in UV.y. Anchor the roots
  // and let the two silhouettes react differently to the same breeze.
  for(const mat of [pines,granite]){
    const pine=mat===pines;
    mat.customProgramCacheKey=()=>pine?'pine':'cliff';
    mat.onBeforeCompile=shader=>{
      Object.assign(shader.uniforms,landscape,{breeze});
      const crown=pine?'varying vec2 needles;':'';
      shader.vertexShader=stands+airPath+crown+(pine?'attribute vec4 foliage;':'')+'uniform vec2 breeze;varying vec3 place;\n'+shader.vertexShader.replace(
        '#include <begin_vertex>',`#include <begin_vertex>
        vec3 root=(modelMatrix*vec4(position,1.)).xyz;
        stand=woodland(root);air=pathTo(root);
        place=root;
        ${pine?`
          needles=foliage.xz;
          // Ease a side spray out at grazing angles before it turns into
          // a hard sliver. Never fade the trunk or the main silhouette.
          if(foliage.w>.5){
            float face=abs(dot(normalize(cameraPosition-root),mat3(modelMatrix)*normal));
            needles.y*=smoothstep(.07,.36,face);
          }
          float sway=foliage.y*(.19+abs(breeze.y));
          float phase=position.x*.57+position.y*1.12+breeze.x*1.54-.21*root.z;
          transformed.x+=sway*(.038*breeze.y+.018*sin(phase)+.006*sin(2.2*phase));
          transformed.y+=sway*.009*cos(phase*1.36);
        `:''}`);
      shader.fragmentShader=canopy+clouds+crown+'varying vec2 air;'+shader.fragmentShader.replace(
        '#include <map_fragment>',`#include <map_fragment>
        ${pine?`
          if(vMapUv.y<0.){
            sampledDiffuseColor.rgb=(vMapUv.x<0.?vec3(1.1,.72,.46):vec3(.46+vMapUv.x,1.,.31-vMapUv.x*.38))*(-vMapUv.y);
            diffuseColor.a=1.;
          }
        `:''}
        diffuseColor.rgb=diffuse*landscape(sampledDiffuseColor.rgb,${pine?'mix(.13,.97,step(.46,vMapUv.x))':'.96-.73*smoothstep(.72,.93,vMapUv.y)'});`);
      // Ease the opacity threshold on minified needles. Reject clear
      // atlas texels before they can mask a more distant branch.
      if(pine)shader.fragmentShader=shader.fragmentShader.replace(
        '#include <alphatest_fragment>',`
          // Cool light reaches under a bough, warm light grazes its tips.
          float exposure=needles.x-.5;
          diffuseColor.rgb*=1.+exposure*(vec3(.32,.28,.16)+conditions.x*vec3(.51,.42,.28));
          diffuseColor.a*=needles.y;
          if(diffuseColor.a<.045)discard;
          diffuseColor.a*=smoothstep(.045,.36,diffuseColor.a);`);
      shader.fragmentShader=shader.fragmentShader.replace(
        '#include <fog_fragment>',`
        vec3 veil=fogColor*mix(vec3(.82,.91,1.01),vec3(1.025,1.012,1.),air.y);
        gl_FragColor.rgb=mix(gl_FragColor.rgb,veil,air.x);
        ${lowMist}
        ${pine?'':`
          float hem=min(vMapUv.x,1.-vMapUv.x);
          gl_FragColor.a*=smoothstep(0.,.004+.16*density,hem);
        `}`);
    };
  }
  // Keep the anti-aliased foliage edges. Only a narrow outer fringe
  // below the cloud line blends into the mist, never the cliff face.
  const ridge=(slope,bowl,lean,tree)=>({slope,bowl,lean,tree,pines});
  outcrop(land,granite,-12.45,15.3,-26.9,14.7,33,.15,1.1,false,ridge(2,-.7,-.86));
  outcrop(land,granite,16.25,12.1,-26.5,15.6,29,-.24,1.3,true,ridge(-2.1,.96,.48));
  outcrop(land,granite,-17.2,13.8,-18.2,22,34,.47,1.4,true,ridge(-1,1.8,.9));
  outcrop(land,granite,18.8,10.2,-16.6,24.4,28,-.91,1.55,false,
    ridge(.87,-.78,-.42,[.79,.86,7.5,.24,true,true]));
  // Peaks behind the house, with the high ledges kept behind the rear wall.
  outcrop(land,granite,18.6,7.85,17,21,32,-2.72,3.2,true,
    ridge(-3.1,1.1,.67,[.58,.75,7.7,-.34,false,false]));
  outcrop(land,granite,1.3,13.8,15.9,24,41,Math.PI,3.8,false,ridge(2.1,-.83,-.72));
  outcrop(land,granite,-12.2,17,14.2,16,39,-2.94,3.1,true,ridge(-2.1,1.2,.49));
  // The foundation extends underneath the floor and down into the mist.
  outcrop(land,granite,8.1,3.21,3.3,11.2,21,-2.41,1.5,true,
    ridge(-1.35,.76,-.37,[.77,.84,4.76,.19,true,true]));
  outcrop(land,granite,-7.25,-2.88,2.56,11,16,-2.84,2.3,true);
  outcrop(land,granite,-12.2,.65,7.4,18,29,Math.PI,3.1);
  outcrop(land,granite,-2,5.5,10.6,17,30,-2.85,1.6,true);
  // Beyond the bend, the trail disappears behind a pine-covered spur.
  outcrop(land,granite,-18.85,6.35,10.23,10,23,-2.58,1.65,true);
  // Continue the outer face into the lower cloud layer. The broken
  // tree line interrupts the rock silhouette from oblique angles.
  outcrop(land,granite,-20.02,-.37,4.86,7.12,16,2.93,1.18,true);
  grove(land,pines,-19.88,-2.83,2.45,3.46,2.86,true,true);
  grove(land,pines,-19.41,-3.27,1.83,2.63,2.79,false);
  grove(land,pines,-19.06,.44,3.38,5.26,-3.21,false,true,.37);
  grove(land,pines,-17.84,-.32,.98,3.39,-3.02,true);
  grove(land,pines,-16.36,-.87,.33,2.13,-3.11,true,true);
  grove(land,pines,-14.38,-.8,.73,1.47,-2.69,true);
  grove(land,pines,-13.22,-.65,1.13,.97,-2.58,true,true);
  grove(land,pines,-16.48,1.09,8.89,5.06,-3.13,false,true,.37);
  grove(land,pines,-18.22,1.12,8.18,3.72,-3.31,true);
  grove(land,pines,-18.24,1.21,7.56,2.07,-3.21,true,true);
  grove(land,pines,-14.94,.45,5.08,2.37,-2.12,true,true);
  grove(land,pines,-18.65,-1.69,1.92,3.63,-3.15,false,false,.37);
  grove(land,pines,-16.57,-2.78,.46,3.51,-2.97,true);
  grove(land,pines,-13.77,-2.14,.43,2.19,-2.56,false,true);
  grove(land,pines,-14.47,-.23,5.56,3.45,-1.98,true);
  grove(land,pines,-12.32,-1.81,.84,2.18,-2.39,true,true);
  grove(land,pines,-12.38,-.6,1.16,1.02,-2.47,true);
  grove(land,pines,-6.35,-1.72,5.14,2.16,-1.84,true,true);
  grove(land,pines,-5.85,-1.5,4.58,1.51,-2.2,true);
  grove(land,pines,-7.72,-1.71,4.92,2.59,-1.94,true);
  grove(land,pines,6.16,-2.65,1.48,5.15,-2.69);

  // Turn the trunk towards the approach so that it stays in view as
  // the eye passes the rock. The roots tuck into the near buttress.
  grove(land,pines,-6.64,-3.48,.03,4.81,-1.98,false,true,.43);
  grove(land,pines,-8.93,-2.84,6.48,6.2,-2.36);
  grove(land,pines,-10.62,-1.92,6.12,4.56,-1.39,true);
  grove(land,pines,-12.27,-1.87,5.99,4.82,-1.86,true);

  // The near face below the bridge also hides the flat lower ends of
  // the shrubs. The top stays under the railing all the way to the door.
  outcrop(land,granite,-9.63,-1.93,.48,9.3,14,-1.98,.94,true);
  outcrop(land,granite,-8.43,-.87,.64,6.8,13,-2.59,.94);
  outcrop(land,granite,4.82,-1.76,.06,9.3,15,-2.47,1.4);
  // Stagger shrubs below the gallery and on the opposite ledge. Their
  // roots sit behind the rock relief, away from the bridge and flight path.
  grove(land,pines,-4.93,-3.3,.18,3.28,-2.05,true);
  grove(land,pines,-1.27,-3.3,.25,2.81,-2.61,true,true);
  grove(land,pines,-8.8,-4.22,.16,3.31,-2.28,true);
  grove(land,pines,-6.72,-3.31,.07,2.49,-2.36,true,true);
  grove(land,pines,-11.78,-2.95,6.42,3.24,-1.85,false,true);
  grove(land,pines,10.62,.32,-19.16,5.4,-.84,true,true);
  grove(land,pines,-9.17,-1.84,-17.5,5.1,.61,true);
  understory(land,pines,anchor);
  batch(land);
  for(const mat of [granite,pines])mat.transparent=mat.forceSinglePass=true;
  for(const part of land.children)part.renderOrder=part.material===granite?-2:-1;
  return (light,t,e,k)=>{
    if(!e.paused)breeze.value.set(t,breeze.value.y+((e.gust??e.wind)-breeze.value.y)*k);
    granite.color.copy(light).multiplyScalar(.99);
    pines.color.copy(light);
  };
}

// A small, tileable noise field shared by the fast strands and drifting
// spray. Mipmapping lets them merge naturally in the distant window view.
function turbulence(){
  const rand=random(108);
  const map=new T.DataTexture(Uint8Array.from({length:256*256},()=>rand()*256),256,256,T.RedFormat);
  map.wrapS=map.wrapT=T.RepeatWrapping;
  map.magFilter=T.LinearFilter;
  map.minFilter=T.LinearMipmapLinearFilter;
  map.generateMipmaps=map.needsUpdate=true;
  return map;
}

function waterfall(parent,plate,landscape){
  const prism={value:0},gust={value:0},runoff={value:0},time={value:0},frost={value:0},shade={value:0},haze={value:0};
  const flow=new T.ShaderMaterial({
    transparent:true,depthWrite:false,
    uniforms:{...landscape,lowSky:{value:parent.fog.color},prism,gust,runoff,time,frost,shade,haze,plate:{value:plate}},
    vertexShader:stands+airPath+`varying vec2 v; varying vec3 place;
      void main(){place=(modelMatrix*vec4(position,1.)).xyz;stand=woodland(place);air=pathTo(place);v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:canopy+clouds+`varying vec2 air; uniform sampler2D plate; uniform vec3 lowSky; uniform float prism,gust,runoff,time,frost,shade,haze; varying vec2 v;
      float noiseAt(vec2 p){return texture2D(grain,p).r-.5;}
      // Advect two overlapping samples of the water. Each fades out
      // before wrapping, so the rock shelf and the river lip stay fixed.
      vec3 current(vec3 base,float drop,vec2 dx,vec2 dy){
        const float shelf=.294;
        float lower=smoothstep(.28,.32,drop);
        float x=v.x-.5;
        float width=.045+.024*smoothstep(.31,.62,drop)+.006*runoff;
        float mask=(1.-smoothstep(width,width+.012,abs(x)))*smoothstep(0.,.018,drop);
        mask*=smoothstep(.043,.38,base.b)*smoothstep(-.018,.05,base.b-base.r);
        // The plate spans 23 metres. Integrate flight time separately
        // for each drop, allowing for a small initial spill velocity.
        float h=max(drop-shelf*step(shelf,drop),0.);
        float flight=2.165*(sqrt(min(drop,shelf)+.004)+sqrt(max(drop-shelf,0.)+.004)-.1265);
        float velocity=.924*sqrt(h+.004);
        float drift=gust*h*(.011+.004*sin(2.7*time-7.*flight));
        float lane=(x-drift)/(1.+.23*lower+.076*runoff);
        float eddy=noiseAt(vec2(lane*.51,flight*.067-time*.054));
        // Two protruding stones split the sheet. The lanes rejoin below the lip.
        float fork=lane-mix(-.014,.019,lower);
        float fanOut=exp(-abs(fork)*102.-h*19.);
        vec2 path=vec2(lane+.003*eddy-.012*fanOut*tanh(fork*224.),flight-time);
        mask*=1.-fanOut;
        float ribbon=noiseAt(path*vec2(1.45,.095));
        float thread=noiseAt(path*vec2(3.1,.22));
        float a=fract(time*4.+eddy*.12+2.*lane);
        float b=fract(a+.5);
        float reach=min(.085,min(h,abs(drop-shelf)))*smoothstep(.02,.08,h);
        vec2 travel=vec2(.0025*eddy,min(.25*velocity,reach));
        vec3 first=textureGrad(plate,v+(a-.5)*travel,dx,dy).rgb;
        vec3 second=textureGrad(plate,v+(b-.5)*travel,dx,dy).rgb;
        vec3 moving=mix(first,second,abs(2.*a-1.));
        vec3 col=mix(base,moving,.72*mask);
        col*=1.+mask*(ribbon*.66+thread*.34+eddy*.22);
        // Fine spray spreads sideways where the upper fall breaks.
        vec2 impact=vec2(x-.005*gust,(drop-.293)*1.95);
        impact/=1.+.21*runoff+.055*sin(time*4.3+eddy);
        float plume=1.-smoothstep(.009,.077,length(impact)+.016*eddy);
        // Fast fine spray drifts sideways after striking the shelf.
        vec2 driftUV=impact*vec2(1.7,1.)-vec2(.039*gust,-.088)*time;
        float flecks=smoothstep(.17,.43,noiseAt(driftUV));
        plume*=.89+.32*flecks;
        float spray=noiseAt(impact*vec2(.62,.54)+vec2(-time*.022,time*.071));
        col=mix(col,vec3(.84,.92,1.),plume*(.24+.23*spray+.17*runoff));
        // Backwash curls upwind from the shelf. Leave a running channel
        // through the frozen margins of the two drops.
        vec2 fan=impact-vec2(.024*gust,-.017+.014*spray);
        float foam=1.-smoothstep(.032,.089,length(fan*vec2(.83,1.71))+.019*eddy);
        col=mix(col,vec3(.74,.86,.93),foam*(.17+.19*runoff+.16*flecks));
        // A faint arc only in backlit spray, never across the cliff.
        vec2 arc=impact-vec2(-.017,.048);
        float band=(length(arc)-.066)*135.;
        vec3 bow=vec3(1.,.73,.49)-abs(band-vec3(.46,0.,-.46));
        col+=max(bow,vec3(0.))*plume*.126*prism*smoothstep(.58,.97,normalize(cameraPosition-place).z);
        float margin=smoothstep(.008,.049,abs(x)+.006*noiseAt(v*2.4));
        return mix(col,mix(base,vec3(.74,.83,.89),mask*.69),frost*margin);
      }
      void main(){
        vec4 pixel=texture2D(plate,v,-.32);
        vec2 dx=dFdx(v),dy=dFdy(v);
        vec3 col=landscape(pixel.rgb,1.-.78*smoothstep(.69,.836,v.y));
        float drop=.719-v.y;
        float bank=abs(v.x-.5);
        if(bank<.09){
          if(drop>0.)col=current(col,drop,dx,dy);
          // Water shallows upstream and picks up highlights as it crests.
          float edge=v.x-.5+.06*drop;
          float s=noiseAt(vec2(edge*2.3,drop*.8));
          float bed=1.-smoothstep(.027,.046,abs(edge)+.012*s);
          float stream=bed*(1.-smoothstep(.001,.008,abs(drop)));
          float ripple=noiseAt(vec2(edge*1.35,drop*4.-.12*time));
          col=mix(col,vec3(.42,.61,.66)+ripple*.31+s*.21,stream*.63);
          col+=stream*smoothstep(.11,.38,ripple)*.39;
          float soak=smoothstep(.08,.39,noiseAt(vec2(v.x*3.,v.y*.13)));
          soak*=smoothstep(.044,.06,bank)*(1.-smoothstep(.063,.09,bank))*smoothstep(0.,.055,drop);
          col=col*(1.-soak*.35)+vec3(.08,.12,.14)*soak*(.45+noiseAt(v*2.-vec2(0.,time*-.11)));
        }
        // Keep the sunlit ridge clear. Scatter light in the spray at the
        // foot of the falls rather than lifting every shadow equally.
        float pool=1.-smoothstep(.01,.24,v.y);
        col*=vec3(1.09,1.10,1.12);
        float sunlight=clamp(conditions.x+.83*shade,0.,1.);
        col*=mix(vec3(.51,.59,.69),vec3(1.02),sunlight);
        col*=1.-.19*conditions.z;
        col=mix(col,vec3(.51,.66,.81),haze+.28*pool);
        float coverage=smoothstep(.0,.068,min(v.x,1.-v.x));
        col*=mix(vec3(1.),vec3(.105,.195,.37),shade);
        // The shelf is recessed behind the pines. Keep the white water
        // bright, with scattering concentrated in the shadowed ravine.
        float hollow=smoothstep(.02,.29,abs(v.x-.5));
        col=mix(col,lowSky,air.x*(.065+.15*hollow+.11*pool)*(1.-haze));
        if(v.y<.24){
          float wave=stratus(place);
          col=mix(lowSky*(1.+.39*wave),col,smoothstep(.055,.207,v.y-.04*wave));
        }
        gl_FragColor=vec4(col,pixel.a*coverage);
        #include <colorspace_fragment>
      }`
  });
  const terrain=new T.PlaneGeometry(23,23,96,40);
  const {position,uv}=terrain.attributes;
  for(let i=0;i<uv.count;i++){
    const x=position.getX(i),v=uv.getY(i),a=Math.abs(x);
    // Keep the trees upright. Only extend the base below the mist.
    position.setY(i,position.getY(i)-10*(1-T.MathUtils.smoothstep(v,0,.035)));
    position.setZ(i,.48*sin(x*.51+v)*T.MathUtils.smoothstep(a,2,8));
  }
  const ridge=mesh(parent,terrain,flow,3.44,.35,-29);
  ridge.renderOrder=-3;
  // The back edge meets the falling sheet. Fade the shallows into the
  // same low cloud that hides the lower gorge, including at oblique angles.
  const basin=mesh(parent,new T.PlaneGeometry(11,6),new T.ShaderMaterial({
    transparent:true,depthWrite:false,uniforms:flow.uniforms,
    vertexShader:`varying vec2 v;
      void main(){v=position.xy-vec2(0.,3.);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 v;
      uniform sampler2D grain;
      uniform vec3 lowSky;
      uniform float time,runoff,shade,haze,frost;
      void main(){
        float n=texture2D(grain,v*.023+vec2(.0,.014*time)).r-.5;
        float r=length(v*vec2(.8,1.))+.18*n;
        float ripples=sin(17.*r-time*5.7)*(1.-smoothstep(.3,2.9,fwidth(r)*17.));
        float foam=(1.-smoothstep(.3,2.4,r-runoff*.38))*(.73+n*.64);
        vec3 c=mix(vec3(.034,.127,.133),lowSky,.23+.25*n+.075*ripples);
        c=mix(c,vec3(.72,.86,.89),max(foam,frost*smoothstep(2.6,4.,r)));
        c*=mix(vec3(1.),vec3(.12,.22,.39),shade);
        float alpha=(1.-smoothstep(1.6,4.4,r+.5*n))*smoothstep(0.,.34,-v.y);
        gl_FragColor=vec4(c,alpha*(.84-haze));
        #include <colorspace_fragment>
      }`
  }),3.44,-6.42,-26);
  basin.rotation.x=-Math.PI/2;
  basin.renderOrder=-2.9;
  return (dt,env)=>{
    const a=1-Math.exp(-dt*2.7);
    gust.value+=((env.gust??env.wind)-gust.value)*a;
    const volume=.56*env.weights.z+.24*env.weights.y;
    runoff.value+=(volume+(1-volume)*(env.sky==='Rain'?env.intensity:0)-runoff.value)*a;
    frost.value+=(T.MathUtils.clamp((-env.temp-3)/18,0,.85)-frost.value)*a;
    const light=env.night?0:env.daylight.bounce.value.x*T.MathUtils.smoothstep(Math.abs(env.sun-.5),.09,.31);
    prism.value+=(light-prism.value)*a;
    if(!env.paused)time.value+=dt*(1-.38*frost.value)*(.94+.18*runoff.value);
    shade.value+=(+env.night-shade.value)*a;
    haze.value+=((env.sky==='Fog'?.56:.006+.085*env.cloud)-haze.value)*a;
  };
}

const clouds='varying vec3 place;\n'+cloudField;

// All billboards have the same scattering colour and no depth writes.
// Their alpha blends commute, so the cloud deck can use one draw and
// fixed offsets instead of sorting and uploading 39 transforms each frame.
function mist(scene,soft,clock){
  const rand=random(93),centres=[],count=39;
  for(let i=0;i<count;i++){
    const spray=i<8;
    centres.push(spray?.6+rand()*5.5:rand()*94-47,spray?-9.3-rand()*3:-13-rand()*9,spray?-25:rand()*63-54,i);
  }
  const plane=new T.PlaneGeometry(),geo=new T.InstancedBufferGeometry();
  geo.setIndex(plane.index);
  for(const [key,a] of Object.entries(plane.attributes))geo.setAttribute(key,a);
  geo.setAttribute('centre',new T.InstancedBufferAttribute(new Float32Array(centres),4));
  geo.instanceCount=count;
  const mat=new T.MeshBasicMaterial({map:soft,transparent:true,depthWrite:false,fog:false,opacity:.42});
  mat.color=scene.fog.color;
  mat.onBeforeCompile=shader=>{
    shader.uniforms.mistTime=clock;
    shader.vertexShader='attribute vec4 centre; uniform float mistTime;\n'+shader.vertexShader.replace(
      '#include <project_vertex>',`
      float i=centre.w;
      bool spray=i<8.;
      vec3 place=centre.xyz;
      place.x+=sin(mistTime*(spray?.24:.049+.003*mod(i,9.))+i)*(spray?1.3:3.);
      place.y+=(spray?1.6:.49+.25*mod(i,4.))*sin(mistTime*(spray?.42:.11)+i*2.5);
      vec4 mvPosition=modelViewMatrix*vec4(place,1.);
      mvPosition.xy+=position.xy*(spray?vec2(9.,7.):vec2(44.,20.));
      gl_Position=projectionMatrix*mvPosition;`);
  };
  const bank=mesh(scene,geo,mat);
  bank.renderOrder=-2.5;
  bank.frustumCulled=false;
  bank.receiveShadow=false;
  return (t,opacity,k)=>{
    clock.value=t;
    mat.opacity+=(opacity-mat.opacity)*k;
  };
}

export function valley(scene,m,maps,soft,weights){
  const grain=turbulence(),clock={value:0};
  const humidity={value:0};
  const advection={value:0},stars={value:0};
  const landscape={growth:{value:m.phenology},humidity,advection,grain:{value:grain},mistTime:clock,seasons:{value:weights},conditions:{value:m.weather}};
  const cloudCover={value:0},valleyFog={value:0};
  maps.sky.wrapS=T.MirroredRepeatWrapping;
  maps.sky.repeat.set(2,1);maps.sky.offset.x=.32;
  const horizon=new T.MeshBasicMaterial({map:maps.sky,side:T.BackSide,fog:false});
  // Preserve the ridges below the horizon and the warm clouds at dusk.
  // In daylight use the same cloud detail against clear blue sky.
  const daylight={value:0};
  horizon.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,landscape);
    shader.vertexShader='varying vec3 place;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>',`#include <begin_vertex>
      place=(modelMatrix*vec4(position,1.)).xyz;`);
    shader.uniforms.stars=stars;
    shader.uniforms.cloudCover=cloudCover;
    shader.uniforms.valleyFog=valleyFog;
    shader.uniforms.daylight=daylight;
    shader.uniforms.lowSky={value:scene.fog.color};
    shader.fragmentShader=clouds+'uniform vec4 conditions;uniform float stars,daylight,cloudCover,valleyFog;uniform vec3 lowSky;\n'+shader.fragmentShader.replace(
      '#include <map_fragment>',`#include <map_fragment>
      vec3 sky=sampledDiffuseColor.rgb;
      float cloud=smoothstep(-.28,.92,sky.r-sky.b);
      vec3 clear=mix(vec3(.09,.32,.63),vec3(.98,.98,1.),cloud);
      clear*=.62+.84*sky.g;
      float horizon=smoothstep(.46,.61,vMapUv.y);
      float warm=smoothstep(-.02,.29,sky.r-sky.b)*smoothstep(.39,.49,vMapUv.y);
      float crest=smoothstep(.33,.449,vMapUv.y)*(1.-smoothstep(.447,.48,vMapUv.y));
      sky=mix(sky,vec3(.71,.81,.94),conditions.w*crest*smoothstep(.13,.63,sky.g));
      vec3 ridge=mix(sky,clear,daylight*max(horizon,warm))*diffuse;
      float luminance=dot(ridge,vec3(.24,.68,.08));
      ridge=mix(ridge,luminance*vec3(.91,.98,1.09),cloudCover*.84*smoothstep(.32,.57,vMapUv.y));
      // End in valley mist instead of stretching the last row of texels
      // down the dome. Grazing anisotropic samples sparkle on WebKit.
      ridge=mix(ridge,lowSky,valleyFog*(.73-.56*smoothstep(.44,.71,vMapUv.y)));
      if(stars>.001&&vMapUv.y>.595){
        vec3 dir=normalize(place-cameraPosition);
        // Map the celestial sphere in angular coordinates so stars
        // don't stretch into horizontal lines as the camera turns east.
        vec2 field=vec2(atan(dir.x,-dir.z),asin(clamp(dir.y,-1.,1.)))*63.;
        float footprint=clamp(fwidth(dir.y)*63.,.02,.26);
        float seed=textureLod(grain,(floor(field)+.5)/256.,0.).r;
        float dotSize=length(fract(field)-.18-.62*fract(seed*vec2(73.,97.)));
        float lustre=smoothstep(.94,.999,seed)*(1.-smoothstep(.006,.065+.57*footprint,dotSize))
          *min(1.,.086/footprint);
        float d=length(dir-normalize(vec3(.37,.241,-1.)));
        float lunar=1.-smoothstep(.023,.026,d)+.33*exp(-24.*d);
        ridge+=stars*smoothstep(.595,.694,vMapUv.y)*vec3(.85,.91,1.)*(.46*lustre+lunar);
      }
      vec3 mist=lowSky;
      if(vMapUv.y<.32)mist*=1.+.39*stratus(place);
      diffuseColor.rgb=mix(mist,ridge,smoothstep(.08,.32,vMapUv.y));`);
  };
  const dome=new T.SphereGeometry(174,112,64);
  const uv=dome.attributes.uv;
  for(let i=0;i<uv.count;i++)uv.setY(i,T.MathUtils.clamp((uv.getY(i)-.5)*2.66+.562,.005,.995));
  mesh(scene,dome,horizon).rotation.y=-Math.PI/2;
  scene.background=new T.Color(0xacc6de);
  scene.fog=new T.FogExp2(0xbacada,.020);
  const anchor=foundation(scene,m,landscape);
  const terrain=bank(scene,maps,landscape,anchor);
  const fall=waterfall(scene,maps.gorge,landscape);
  const fog=mist(scene,soft,clock);
  const white=new T.Color(),night=new T.Color(0x40547d),rain=new T.Color(0x9eacbb);
  const beige=new T.Color(0xe3d7c2),blue=new T.Color(0xb6cadc),dark=new T.Color(0x243756);
  const color=new T.Color();
  return (dt,t,e)=>{
    const alpha=1-Math.exp(-dt*2);
    daylight.value+=((e.night?0:1-Math.abs(e.light))-daylight.value)*alpha;
    cloudCover.value+=(T.MathUtils.smoothstep(e.cloud,.18,.89)-cloudCover.value)*alpha;
    if(!e.paused)advection.value+=(e.gust??e.wind)*.043*Math.min(dt,.08);
    stars.value+=((+e.night*(1-cloudCover.value)*(1-valleyFog.value))-stars.value)*alpha;
    horizon.color.lerp(color.copy(white).lerp(rain,e.cloud).lerp(night,+e.night),alpha);
    terrain(horizon.color,t,e,alpha);
    scene.fog.color.lerp(color.copy(blue).lerp(beige,Math.abs(e.light)*.7).lerp(dark,+e.night),alpha);
    valleyFog.value+=((e.sky==='Fog'?1:0)-valleyFog.value)*alpha;
    scene.fog.density+=(.007+e.cloud*.011+(e.sky==='Fog'?.017:e.drizzle*.061)-scene.fog.density)*alpha;
    humidity.value=T.MathUtils.smoothstep(scene.fog.density,.010,.035);
    scene.background.copy(scene.fog.color);
    fog(t,(e.sky==='Fog'?.55:.32+.12*e.cloud+.096*weights.y),alpha);
    fall(dt,e);
  };
}
