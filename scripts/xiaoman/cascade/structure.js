import {polished} from './timber.js';
import * as T from 'three';
import {box,beam,group,post,random} from './studio.js';
import {piers,trestle} from './bedrock.js';

// Split stone bearing with a timber shoe. The tail of the stone is let
// into the shelf so the diagonal terminates on a level seat.
function socket(p,m,x,y,z,width){
  box(p,m.sill,x,y-.27,z+.29,width,.296,.97,.018);
  box(p,m.sill,x,y-.465,z+.39,width*.83,.114,.74,.009);
  box(p,m.externalOak,x,y-.056,z+.026,width*.76,.136,.41,.008);
  box(p,m.brass,x,y-.06,z-.175,width*.33,.112,.024);
}

export function footing(house,m){
  const p=group(house);
  // Granite piers continue down into the bedrock, behind the cantilever.
  for(const x of piers){
    box(p,m.externalOak,x,-.5,2,.29,.28,5);
    for(const z of [2.24,6.66]){
      box(p,m.sill,x,-.947,z,.722,.38,.842);
      box(p,m.sill,x,-.666,z,.84,.18,.98,.025);
      box(p,m.sill,x,-.49,z,.55,.17,.63,.013);
    }
    box(p,m.exterior,x,-.675,-.165,.323,.098,.655);
    box(p,m.externalOak,x,-.775,-.075,.244,.113,.434);
    socket(p,m,x,-2.26,1.014,.73);
    beam(p,m.externalOak,[x,-.55,-.21],[x,-2.26,1.014],.244);
    beam(p,m.exterior,[x,-.55,.96],[x,-1.49,.463],.136);
    box(p,m.externalOak,x,-1.49,.463,.293,.139,.256);
    box(p,m.brass,x,-.493,-.287,.31,.287,.062);
  }
  // Continuous front binding and short joists support the outer bay.
  box(p,m.externalOak,0,-.456,-.37,9.45,.209,.205);
  for(let i=-5;i<=5;i++){
    const x=i*.845;
    box(p,m.exterior,x,-.459,-.148,.129,.149,.714);
    box(p,m.externalOak,x,-.462,-.513,.147,.157,.035);
  }
  return p;
}

export function bridge(house,m){
  const p=group(house,-1),rand=random(90);
  for(let i=0;i<66;i++){
    const x=-4.078-i*.246;
    const board=box(p,m.walk,x,-.065+rand()*.002,2.8,.238+rand()*.004,.13,1.98,.005);
    const pos=board.geometry.attributes.position,tones=[],base=.76+rand()*.34;
    for(let j=0;j<pos.count;j++){
      const wear=1-Math.min(1,Math.abs(pos.getZ(j))/.82);
      const v=base*(.84+.16*pos.getY(j)/.065)*(.94+.23*wear);
      tones.push(v,v,v);
    }
    board.geometry.setAttribute('color',new T.Float32BufferAttribute(tones,3));
    for(const side of [-1,1])post(p,m.brass,x,.001,2.8+.703*side,.014,.014,.005,8);
  }
  for(const s of [-1,1]){
    const z=2.8+s*.87;
    box(p,m.externalOak,-11.74,-.21,z,16.28,.19,.178);
    polished(box(p,m.exterior,-11.9,.795,z,15.89,.08,.085,.011));
    box(p,m.exterior,-11.9,.31,z,15.89,.07,.064,.006);
    box(p,m.externalOak,-11.9,.728,z,15.89,.044,.062);
    for(let i=0;i<=12;i++){
      const x=trestle(i)-p.position.x;
      box(p,m.exterior,x,.32,z,.119,1.18,.119,.005);
      box(p,m.externalOak,x,.066,z,.154,.13,.154,.006);
      box(p,m.brass,x,.896,z,.153,.036,.153,.006);
      post(p,m.brass,x,.937,z,.057,.092,.046,4).rotation.y=Math.PI/4;
      for(const h of [.33,.718])box(p,m.externalOak,x,h,z,.134,.053,.135,.005);
      for(const h of [.31,.795]){
        const bolt=post(p,m.brass,x,h,z-s*.061,.014,.014,.009,8);
        bolt.rotation.x=Math.PI/2;
      }
      if(i<12){
        // A recessed rail with two mitred knee braces per bay.
        beam(p,m.externalOak,[x-.057,.476,z],[x-.282,.71,z],.043,.046);
        beam(p,m.externalOak,[x-1.258,.476,z],[x-1.033,.71,z],.043,.046);
      }
      if(i%2&&s===-1){
        beam(p,m.externalOak,[x,-.19,1.93],[x,-2.54,4.01],.19);
        box(p,m.externalOak,x,-.31,2.8,.182,.21,2.13);
        socket(p,m,x,-2.54,4.01,.61);
      }
    }
  }
  return p;
}
