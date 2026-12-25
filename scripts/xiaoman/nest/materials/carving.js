import * as T from 'three';
import {box,mesh,surface,PI} from '../core/studio.js';
import {roomLights} from '../lighting/daylight.js';

// Maximum rise above the stock, in mm. The landscape at the door is
// deeply cut. Finer planes lead towards the clouds below the scroll.
const depths=[3.8,4.25,4.1,3.65,2.35,2.05, 2.7,3.15,2.8,3.45,2.15,2.9,3.55,3.35,2.5,3.1,
  1.85,2.25,2.65,4.35,1.25,3.05, 1.95,2.45,2.55,1.8,1.9,1.65,2.6,2.3, 1.45,1.8];
// The slender friezes, reveal and sill share motifs, not the panel stock.
const borderDepths={20:1.9,27:1.35,30:2,31:1.8};

function carvingMaterial(m,plate,door){
  plate.channel=1;
  const mat=surface(door?0xffd1af:0xf6dac0,{
    map:m.wood.map,normalMap:m.wood.normalMap,roughness:.58,
    bumpMap:plate,displacementMap:plate,displacementScale:door?.008:.003
  });
  mat.customProgramCacheKey=()=>'carved-elm';
  mat.onBeforeCompile=shader=>{
    // Local dimensions are independent of the two texture spaces. The
    // boundary fade returns the cutting tool to zero under the moulding.
    shader.vertexShader='attribute vec4 cut; varying vec4 carving;\n'+shader.vertexShader.replace(
      '#include <displacementmap_vertex>',`carving=cut;
      float stock=smoothstep(0.,.022,min(cut.x,cut.y));
      transformed+=objectNormal*stock*cut.z*textureLod(displacementMap,vDisplacementMapUv,2.).r;`);
    shader.fragmentShader='varying vec4 carving;\n'+shader.fragmentShader.replace(
      '#include <lights_fragment_begin>',roomLights
    ).replace(
      '#include <roughnessmap_fragment>',`
        float edge=min(carving.x,carving.y);
        float fade=smoothstep(.001,.024,edge);
        vec2 q=vBumpMapUv,texel=1./vec2(textureSize(bumpMap,0));
        vec2 dx=vec2(texel.x,0.),dy=vec2(0.,texel.y);
        float h=texture2D(bumpMap,q).r;
        vec4 taps=vec4(texture2D(bumpMap,q-dx).r,texture2D(bumpMap,q+dx).r,
                       texture2D(bumpMap,q-dy).r,texture2D(bumpMap,q+dy).r);
        float hollow=clamp(dot(taps,vec4(.25))-h,-.22,.22);
        // A coarser footprint picks up shadow in the valleys between
        // ridges. Use the same mip bias at every distance and fade the
        // tool marks before a single stroke shrinks below one pixel.
        vec2 footprint=fwidth(q)/texel;
        float detail=1.-smoothstep(1.2,5.,max(footprint.x,footprint.y));
        float well=texture2D(bumpMap,q,2.).r-h;
        float valley=fade*detail*clamp(2.9*well+1.8*hollow,0.,1.);
        float crest=fade*detail*clamp(-2.5*well-2.*hollow,0.,1.);
        float polish=fade*smoothstep(.07,.78,h);
        float relief=fade*sqrt(carving.z*250.);
        // Follow the tool slope. Old wax fills the hollows and the
        // exposed bevel catches a narrow, broken sheen along the grain.
        vec2 slope=taps.xz-taps.yw;
        float bevel=detail*relief*smoothstep(.04,.32,length(slope));
        float wear=bevel*smoothstep(.04,.47,h+.11*crest-.18*valley);
        float roughnessFactor=clamp(roughness+.071-.14*polish+.13*valley-.09*crest-.068*wear,.31,.84);
        // Dark shellac remains deep in the cuts. On the exposed ridges
        // it is rubbed back to the honey colour of the timber. Compress
        // the coarse bands so they don't obscure fine leaves at a distance.
        vec3 timber=mix(vec3(.084,.025,.011),diffuseColor.rgb,.36);
        float grey=dot(timber,vec3(.26,.65,.09));
        diffuseColor.rgb=mix(timber,vec3(grey),.19);
        // The sill and window are continuous bands. Their motif repeats
        // have no vertical stiles and must not receive a joint shadow.
        float rim=carving.w==0.?edge:carving.y;
        diffuseColor.rgb*=mix(.53,1.,smoothstep(0.,.032,rim));
        diffuseColor.rgb*=clamp(.72+relief*(h*1.34-2.1*hollow),.36,2.55);
        diffuseColor.rgb+=vec3(.029,.012,.004)*polish;
        diffuseColor.rgb*=1.-.39*valley+vec3(.31,.23,.14)*crest;
        diffuseColor.rgb+=vec3(.009,.004,.001)*wear;`
    ).replace('#include <normal_fragment_maps>',`
        // Differentiate in atlas texels, not screen pixels. Mip filtering
        // softens the cut as it recedes while keeping the underlying grain.
        vec2 grain=texture2D(normalMap,vNormalMapUv).xy*2.-1.;
        vec2 tool=slope*relief*mix(1.25,2.18,detail);
        if(carving.w<0.)tool.x=-tool.x;
        normal=normalize(tbn*vec3((.39+.13*bevel)*grain+tool,1.));`);
  };
  return mat;
}

