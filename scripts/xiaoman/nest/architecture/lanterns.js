import * as T from 'three';
import {box,glow,group,mesh,post,surface,PI} from '../core/studio.js';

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
  const chain=surface(0x705237,{metalness:.59,roughness:.51});
  const cord=surface(0xffffff,{vertexColors:true,roughness:.93});
  const cane=surface(0x94512d,{emissive:0x331705,roughness:.55});
  timber.normalScale.setScalar(.38);
  trim.normalScale.setScalar(.27);
  const rigs=[];
  // Each elevation faces a different pair of paintings towards the path.
  for(const [x,y,z,face] of [[-5.042,2.32,1.52,0],[-5.042,2.32,4.08,1],
    [3,3.12,-.45,4],[-3,3.12,-.45,5],[2.65,2.69,5.58,0]]){
    const gate=x< -4,front=z<0,indoor=!gate&&!front;
    const hook=gate?4.016:front?4.04:3.681;
    if(front)box(house,m.externalOak,x,4.092,-.425,.156,.104,.31,.006);
    post(house,m.brass,x,hook-.012,z,.041,.023,.026,12);
    // Cant the pair towards the middle of the bridge. The offset bearing
    // is housed in a projecting block under the gable tie.
    if(gate)box(house,m.externalOak,-5.005,hook+.017,z,.19,.038,.147,.006);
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
    part(gate?'Chain_gate':front?'Chain_window':'Chain_study',chain,mount);
    part(indoor?'Cane':'Wood',indoor?cane:timber);
    part(indoor?'Bronze_study':'Bronze',trim);
    part(indoor?'Plain':'Silk',light);
    let knot;
    if(!indoor){
      if(gate)part('Inlay',trim);
      knot=group(shade,0,-.277);
      part('Knot',cord,knot);
    }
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
    cane.emissiveIntensity=power;
    timber.emissive.setRGB(.043,.012,.003).multiplyScalar(power);
    trim.emissive.setRGB(.11,.042,.009).multiplyScalar(power);
    for(let i=0;i<rigs.length;i++){
      const {pivot,knot,gate,halo,swing,rx,rz,dx,dz}=rigs[i];
      pivot.visible=!gate||!hidden;
      halo.material.opacity=power*(.18+.12*rain+.08*snow);
      if(!knot)continue;
      swing.step(dt,wind*(1+.09*Math.sin(t*1.34+i)));
      pivot.rotation.set(rx*swing.angle,0,rz*swing.angle);
      knot.rotation.set(dx*swing.tail,0,dz*swing.tail);
    }
    return power;
  };
}
