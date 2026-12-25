import {branches,soffit,paperLight} from '../lighting/atmosphere.js';
import {firedClay,stone,seasonedWood,cliffMap,cliffSurface} from './patina.js';
import {aperture,roomLights} from '../lighting/daylight.js';
import {woodSurface} from './timber.js';
import {deck,dressedSteps,leafFall} from '../lighting/trail-light.js';
import * as T from 'three';

import {bakedLight} from './baked-light.js';
import {precipitation} from './precipitation.js';
import {doorZ} from '../architecture/grid.js';

export function finishes(m,maps,daylight,weights){
  const scatter={value:leafFall()};
  const climate={value:new T.Vector4(1,0,0,0)};
  const film={value:new T.Vector2()};
  const sunlight={value:new T.Vector3()};
  const opening={value:0},lampBounce={value:0};
  m.openAir=[];
  m.phenology=new T.Vector4();
  m.resting={value:0};
  for(const key of ROOM_RELIEFS){
    maps[key].name=key;
    if(key==='irradiance')continue;
    maps[key].wrapS=maps[key].wrapT=T.RepeatWrapping;
  }
  function finish(mat,kind,scale,contrast,plane='',exposed=false){
    const normal=maps[kind];
    const timber=kind==='elm'&&(!plane||plane==='ceiling');
    mat.userData.timber=timber;
    mat.userData.interior=timber&&!exposed;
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
      if(!exposed)shader.fragmentShader=shader.fragmentShader.replace('#include <lights_fragment_begin>',roomLights);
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
          // Interior stiles and the inside of the curved reveal catch
          // sky along the face turned towards the moon window.
          vec3 toBay=vec3(-housePos.x,2.17-housePos.y,-housePos.z);
          float radius2=max(.1,dot(toBay,toBay));
          float reveal=max(0.,dot(normalize(upNormal),toBay)*inversesqrt(radius2));
          float indoors=smoothstep(-.12,.16,housePos.z);
          float skyAccess=indoors*reveal/(1.+.32*radius2);
          vec3 spill=mix(vec3(.57,.79,1.),vec3(.21,.46,.91),bounceLight.z);
          spill+=vec3(1.44,.51,.092)*bounceLight.x;
          totalEmissiveRadiance+=diffuseColor.rgb*skyAccess*spill*
            (climate.x*(1.+.61*climate.w)+.42*bounceLight.z);
          diffuseColor.rgb*=1.-indoors*climate.z*vec3(.19,.12,.055);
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
          // Follow the sun patch on the actual rug. At a low angle
          // the reflection moves along, and eventually beyond, the tie.
          float travel=min(5.48,2.17/max(.35,sunlight.y));
          vec2 poolPos=housePos.xz-vec2(sunlight.x,1.)*travel;
          float returnLight=underside/(1.+.18*dot(poolPos,poolPos));
          totalEmissiveRadiance+=diffuseColor.rgb*returnLight*
            (vec3(.34,.199,.09)*sunlight.z+vec3(.59,.25,.075)*bounceLight.x
             +vec3(.036,.061,.094)*climate.x+vec3(.021,.047,.091)*bounceLight.z);
          // Pores on the unhandled beam faces stay matte. Filter the
          // intermittent plane tracks before the blades are subpixel.
          if(woodcut.y<-.25&&woodcut.y>-.5){
            float track=fract(vMapUv.y*31.+.31*layer+.13*patina);
            float tool=(1.-smoothstep(.018,.12,abs(track-.5)))*(1.-smoothstep(.002,.014,pitch));
            float dust=max(0.,upNormal.y)*(.23+.39*patina);
            pores.y+=.067*tool;
            roughnessFactor=min(.95,roughnessFactor+.135+.11*tool+dust);
            diffuseColor.rgb*=1.+dust*vec3(.18,.32,.49)-.095*tool;
            // A soft rebate shadow remains under the ceiling boards,
            // while the cambered lower bead catches light from the bay.
            float throat=smoothstep(3.858,3.983,housePos.y);
            float cheek=1.-abs(upNormal.y);
            diffuseColor.rgb*=1.-.32*throat*cheek;
            totalEmissiveRadiance+=diffuseColor.rgb*(1.-throat)*max(0.,-upNormal.z)*
              (.17+.57*rubbed)*spill*climate.x/(1.+.15*radius2);
          }
          // Light crossing the high paper screen grazes the web and the
          // cut shoulders. Preserve the dark line at the bearing.
          vec3 fanRay=vec3(-4.41,3.39,${doorZ})-housePos;
          float high=smoothstep(3.1,3.38,housePos.y);
          float fanSide=max(0.,dot(upNormal,fanRay))*high/(.29+dot(fanRay,fanRay));
          totalEmissiveRadiance+=diffuseColor.rgb*fanSide*(1.-pore)*climate.x*vec3(.53,.65,.84);
          // A warm strip follows the actual moving feet of the leaves.
          if(housePos.x< -4.19&&housePos.y<.08){
            float part=.914*opening;
            float along=abs(housePos.z-${doorZ});
            float gap=smoothstep(-.06,.06,along+part)-smoothstep(-.06,.06,along-part);
            totalEmissiveRadiance+=diffuseColor.rgb*gap*max(0.,upNormal.y)*
              (climate.x*vec3(.6,.77,.92)+climate.y*vec3(.41,.18,.066));
          }
          float sunBleach=skyAccess*max(0.,upNormal.y)*smoothstep(.42,.81,housePos.y);
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(1.6,1.12,.81)*grey,.16*sunBleach);
          diffuseColor.rgb*=1.-high*pore*.25;`:''}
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
          float relief=abs(housePos.x+4.7);
          float hinge=(1.-smoothstep(.06,.08,relief))*(1.-smoothstep(.061,.077,length(pull)));
          float rose=hinge*(1.-smoothstep(.048,.049,relief));
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.093,.054,.02),.73*rose);
          float grip=hinge*smoothstep(.049,.052,relief)*(1.-smoothstep(-.022,.011,pull.y+.018*patina));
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
        ${bakedLight(plane,kind)}
        ${exposed?precipitation(plane,kind,mat.vertexColors,paving):''}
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
  m.blindHeight=daylight.blindHeight;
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
