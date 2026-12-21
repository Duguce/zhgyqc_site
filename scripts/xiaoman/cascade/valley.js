import * as T from 'three';
import {sin,cos,group,mesh,batch,random} from './studio.js';

// An irregular profile and shallow relief give the forested ledges
// parallax. Only the two banks at the falls recede past the gorge sides.
function outcrop(parent,mat,x,top,z,w,h,yaw,depth,flip=false){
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
    if(flip)uv.setX(i,1-u);
  }
  mesh(parent,g,mat,x,top-h/2,z).rotation.y=yaw;
}

// Roots and hanging ivy are part of each stand. Use the two silhouettes
// at different scales and angles, keeping the bridge corridor unobstructed.
function grove(parent,mat,x,y,z,h,yaw,shrub=false,flip=false){
  const g=new T.PlaneGeometry(1,1,22,18);
  const {position,uv}=g.attributes;
  for(let i=0;i<uv.count;i++){
    const u=uv.getX(i),v=uv.getY(i);
    const relief=.044*sin(8*u+v*2)*sin(v*8+u);
    const root=1-T.MathUtils.smoothstep(v,0,.29);
    // Fold the base back into the rock while keeping the crown clear.
    position.setXYZ(i,(u-.5)*h*(shrub?.81:.66),v*h,relief*h-root*1.48);
    uv.setX(i,(shrub?.467:.001)+(flip?1-u:u)*(shrub?.532:.436));
  }
  mesh(parent,g,mat,x,y,z).rotation.y=yaw;
}

// A continuous granite shelf under the timber deck receives both the
// house joists and the bridge braces. Keep its crest below the floor.
function foundation(scene,m){
  const g=new T.PlaneGeometry(34,1,210,46);
  const {position,uv}=g.attributes;
  const tones=[];
  for(let i=0;i<uv.count;i++){
    const x=position.getX(i)-5,v=uv.getY(i);
    const underHouse=T.MathUtils.smoothstep(x,-6.1,-4.43);
    const ledge=4.42-3.22*underHouse+4*T.MathUtils.smoothstep(x,4.6,9);
    const depth=(1-v)*34;
    const groove=.19*sin(x*5+depth*.3)+.12*sin(x*12-.62*depth)+.094*sin(x*17+depth*2.6);
    const z=ledge+groove+.19*cos(x*1.9)-depth*.07;
    const y=-1.1+.53*underHouse-depth+.04*sin(x*5)-Math.max(0,x-4.76)*1.2;
    position.setXYZ(i,x,y,z);
    uv.setXY(i,x*.32,depth*.21);
    const light=.26+.3*T.MathUtils.smoothstep(depth,0,3)+.22*groove;
    tones.push(light*.94,light,light*.96);
  }
  g.computeVertexNormals();
  g.setAttribute('color',new T.Float32BufferAttribute(tones,3));
  const granite=m.rock.clone();
  granite.side=T.DoubleSide;granite.vertexColors=true;
  mesh(scene,g,granite);
}

