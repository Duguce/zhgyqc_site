import * as T from 'three';
import {random} from '../core/studio.js';
import {sunVisibility} from './atmosphere.js';

// The sun and window shaft are the first and second shadow casters, in
// that order. Outside a directional shadow map Three assumes full sun.
// For the narrow shaft that creates a hard diagonal across the rear wall.
// The 1.54 m opening fits inside the central 24% radius of its map.
// Feather only that light to black in the unused margin. Keep the wide
// key, room fill, exterior materials and the original texel pitch intact.
export const roomLights=T.ShaderChunk.lights_fragment_begin.replace(
  /directionalLightShadow\s*=\s*directionalLightShadows[^;]+;/,`$&
    #if UNROLLED_LOOP_INDEX == 1
      directLight.color*=1.-smoothstep(.265,.44,length(vDirectionalShadowCoord[1].xy-.5));
    #endif
  `);

// A single depth-tested batch, clipped to the column of air behind the
// moon window. Sample the existing packed shadow depth once per mote.
function dust(scene,bind){
  const rand=random(141),points=new Float32Array(288*3);
  for(let i=0;i<points.length;i+=3){
    points[i]=4.9*rand()-1.95;
    points[i+1]=.21+rand()*3;
    points[i+2]=.25+rand()*3.78;
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.BufferAttribute(points,3));
  const uniforms={time:{value:0},fade:{value:0},sunlight:{value:null},ratio:{value:1}};
  const mat=new T.ShaderMaterial({
    uniforms,transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:`
      #include <packing>
      uniform float time,ratio,fade;
      uniform vec3 sunlight;
      uniform sampler2D windowDepth;
      uniform mat4 windowProjection;
      varying float intensity;
      void main(){
        float seed=dot(position,vec3(11.3,17.4,37.1));
        float size=fract(seed);
        float phase=time*(.32+.19*size)+seed;
        vec3 p=position+vec3(.095*sin(phase),.124*cos(.79*phase),.064*sin(.51*phase));
        vec4 eye=viewMatrix*vec4(p,1.);
        vec2 projected=p.xy+p.z*vec2(-sunlight.x,sunlight.y)-vec2(0.,2.17);
        float beam=1.-smoothstep(.83,1.43,length(projected));
        vec3 q=(windowProjection*vec4(p,1.)).xyz;
        float clearance=unpackRGBAToDepth(texture2D(windowDepth,q.xy))-q.z;
        float lit=smoothstep(.001,.014,clearance)*smoothstep(.42,1.42,-eye.z);
        intensity=fade*beam*lit*sunlight.z*(.137+.31*size)*(.72+.28*sin(phase*1.8));
        gl_PointSize=ratio*clamp((3.9+size*5.4)/max(.5,-eye.z),1.3,4.1);
        gl_Position=projectionMatrix*eye;
      }`,
    fragmentShader:`
      varying float intensity;
      uniform vec3 sunlight;
      void main(){
        vec2 d=gl_PointCoord-.5;
        vec3 tint=mix(vec3(1.,.71,.39),vec3(1.,.92,.76),smoothstep(.41,.87,sunlight.y));
        gl_FragColor=vec4(tint,intensity*(1.-smoothstep(.0,.245,dot(d,d))));
      }`
  });
  bind(mat);
  const field=new T.Points(g,mat);
  field.name='SunlitDust';
  scene.add(field);
  return (beam,time,env,camera)=>{
    uniforms.sunlight.value=beam;
    uniforms.time.value=time;
    uniforms.ratio.value=devicePixelRatio;
    // Fade at the doorway and window instead of switching on a whole
    // layer as the viewer crosses the threshold.
    const eye=camera.position;
    uniforms.fade.value=T.MathUtils.smoothstep(eye.x,-4.58,-2.73)*T.MathUtils.smoothstep(eye.z,.12,1.37);
    field.visible=beam.z>.012&&!env.paused&&uniforms.fade.value>0;
  };
}

