import {tieLength} from '../model/pleat.mjs';
import {ramp,sin} from '../model/geometry.mjs';
import {follow} from './motion.mjs';

// Work in bind space before skinning. Each vane swings around its own
// quill, with less travel for the coverts. Rest data stays immutable.
export function drape(model) {
  const feathers=model.getObjectByName('Wings');
  const cloth=model.getObjectByName('Kerchief');
  const {position:wing,normal,uv}=feathers.geometry.attributes;
  const scarf=cloth.geometry.attributes.position;
  const silk=wing.clone(),rest=normal.clone(),linen=scarf.clone();
  const vanes=feathers.userData.vanes.map(([a,b,row,index])=>({
    a,b,row,index,d:Math.sign(silk.getX(a)),amount:0,
    bend:Float32Array.from({length:b-a},(_,k)=>uv.getY(a+k)**1.7)
  }));
  const {collarCount,ties}=cloth.userData;
  const ends=ties.map(([a,b],index)=>({
    a,b,side:Math.sign(linen.getX(b-1)),speed:10+index*1.5,lag:0,
    freedom:Float32Array.from({length:b-a},(_,i)=>ramp(.17,.98,tieLength(cloth,a+i)))
  }));
  let flutter=0,lead=0,turnLag=0;
  return (dt,spread,lag,breath,load,phase,turn,look)=>{
    for(const f of vanes) {
      const {a,b,row,index,d,bend}=f;
      const strain=lag[0]-lag[2]+.045*load*sin(phase+d*1.57);
      f.amount=follow(f.amount,spread+.74*strain,10+5*row+index,dt);
      const opening=(1-.27*row)*f.amount;
      const angle=opening*(.462-.054*index);
      const c=Math.cos(angle)-1,s=sin(angle);
      const drag=.093*(f.amount-spread)+strain*.18;
      for(let i=a;i<b;i++) {
        const x=silk.getX(i),y=silk.getY(i),z=silk.getZ(i);
        const dx=d*x-.45,dz=z-.51;
        const reach=bend[i-a];
        wing.setXYZ(i,x+d*(c*dx-s*dz)*reach,y+(drag-.024*opening*index)*reach,
          z+(s*dx+c*dz)*reach);
        const nx=d*rest.getX(i),nz=rest.getZ(i);
        // Rotate the shading frame with the bent surface.
        normal.setXYZ(i,d*(nx+reach*(c*nx-s*nz)),rest.getY(i),nz+reach*(s*nx+c*nz));
      }
    }
    wing.needsUpdate=normal.needsUpdate=true;
    // Anchor the nape. The front fold rides the chest and the two
    // ends trail the turn, with a small independent curl at each tip.
    flutter=follow(flutter,lag[1]+.044*load*sin(phase),9,dt);
    for(let i=0;i<collarCount;i++){
      const x=linen.getX(i),y=linen.getY(i),z=linen.getZ(i);
      const loose=ramp(1.56,1.11,y);
      scarf.setXYZ(i,x+loose*lag[2]*.22,y+.04*loose*flutter,
        z+loose*(.018+.19*lag[1]+.007*breath));
    }
    // Follow the change in direction, with the tucked part fixed.
    // The outside end lifts a little higher as the torso rotates.
    lead=follow(lead,look,19,dt);
    turnLag=follow(turnLag,.031*turn+.21*(look-lead),15,dt);
    for(const end of ends){
      const {a,b,freedom,side}=end;
      end.lag=follow(end.lag,turnLag+.14*flutter,end.speed,dt);
      const lift=.009*breath+.32*Math.abs(flutter)+.032*spread;
      for(let i=a;i<b;i++) {
        const x=linen.getX(i),y=linen.getY(i),z=linen.getZ(i);
        const free=freedom[i-a];
        const drift=turnLag+(end.lag-turnLag)*free+.014*load*sin(phase+5*x);
        const curl=lift+.16*Math.abs(drift)+.13*side*drift;
        scarf.setXYZ(i,x+free*drift,y+free*curl,z+free*side*drift*.31);
      }
    }
    scarf.needsUpdate=true;
  };
}
