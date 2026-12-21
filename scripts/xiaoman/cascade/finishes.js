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

// Trace the same ray to the aperture from the leather and the floor.
// Filter the narrow lattice shadows as the penumbra gets wider.
const aperture=`
  float windowLight(vec3 p){
    // Test both lips of the deep reveal. The blind and lattice sit
    // at different depths; use the same dimensions as the joinery.
    vec2 ray=vec2(-sunlight.x,sunlight.y);
    vec2 spot=p.xy+ray*p.z-vec2(0.,2.17);
    float spread=.025+.033*max(p.z,0.);
    float rim=max(length(spot-.091*ray),length(spot+.091*ray))-1.45;
    float blind=spot.y+.2*ray.y-1.36;
    float sun=1.-smoothstep(-spread,spread,max(rim,blind));
    vec2 q=abs(spot);
    float bar=min(abs(q.x-1.12),min(abs(q.x-1.32),abs(q.x-1.421)));
    float crossbar=abs(mod(q.y+.11,.22)-.11);
    float panel=max(abs(q.x-1.22)-.11,q.y-.66);
    bar=min(bar,max(panel,min(crossbar,abs(q.x-1.22)+.006)));
    float blur=.019+.013*max(p.z,0.);
    float lattice=(1.-smoothstep(0.,blur,bar))*min(.8,.026/blur);
    return sun*(1.-lattice)*sunlight.z;
  }
  vec3 sunTint(){
    return mix(vec3(1.,.62,.35),vec3(1.,.92,.78),smoothstep(.39,.86,sunlight.y));
  }
`;