// The large shadow camera covers the gallery. The second, tighter one
// resolves the muntins, desk and lamp through the same opening. Aim both
// along the same solar vector, independent of the viewer and Xiaoman.
export function daylight(scene){
  const sun=new T.DirectionalLight(0xffedd6,1.1);
  const shaft=new T.DirectionalLight(0xffd7a2,.78);
  const aim=(light,x,y,z,w,h,far,bias)=>{
    light.target.position.set(x,y,z);
    scene.add(light,light.target);
    light.castShadow=true;
    const shadow=light.shadow;
    Object.assign(shadow.camera,{left:-w,right:w,bottom:-h,top:h,near:.1,far});
    shadow.camera.updateProjectionMatrix();
    shadow.mapSize.set(2048,2048);
    shadow.normalBias=bias;
    shadow.bias=-.00032;
    shadow.autoUpdate=false;
  };
  aim(sun,-3,1,2,14,12,48,.016);
  aim(shaft,0,2.17,0,3.25,3.38,17,.006);
  const ray=new T.Vector3();
  const noon=new T.Color(0xffedd6),morning=new T.Color(0xffcb96),evening=new T.Color(0xffac72);
  const mood=new T.Color(),moon=new T.Color(0x90b7ff);
  // The existing depth buffer is also the visibility mask for the soft
  // patch on leather, boards and carpet. No additional render pass.
  const depth={value:null},matrix={value:shaft.shadow.matrix};
  function bind(material,shader=material){
    shader.uniforms.windowDepth=depth;
    shader.uniforms.blindHeight=blindHeight;
    shader.uniforms.branchDrift=flutter;
    shader.uniforms.windowProjection=matrix;
    material.onBeforeRender=()=>{depth.value=shaft.shadow.map?.texture||null};
  }
  const bounce={value:new T.Vector3()},target=new T.Vector3();
  const flutter={value:new T.Vector2()},blindHeight={value:3.56};
  const motes=dust(scene,bind);
  let time=0,solar;
  function update(m,env,k,level,low,calendar,dt,camera){
    // Use the target season so its gradual colour blend does not
    // require two shadow passes every frame.
    const {x:winter,z:summer}=calendar;
    // Ease small forecast steps, but snap to a new observation on arrival.
    if(solar==null||dt>1||Math.abs(env.sun-solar)>.04)solar=env.sun;
    else solar+=(env.sun-solar)*(1-Math.exp(-dt/19));
    const x=.32+(.5-solar)*1.24;
    const elevation=Math.sin(Math.PI*solar);
    const y=.125+elevation*(.69+.135*summer-.092*winter);
    const beam=m.sunlight;
    // Change the cached shadow projections only on a new sun position.
    // Keep the night sky's illustrative arc out of the moonlit room.
    const azimuth=env.night?.32:x,height=env.night?.815:y;
    const refresh=!beam.y||(env.scene!=='Finder'&&Math.hypot(beam.x-azimuth,beam.y-height)>.00064);
    if(refresh){
      beam.set(azimuth,height,beam.z);
      ray.set(-beam.x,beam.y,-1).normalize();
      sun.position.copy(sun.target.position).addScaledVector(ray,23);
      shaft.position.copy(shaft.target.position).addScaledVector(ray,8);
      sun.shadow.needsUpdate=shaft.shadow.needsUpdate=true;
    }
    const visibility=sunVisibility(env.sky,env.cloud);
    // Clouds soften the existing key without invalidating either shadow
    // map. The same beam drives the desk, dust, timber and coat highlights.
    const clear=level*visibility*(1-.72*env.cloudShadow);
    beam.z+=((env.night?0:clear)-beam.z)*k;
    // Low sun picks out the wall opposite the incoming light. Overcast
    // weather and the night arc cannot produce a sunset reflection.
    const warmth=env.night?0:low*visibility;
    if(!env.paused)time+=dt;
    const breeze=(.002+.006*Math.abs(env.gust))*(1+.28*summer);
    flutter.value.set(.008*env.gust+breeze*(Math.sin(.68*time)+.34*Math.sin(1.23*time)),.54*breeze*Math.cos(.57*time));
    motes(beam,time,env,camera);
    bounce.value.lerp(target.set(warmth,(1-2*env.sun)*warmth,env.night?1:0),k);
    mood.copy(noon).lerp(env.light<0?morning:evening,low);
    sun.color.lerp(env.night?moon:mood,k);
    shaft.color.lerp(env.night?moon:mood,k);
    // Under cloud the broad key remains, without a second hard beam.
    sun.intensity+=((env.night?.115:1.32*level*visibility*(1-.41*env.cloudShadow))-sun.intensity)*k;
    shaft.intensity+=((env.night?.045:.61*clear)-shaft.intensity)*k;
    return refresh;
  }
  return {update,bind,bounce,flutter,blindHeight};
}

