import * as T from 'three';
import {part,vec,blend,PI,ramp,sin} from './geometry.mjs';
import {moods} from './feeling.mjs';

// Every expression samples the same curves in the same order. A shape key
// changes the aperture, not the scale of the entire eye or the skull.
const eyes={
  // upper lid, lower lid, base, outer lift, brow height, brow slope
  Calm:      [.319,-.127,2.202,.043,2.65, .002],
  Happy:     [.143, .137,2.242,.038,2.636, .04],
  Curious:   [.348,-.121,2.2,.052,2.692, .028],
  Shy:       [.158,-.084,2.215,.032,2.608,-.086],
  Drowsy:    [.088,-.088,2.219,-.041,2.583,-.039],
  Surprised: [.351,-.12, 2.216,.054,2.739, .022],
  Sad:       [.234,-.114,2.239,-.043,2.643,-.15],
  Blink:     [-.043,-.049,2.269,.031,2.641,0]
};

function eye(group,d,name,project) {
  const side=d===1?'R':'L';
  const iris=part(group,'Jade'+side,.45);
  const lash=part(group,'Lashes'+side);
  const [upper,lower,y0,tilt,brow,slope]=eyes[name];
  const arch=t=>t<=0||t>=1?0:sin(PI*t)**.61;
  const x=t=>.181+.531*t;
  const open=ramp(.008,.366,upper-lower);
  // Lower the inner corner, keep a shallow lower rim, and turn it
  // upwards only at the outer lash. Closed poses retain a shared arc.
  const corner=t=>y0+tilt*t+open*(-.042+.018*t);
  const top=t=>corner(t)+(upper+open*(.024+.036*(t-.5)))*arch(t);
  const base=t=>{
    const rim=y0-.042+.021*sin(PI*t)+.68*(lower+.127)*arch(t)
      +(tilt+.018)*t**4-.046*sin(PI*t**3);
    return (y0+tilt*t+lower*arch(t))*(1-open)+rim*open;
  };
  const attach=(a,b,offset=.03)=>[d*a,b,project(a,b)+offset];
  iris.grid(32,16,(t,f)=>{
    const y=base(t)+(top(t)-base(t))*f;
    const p=vec(...attach(x(t),y,.013+.060*open*arch(t)*sin(f*PI)));
    return [p,0xffffff,undefined,[t,(2.59-y)/.48]];
  },false,d<0);
  const outline=(curve,h)=>Array.from({length:23},(_,i)=>attach(x(i/22),curve(i/22),h));
  lash.sweep(outline(top,.031),t=>{
    const width=(.011+.071*ramp(.047,.728,t))*(.67+.33*open)*ramp(1,.91,t)**.45;
    return [width,width*.63];
  },[0,0,1],0x2a1c25,30,8);
  // Each flick travels with the outer third of the upper lid.
  for(const [t,lift,w] of [[.602,.096,.038],[.754,.039,.057]]) {
    const a=x(t),b=top(t);
    lash.lock([attach(a,b),attach(a+.077,b-.021),attach(a+.156,b+.004),
      attach(a+.245,b+lift+.033*(1-open))],w*(.72+.28*open),.027,[0,0,1],0x291b24,10,6);
  }
  const level=brow+(name==='Curious'?d*.031:0);
  lash.line([attach(.272,level-.035-slope*.5),attach(.401,level+.006),attach(.543,level-.011+slope*.5)],
    t=>.013*sin(t*PI),[0,0,1],0xd29677,12,6);
  lash.line(outline(base,.017),t=>(.004+.009*t)*arch(t),[0,0,1],0x55303a,16,5);
  iris.finish();
  lash.finish();
}

const lips={
  // half width, opening, smile, tongue
  Calm:[.094,.149,.047,.66], Happy:[.125,.168,.071,.59],
  Curious:[.066,.077,.027,.23], Shy:[.082,.011,.032,.02],
  Drowsy:[.074,.052,.005,.1], Surprised:[.063,.119,-.006,.03],
  Sad:[.089,.012,-.065,.01]
};
function mouth(group,name,project) {
  const mesh=part(group,'ExpressionMouth',.61);
  const [w,h,lift,amount]=lips[name]||lips.Calm;
  const round=name==='Surprised';
  const contour=t=>round?2.003+.057*Math.sqrt(Math.max(0,1-t*t)):2.081-.031*sin(Math.min(1,t)*PI*.58)+lift*Math.max(0,t-1);
  const attach=(x,y,z)=>[x,y,project(Math.abs(x),y)+z];
  // A curved inner lip hugs the muzzle. The tongue sits within its rim.
  mesh.grid(18,10,(a,f)=>{
    const t=a*2-1,x=t*w,arc=a===0||a===1?0:sin(PI*a)**.64;
    const rim=contour(Math.abs(t));
    const floor=round?rim-h*Math.sqrt(1-t*t):h<.06?rim-h*arc:contour(1)-(h-.022)*arc;
    const y=rim+(floor-rim)*f;
    const shade=blend(0x371e24,0xa1322e,ramp(0,.34,f)*ramp(.99,.64,f));
    return [vec(...attach(x,y,.015+.008*arc*sin(f*PI))),shade];
  },false,true);
  mesh.grid(14,6,(a,f)=>{
    const t=(a*2-1)*.832,x=t*w;
    const arc=sin(PI*(t+1)/2)**.64;
    const tongue=a===0||a===1?0:sin(PI*a)**.57;
    const y=contour(1)-Math.max(.008,h-.022)*arc*(.867-tongue*amount*f);
    return [vec(...attach(x,y,amount>.09?.03:.003)),blend(0xffb593,0xfa8469,f)];
  },false,false);
  for(const d of [-1,1]){
    const ridge=Array.from({length:10},(_,i)=>{
      const t=i/9*(round?1:1.68);
      return attach(w*t*d,contour(t),.03);
    });
    mesh.line(ridge,t=>.01+.004*sin(PI*t),[0,0,1],0x371e24,12,6);
  }
  mesh.finish();
}

export function features(model,project) {
  const shapes=['Calm',...moods,'Blink'].map(name=>{
    const group=new T.Group();
    for(const side of [-1,1]) eye(group,side,name,project);
    mouth(group,name,project);
    return {group,name};
  });
  const base=shapes.shift().group;
  for(const mesh of [...base.children]) {
    const g=mesh.geometry;
    g.morphTargetsRelative=true;
    for(const key of ['position','normal']) {
      const ref=g.attributes[key];
      g.morphAttributes[key]=shapes.map(({group,name})=>{
        const attr=group.getObjectByName(mesh.name).geometry.attributes[key].clone();
        if(attr.count!==ref.count) throw Error(name+' topology changed for '+mesh.name);
        attr.name=name;
        for(let i=0;i<attr.array.length;i++) attr.array[i]-=ref.array[i];
        return attr;
      });
    }
    model.add(mesh);
  }
}