function bank(scene,maps){
  const land=group(scene);
  const leaves=map=>new T.MeshBasicMaterial({map,side:T.DoubleSide,alphaTest:.21});
  const granite=leaves(maps.crag),pines=leaves(maps.ledge);
  const breeze={value:new T.Vector2()},foliage={value:new T.Color()};
  // Batching retains the height of each tree in UV.y. Anchor the roots
  // and let the two silhouettes react differently to the same breeze.
  pines.onBeforeCompile=shader=>{
    shader.uniforms.breeze=breeze;
    shader.uniforms.foliage=foliage;
    shader.vertexShader='uniform vec2 breeze;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>',`#include <begin_vertex>
      float sway=smoothstep(.36,1.,uv.y)*(.19+abs(breeze.y));
      float phase=position.x*.57+position.y*1.12+breeze.x*1.54;
      transformed.x+=sway*(.038*breeze.y+.018*sin(phase)+.006*sin(2.2*phase));`);
    shader.fragmentShader='uniform vec3 foliage;\n'+shader.fragmentShader.replace(
      '#include <map_fragment>',`#include <map_fragment>
      float tips=smoothstep(.38,.9,vMapUv.y)*smoothstep(.018,.16,sampledDiffuseColor.g);
      diffuseColor.rgb*=mix(vec3(1.),foliage,tips);`);
  };
  // Distance fog alone leaves a sharp silhouette where the rock meets
  // the cloud layer. Blend toward the local sky colour below the treeline.
  granite.onBeforeCompile=shader=>{
    shader.vertexShader='varying float elevation;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>','#include <begin_vertex>\nelevation=(modelMatrix*vec4(position,1.)).y;');
    shader.fragmentShader='varying float elevation;\n'+shader.fragmentShader.replace(
      '#include <fog_fragment>',`#include <fog_fragment>
      gl_FragColor.rgb=mix(fogColor,gl_FragColor.rgb,smoothstep(-13.,-1.3,elevation));
      gl_FragColor.a*=smoothstep(-11.,-1.4,elevation);`);
  };
  // Draw the inner spurs first within the batch. The alpha fringe of
  // the nearer pine needles must blend against rock, not bright sky.
  outcrop(land,granite,-12.45,16.1,-26.9,14.7,33,.15,1.1);
  outcrop(land,granite,16.25,13.4,-26.5,14.8,29,-.24,1.3,true);
  outcrop(land,granite,-17.2,13.8,-18.2,22,34,.47,1.4,true);
  outcrop(land,granite,18.8,11.4,-16.6,23,29,-.91,1.55);
  // Peaks behind the house, with the high ledges kept behind the rear wall.
  outcrop(land,granite,18.6,9,17,21,37,-2.72,3.2,true);
  outcrop(land,granite,1.3,13.8,15.9,24,41,Math.PI,3.8);
  outcrop(land,granite,-12.2,17,14.2,16,39,-2.94,3.1,true);
  // The foundation extends underneath the floor and down into the mist.
  outcrop(land,granite,8.1,3.5,3.3,11.2,21,-2.41,1.5,true);
  outcrop(land,granite,1,-.49,2.22,15.5,20,-2.94,2.22);
  outcrop(land,granite,-7.25,-.23,2.56,11,16,-2.84,2.3,true);
  outcrop(land,granite,-12.2,.65,7.4,18,29,Math.PI,3.1);
  outcrop(land,granite,-2,5.5,10.6,17,30,-2.85,1.6,true);
  grove(land,pines,6.16,-2.65,1.48,5.15,-2.69);

  grove(land,pines,-6.93,-3.29,.18,5.83,-2.02,true,true);
  grove(land,pines,-8.93,-2.84,6.48,6.2,-2.36);
  grove(land,pines,-10.62,-1.92,6.12,4.56,-1.39,true);
  grove(land,pines,-12.27,-1.87,5.71,4.82,-1.86,true);

  // The near face below the bridge also hides the flat lower ends of
  // the shrubs. The top stays under the railing all the way to the door.
  outcrop(land,granite,-10.35,-1.95,.27,12,14,-2.42,1.49,true);
  outcrop(land,granite,-8.43,-.87,.64,6.8,13,-2.59,.94);
  outcrop(land,granite,4.82,-1.76,.06,9.3,15,-2.47,1.4);
  outcrop(land,granite,-1.6,-2.13,.08,7.4,14,-2.8,1.26);
  batch(land);
  // Keep foreground solids in the depth buffer, blend the foot of the
  // cliffs over the distant sky, then draw moving spray in front.
  for(const part of land.children){
    const mat=part.material;
    mat.transparent=true;
    mat.forceSinglePass=true;
    part.renderOrder=mat===granite?-2:-1;
  }
  const seasons={spring:0xf4ffb0,summer:0xcfffdb,autumn:0xffb36a,winter:0xc7dbff};
  const tint=new T.Color();
  return (light,t,e,k)=>{
    if(!e.paused)breeze.value.set(t,breeze.value.y+(e.wind-breeze.value.y)*k);
    foliage.value.lerp(tint.setHex(seasons[e.season.toLowerCase()]??0xffffff),k);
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

function waterfall(parent,plate){
  const gust={value:0},runoff={value:0},time={value:0},frost={value:0},shade={value:0},haze={value:0};
  const flow=new T.ShaderMaterial({
    transparent:true,depthWrite:false,
    uniforms:{gust,runoff,time,frost,shade,haze,plate:{value:plate},grain:{value:turbulence()}},
    vertexShader:`varying vec2 v;
      void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`uniform sampler2D plate,grain; uniform float gust,runoff,time,frost,shade,haze; varying vec2 v;
      float noiseAt(vec2 p){return texture2D(grain,p).r-.5;}
      // Advect two overlapping samples of the water. Each fades out
      // before wrapping, so the rock shelf and the river lip stay fixed.
      vec3 current(vec3 base,float drop,vec2 dx,vec2 dy){
        const float shelf=.294;
        float lower=smoothstep(.28,.32,drop);
        float x=v.x-.5;
        float width=.045+.024*smoothstep(.31,.62,drop);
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
        vec2 path=vec2(lane+.003*eddy,flight-time);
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
        return mix(col,mix(base,vec3(.74,.83,.89),mask*.55),frost);
      }
      void main(){
        vec4 pixel=texture2D(plate,v,-.32);
        vec2 dx=dFdx(v),dy=dFdy(v);
        vec3 col=pixel.rgb;
        float drop=.719-v.y;
        if(abs(v.x-.5)<.09 && drop>0.)col=current(col,drop,dx,dy);
        // Keep the sunlit ridge clear. Scatter light in the spray at the
        // foot of the falls rather than lifting every shadow equally.
        float pool=1.-smoothstep(.01,.24,v.y);
        col*=vec3(1.09,1.10,1.12);
        col=mix(col,vec3(.51,.66,.81),haze+.28*pool);
        float coverage=smoothstep(.0,.13,v.y);
        gl_FragColor=vec4(col*mix(vec3(1.),vec3(.105,.195,.37),shade),pixel.a*coverage);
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
  return (dt,env)=>{
    const a=1-Math.exp(-dt*2.7);
    gust.value+=(env.wind-gust.value)*a;
    runoff.value+=((env.sky==='Rain'?env.intensity:0)-runoff.value)*a;
    frost.value+=(T.MathUtils.clamp((-env.temp-3)/18,0,.85)-frost.value)*a;
    if(!env.paused)time.value+=dt*(1-frost.value);
    shade.value+=(+env.night-shade.value)*a;
    haze.value+=((env.sky==='Fog'?.56:.006+.085*env.cloud)-haze.value)*a;
  };
}

export function valley(scene,m,maps,soft){
  const rand=random(93),mist=[];
  maps.sky.wrapS=T.MirroredRepeatWrapping;
  maps.sky.repeat.set(2,1);maps.sky.offset.x=.32;
  const horizon=new T.MeshBasicMaterial({map:maps.sky,side:T.BackSide,fog:false});
  // Preserve the ridges below the horizon and the warm clouds at dusk.
  // In daylight use the same cloud detail against clear blue sky.
  const daylight={value:0};
  horizon.onBeforeCompile=shader=>{
    shader.uniforms.daylight=daylight;
    shader.uniforms.lowSky={value:scene.fog.color};
    shader.fragmentShader='uniform float daylight;uniform vec3 lowSky;\n'+shader.fragmentShader.replace(
      '#include <map_fragment>',`#include <map_fragment>
      vec3 sky=sampledDiffuseColor.rgb;
      float cloud=smoothstep(-.28,.92,sky.r-sky.b);
      vec3 clear=mix(vec3(.09,.32,.63),vec3(.98,.98,1.),cloud);
      clear*=.62+.84*sky.g;
      float horizon=smoothstep(.46,.61,vMapUv.y);
      float warm=smoothstep(-.02,.29,sky.r-sky.b)*smoothstep(.39,.49,vMapUv.y);
      vec3 ridge=mix(sky,clear,daylight*max(horizon,warm))*diffuse;
      // End in valley mist instead of stretching the last row of texels
      // down the dome. Grazing anisotropic samples sparkle on WebKit.
      diffuseColor.rgb=mix(lowSky,ridge,smoothstep(.012,.16,vMapUv.y));`);
  };
  const dome=new T.SphereGeometry(174,112,64);
  const uv=dome.attributes.uv;
  for(let i=0;i<uv.count;i++)uv.setY(i,T.MathUtils.clamp((uv.getY(i)-.5)*2.66+.562,.005,.995));
  mesh(scene,dome,horizon).rotation.y=-Math.PI/2;
  scene.background=new T.Color(0xacc6de);
  scene.fog=new T.FogExp2(0xbacada,.020);
  const terrain=bank(scene,maps);
  foundation(scene,m);
  const fall=waterfall(scene,maps.gorge);
  const fog=new T.SpriteMaterial({map:soft,color:0xc9dae6,opacity:.42,transparent:true,depthWrite:false,fog:false});
  for(let i=0;i<39;i++){
    const cloud=new T.Sprite(fog);
    const spray=i<8;
    cloud.position.set(spray?.6+rand()*5.5:rand()*94-47,spray?-9.3-rand()*3:-13-rand()*9,spray?-25:rand()*63-54);
    cloud.scale.set(spray?9:44,spray?7:20,1);
    scene.add(cloud);mist.push([cloud,cloud.position.x,cloud.position.y]);
  }
  const white=new T.Color(),night=new T.Color(0x40547d),rain=new T.Color(0x9eacbb);
  const beige=new T.Color(0xe3d7c2),blue=new T.Color(0xb6cadc),dark=new T.Color(0x243756);
  const color=new T.Color();
  return (dt,t,e)=>{
    const alpha=1-Math.exp(-dt*2);
    daylight.value+=((e.night?0:1-Math.abs(e.light))-daylight.value)*alpha;
    horizon.color.lerp(color.copy(white).lerp(rain,e.cloud).lerp(night,+e.night),alpha);
    terrain(horizon.color,t,e,alpha);
    scene.fog.color.lerp(color.copy(blue).lerp(beige,Math.abs(e.light)*.7).lerp(dark,+e.night),alpha);
    scene.fog.density+=(.008+e.cloud*.014+(e.sky==='Fog'?.027:0)-scene.fog.density)*alpha;
    fog.opacity+=((e.sky==='Fog'?.55:.34+.12*e.cloud)-fog.opacity)*alpha;
    scene.background.copy(scene.fog.color);fog.color.copy(scene.fog.color);
    for(const [i,[obj,x,y]] of mist.entries()){
      const plume=i<8;
      obj.position.x=x+sin(t*(plume?.24:.049+.003*(i%9))+i)*(plume?1.3:3);
      obj.position.y=y+(plume?1.6:.49+.25*(i%4))*sin(t*(plume?.42:.11)+i*2.5);
    }
    fall(dt,e);
  };
}
