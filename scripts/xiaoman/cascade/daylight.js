import * as T from 'three';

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
  function bind(material,shader){
    shader.uniforms.windowDepth=depth;
    shader.uniforms.windowProjection=matrix;
    material.onBeforeRender=()=>{depth.value=shaft.shadow.map?.texture||null};
  }
  const bounce={value:new T.Vector3()},target=new T.Vector3();
  function update(m,env,k,level,low,calendar){
    // A seasonal colour blend lasts many frames. Resolve its solar angle
    // once per observation rather than redrawing the maps during the blend.
    const {x:winter,z:summer}=calendar;
    const x=.32+(.5-env.sun)*1.24;
    const y=.46+.355*Math.sin(Math.PI*env.sun)+.135*summer-.092*winter;
    const beam=m.sunlight;
    // Change the cached shadow projections only on a new sun position.
    // Keep the night sky's illustrative arc out of the moonlit room.
    const refresh=!beam.y||(!env.night&&env.scene!=='Finder'&&Math.hypot(beam.x-x,beam.y-y)>.001);
    if(refresh){
      beam.set(env.night?.32:x,env.night?.815:y,beam.z);
      ray.set(-beam.x,beam.y,-1).normalize();
      sun.position.copy(sun.target.position).addScaledVector(ray,23);
      shaft.position.copy(shaft.target.position).addScaledVector(ray,8);
      sun.shadow.needsUpdate=shaft.shadow.needsUpdate=true;
    }
    const clear=level*(1-env.cloud);
    beam.z+=((env.night?0:clear)-beam.z)*k;
    // Low sun picks out the wall opposite the incoming light. Overcast
    // weather and the night arc cannot produce a sunset reflection.
    const warmth=env.night?0:low*(1-env.cloud);
    bounce.value.lerp(target.set(warmth,(1-2*env.sun)*warmth,env.night?1:0),k);
    mood.copy(noon).lerp(env.light<0?morning:evening,low);
    sun.color.lerp(env.night?moon:mood,k);
    shaft.color.lerp(env.night?moon:mood,k);
    sun.intensity+=((env.night?.115:1.32*clear)-sun.intensity)*k;
    shaft.intensity+=((env.night?.045:.61*clear)-shaft.intensity)*k;
    return refresh;
  }
  return {update,bind,bounce};
}

// Evaluate visibility on the receiver plane. Move the depth reference with
// each tap, or the far edge of a grazing beam shadows the receiver itself.
export const aperture=`
  uniform sampler2D windowDepth;
  uniform mat4 windowProjection;
  vec3 sunTint(){
    return mix(vec3(1.,.54,.24),vec3(1.,.92,.78),smoothstep(.39,.84,sunlight.y));
  }
  float windowLight(vec3 p){
    vec2 spot=p.xy+vec2(-sunlight.x,sunlight.y)*p.z-vec2(0.,2.17);
    float radius=length(spot);
    if(sunlight.z<.002||radius>1.52)return 0.;
    #ifdef USE_SHADOWMAP
      vec3 q=(windowProjection*vec4(p+vec3(0.,.005,0.),1.)).xyz;
      float blur=.003+.0036*p.z;
      vec3 a=windowProjection[0].xyz*blur;
      vec3 b=windowProjection[2].xyz*blur/max(.36,sunlight.y);
      float lit=2.*texture2DCompare(windowDepth,q.xy,q.z-.0003);
      lit+=texture2DCompare(windowDepth,q.xy+a.xy,q.z+a.z-.0003);
      lit+=texture2DCompare(windowDepth,q.xy-a.xy,q.z-a.z-.0003);
      lit+=texture2DCompare(windowDepth,q.xy+b.xy,q.z+b.z-.0003);
      lit+=texture2DCompare(windowDepth,q.xy-b.xy,q.z-b.z-.0003);
      return lit*(sunlight.z/6.)*(1.-smoothstep(1.39,1.52,radius));
    #else
      return 0.;
    #endif
  }
`;
