import * as T from 'three';
import {wallLight} from '../interior/lighting.mjs';
import {box,glow,group,mesh,post,surface,PI} from '../core/studio.js';
import {doorZ} from './grid.js';

// The chain and shade share a pivot. Gravity sets the natural period,
// the shorter silk knot responds to the acceleration of its attachment.
function hangingLamp(length){
  const frequency=Math.sqrt(9.81/length);
  let velocity=0,rate=0;
  return {angle:0,tail:0,step(dt,wind){
    const h=Math.min(dt,.06);
    const force=frequency*(frequency*(.046*wind*Math.abs(wind)-this.angle)-1.19*velocity);
    velocity+=force*h;
    this.angle+=velocity*h;
    rate+=h*(85*(.13*wind-this.angle-this.tail)-8*rate-force*length/.115);
    this.tail+=rate*h;
  }};
}

// Lined silk. The lining scatters ink edges in transmitted light and the
// shadow of the frame deepens towards each folded seam. No alpha sorting.
function sconces(house,model,silk,timber,trim){
  const cloth=surface(0xf5ebd6,{map:silk,emissive:0xffc581,roughness:.98});
  cloth.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
      vec3 fibre=texture2D(map,vMapUv).rgb;
      vec2 leaf=vec2(fract(vMapUv.x*7.),vMapUv.y);
      vec2 d=abs(leaf-.5);
      vec2 seam=smoothstep(vec2(.32,.35),vec2(.51),d);
      float core=1./(1.+dot(d*d,vec2(1.42,4.6)));
      float fold=(1.-.39*seam.x)*(1.-.48*seam.y);
      // Warp and weft become visible only close enough to resolve them.
      vec2 yarn=leaf*vec2(134.,266.);
      vec2 grain=cos(6.283*yarn)*(1.-smoothstep(.18,.49,fwidth(yarn)));
      vec3 lined=mix(vec3(.95,.89,.755),fibre,.58)*(1.+dot(grain,vec2(.034,.026)));
      diffuseColor.rgb*=lined*(.7+.3*fold);
      totalEmissiveRadiance*=lined*fold*mix(vec3(.38,.26,.18),vec3(1.26,1.21,1.09),core);
    `);
  };
  const [x,y,z]=wallLight;
  for(const s of [-1,1]){
    const root=group(house,x*s,y,z);
    root.name='wall';
    root.rotation.y=-s*PI/2;
    for(const [key,material] of [['Wood',timber],['Bronze',trim],['Silk',cloth]]){
      mesh(root,model.getObjectByName(key+'_wall').geometry,material);
    }
  }
  return cloth;
}

export function lanterns(house,m,soft,{lanterns,silk,elm,bronze,wood}){
  const light=surface(0xe3e4dd,{map:silk,emissiveMap:silk,emissive:0xffbf76,roughness:.96});
  // Light transmitted through the silk falls off at both collars.
  // Keep this separate from the ink and fibre colour seen in daylight.
  light.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <emissivemap_fragment>',`
      #include <emissivemap_fragment>
      float core=1.-smoothstep(.04,.55,abs(vEmissiveMapUv.y-.46));
      totalEmissiveRadiance*=mix(vec3(.52,.32,.22),vec3(1.),core);
    `);
  };
  const timber=surface(0xfad0a5,{vertexColors:true,map:wood,normalMap:elm,roughness:.63});
  const trim=surface(0xb78242,{vertexColors:true,normalMap:bronze,metalness:.56,roughness:.5});
  // These are the same packed reliefs as the joinery. B is pore height,
  // not a signed normal Z. Reading it as Z flips highlights on fine ribs.
  for(const finish of [timber,trim])finish.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_maps>',`
      vec3 relief=texture2D(normalMap,vNormalMapUv).xyz;
      normal=normalize(tbn*vec3((relief.xy*2.-1.)*normalScale,1.));
      roughnessFactor=clamp(roughnessFactor+.16*(.5-relief.z),.38,.82);
    `);
  };
  const chain=surface(0x705237,{metalness:.59,roughness:.51});
  const cord=surface(0xffffff,{vertexColors:true,roughness:.93});
  const lining=sconces(house,lanterns,silk,timber,trim);
  timber.normalScale.setScalar(.38);
  trim.normalScale.setScalar(.27);
  const rigs=[];
  // Each elevation faces a different pair of paintings towards the path.
  for(const [x,y,z,face] of [[-5.042,2.32,doorZ-1.28,0],[-5.042,2.32,doorZ+1.28,1],
    [3,3.12,-.45,4],[-3,3.12,-.45,5]]){
    const gate=x< -4,front=z<0;
    const hook=gate?4.016:4.04;
    if(front)box(house,m.externalOak,x,4.092,-.425,.156,.104,.31,.006);
    post(house,m.brass,x,hook-.012,z,.041,.023,.026,12);
    // Cant the pair towards the middle of the bridge. The offset bearing
    // is housed in a projecting block under the gable tie.
    if(gate){
      // A small stepped cheek let into the tie, pinned on either side
      // of the bronze ferrule. Keep the swing centre at the first link.
      box(house,m.externalOak,-4.988,hook+.022,z,.23,.047,.17,.006);
      box(house,m.exterior,-4.962,hook+.054,z,.216,.035,.192,.005);
      for(const side of [-1,1])
        post(house,m.brass,x,hook-.002,z+side*.059,.009,.007,.008,8);
    }
    const yaw=(gate?-PI/2+(face?-.28:.28):PI)-face*PI/3;
    mesh(house,new T.TorusGeometry(.014,.004,6,14),m.brass,x,hook-.031,z).rotation.y=yaw;
    const pivot=group(house,x,hook-.039,z);
    const length=pivot.position.y-y;
    pivot.name='Lantern'+rigs.length;
    const mount=group(pivot,0,.039);
    mount.rotation.y=yaw;
    const shade=group(mount,0,y-hook);
    if(front)shade.scale.setScalar(.78);
    const part=(name,mat,parent=shade)=>mesh(parent,lanterns.getObjectByName(name).geometry,mat);
    part(gate?'Chain_gate':'Chain_window',chain,mount);
    part('Wood',timber);
    part('Bronze',trim);
    part('Silk',light);
    if(gate)part('Inlay',trim);
    const knot=group(shade,0,-.277);
    part('Knot',cord,knot);
    const halo=glow(shade,soft,0,0,0,1.16,0);
    // Resolve world-space wind in the rotated shade's local coordinates.
    // The wall shelters the normal component of the cross-breeze.
    const rx=gate?.93:.31,rz=gate?.4:1;
    rigs.push({pivot,knot,gate,halo,swing:hangingLamp(length),rx,rz,
      dx:rx*Math.cos(yaw)-rz*Math.sin(yaw),dz:rz*Math.cos(yaw)+rx*Math.sin(yaw)});
  }
  return (hidden,t,wind,dt)=>{
    const {y:level,z:rain,w:snow}=m.weather;
    const power=T.MathUtils.smoothstep(level,.14,.96);
    light.emissiveIntensity=.9*power;
    const indoor=T.MathUtils.smoothstep(level,.22,.98);
    lining.emissiveIntensity=1.09*indoor;
    timber.emissive.setRGB(.043,.012,.003).multiplyScalar(power);
    trim.emissive.setRGB(.11,.042,.009).multiplyScalar(power);
    for(let i=0;i<rigs.length;i++){
      const {pivot,knot,gate,halo,swing,rx,rz,dx,dz}=rigs[i];
      pivot.visible=!gate||!hidden;
      halo.material.opacity=power*(.18+.12*rain+.08*snow);
      swing.step(dt,wind*(1+.09*Math.sin(t*1.34+i)));
      pivot.rotation.set(rx*swing.angle,0,rz*swing.angle);
      knot.rotation.set(dx*swing.tail,0,dz*swing.tail);
    }
    return indoor;
  };
}
