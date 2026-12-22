import {branches,alcove,lanternSpill,soffit,paperLight,paperSpill} from '../lighting/atmosphere.js';
import {firedClay,stone,limewash,seasonedWood,cliffMap,cliffSurface} from './patina.js';
import {aperture} from '../lighting/daylight.js';
import {woodSurface} from './timber.js';
import {deck,deckLight,dressedSteps,leafFall} from '../lighting/trail-light.js';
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

export function finishes(m,maps,daylight,weights){
  const scatter={value:leafFall()};
  const climate={value:new T.Vector4(1,0,0,0)};
  const film={value:new T.Vector2()};
  const sunlight={value:new T.Vector3()};
  const opening={value:0},lampBounce={value:0};
  m.openAir=[];
  m.phenology=new T.Vector4();
  m.resting={value:0};
  for(const key of reliefs){
    maps[key].name=key;
    if(key==='irradiance')continue;
    maps[key].wrapS=maps[key].wrapT=T.RepeatWrapping;
  }
  function finish(mat,kind,scale,contrast,plane='',exposed=false){
    const normal=maps[kind];
    const timber=kind==='elm'&&(!plane||plane==='ceiling');
    mat.userData.timber=timber;
    const weathered=kind==='elm'&&exposed;
    const shaded=weathered||plane==='outside'||plane==='window'||kind==='washi';
    if(exposed)m.openAir.push(mat);
    mat.bumpMap=null;
    mat.normalMap=normal;
    mat.normalScale.setScalar(scale);
    mat.customProgramCacheKey=()=>['craft',plane,exposed,kind,mat.vertexColors,mat===m.paving].join('/');
    mat.onBeforeCompile=shader=>{
      const paving=mat===m.paving;
      const cliff=kind==='granite'&&mat.vertexColors;
      Object.assign(shader.uniforms,{climate,film,sunlight,bounceLight:daylight.bounce,opening,lampBounce,variation:{value:contrast},baked:{value:maps.irradiance}});
      if(shaded)Object.assign(shader.uniforms,{crown:{value:maps.penjing},flutter:daylight.flutter});
      if(plane==='floor'||plane==='inside'||kind==='nap'){
        shader.uniforms.treeMask={value:maps.penjing};
        daylight.bind(mat,shader);
      }
      shader.uniforms.resting=m.resting;
      if(plane==='bridge')Object.assign(shader.uniforms,{powder:{value:maps.granite},scatter,season:{value:weights}});
      shader.vertexShader=(paving?'attribute vec4 paving;varying vec4 course;\n':'')+
        (timber?'attribute vec4 timber;varying vec4 woodcut;\n':'')+'varying vec3 housePos;varying vec3 upNormal;\n'+shader.vertexShader.replace(
        '#include <begin_vertex>',`#include <begin_vertex>
          ${timber?'woodcut=timber;':''}
          ${paving?'course=paving;':''}
          housePos=(modelMatrix*vec4(position,1.)).xyz;
          upNormal=mat3(modelMatrix)*normal;`);
      shader.fragmentShader=`
        ${timber?'varying vec4 woodcut;':''}
        ${paving?'varying vec4 course;':''}
        varying vec3 housePos;
        varying vec3 upNormal;
        uniform vec4 climate;
        uniform vec2 film;
        uniform vec3 sunlight,bounceLight;
        uniform float opening,lampBounce;
        uniform float variation,resting;
        uniform sampler2D baked;
        ${shaded?branches:''}
        ${plane==='bridge'?'uniform sampler2D powder,scatter;uniform vec4 season;':''}
      `+shader.fragmentShader.replace('#include <shadowmap_pars_fragment>',`#include <shadowmap_pars_fragment>
        ${plane==='floor'||plane==='inside'||kind==='nap'?aperture:''}`
      ).replace('#include <map_fragment>',cliff?cliffMap:weathered?`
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
        ${cliff?'':`vec3 pores=texture2D(normalMap,${weathered?'timber':'vNormalMapUv'}).rgb;`}
        float patina=pores.b-.5;
        float roughnessFactor=clamp(roughness-.22*patina,.18,1.);
        diffuseColor.rgb*=1.+variation*patina;
        ${kind==='elm'?`float grey=dot(diffuseColor.rgb,vec3(.26,.65,.09));
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(grey),.29);`:''}
        ${timber?woodSurface:''}
        ${timber&&!exposed?`
          // Upward spill on downward-facing timbers, strongest over
          // the rug and at the reveal. Leave the writing surface alone.
          // Wax is slightly burnished on the rounded writing edge.
          vec2 border=abs(housePos.xz-vec2(0.,1.67))-vec2(1.64,.702);
          float deskEdge=smoothstep(-.028,.012,max(border.x,border.y))*
            (1.-smoothstep(.019,.031,max(border.x,border.y)))*
            (1.-smoothstep(.034,.046,abs(housePos.y-.822)));
          float scuff=texture2D(normalMap,housePos.xz*vec2(.87,7.3)+housePos.y*3.).b-.5;
          float hand=deskEdge*(.56+.44*cos(5.7*housePos.x+scuff));
          roughnessFactor=max(.21,roughnessFactor-.075*deskEdge-hand*(.09+.36*scuff));
          diffuseColor.rgb*=1.+.31*scuff*deskEdge;
          diffuseColor.rgb*=1.+deskEdge*(.074+.18*patina);
          float skyRim=deskEdge*climate.x*max(0.,upNormal.y);
          totalEmissiveRadiance+=vec3(.032,.041,.055)*skyRim*(.63+.37*patina);
          float underside=max(0.,-upNormal.y)*smoothstep(2.7,3.72,housePos.y);
          vec2 poolPos=housePos.xz-vec2(.93+2.3*bounceLight.y,2.5);
          float returnLight=underside/(1.+.18*dot(poolPos,poolPos));
          totalEmissiveRadiance+=diffuseColor.rgb*returnLight*
            (vec3(.28,.17,.09)*climate.x+vec3(.59,.25,.075)*bounceLight.x);`:''}
        ${weathered?`
          diffuseColor.rgb*=1.-.42*pineShade(housePos);
          // Silvery fibres on sunlit rails, intact resin underneath.
          float facing=clamp(upNormal.y,0.,1.);
          float fibre=texture2D(normalMap,timber*vec2(.41,1.78)).b-.5;
          float weather=smoothstep(-.21,.23,fibre+.52*patina);
          // Sun-bleaching stops under the roof. Sheltered end grain
          // stays darker than the exposed bridge and outer fascia.
          float skyAccess=${plane==='bridge'?'1.':`smoothstep(-.62,.08,
            max(abs(housePos.x)-5.18,abs(housePos.z-3.75)-4.68))`};
          float worn=smoothstep(.34,.96,facing)*(.32+.68*weather)*skyAccess;
          float soak=1.-smoothstep(-.43,.46,housePos.y+.37*fibre+.18*patina);
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(grey*1.78),.48*worn);
          diffuseColor.rgb*=mix(vec3(.78,.72,.64),vec3(1.2,1.17,1.13),weather);
          diffuseColor.rgb*=1.-.26*soak;
          roughnessFactor=clamp(roughnessFactor+.16*worn+.08*weather-.065*soak,.28,1.);
          ${plane==='bridge'?deck:`
            // The gable boards are set back behind the projecting rake.
            float rake=abs(housePos.z-3.75)/4.71;
            // Follow the upsweep of the actual verge. Limit contact
            // shadows to the backing boards behind the purlin supports.
            float gap=5.46-1.72*rake+(.37+.19*rake)*rake*rake-housePos.y;
            float side=abs(housePos.x);
            float inset=smoothstep(4.78,4.89,side)*(1.-smoothstep(4.95,5.09,side));
            float board=inset*smoothstep(4.06,4.21,housePos.y);
            float shoulder=abs(mod(housePos.z-3.75+.538,1.076)-.538);
            float contact=(1.-smoothstep(.056,.167,shoulder))*(1.-smoothstep(4.94,4.97,side));
            diffuseColor.rgb*=1.-board*(.43*(1.-smoothstep(.06,.52,gap))+.29*contact);
            ${soffit}
            float sheltered=(1.-skyAccess)*smoothstep(3.12,3.91,housePos.y);
            diffuseColor.rgb*=1.-.19*sheltered*(1.-facing);
            ${seasonedWood}
          `}
        `:''}
        ${kind==='fired'?firedClay(mat.vertexColors):''}
        ${kind==='bronze'?`
          vec2 axis=housePos.xz-vec2(-1.28,1.251);
          float grain=texture2D(normalMap,vec2(length(axis)*4.7,housePos.y*9.)).b-.5;
          float lathe=(1.-smoothstep(.2,.27,length(axis)))*smoothstep(.84,.88,housePos.y);
          roughnessFactor=clamp(roughnessFactor+lathe*(.31*grain-.038),.2,.92);
          float oxide=smoothstep(.079,.26,-patina+.045*(1.-upNormal.y)-.11*grain);
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.062,.104,.081),.56*oxide);
          roughnessFactor=mix(roughnessFactor,.92,oxide);
          // An exposed copper cap tarnishes under its folded rim.
          // Leave a narrow burnished line where rain runs off the edge.
          float blur=fwidth(housePos.y);
          if(housePos.x< -4.93 && housePos.y>.85){
            float wash=textureLod(normalMap,housePos.xz*3.4,3.).b-.5;
            float lip=1.-smoothstep(.002,.009+blur,abs(housePos.y-.909));
            float bloom=smoothstep(.025,.25,patina+.51*wash+.046*(1.-upNormal.y));
            diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.046,.104,.081),.78*bloom);
            diffuseColor.rgb*=.73+.81*lip+.27*wash;
            roughnessFactor=clamp(.51+.37*bloom-.2*lip,.3,.93);
          }
          // The lower half of each pull is polished by fingers. Age the
          // rose behind it more heavily, even when the doors slide apart.
          vec2 pull=vec2(abs(housePos.z-2.8)-(.074+.914*opening),housePos.y-1.061);
          float grip=(1.-smoothstep(.033,.044,length(pull)))*
            (1.-smoothstep(-.01,.024,pull.y))*(1.-smoothstep(.06,.08,abs(housePos.x+4.7)));
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.78,.405,.12),grip*.79);
          roughnessFactor=mix(roughnessFactor,.29,grip);
        `:''}
        ${kind==='washi'?`
          // Light diffuses through the thin paper and falls off where the
          // sheet is glued behind its perimeter rails and upright lattice.
          vec2 q=abs(vNormalMapUv-.5)*vec2(.856,1.665);
          float seam=min(.428-q.x,.832-q.y);
          seam=min(seam,min(abs(q.x-.319),abs(q.x-.244)));
          // Include the three pairs of horizontal rails in the paper
          // shadow. Taper the falloff where the rails meet the stiles.
          float rail=min(abs(q.y-.164),min(abs(q.y-.569),abs(q.y-.644)));
          seam=min(seam,max(rail,q.x-.238));
          float pulp=texture2D(normalMap,vNormalMapUv*vec2(4.2,1.37)).b-.5;
          diffuseColor.rgb*=1.+.153*pulp-.15*(1.-smoothstep(0.,.008,seam));
          ${paperLight}
        `:''}
        ${cliff?cliffSurface:kind==='granite'?stone:''}
        ${paving?dressedSteps:''}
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
          ${plane!=='outside'?`
            // The warm pool on the floor lights the lower limewash.
            // Upper plaster remains in cool open shade.
            float room=${plane==='window'?'outwards?0.:1.':'1.'};
            float flank=clamp(housePos.x*.26,-1.,1.);
            float warmth=max(0.,.58*bounceLight.x+.42*bounceLight.y*flank);
            float poolDepth=clamp(2.17/max(.34,sunlight.y),1.7,5.5);
            float falloff=housePos.z-poolDepth;
            float reach=1./(1.+.43*falloff*falloff);
            float lift=(1.-smoothstep(.78,3.18,housePos.y))*(.19+.81*reach)*light.r;
            float topShade=smoothstep(2.03,3.75,housePos.y);
            float corner=max(abs(housePos.x)-4.,abs(housePos.z-3.71)-3.34);
            float joint=1.-smoothstep(.0,.33,min(abs(housePos.y-.69),abs(housePos.y-2.85)));
            float age=smoothstep(.03,.38,wash+.42*grain+.27*patina);
            diffuseColor.rgb*=1.-room*(.15*joint+.18*smoothstep(.09,.4,corner)+age*joint*vec3(.04,.069,.101));
            diffuseColor.rgb*=1.-room*topShade*vec3(.17,.133,.075)*climate.x;
            diffuseColor.rgb*=1.-room*(bounceLight.x*vec3(.14,.18,.21)
              +bounceLight.z*vec3(.37,.29,.17))*(.42+.58*eave);
            totalEmissiveRadiance+=diffuseColor.rgb*room*lift*warmth*
              mix(vec3(.87,.311,.052),vec3(.65,.39,.154),smoothstep(-.62,.62,bounceLight.y));
          `:''}
        `:''}
        ${plane==='bridge'?'diffuseColor.rgb*=.64+.55*light.g;':''}
        ${plane==='window'||plane==='outside'?`
          float outer=${plane==='window'?'float(outwards)':'1.'};
          ${limewash}
          // Preserve the cool sky component in the shadow of a bough.
          float shadow=pineShade(housePos)*outer;
          diffuseColor.rgb*=1.-shadow*vec3(.56,.50,.41);
          float soffitEdge=smoothstep(2.52,3.97,housePos.y)*outer;
          diffuseColor.rgb*=1.-soffitEdge*vec3(.20,.164,.111);
          totalEmissiveRadiance+=diffuseColor.rgb*soffitEdge*climate.x*vec3(.072,.042,.021);
          ${plane==='outside'?`
            float z=housePos.z;
            float pier=min(min(abs(z-.755),abs(z-4.825)),abs(z-6.197));
            float lintel=max(abs(z-2.8)-2.08,abs(housePos.y-3.12)-.084);
            float trim=min(pier-.052,min(lintel,abs(housePos.y-3.47)-.035));
            float seam=max(0.,trim+.018*grain);
            diffuseColor.rgb*=1.-.32*exp(-18.*seam)-.13*exp(-4.2*seam);
          `:''}
          ${plane==='window'?`
            // The reveal catches cool sky. Warm reflected light from
            // the floor falls off above the sill and behind the cabinet.
            ${alcove}
            float bounce=climate.x*(1.-outer)*light.g;
            float shelter=(1.-outer)*(1.-light.g);
            diffuseColor.rgb*=1.-shelter*(vec3(.51,.47,.4)*climate.x+
              vec3(.29,.28,.234)*bounceLight.x+vec3(.31,.23,.144)*bounceLight.z);
            float skylight=smoothstep(.54,2.42,housePos.y);
            vec3 washTint=mix(vec3(.46,.26,.095),vec3(.135,.26,.434),skylight);
            float flankGlow=clamp(.5+.29*housePos.x*sign(bounceLight.y),0.,1.);
            washTint+=bounceLight.x*vec3(.94,.362,.063)*flankGlow;
            totalEmissiveRadiance+=diffuseColor.rgb*bounce*washTint;
            float pool=dot(housePos.xy-vec2(-1.12,1.42),housePos.xy-vec2(-1.12,1.42));
            totalEmissiveRadiance+=diffuseColor.rgb*vec3(.63,.266,.082)*lampBounce*(1.-outer)/(1.+pool*3.7);
          `:''}
        `:''}
        ${plane==='inside'?`
          // The warm lamp by the door never reaches the opposite wall.
          if(housePos.x>4.) {
            light.b=0.;
            vec2 mounting=abs(housePos.zy-vec2(3.22,1.69))-vec2(1.03,.86);
            diffuseColor.rgb*=.99-.32*exp(-13.*length(max(mounting,0.)));
          }
          totalEmissiveRadiance+=diffuseColor.rgb*sunTint()*windowLight(housePos)*1.26;
          float doorSky=opening*(1.-smoothstep(-4.5,-.5,housePos.x))*light.b;
          diffuseColor.rgb*=mix(vec3(.53,.54,.58),vec3(.96,.99,1.),light.g);
          totalEmissiveRadiance+=diffuseColor.rgb*climate.x*
            (doorSky*vec3(.25,.29,.34)+light.g*vec3(.21,.12,.055)*(1.-uv.y));
        `:''}
        ${plane==='ceiling'?`
          totalEmissiveRadiance+=diffuseColor.rgb*light.g*vec3(.22,.134,.072)*climate.x;
        `:''}
        ${kind==='nap'&&plane==='floor'?`
          vec2 foot=abs(abs(housePos.xz-vec2(0.,1.67))-vec2(1.412,.551));
          float pressure=1.-smoothstep(.074,.128,max(foot.x,foot.y));
          float dent=length((housePos.xz-vec2(-1.723,3.55))*vec2(3.7,5.1));
          pressure+=resting*(1.-smoothstep(.54,1.24,dent));
          float napDir=texture2D(normalMap,housePos.xz*vec2(1.3,.36)).b-.5;
          vec3 viewDir=normalize(cameraPosition-housePos);
          float comb=(.5+.5*viewDir.z)*(1.-pressure);
          diffuseColor.rgb*=1.+.37*napDir-.28*pressure;
          totalEmissiveRadiance+=diffuseColor.rgb*comb*climate.x*.19*(1.-abs(viewDir.y));
          roughnessFactor=clamp(roughnessFactor+.19*napDir-.08*pressure,.57,1.);
        `:''}
        ${plane==='floor'?`
          // Venetian red and amber bounced off the interior wood soften
          // the boundary between sunlight, reflected sky and shade.
          float shaft=windowLight(housePos);
          float run=min(5.48,2.17/max(.35,sunlight.y));
          vec2 sunPatch=housePos.xz-vec2(run*sunlight.x,run);
          float glow=bounceLight.x/(1.+dot(sunPatch,sunPatch)*.48);
          // Diffuse skylight falls off past the desk. Direct beams
          // retain their contrast as they reach the carpet border.
          float shelter=(1.-light.g)*(1.-min(1.,shaft*2.));
          float skyReturn=climate.x/(1.+.48*dot(sunPatch,sunPatch));
          totalEmissiveRadiance+=diffuseColor.rgb*(skyReturn*vec3(.087,.123,.175)
            +lampBounce*vec3(.26,.111,.032)/(1.+2.3*distance(housePos.xz,vec2(-1.28,1.25))));
          diffuseColor.rgb*=1.-vec3(.19,.14,.06)*bounceLight.z
            -shelter*(climate.x*vec3(.26,.226,.176)+bounceLight.x*vec3(.09,.136,.17));
          totalEmissiveRadiance+=diffuseColor.rgb*glow*vec3(.79,.31,.088);
          ${paperSpill}
          totalEmissiveRadiance+=diffuseColor.rgb*light.r*
            shaft*sunTint()*(2.08+1.09*bounceLight.x);
        `:''}
        totalEmissiveRadiance+=diffuseColor.rgb*(light.g*climate.x*vec3(.115,.165,.205)
          +light.b*climate.y*vec3(.82,.36,.13));
        `:''}
        ${exposed?`
          ${lanternSpill}
          float up=normalize(upNormal).y;
          // Project the eave footprint. Beam undersides, plinths below
          // the gallery and the recessed doorway don't catch open snow.
          float exposure=${kind==='fired'?'1.':`smoothstep(-.18,.28,
            max(abs(housePos.x)-5.18,abs(housePos.z-3.75)-4.68)+.18*patina)`};
          // Open crowns shed water, recesses and end grain hold it.
          float retained=${kind==='fired'?'channel':kind==='granite'&&!mat.vertexColors?'shade':
            plane==='bridge'?'max(edge,1.-path)*.75':weathered?'endFace':'0.'};
          float water=mix(film.x,film.y,retained);
          float wet=water*exposure*clamp(.22+.68*up-.73*patina,0.,1.);
          ${kind==='fired'?`
            wet*=.72+.28*glaze;
            wet=max(wet,water*channel*(.76+.24*glaze));
            wet=min(1.,wet+.24*water*lap*channel);
          `:plane==='bridge'?`
            wet=max(wet,water*edge*max(up,0.));
          `:kind==='granite'&&!mat.vertexColors?`
            wet=max(wet,water*.61*shade);
          `:''}
          roughnessFactor=mix(roughnessFactor,${kind==='fired'?'.21':'.3'},wet);
          diffuseColor.rgb*=1.-.36*wet;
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
          ${paving?`
            snow*=clamp(.19+.77*border+.39*recess+.59*grain,.06,1.);
          `:''}
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.79,.85,.94),snow);
          roughnessFactor=mix(roughnessFactor,.94,snow);
          ${plane==='bridge'?deckLight:''}
        `:''}
      `).replace('#include <normal_fragment_maps>',cliff?`
        vec3 detail=slope3-faceN*dot(slope3,faceN);
        normal=normalize(normal+mat3(viewMatrix)*detail*normalScale.x);`:`
        vec2 slope=(pores.xy*2.-1.)*normalScale;
        ${timber?'slope*=1.-.47*endFace-.29*rubbed-.21*polish;':''}
        normal=normalize(tbn*vec3(slope,1.));`);
    };
    return mat;
  }
  const clay=(tint,roughness)=>new T.MeshStandardMaterial({color:tint,roughness});
  m.finish=finish;
  m.weather=climate.value;
  m.film=film.value;
  m.sunlight=sunlight.value;
  m.opening=opening;
  m.lampBounce=lampBounce;
  m.lime=finish(clay(0xeee9e0,.94),'chalk',.34,.39,'inside');
  m.facade=finish(clay(0xdadbd5,.92),'lime',.54,.47,'outside',true);
  m.window=finish(clay(0xe3e2db,.95),'lime',.39,.38,'window');
  m.roof=finish(clay(0x485364,.76),'fired',.92,.7,'',true);
  m.paving=finish(m.rock.clone(),'granite',.88,.56,'',true);
  m.sill=finish(m.rock.clone(),'granite',1.06,.62,'',true);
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
