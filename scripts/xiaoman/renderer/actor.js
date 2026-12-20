import {drape} from './finery.js';
import {vec,PI,ramp,sin,cos} from '../model/geometry.mjs';
import {postureRig,place,sample,upright,supportGoal} from '../model/postures.mjs';
import {expressionPainter} from './attention.js';
import {emote,moods,expression} from '../model/feeling.mjs';
import {journey,stride,reachGoal,follow,wrap,clamp} from './motion.mjs';

const pulse=(t,a,b,c,d)=>ramp(a,b,t)*ramp(d,c,t);
const random=(a,b)=>a+(b-a)*Math.random();
export const actions=['Yawn','Lick','Wash','Groom','Shake','Sneeze','Spread','Jump','Wave','Wink','Feed','Sniff','Listen','Shuffle'];
export const holds=['Stand','Sit','Lie','Stretch','Observe','Sleep','Curl'];
export const responses={Forehead:'Pet',Ears:'Listen',Cheek:'Nuzzle',Nose:'Sneeze',Wing:'Spread',Tail:'Swish',Paw:'Wave',Back:'Shake'};
const duration={Jump:1.2,Sneeze:1.33,Groom:3,Wash:2.65,Yawn:3.25,Feed:2.5,Shake:1.52,Wink:1.12};
const zero=()=>({x:0,y:0});
const relax=(a,b,k,dt)=>{for(const key of Object.keys(a)) a[key]=follow(a[key],b[key],k,dt)};
const noShot={paw:0,wink:0,eyes:0,nod:0,roll:0,ear:0,lids:0,joy:0,x:0,y:0};

