import * as T from 'three';

export const reliefs=['lime','chalk','elm','fired','granite','washi','bronze','nap','irradiance'];

// Keep the projected bake fixed in building coordinates when geometry batches
// merge. Moving props never use these coordinates.
const projection={
  window:`bool outwards=housePos.z<0.;
    vec2 uv=vec2(housePos.x*.1+.5,housePos.y/4.5);
    float bay=outwards?1.:0.;`,
  outside:'vec2 uv=vec2((housePos.z+.25)/8.,housePos.y/4.5);float bay=2.;',
  inside:`bool rear=housePos.z>7.3;
    vec2 uv=vec2(rear?housePos.x*.1+.5:(housePos.z+.25)/8.,housePos.y/4.5);
    float bay=rear?4.:3.;`,
  floor:'vec2 uv=vec2(housePos.x*.1+.5,(housePos.z+.25)/8.);float bay=5.;',
  ceiling:'vec2 uv=vec2(housePos.x*.1+.5,(housePos.z+.25)/8.);float bay=6.;',
  bridge:'vec2 uv=vec2((-housePos.x-5.03)/16.,(housePos.z-2.8)*.5+.5);float bay=7.;'
};

export function finishes(m,maps){
  const climate={value:new T.Vector4(1,0,0,0)};
  const sunlight={value:new T.Vector3()};
  m.openAir=[];
  for(const key of reliefs){
    maps[key].name=key;
    if(key==='irradiance')continue;
    maps[key].wrapS=maps[key].wrapT=T.RepeatWrapping;
  }
  function finish(mat,kind,scale,contrast,plane='',exposed=false){
    const normal=maps[kind];
    if(exposed)m.openAir.push(mat);
    mat.bumpMap=null;
    mat.normalMap=normal;
    mat.normalScale.setScalar(scale);
    mat.customProgramCacheKey=()=>['craft',plane,exposed,kind].join('/');
    mat.onBeforeCompile=shader=>{
      Object.assign(shader.uniforms,{climate,sunlight,variation:{value:contrast},baked:{value:maps.irradiance}});
      shader.vertexShader='varying vec3 housePos;varying vec3 upNormal;\n'+shader.vertexShader.replace(
        '#include <begin_vertex>',`#include <begin_vertex>
          housePos=(modelMatrix*vec4(position,1.)).xyz;
          upNormal=mat3(modelMatrix)*normal;`);
      shader.fragmentShader=`
        varying vec3 housePos;
        varying vec3 upNormal;
        uniform vec4 climate;
        uniform vec3 sunlight;
        uniform float variation;
        uniform sampler2D baked;
      `+shader.fragmentShader.replace('#include <roughnessmap_fragment>',`
        vec3 pores=texture2D(normalMap,vNormalMapUv).rgb;
        float patina=pores.b-.5;
        float roughnessFactor=clamp(roughness-.22*patina,.18,1.);
        diffuseColor.rgb*=1.+variation*patina;
        ${kind==='elm'?`float grey=dot(diffuseColor.rgb,vec3(.26,.65,.09));
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(grey),.29);`:''}
        ${plane?`
        ${projection[plane]}
        vec2 cell=vec2(mod(bay,2.),floor(bay*.5));
        vec3 light=texture2D(baked,(vec2(2.5)+clamp(uv,0.,1.)*vec2(507.,251.)+cell*vec2(512.,256.))/1024.).rgb;
        diffuseColor.rgb*=light.r;
        ${plane==='bridge'?'diffuseColor.rgb*=.64+.55*light.g;':''}
        ${plane==='window'||plane==='outside'?`
          float outer=${plane==='window'?'float(outwards)':'1.'};
          float damp=1.-smoothstep(.15,.86,housePos.y+.32*patina);
          diffuseColor.rgb*=mix(vec3(1.),vec3(.62,.69,.58),outer*damp);
          diffuseColor.rgb*=1.-outer*.19;
          float drip=smoothstep(.0,.16,patina)*smoothstep(2.4,3.96,housePos.y);
          diffuseColor.rgb*=1.-outer*.23*drip;
        `:''}
        ${plane==='inside'?'if(housePos.x>4.)light.b=0.;':''}
        ${plane==='floor'?`
          // Penumbra from the circular aperture, widened by distance.
          vec2 spot=vec2(housePos.x-sunlight.x*housePos.z,sunlight.y*housePos.z-2.17);
          float spread=.085+.04*max(housePos.z,0.);
          float sun=1.-smoothstep(1.46-spread,1.46+spread,length(spot));
          float lattice=smoothstep(1.08,1.24,abs(spot.x))*(.43+.17*cos(spot.y*28.56));
          totalEmissiveRadiance+=diffuseColor.rgb*light.r*sun*(1.-lattice)*sunlight.z*vec3(.49,.37,.23);
        `:''}
        totalEmissiveRadiance+=diffuseColor.rgb*(light.g*climate.x*vec3(.115,.165,.205)
          +light.b*climate.y*vec3(.82,.36,.13));
        `:''}
        ${exposed?`
          float up=normalize(upNormal).y;
          float wet=climate.z*clamp(.23+.8*up-.3*patina,0.,1.);
          roughnessFactor=mix(roughnessFactor,.27,wet);
          diffuseColor.rgb*=1.-.31*wet;
          float snow=climate.w*smoothstep(.46,.94,up+.31*patina);
          ${plane==='bridge'?`
            float track=abs(housePos.z-2.8+.034*sin(housePos.x*2.));
            float cover=smoothstep(5.15,5.89,-housePos.x+.52*patina);
            float broken=smoothstep(.14,.62,track+.62*patina);
            snow*=cover*(.18+.82*broken);
            roughnessFactor=mix(roughness,roughnessFactor,cover);
          `:''}
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.79,.85,.94),snow);
          roughnessFactor=mix(roughnessFactor,.94,snow);
        `:''}
      `).replace('#include <normal_fragment_maps>',`
        vec2 slope=(pores.xy*2.-1.)*normalScale;
        normal=normalize(tbn*vec3(slope,1.));`);
    };
    return mat;
  }
  const clay=(tint,roughness)=>new T.MeshStandardMaterial({color:tint,roughness});
  m.finish=finish;
  m.weather=climate.value;
  m.sunlight=sunlight.value;
  m.lime=finish(clay(0xf2ead8,.94),'chalk',.34,.39,'inside');
  m.facade=finish(clay(0xe1ded0,.92),'lime',.54,.47,'outside',true);
  m.window=finish(clay(0xf0eada,.95),'lime',.39,.38,'window');
  m.roof=finish(clay(0x515862,.76),'fired',.92,.7,'',true);
  m.sill=finish(m.rock.clone(),'granite',1.45,.78,'',true);
  m.exterior=finish(m.wood.clone(),'elm',.84,.54,'',true);
  m.externalOak=finish(m.oak.clone(),'elm',.7,.52,'',true);
  m.walk=finish(m.wood.clone(),'elm',.95,.76,'bridge',true);
  m.walk.vertexColors=true;
  m.overhead=finish(m.oak.clone(),'elm',.63,.37,'ceiling');
  for(const a of [m.exterior,m.externalOak,m.overhead,m.walk])a.color.multiplyScalar(.81);
  for(const a of [m.wood,m.oak,m.lacquer])finish(a,'elm',.59,.39);
  for(const a of [m.gold,m.brass])finish(a,'bronze',.28,.32);
  // Unmapped hide has its own pebble grain. The ceramic glaze and the
  // original lampshade still use the warm clay plate.
  m.pad=finish(clay(0x3b4046,.82),'nap',.45,.25);
  return m;
}