// Evaluate visibility on the receiver plane. Move the depth reference with
// each tap, or the far edge of a grazing beam shadows the receiver itself.
export const aperture=`
  uniform sampler2D windowDepth,treeMask;
  uniform vec2 branchDrift;
  uniform float blindHeight;
  uniform mat4 windowProjection;
  // The two side screens share a roller height. Intersect rays at the
  // exterior reed plane, behind the round opening, in building metres.
  float reedShade(vec2 q,float blur){
    return smoothstep(-blur,blur,abs(q.x)-.88)*smoothstep(-blur,blur,q.y-blindHeight);
  }
  // A grazing reflection sees the two openwork cheeks through the wax.
  // Mirror the actual 34 mm uprights and 220 mm pitch. Thin bars wash
  // out before the wider circular border as the reflected ray spreads.
  float muntins(vec2 p,float blur){
    p=abs(p);
    float post=min(abs(p.x-1.12),min(abs(p.x-1.32),abs(p.x-1.421)));
    float rail=max(max(1.12-p.x,p.y-.66),abs(mod(p.y+.11,.22)-.11));
    return (1.-smoothstep(.01,.019+blur,min(post,rail)))*.032/(.032+blur);
  }
  // A broad lobe of sky light remains on wet days. Project the darker
  // cheeks of the frame with a much softer edge than the direct sun.
  vec3 windowWash(vec3 p){
    vec2 ray=vec2(-.18*sunlight.x,.64);
    vec2 q=p.xy+ray*p.z;
    float dist=length(q-vec2(0.,2.17));
    float wash=1.-smoothstep(.63,2.72,dist);
    float blur=.17+.07*p.z;
    float shade=reedShade(q+.336*ray,blur);
    wash*=1.-muntins(q-vec2(0.,2.17),blur);
    vec3 sky=vec3(.124,.18,.237)+vec3(.13,.156,.172)*climate.w;
    sky=mix(sky,vec3(.045,.086,.167),bounceLight.z);
    return wash*(1.-.68*shade)*sky*(climate.x+.69*bounceLight.z);
  }
  vec3 sunTint(){
    vec3 low=vec3(1.,.55,.26)+vec3(0.,.112,.105)*bounceLight.y;
    return mix(low,vec3(1.,.92,.78),smoothstep(.31,.84,sunlight.y));
  }
  float windowLight(vec3 p){
    vec2 spot=p.xy+vec2(-sunlight.x,sunlight.y)*p.z-vec2(0.,2.17);
    float radius=length(spot);
    if(sunlight.z<.002||radius>1.52)return 0.;
    #ifdef USE_SHADOWMAP
      vec3 face=normalize(upNormal);
      vec3 q=(windowProjection*vec4(p+face*.005,1.)).xyz;
      float blur=.0023+.0034*p.z;
      // Incline the kernel along the receiver. Rotate the four outer
      // taps off the timber axes so a fine slat cannot cover three at
      // once. The same five depth samples resolve desk, wall and floor.
      vec3 dir=vec3(-sunlight.x,sunlight.y,-1.);
      float tilt=max(.34,abs(dot(face,dir)));
      vec3 u=(abs(face.x)>.5?windowProjection[1]:windowProjection[0]).xyz*blur;
      vec3 v=(abs(face.z)>.5?windowProjection[1]:windowProjection[2]).xyz*blur/tilt;
      vec3 a=.91*u+.42*v;
      vec3 b=.91*v-.42*u;
      float lit=2.*texture2DCompare(windowDepth,q.xy,q.z-.0003);
      lit+=texture2DCompare(windowDepth,q.xy+a.xy,q.z+a.z-.0003);
      lit+=texture2DCompare(windowDepth,q.xy-a.xy,q.z-a.z-.0003);
      lit+=texture2DCompare(windowDepth,q.xy+b.xy,q.z+b.z-.0003);
      lit+=texture2DCompare(windowDepth,q.xy-b.xy,q.z-b.z-.0003);
      // Project to the bough outside the frame, soften with distance.
      vec2 bough=vec2(.54,.65)+spot*vec2(.29,.21)+vec2(-sunlight.x,sunlight.y)*.14;
      float leaf=textureLod(treeMask,bough+branchDrift*1.8,3.2+.34*p.z).a;
      float beam=lit*(sunlight.z/6.)*(1.-smoothstep(1.39,1.52,radius));
      vec2 screen=p.xy+vec2(-sunlight.x,sunlight.y)*(p.z+.336);
      return beam*(1.-.57*leaf*smoothstep(.24,1.28,radius))*
        (1.-.86*reedShade(screen,.031+.018*p.z));
    #else
      return 0.;
    #endif
  }
`;