export function carvings(m,maps){
  const sheets=[maps.valleys,maps.sprigs,maps.portal].map((plate,i)=>carvingMaterial(m,plate,i===2));
  function insert(p,x,y,z,w,h,id,side=1,mirror=false){
    const door=id>=32,cols=door?2:4,tile=id%(cols*cols);
    const narrow=h<.15;
    const depth=door?8:narrow?borderDepths[id]:depths[id];
    const geometry=new T.PlaneGeometry(w,h,door?48:narrow?12:20,door?52:narrow?4:12);
    const {uv}=geometry.attributes,plate=uv.clone(),cut=[];
    const start=narrow?x/1.58:id*.381966;
    const inset=door?.001:.009;
    // w encodes a continuous border (+1) or its mirrored return (-1).
    const border=narrow?(mirror?-1:1):0;
    for(let i=0;i<uv.count;i++){
      const u=uv.getX(i),v=uv.getY(i);
      plate.setXY(i,(tile%cols+inset+(mirror?1-u:u)*(1-2*inset))/cols,
        1-(Math.floor(tile/cols)+inset+(1-v)*(1-2*inset))/cols);
      uv.setXY(i,start+u*w/1.58,(narrow?.61:.284*id)+v*h/.89);
      cut.push(Math.min(u,1-u)*w,Math.min(v,1-v)*h,depth/1000,border);
    }
    geometry.setAttribute('uv1',plate);
    geometry.setAttribute('cut',new T.Float32BufferAttribute(cut,4));
    const piece=mesh(p,geometry,sheets[Math.floor(id/16)],x,y,z);
    if(side<0)piece.rotation.y=PI;
    return geometry;
  }

  function clouds(p,side){
    // Bend each cloud along the reveal. Clockwise U and radial V keep
    // the face winding and the grain tangent continuous around the rim.
    const count=36,radius=1.54,arc=2*PI/count,w=radius*arc;
    for(let j=0;j<count;j++){
      const g=insert(p,0,2.17,.171*side,w,.084,27,side);
      const {position,uv}=g.attributes;
      for(let i=0;i<position.count;i++){
        const a=j*arc-position.getX(i)/radius,r=radius+position.getY(i);
        uv.setXY(i,-a*6/(2*PI),.61+position.getY(i));
        position.setXYZ(i,r*Math.cos(a),r*Math.sin(a),0);
      }
    }
  }

  // A half-round wood bead with its ends buried in the adjoining rail.
  // Only the curved face is visible. Batch it with the other timber.
  function bead(p,x,y,z,length,vertical){
    const g=new T.CylinderGeometry(.006,.006,length,8,1,true,-PI/2,PI);
    g.userData.handCut=true;
    const {uv}=g.attributes;
    for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getY(i)*length/1.85+x,uv.getX(i)*.02+y);
    const part=mesh(p,g,m.wood,x,y,z);
    if(!vertical)part.rotation.z=PI/2;
  }

  // The stiles sit proud of the panel. A second, lower bead closes the
  // shadow gap without putting another flat surface over the carving.
  function dado(p,x,y,z,width,id){
    const w=width-.028,h=.46;
    insert(p,x,y,z,w,h,id);
    for(const sign of [-1,1]){
      box(p,m.oak,x+sign*(width-.016)/2,y,z+.004,.016,.49,.035);
      box(p,m.oak,x,y+sign*.236,z+.004,width-.032,.022,.035);
      bead(p,x+sign*(w/2-.006),y,z+.001,.452,true);
      bead(p,x,y+sign*.22,z+.001,w-.012,false);
    }
  }
  return {insert,dado,clouds};
}
