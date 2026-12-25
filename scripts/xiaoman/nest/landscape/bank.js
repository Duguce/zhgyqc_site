import * as T from 'three';
import {stands,canopy} from './canopy.js';
import {airPath,clouds} from './scattering.js';
import {outcrop,grove,understory} from './landforms.js';
import {lowMist} from './bedrock.js';
import {group,batch} from '../core/studio.js';

// One index buffer per material: foreground trough, rear slope, then
// the two returns following the bend. Drop only whole hidden tails.
// Both materials are unlit and cast no shadows. Recompute the range
// for each camera, including the viewfinder and its capture target.
function trimBank(part){
  const g=part.geometry,p=g.attributes.position,indices=g.index.array;
  const bands=[[],[],[],[]],bounds=bands.map(()=>new T.Box3());
  const q=new T.Vector3(),frustum=new T.Frustum(),m=new T.Matrix4();
  for(let i=0;i<indices.length;i+=3){
    const a=indices[i],b=indices[i+1],c=indices[i+2];
    const x=Math.max(p.getX(a),p.getX(b),p.getX(c));
    const j=Math.min(p.getZ(a),p.getZ(b),p.getZ(c))<.1?0:x<-11?3:x<-6?2:1;
    bands[j].push(a,b,c);
    for(let n=i;n<i+3;n++)bounds[j].expandByPoint(q.fromBufferAttribute(p,indices[n]));
  }
  let end=0;
  const ends=bands.map((a,i)=>{
    bounds[i].expandByScalar(.19); // Wind excursion, including gusts.
    indices.set(a,end);
    return end+=a.length;
  });
  const door=new T.Box3(new T.Vector3(-4.8,0,1.82),new T.Vector3(-4.3,3,3.78));
  part.onBeforeRender=(_,scene,camera)=>{
    frustum.setFromProjectionMatrix(m.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    q.setFromMatrixPosition(camera.matrixWorld);
    const inside=Math.abs(q.x)<4.22&&q.z>.2&&q.z<7.4&&q.y>0&&q.y<4;
    let i=inside&&!frustum.intersectsBox(door)?0:3;
    while(i>0&&!frustum.intersectsBox(bounds[i]))i--;
    g.setDrawRange(0,ends[i]);
  };
}

export function bank(scene,maps,landscape,anchor){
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
        '#include <map_fragment>',`${pine?`
          // Preserve the near spray without sharpening distant, sub-pixel needles.
          vec3 sight=place-cameraPosition;
          float closePine=1.-smoothstep(25.,100.,dot(sight,sight));
          vec4 sampledDiffuseColor=texture2D(map,vMapUv,-.34*closePine);
          float coverage=sampledDiffuseColor.a;
          diffuseColor.a*=mix(coverage,smoothstep(.04,.87,coverage),.42*closePine);
          if(vMapUv.y<0.){
            sampledDiffuseColor.rgb=(vMapUv.x<0.?vec3(1.1,.72,.46):vec3(.46+vMapUv.x,1.,.31-vMapUv.x*.38))*(-vMapUv.y);
            // Borrow a strip of real bark from the atlas stem. The
            // irregular channels run up the trunk, never around it.
            if(vMapUv.x<0.){
              float flake=sin(19.*(place.x+.71*place.z)+2.6*sin(4.*place.y));
              vec2 bark=vec2(.292+.006*flake,.592+.032*sin(place.y*4.2));
              sampledDiffuseColor.rgb*=.53+min(1.55,texture2D(map,bark).g*3.6);
            }
            diffuseColor.a=1.;
          }
        `:'#include <map_fragment>'}
        diffuseColor.rgb=diffuse*landscape(sampledDiffuseColor.rgb,${pine?'mix(.13,.97,step(.46,vMapUv.x))':'.96-.73*smoothstep(.72,.93,vMapUv.y)'});`);
      // Ease the opacity threshold on minified needles. Reject clear
      // atlas texels before they can mask a more distant branch.
      if(pine)shader.fragmentShader=shader.fragmentShader.replace(
        '#include <alphatest_fragment>',`
          // Cool light reaches under a bough, warm light grazes its tips.
          float exposure=needles.x-.5;
          diffuseColor.rgb*=1.+exposure*(vec3(.32,.28,.16)+conditions.x*vec3(.51,.42,.28));
          diffuseColor.a*=needles.y*(.84+.16*smoothstep(.27,.59,stand.x));
          if(diffuseColor.a<.045)discard;
          diffuseColor.a*=smoothstep(.045,.36,diffuseColor.a);`);
      shader.fragmentShader=shader.fragmentShader.replace(
        '#include <fog_fragment>',`
        vec3 veil=fogColor*mix(vec3(.82,.91,1.01),vec3(1.025,1.012,1.),air.y);
        gl_FragColor.rgb=mix(gl_FragColor.rgb,veil,air.x);
        ${lowMist}
        ${pine?'':`
          // Damp joints darken below the treeline. Break up the green on
          // outward-facing ledges, keeping holes in the silhouette clear.
          vec2 face=vec2(place.x-.68*place.z,place.y);
          float bed=layer(face*vec2(2.8,3.4)+sampledDiffuseColor.rg*3.1);
          float fissure=smoothstep(.14,.48,bed)*smoothstep(.24,.87,stand.x);
          gl_FragColor.rgb*=1.-fissure*(.067+.19*conditions.z)*(1.-density);
          gl_FragColor.rgb=mix(gl_FragColor.rgb,gl_FragColor.rgb*vec3(.87,1.014,.85),fissure*(1.-conditions.w)*(1.-density));
          // A broken mineral grain follows the joints on the near bank.
          // Filter it away before a line shrinks below one pixel.
          float detail=(1.-smoothstep(.018,.081,length(fwidth(face))))*(1.-density);
          float fleck=texture2D(grain,face*vec2(.226,.153)+.012*bed).g-.5;
          float line=abs(fract(face.x*1.68-.37*face.y+.31*bed+.19*fleck)-.5);
          float split=(1.-smoothstep(.013,.087,line))*smoothstep(.09,.28,bed);
          gl_FragColor.rgb*=1.+detail*(.22*fleck-.24*split*(1.-conditions.w));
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
  // Let the upper saddle open to the light on just one bank. Keep the
  // shoulder's pine anchored to the altered crest, clear of the cascade.
  outcrop(land,granite,18.8,8.95,-16.6,24.4,28,-.91,1.55,false,
    ridge(-1.19,-1.34,-.74,[.74,.85,7.5,.24,true,true]));
  // Peaks behind the house, with the high ledges kept behind the rear wall.
  outcrop(land,granite,18.6,7.85,17,21,32,-2.72,3.2,true,
    ridge(-3.1,1.1,.67,[.58,.75,7.7,-.34,false,false]));
  outcrop(land,granite,1.3,14.6,15.9,24,41,Math.PI,3.8,false,ridge(2.1,1.15,-.72));
  outcrop(land,granite,-12.2,17,14.2,16,39,-2.94,3.1,true,ridge(-2.1,1.2,.49));
  // The foundation extends underneath the floor and down into the mist.
  outcrop(land,granite,8.1,3.21,3.3,11.2,21,-2.41,1.5,true,
    ridge(-1.35,.76,-.37,[.77,.84,4.76,.19,true,true]));
  outcrop(land,granite,-7.25,-2.88,2.56,11,16,-2.84,2.3,true);
  outcrop(land,granite,-12.2,.65,7.4,18,29,Math.PI,3.1);
  // Step the lower shoulder back from the rear eave. A rooted pine
  // closes the gap beside the gable without crossing the approach.
  outcrop(land,granite,-2,6.74,11.28,17,30,-2.94,1.7,true,
    ridge(-1.45,-.76,.39,[.29,.85,4.86,.36,false,true]));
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
  // Keep the far sprays behind the return of the wider landing rail.
  grove(land,pines,-6.35,-1.72,5.32,2.16,-1.84,true,true);
  grove(land,pines,-5.85,-1.5,4.99,1.51,-2.2,true);
  grove(land,pines,-7.72,-1.71,5.1,2.59,-1.94,true);
  grove(land,pines,6.16,-2.65,1.48,5.15,-2.69);

  // Turn the trunk towards the approach so that it stays in view as
  // the eye passes the rock. The roots tuck into the near buttress.
  grove(land,pines,-6.64,-3.48,.03,4.29,-1.81,false,true,.43);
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
  for(const part of land.children){
    part.renderOrder=part.material===granite?-2:-1;
    trimBank(part);
  }
  return (light,t,e,k)=>{
    if(!e.paused)breeze.value.set(t,breeze.value.y+((e.gust??e.wind)-breeze.value.y)*k);
    granite.color.copy(light).multiplyScalar(.99);
    pines.color.copy(light);
  };
}