export function finishes(m,maps){
  const climate={value:new T.Vector4(1,0,0,0)};
  const sunlight={value:new T.Vector3()};
  const opening={value:0},lampBounce={value:0};
  m.openAir=[];
  for(const key of reliefs){
    maps[key].name=key;
    if(key==='irradiance')continue;
    maps[key].wrapS=maps[key].wrapT=T.RepeatWrapping;
  }
  function finish(mat,kind,scale,contrast,plane='',exposed=false){
    const normal=maps[kind];
    const weathered=kind==='elm'&&exposed;
    if(exposed)m.openAir.push(mat);
    mat.bumpMap=null;
    mat.normalMap=normal;
    mat.normalScale.setScalar(scale);
    mat.customProgramCacheKey=()=>['craft',plane,exposed,kind].join('/');
    mat.onBeforeCompile=shader=>{
      Object.assign(shader.uniforms,{climate,sunlight,opening,lampBounce,variation:{value:contrast},baked:{value:maps.irradiance}});
      if(plane==='bridge')shader.uniforms.powder={value:maps.granite};
      shader.vertexShader='varying vec3 housePos;varying vec3 upNormal;\n'+shader.vertexShader.replace(
        '#include <begin_vertex>',`#include <begin_vertex>
          housePos=(modelMatrix*vec4(position,1.)).xyz;
          upNormal=mat3(modelMatrix)*normal;`);
      shader.fragmentShader=`
        varying vec3 housePos;
        varying vec3 upNormal;
        uniform vec4 climate;
        uniform vec3 sunlight;
        uniform float opening,lampBounce;
        uniform float variation;
        uniform sampler2D baked;
        ${plane==='bridge'?'uniform sampler2D powder;':''}
        ${plane==='floor'||kind==='nap'?aperture:''}
      `+shader.fragmentShader.replace('#include <map_fragment>',weathered?`
        // The plank UV runs lengthwise. Bend the fibres around a small
        // knot and filter out its growth rings at oblique viewing angles.
        vec2 timber=vMapUv;
        float seed=fract(dot(floor(timber),vec2(.371,.613)));
        vec2 knot=fract(timber)-vec2(.3+.38*seed,.68-.31*seed);
        float radial=length(knot*vec2(8.,14.));
        float knotWeight=smoothstep(.35,.86,seed)*(1.-smoothstep(.2,1.,radial));
        timber.y-=knot.y*knotWeight*.52;
        vec3 plank=texture2D(map,timber).rgb;
        float ring=cos(28.*radial)*(1.-smoothstep(.02,.116,fwidth(radial)));
        float heart=1.-smoothstep(.09,.29,radial);
        plank*=1.+knotWeight*(.118*ring-.45*heart);
        diffuseColor.rgb*=plank;
      `:'#include <map_fragment>').replace('#include <roughnessmap_fragment>',`
        vec3 pores=texture2D(normalMap,${weathered?'timber':'vNormalMapUv'}).rgb;
        float patina=pores.b-.5;
        float roughnessFactor=clamp(roughness-.22*patina,.18,1.);
        diffuseColor.rgb*=1.+variation*patina;
        ${kind==='elm'?`float grey=dot(diffuseColor.rgb,vec3(.26,.65,.09));
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(grey),.29);`:''}
        ${weathered?`
          // Silvery fibres on sunlit rails, intact resin underneath.
          float facing=clamp(upNormal.y,0.,1.);
          float fibre=texture2D(normalMap,timber*vec2(.41,1.78)).b-.5;
          float weather=smoothstep(-.21,.23,fibre+.52*patina);
          float worn=smoothstep(.34,.96,facing)*(.32+.68*weather);
          float soak=1.-smoothstep(-.43,.46,housePos.y+.37*fibre+.18*patina);
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(grey*1.78),.48*worn);
          diffuseColor.rgb*=mix(vec3(.78,.72,.64),vec3(1.2,1.17,1.13),weather);
          diffuseColor.rgb*=1.-.26*soak;
          roughnessFactor=clamp(roughnessFactor+.16*worn+.08*weather-.065*soak,.28,1.);
          ${plane==='bridge'?`
            // The walkway is burnished along its centre. Shallow gaps
            // retain a little more damp than the exposed plank faces.
            float path=1.-smoothstep(.15,.713,abs(housePos.z-2.8)+.156*fibre);
            float joint=abs(mod(housePos.x+5.078,.246)-.123);
            float edge=1.-smoothstep(.004,.025+fwidth(joint),joint);
            diffuseColor.rgb*=1.+.14*path-.33*edge;
            roughnessFactor-=.11*path;
          `:`
            // The gable boards are set back behind the projecting rake.
            float rake=abs(housePos.z-3.75)/4.71;
            float gap=5.46-1.72*rake+.37*rake*rake-housePos.y;
            float inset=smoothstep(4.78,4.89,abs(housePos.x))*(1.-smoothstep(4.95,5.09,abs(housePos.x)));
            diffuseColor.rgb*=1.-.52*inset*smoothstep(4.06,4.21,housePos.y)*(1.-smoothstep(.04,.51,gap));
          `}
        `:''}
        ${kind==='fired'?`
          // Each cap dries first. Water and a thin lichen bloom linger
          // in the cooler channels between courses.
          float channel=1.-smoothstep(.0,.092,abs(mod(housePos.x+.105,.21)-.105));
          float deposit=texture2D(normalMap,housePos.xz*vec2(.42,.19)).b-.5;
          float glaze=clamp(channel*.54-patina*1.7+.79*deposit,0.,1.);
          float growth=channel*smoothstep(.09,.285,deposit-.47*patina);
          diffuseColor.rgb*=mix(vec3(1.09,1.04,1.),vec3(.59,.73,.67),glaze);
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.068,.088,.054),growth*.47);
          roughnessFactor=clamp(roughnessFactor+.14*glaze-.08,.31,1.);
        `:''}
        ${kind==='bronze'?`
          float oxide=smoothstep(.079,.26,-patina);
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.062,.104,.081),.56*oxide);
          roughnessFactor=mix(roughnessFactor,.92,oxide);
        `:''}
        ${kind==='washi'?`
          // Light diffuses through the thin paper and falls off where the
          // sheet is glued behind its perimeter rails and upright lattice.
          vec2 q=abs(vNormalMapUv-.5)*vec2(.856,1.665);
          float seam=min(.428-q.x,.832-q.y);
          seam=min(seam,min(abs(q.x-.319),abs(q.x-.244)));
          float fibre=(.84+.16*smoothstep(.003,.039,seam))*(1.+.42*patina);
          diffuseColor.rgb*=fibre;
          totalEmissiveRadiance*=fibre*(1.-.28*smoothstep(.34,.83,q.y));
        `:''}
        ${kind==='granite'&&mat.vertexColors?`
          // Keep the shelf's baked cavity shadows underneath the lichen.
          float ledge=clamp(normalize(upNormal).y,0.,1.);
          float mineral=texture2D(normalMap,vNormalMapUv*vec2(1.7,.46)).b-.5;
          float dampRock=smoothstep(-.09,.2,mineral-patina*.61);
          float lichen=smoothstep(.08,.32,.24*ledge-patina+.11*dampRock);
          diffuseColor.rgb*=mix(vec3(1.14,1.13,1.09),vec3(.73,.79,.83),dampRock);
          diffuseColor.rgb*=mix(vec3(1.),vec3(.77,.91,.43),lichen);
        `:kind==='granite'?`
          float moss=smoothstep(.08,.32,-patina)*(1.-smoothstep(-1.2,.6,housePos.y));
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.076,.102,.046),moss*.56);
        `:''}
        ${plane?`
        ${projection[plane]}
        vec2 cell=vec2(mod(bay,2.),floor(bay*.5));
        vec3 light=texture2D(baked,(vec2(2.5)+clamp(uv,0.,1.)*vec2(507.,251.)+cell*vec2(512.,256.))/1024.).rgb;
        diffuseColor.rgb*=light.r;
        ${plane==='inside'||plane==='outside'||plane==='window'?`
          // Lime plaster is applied in overlapping passes. Use metres
          // across bays so staining doesn't start over at every stile.
          vec2 wall=uv*vec2(8.,4.5);
          float wash=texture2D(normalMap,wall*.36).b-.5;
          float grain=texture2D(normalMap,wall*2.26+wash*.052).b-.5;
          float wear=clamp(.47+1.35*wash+.63*grain+.5*patina,0.,1.);
          diffuseColor.rgb*=mix(vec3(.78,.694,.584),vec3(1.07,1.04,1.),wear);
          float eave=smoothstep(3.01,3.88,housePos.y);
          diffuseColor.rgb*=1.-.23*eave;
        `:''}
        ${plane==='bridge'?'diffuseColor.rgb*=.64+.55*light.g;':''}
        ${plane==='window'||plane==='outside'?`
          float outer=${plane==='window'?'float(outwards)':'1.'};
          float damp=1.-smoothstep(.15,.86,housePos.y+.32*patina);
          diffuseColor.rgb*=mix(vec3(1.),vec3(.62,.69,.58),outer*damp);
          diffuseColor.rgb*=1.-outer*.19;
          ${plane==='outside'?`
            float z=housePos.z;
            float pier=min(min(abs(z-.755),abs(z-4.825)),abs(z-6.197));
            float lintel=max(abs(z-2.8)-2.08,abs(housePos.y-3.12)-.084);
            float trim=min(pier-.052,min(lintel,abs(housePos.y-3.47)-.035));
            float seam=max(0.,trim+.018*grain);
            diffuseColor.rgb*=1.-.32*exp(-18.*seam)-.13*exp(-4.2*seam);
          `:''}
          // Long rain stains on porous limewash. Leave the plaster under
          // the eaves and the inner face of the moon window dry.
          float streak=texture2D(normalMap,vNormalMapUv*vec2(1.84,.23)).b-.5;
          float drip=smoothstep(-.08,.18,streak+.34*patina)*smoothstep(1.6,3.68,housePos.y);
          diffuseColor.rgb*=1.-outer*(.18*drip+.11*climate.z*damp);
          diffuseColor.rgb*=mix(vec3(1.),vec3(.88,.91,.93),outer*smoothstep(2.97,4.,housePos.y));
          ${plane==='window'?`
            // The reveal catches cool sky. Warm reflected light from
            // the floor falls off above the sill and behind the cabinet.
            float bounce=climate.x*(1.-outer)*light.g;
            diffuseColor.rgb*=1.-.28*(1.-outer)*(1.-light.g)*climate.x;
            totalEmissiveRadiance+=diffuseColor.rgb*bounce*
              mix(vec3(.33,.17,.069),vec3(.05,.13,.24),smoothstep(.54,2.42,housePos.y));
            float pool=dot(housePos.xy-vec2(-1.12,1.42),housePos.xy-vec2(-1.12,1.42));
            totalEmissiveRadiance+=diffuseColor.rgb*vec3(.39,.18,.063)*lampBounce*(1.-outer)/(1.+pool*3.7);
          `:''}
        `:''}
        ${plane==='inside'?`
          // The warm lamp by the door never reaches the opposite wall.
          if(housePos.x>4.) {
            light.b=0.;
            vec2 mounting=abs(housePos.zy-vec2(3.22,1.69))-vec2(1.03,.86);
            diffuseColor.rgb*=.99-.32*exp(-13.*length(max(mounting,0.)));
          }
          float doorSky=opening*(1.-smoothstep(-4.5,-.5,housePos.x))*light.b;
          diffuseColor.rgb*=mix(vec3(.69,.67,.66),vec3(.96,.99,1.),light.g);
          totalEmissiveRadiance+=diffuseColor.rgb*climate.x*
            (doorSky*vec3(.25,.29,.34)+light.g*vec3(.21,.12,.055)*(1.-uv.y));
        `:''}
        ${plane==='ceiling'?`
          totalEmissiveRadiance+=diffuseColor.rgb*light.g*vec3(.22,.134,.072)*climate.x;
        `:''}
        ${plane==='floor'?`
          // Occlude the patch with the desk top projected along the same ray.
          vec2 sunSlope=vec2(sunlight.x,1.)/max(.3,sunlight.y);
          vec2 desk=abs(housePos.xz-vec2(0.,1.67)-sunSlope*(.81-housePos.y))
            -vec2(1.66,.725)-.05*abs(sunSlope);
          float softness=.047+.038*sunSlope.y;
          float clear=smoothstep(-softness,softness,max(desk.x,desk.y));
          float shaft=windowLight(housePos)*clear;
          float entry=(1.-smoothstep(.58,.96,abs(housePos.z-2.8)))*(1.-smoothstep(-4.55,-1.55,housePos.x));
          totalEmissiveRadiance+=diffuseColor.rgb*light.r*
            (shaft*sunTint()*1.56+opening*entry*climate.x*vec3(.39,.43,.49));
        `:''}
        totalEmissiveRadiance+=diffuseColor.rgb*(light.g*climate.x*vec3(.115,.165,.205)
          +light.b*climate.y*vec3(.82,.36,.13));
        `:''}
        ${exposed?`
          float up=normalize(upNormal).y;
          // Project the eave footprint. Beam undersides, plinths below
          // the gallery and the recessed doorway don't catch open snow.
          float exposure=${kind==='fired'?'1.':`smoothstep(-.18,.28,
            max(abs(housePos.x)-5.18,abs(housePos.z-3.75)-4.68)+.18*patina)`};
          float wet=climate.z*exposure*clamp(.21+.68*up-.73*patina,0.,1.);
          ${kind==='fired'?'wet*=.54+.46*glaze;':''}
          roughnessFactor=mix(roughnessFactor,.27,wet);
          diffuseColor.rgb*=1.-.31*wet;
          float snow=climate.w*exposure*smoothstep(.39,1.08,up+.88*patina);
          ${kind==='fired'?`
            // Powder fills the pans instead of tracing a bright grid on
            // every ridge. Keep the vertical drip lips readable at a distance.
            float coat=smoothstep(.21,.74,up+.17*patina);
            snow=mix(snow,climate.w*coat*(.67+.26*channel),.68);
          `:''}
          ${plane==='bridge'?`
            float drift=texture2D(powder,housePos.xz*vec2(.34,.48)).b-.5;
            float track=abs(housePos.z-2.8+.065*sin(housePos.x*2.)+.49*drift);
            snow*=clamp(.79+1.28*drift+.23*patina,.19,1.);
            float cover=smoothstep(5.15,5.89,-housePos.x+.52*patina);
            float broken=smoothstep(.14,.62,track+.19*patina);
            snow*=cover*(.032+.968*broken);
            roughnessFactor=mix(roughness,roughnessFactor,cover);
          `:''}
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.79,.85,.94),snow);
          roughnessFactor=mix(roughnessFactor,.94,snow);
        `:''}
      `).replace('#include <normal_fragment_maps>',`
        vec2 slope=(pores.xy*2.-1.)*normalScale;
        normal=normalize(tbn*vec3(slope,1.));`);
      // A short falloff suffices for the dressed stones above the mist.
      if(kind==='granite'&&!mat.vertexColors)shader.fragmentShader=shader.fragmentShader.replace(
        '#include <fog_fragment>',`#include <fog_fragment>
        gl_FragColor.rgb=mix(fogColor,gl_FragColor.rgb,smoothstep(-8.,-1.1,housePos.y));`);
    };
    return mat;
  }
  const clay=(tint,roughness)=>new T.MeshStandardMaterial({color:tint,roughness});
  m.finish=finish;
  m.weather=climate.value;
  m.sunlight=sunlight.value;
  m.opening=opening;
  m.lampBounce=lampBounce;
  m.lime=finish(clay(0xeee9e0,.94),'chalk',.34,.39,'inside');
  m.facade=finish(clay(0xdadbd5,.92),'lime',.54,.47,'outside',true);
  m.window=finish(clay(0xe3e2db,.95),'lime',.39,.38,'window');
  m.roof=finish(clay(0x485364,.76),'fired',.92,.7,'',true);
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