export function resident(model) {
  const rig=postureRig(model),paint=expressionPainter(model).paint;
  // Shape the facial disc around the skull joint, leaving the muzzle
  // depth and the limb solver's world-space contact targets intact.
  rig.head.scale.set(1.087,1.016,1);
  for(const fringe of rig.fringe) fringe.scale.set(1.09,1.051,1.04);
  for(const leg of rig.legs) leg.toe.scale.x=1.085;
  for(const wing of rig.wings) wing.scale.set(1.123,1.123,1.065);
  const travel=model.getObjectByName('Travel');
  const mouth=model.getObjectByName('ExpressionMouth').geometry.attributes.position;
  const lips=mouth.clone();
  const dress=drape(model);
  const state={time:0,mode:'Stand',speed:1.15,mood:'Calm',route:null,loc:{x:0,z:0,yaw:-.48},
    target:null,head:zero(),eye:zero(),body:{...upright},idle:0,grab:0,height:0,lift:0,
    gesture:'',gait:null,weights:moods.map(()=>0),contacts:[],cradle:0,rig,travel};
  let start=state.body,age=4,next=4.3,glance=zero(),blinkTime=2.45,blink=-1,breath=0;
  let attentionLag=0,soften=0,pupil=1,previousIdle;
  let trailingLid=0,closure=0,curl=0,queue=[],gestures=[],jump=0,landing=0,floorSpeed=0,drop=0;
  const swish=new Float64Array(rig.tail.length);
  const lag=[0,0,0],gust=[0,0],previous={pitch:0,roll:0};
  function pose(name) {
    start=state.body;
    age=0;
    state.mode=name;
  }
  function interrupt() {
    queue=[];
    state.idle=0;
    state.route?.stop();
    for(const g of gestures) if(g.name!=='Jump') g.end??=g.t;
  }
  function act(name,side=1) {
    if(name==='Stop') {interrupt();if(!state.route) pose('Stand');return}
    if(holds.includes(name)) {
      interrupt();
      if(state.route||jump>0) queue.push(()=>pose(name));
      else pose(name);
      return;
    }
    state.idle=0;
    if(name==='Jump'&&gestures.some(g=>g.name==='Jump')) return;
    if(['Sleep','Curl'].includes(state.mode)&&name!=='Listen') pose('Lie');
    const begin=()=>gestures.push({name,t:0,side,length:(name==='Jump'&&state.jumpDuration)||duration[name]||1.92});
    if(name==='Jump'||(state.route&&['Wash','Wave','Lick','Groom','Feed','Shuffle'].includes(name))) {
      interrupt();
      pose('Stand');
      queue.push(begin);
    } else {
      for(const g of gestures) if(g.name!=='Jump') g.end??=g.t;
      begin();
    }
  }
  function segment(distance,angle) {
    state.route=journey(state.loc,distance,angle,state.speed);
  }
  function move(x,z,face,curve=0) {
    interrupt();
    pose('Stand');
    queue.push(()=>{
      const dx=x-state.loc.x,dz=z-state.loc.z,d=Math.hypot(dx,dz);
      const heading=d>.035?Math.atan2(dx,dz):state.loc.yaw;
      const a=wrap(heading-state.loc.yaw-curve/2);
      if(Math.abs(a)>.025) segment(0,a);
      if(d>.035) queue.push(()=>segment(curve?d*curve/(2*sin(curve/2)):d,curve));
      if(face!=null) queue.push(()=>{
        const b=wrap(face-state.loc.yaw);
        if(Math.abs(b)>.025) segment(0,b);
      });
    });
  }
  function turn(angle) {
    interrupt();pose('Stand');
    queue.push(()=>segment(0,angle));
  }
  function tick(dt,env,shot=noShot) {
    state.time+=dt;
    const t=state.time;
    age+=dt;
    if(!state.route&&!jump&&!state.lift&&(!queue.length||age>=1.65||(!start.fold&&!start.reach))) {
      while(queue.length&&!state.route) queue.shift()();
    }
    const path=state.route||env.path;
    const heading=state.loc.yaw;
    const frame=path?.advance(dt,state.speed);
    const turn=frame?clamp(wrap(frame.yaw-heading)/Math.max(dt,.001),-3,3):0;
    state.gait=frame;
    if(frame) {
      const {x,z,yaw}=frame;
      state.loc={x,z,yaw};
      if(frame.done) state.route=null;
    }
    const {mode,loc}=state;
    const sleep=['Sleep','Curl'].includes(mode);
    const calm=!(path||queue.length||state.grab||gestures.length);
    state.idle=calm?state.idle+dt:0;
    if(state.idle>next&&env.alive) {
      next=random(3.8,8.3);
      state.idle=0;
      let pick=Math.random();
      if(Math.abs(previousIdle-pick)<.15) pick=(pick+.43)%1;
      previousIdle=pick;
      if(sleep) act('Listen');
      else if(env.cold>.45&&mode==='Lie'&&pick>.64) pose('Curl');
      else if(env.temp>28&&pick>.72) act('Spread');
      else if(env.snow&&pick>.68&&mode==='Stand') act('Shuffle');
      else if(env.sky==='Rain'&&pick>.82) act('Shake');
      else if(env.trait==='foodie'&&pick<.16) act('Sniff');
      else if(pick<.51) glance={x:random(-.85,.85),y:random(-.49,.58)};
      else if(env.night&&pick>.93&&mode==='Lie') pose('Sleep');
      else act(pick<.7?'Listen':pick<.82?'Sniff':mode==='Stand'?'Shuffle':'Yawn',Math.random()<.5?-1:1);
    }
    if(env.alive&&calm&&!sleep&&env.scene!=='Finder'&&state.idle>.94&&state.idle<1.74){
      if(env.holo) glance={x:.62,y:-.19};
      else if(env.lamp&&env.cold>.24)glance={x:-.66,y:.31};
    }
    if(state.idle>1.78) glance=zero();
    if(t>=blinkTime) {
      blink=t;
      blinkTime=t+(Math.random()<.14?.36:random(2.55,5.21));
    }
    const body=sample(sleep?'Lie':mode,Math.min(age,3.5),start);
    const flightPose=env.flight;
    if(flightPose) {
      body.fold=flightPose.fold;
      body.settle=0;
    }
    if(mode==='Observe'&&age>3.5) body.look*=ramp(5,3.5,age);
    closure=follow(closure,+sleep,sleep?1.38:5.1,dt);
    curl=follow(curl,Number(mode==='Curl'),2.1,dt);
    const rest=closure*ramp(.24,.9,body.reach);
    body.nod*=.68+.32*rest;
    breath+=dt*(sleep?1.48:path?3.67:2.19+.18*sin(t*.81)+.013*(env.temp-18));
    body.breath=(sin(breath)+.13*sin(2*breath))*(1-.48*(frame?.load||0));
    body.sway=sin(.97*t+.43*sin(t*.61))*(1-rest*.74);
    state.body=body;
    const beat={};
    let side=1,flick=0;
    jump=0;
    for(const g of gestures) {
      g.t+=dt;
      const q=g.t/g.length;
      const amount=pulse(q,0,.24,.62,1)*(g.end==null?1:ramp(.35,0,g.t-g.end));
      // Preserve the outgoing phase if a flick is repeated mid-stroke.
      if(g.name==='Swish')flick+=amount*sin(g.t*8.38);
      else beat[g.name]=Math.max(beat[g.name]||0,amount);
      if(g.name==='Jump') jump=q;
      side=g.side;
    }
    state.jumpProgress=jump;
    gestures=gestures.filter(g=>g.t<g.length&&(g.end==null||g.t-g.end<.35));
    state.gesture=gestures.at(-1)?.name||'';
    const {Feed=0,Yawn=0,Listen=0,Shake=0,Sniff=0,Lick=0,Wash=0,Groom=0,Pet=0,Nuzzle=0,
      Wave=0,Wink=0,Sneeze=0,Spread=0,Shuffle=0}=beat;
    const sneeze=gestures.find(g=>g.name==='Sneeze')?.t||0;
    const sneezeKick=pulse(sneeze,.44,.53,.57,.87);
    const load=frame?.load||0;
    const target=state.target||glance;
    const focusChange=Math.min(1,Math.hypot(target.x-state.eye.x,target.y-state.eye.y));
    attentionLag=follow(attentionLag,focusChange,12,dt);
    soften=follow(soften,Math.max(Pet,Nuzzle*.66,rest*.53),6.4,dt);
    const attention=(1-body.nod*.93)*(1-rest);
    relax(state.eye,{x:clamp(target.x+.73*(frame?.steer||0)*(frame?.lead||0)+shot.x,-1,1)*attention,
      y:(target.y+shot.y+.18*env.snow)*attention},23,dt);
    relax(state.head,state.eye,5.2+attentionLag*1.3,dt);
    const intent=[.79*Pet+.75*Feed+.54*Nuzzle+shot.joy,Listen*.54+Sniff*.36,.53*Nuzzle,
      Math.max(Yawn,rest*.35),sneezeKick,.38*state.grab];
    const weights=moods.map((m,i)=>intent[i]+(m===state.mood ? (m==='Happy'?env.smile??1:1) : 0));
    const sum=Math.max(1,weights.reduce((a,b)=>a+b,0));
    state.weights=weights.map((x,i)=>follow(state.weights[i],x/sum,10,dt));
    const mood=expression(state.weights,t);
    pupil=follow(pupil,1+.035*attentionLag-.025*Number(!!env.lamp)+.024*rest,4,dt);
    mood.focus*=pupil;
    // Small paired fixations between glances. Keep deliberate aim and
    // portrait poses steady; let the eyelids follow a downward look.
    const quiet=env.alive&&!state.target&&env.scene!=='Finder'&&!shot.eyes&&!shot.paw&&!shot.joy?attention*(1-load)*(1-attentionLag):0;
    const phase=t%7.3;
    mood.gazeX+=quiet*(.076*pulse(phase,.52,.61,1.04,1.18)-.095*pulse(phase,4.1,4.18,4.87,5.03));
    mood.gazeY+=quiet*(.043*pulse(phase,.56,.65,1.04,1.19)-.061*pulse(phase,4.11,4.21,4.85,5.07));
    mood.ear+=.059*attentionLag-.041*soften;
    mood.blush+=.095*soften;
    mood.pitch+=.025*soften;
    mood.tilt+=.021*soften*sin(2.9*t)+.025*attentionLag*state.eye.x;
    mood.flap+=.19*(env.spread||0);
    const perch=env.site?(1-body.reach)*(1-load):0;
    const plume=perch*(1-state.grab);
    // At the rail the head leans over the pads. Ease the tilt out as
    // the photographer takes over the pose.
    const rail=(env.ledge||0)*(1-body.reach);
    mood.tilt+=.114*rail*(1-shot.paw)+.193*plume-(flightPose?.tilt||0);
    mood.pitch+=flightPose?.pitch||0;
    // Gather the forepaws after the rear pads take the weight. Release
    // them gradually for a drag, wave, meal or grooming reach.
    const gather=plume*ramp(.57,1,body.fold)*(1-Math.max(Wave,shot.paw,Wash,Lick,Feed));
    const cradle=state.cradle=follow(state.cradle,gather,flightPose?23:10,dt);
    mood.flap+=.103*plume+.36*(flightPose?.spread||0)+.17*(flightPose?.beat||0);
    mood.ear-=.106+.041*plume;
    mood.tail+=.029*(env.wind||0)*sin(t*2.1);
    mood.turn+=.045*soften*side;
    const foodTime=gestures.find(g=>g.name==='Feed')?.t||0;
    state.bite=Feed*ramp(1.47,.48,foodTime);
    const chew=shot.bite??Feed*(.5-.5*cos(17*t));
    const pant=ramp(27,36,env.temp)*(.62+.38*sin(t*5));
    const lick=Math.max(Lick,Wash);
    mood.pitch+=.195*Feed+.064*chew-.31*Yawn+.26*lick+.32*Groom+.103*Sniff*(1+.38*sin(13*t))+
      .15*Pet+.28*sneezeKick-.12*Sneeze+.0024*shot.nod+.04*env.cold;
    mood.turn+=side*(.32*lick+.52*Groom+.18*Nuzzle)+.27*Shake*sin(t*19) +(.21+.37*curl)*rest;
    mood.tilt+=side*(.22*Pet-.14*lick+.15*Listen)+.17*Shake*sin(t*19-.4)+.014*shot.roll+.09*shot.paw;
    mood.flap+=.535*Spread+.13*state.grab+.15*pant+.075*Shake*cos(t*19);
    mood.ear+=.014*shot.ear-.11*env.cold-.13*Yawn;
    // A deliberate flick begins at the root. Drive the chain with
    // gesture age so a second flick never starts midway through a wave.
    const sweep=mood.tail+.103*clamp(flick,-1,1)+.018*sin(t*1.9);
    mood.tail=0;
    travel.position.set(0,0,0);travel.rotation.set(0,0,0);
    place(rig,body);
    state.contacts=frame?stride(rig,path,frame):[];
    const flight=clamp((jump-.24)/.48,0,1),air=4*flight*(1-flight);
    const crouch=pulse(jump,0,.145,.174,.24)+pulse(jump,.72,.79,.81,1);
    if(state.grab) {
      state.lift=follow(state.lift,state.height,12,dt);
      floorSpeed=0;
    } else if(state.lift>0) {
      floorSpeed-=13*dt;
      state.lift=Math.max(0,state.lift+floorSpeed*dt);
      if(!state.lift) drop=1;
    }
    drop=Math.max(0,drop-dt*3.1);
    landing=.084*(flightPose?.cushion||0)+.116*crouch+.083*sin(drop*PI);
    const floating=Math.max(air,ramp(0,.48,state.lift));
    const wave=Math.max(Wave,shot.paw*(env.ledge?0:1));
    const ledge=rail;
    const raise=Math.max(lick,wave,Shuffle,ledge);
    if(!frame&&(landing||floating||raise||flightPose||cradle>.001||(env.site&&body.fold))) {
      // Lower the chest toward the desk before solving the forelegs. The
      // toes keep their world-space support through a lean or long rest.
      const settle=ledge*(env.rest||0), lean=ledge*(env.lean||0);
      rig.hips.position.y-=landing+.405*ledge+.09*settle;
      rig.neck.position.y-=.102*ledge+.052*settle+.034*lean;
      rig.neck.position.z+=.052*lean;
      // Bring the muzzle down first. Lift one pad to meet it while the
      // other three stay planted, including when washing from a sit.
      rig.neck.position.y-=.155*lick;
      rig.head.position.y-=.114*lick;
      rig.hips.position.x-=.039*side*raise;
      rig.model.updateMatrixWorld(true);
      for(const leg of rig.legs) {
        const g=supportGoal(leg,body);
        const active=leg.front&&leg.side===side;
        const paw=active?raise:0;
        const high=active?Math.max(wave,lick):0;
        if(leg.front) {
          const hold=cradle*(1-high);
          g.p.y+=hold*(.824+.016*body.breath);
          g.p.z+=.601*hold;
          g.p.x+=leg.side*.079*hold;
          g.roll-=.37*hold;
          g.yaw-=leg.side*.25*hold;
        } else if(env.site) {
          // Move the back feet forward only during their swing, never
          // while the resting forepaws shift or release an object.
          const delay=leg.side<0?.345:0;
          const plant=ramp(.015+delay,.352+delay,body.fold);
          g.p.z+=.28*plant;
          g.roll-=.08*plant;
        }
        const tuck=flightPose?(leg.front?flightPose.front:flightPose.rear):0;
        g.p.y+=tuck*(leg.front?.21:.29);
        g.p.z+=tuck*(leg.front?-.11:.17);
        g.roll+=.39*tuck;
        g.p.y+=floating*(leg.front?.17:.24)+.07*paw*(1-ledge)+.56*high;
        g.p.z+=floating*(leg.front?-.12:.18)+.31*high+.07*paw;
        g.p.x+=.13*wave*sin(t*10)*paw-.22*side*lick*paw;
        if(leg.front&&ledge) {
          const grip=env.grip?.[leg.side>0?1:0];
          const support=grip?.land??1;
          const lift=Math.max(grip?.lift||0,leg.side<0?shot.paw:0);
          g.p.y+=ledge*((.72+.26*lift)*support)*(1-high);
          g.p.x+=ledge*(leg.side*(.1-.034*settle)-.065*lift*sin(t*8));
          g.roll-=ledge*(.16*lift+.11*(1-support));
          g.p.z+=.22*ledge;
        }
        if(active&&lick) {
          const nose=rig.head.getWorldPosition(vec());
          nose.add(vec(side*(.26+.17*Wash),.015+.155*Wash*sin(8*t),.54));
          g.p.lerp(nose,lick);
        }
        g.roll+=.41*floating-.36*high;
        reachGoal(leg,g);
      }
    }
    rig.neck.position.y+=.022*plume;
    for(const leg of rig.legs) if(leg.front) {
      // Ease the pad into contact independently of the arm lift.
      const touch=env.grip?.[leg.side>0?1:0];
      const pressure=ledge*(touch?.land??1)*(1-Math.max(touch?.lift||0,leg.side<0?shot.paw:0));
      leg.toe.scale.set(1.085+.065*pressure,1+.188*ledge-.061*pressure,1+.052*pressure);
    }
    emote(rig,mood,state.head.x,state.head.y);
    // A damped cascade carries impulses through the ear, down and end plume.
    const velocity=clamp((mood.tilt-previous.roll+mood.pitch-previous.pitch)/Math.max(dt,.001),-4,4);
    previous.pitch=mood.pitch;previous.roll=mood.tilt;
    const impulse=.064*load*sin(4*PI*(frame?.u||0))+.058*velocity+.12*air-.51*landing;
    lag.forEach((v,i)=>lag[i]=follow(v,i?lag[i-1]:impulse,22-i*5,dt));
    rig.ears.forEach((ear,i)=>{
      const d=i?1:-1;
      gust[i]=follow(gust[i],(side===d?Listen:.2*Listen)*sin(13*t)+.09*sin(3*t+i),13,dt);
      ear.rotateZ(d*(.16*gust[i]+lag[0]));
      // Follow the ear base with a softer, delayed cheek response.
      rig.fringe[i].rotateZ(-d*(.72*lag[1]+.12*lag[2]));
      rig.tips[i].rotateZ(d*(.83*lag[2]+.062*gust[i]));
      rig.wings[i].rotateX(lag[1]+.045*load*sin(PI*2*(frame?.u||0)+i*PI));
    });
    // The tuft settles last. Fade out secondary motion before the
    // contact solver takes the weight of the seated and curled poses.
    const free=1-ramp(.21,.65,body.fold);
    rig.tail[6].scale.setScalar(1+.135*free+.115*plume*(1-free));
    rig.tail.forEach((b,i)=>{
      const signal=i?swish[i-1]:sweep;
      swish[i]=follow(swish[i],signal,37-2.2*i,dt);
      b.rotateX(.23*lag[Math.min(2,i)]*free);
      b.rotateY(swish[i]*(1-.09*i)*free);
      b.rotateZ((swish[i]*.36+(signal-swish[i])*.19)*free);
    });
    dress(dt,Math.max(Spread,flightPose?.spread||0,.96*plume),lag,body.breath,load,PI*2*(frame?.u||0),turn,mood.turn);
    const close=Math.max(pulse(t-blink,0,.074,.096,.243),rest,.94*Yawn,sneezeKick,shot.lids,
      .25*soften+.53*Pet,.08*attentionLag,.115*ramp(.12,.95,-state.eye.y));
    state.closed=[Math.max(close,Wink,shot.wink),close];
    // A small lid lag during spontaneous blinks. Sleep and intentional
    // winks must still close completely at the peak.
    trailingLid=follow(trailingLid,close,69,dt);
    const second=Math.max(rest,sneezeKick,.68*trailingLid+.32*close);
    paint(state.weights,Math.max(close,Math.min(1,rest*1.1)),mood,body,state.head,state.eye,
      Math.max(Wink,shot.wink),second);
    const open=1.22*Yawn+(shot.bite==null?.57*chew:Feed*.43-.31*chew)+.4*pant+.37*lick-.14*soften-.1*Listen;
    for(let i=0;i<mouth.count;i++) mouth.setY(i,lips.getY(i)-open*Math.max(0,2.07-lips.getY(i)));
    mouth.needsUpdate=true;
    travel.position.set(loc.x,state.lift+.77*air+(env.vault||0),loc.z);
    travel.rotation.y=loc.yaw;
    model.updateMatrixWorld(true);
  }
  return Object.assign(state,{tick,move,turn,act,busy:()=>queue.length>0||!!state.route});
}
