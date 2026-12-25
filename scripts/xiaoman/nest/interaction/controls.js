import * as T from 'three';
import {V} from '../core/studio.js';

const labels={lamp:'Desk lamp',camera:'Inspect camera',mac:'Mac mini',pet:'Xiaoman',
  rest:'Rest on the rug',journal:'Reading journal',moments:'Moments',papers:'Research papers',
  desk:'Approach the desk',window:'Look outside',cup:'Tea cup',
  sword:'Follow the feather'};

// Cast against the small set of interactive props, never the entire forest
// or animated coat. The pet proxy follows the gait solver and the jump arc.
function picking(scene,camera,pet){
  const ray=new T.Raycaster(),objects=[],point=V(),bubble=new T.Sphere(),plane=new T.Plane(V(0,0,1),0);
  const hits=[];
  scene.traverse(obj=>{
    if(obj.userData.action&&obj.userData.action!=='pet'&&!obj.parent.userData.action)objects.push(obj);
  });
  return (x,y)=>{
    ray.setFromCamera({x,y},camera);
    hits.length=0;
    ray.intersectObjects(objects,true,hits);
    let first=Infinity,id;
    for(const hit of hits){
      if(hit.object.isSprite||hit.object.material?.depthWrite===false)continue;
      let obj=hit.object,hidden=false;
      while(obj){
        if(!obj.visible)hidden=true;
        if(obj.userData.action&&!hidden){
          id=obj.userData.action;first=hit.distance;break;
        }
        obj=obj.parent;
      }
      if(id)break;
    }
    pet.actor.rig.head.getWorldPosition(bubble.center);
    bubble.radius=.302;
    if(ray.ray.intersectSphere(bubble,point)&&point.distanceTo(camera.position)<first)return 'pet';
    if(id)return id;
    if(ray.ray.intersectPlane(plane,point)&&Math.hypot(point.x,point.y-2.17)<1.51)return 'window';
    return '';
  };
}

export function controls(opts,ui){
  const {tour,canvas,el,env,pet,camera,scene}=opts;
  const pick=picking(scene,camera,pet);
  const hints=el('hint'),site=document.body.dataset.home;
  const dialog=()=>document.querySelector('dialog[open]');
  let follow=false,old,drag,hover,elapsed=0,pending=null;
  function hint(text,seconds=0){
    hints.textContent=text;elapsed=seconds;
  }
  function go(view,after=''){
    if(tour.moving)return;
    pending=after?()=>invoke(after):null;
    hover=null;hint('');delete canvas.dataset.target;
    tour.go(view);
  }
  function back(){
    if(tour.focused)focus(null);
    else if(tour.view!=='room')go('room');
    else if(history.state?.visit?.from&&document.referrer.startsWith(location.origin+'/')&&history.length>1)history.back();
    else location.assign(site);
  }
  function invoke(id){
    if(tour.moving||dialog())return;
    hint('');
    // At room scale the camera and its print link to the wall. Only
    // the close-up lifts the QY35, matching the original two hit areas.
    if(id==='camera'&&tour.view!=='desk'||id==='print')return opts.inspector?.visit();
    if(tour.view!=='desk'&&id==='mac')return go('desk',id);
    switch(id){
      case 'decor':break;
      case 'cup':
        if(tour.view==='desk'){
          ui.tea();pet.react('Sniff');hint('A quiet moment',1.8);
        }
        break;
      case 'desk':go(tour.view==='desk'?'room':'desk');break;
      case 'window':go('outside');break;
      case 'sword':go('entry');break;
      case 'mac':ui.project();break;
      case 'camera':opts.inspector?.open();break;
      case 'journal':
        if(tour.view==='desk')ui.reading('blogs');
        else ui.book();
        break;
      case 'moments':ui.letter();break;
      case 'papers':document.querySelector('.folder')?.click();break;
      case 'lamp':
        env.lamp=1-env.lamp;pet.react('Listen');
        try{localStorage.setItem('xm.retreat.lamp',String(env.lamp))}catch{}
        break;
      case 'rest':
        if(pet.asleep){pet.rest();go('room')}
        else {pet.rest();follow=true;go('room')}
        break;
      case 'pet':
        if(pet.asleep){pet.rest();go('room')}
        else pet.react('Pet');
        break;
      default:if(tour.view!=='room')back();
    }
  }
  // The menu can open while the camera is still travelling. Apply the
  // last explicit selection once the view arrives, never mid-flight.
  function select(label,action){
    ui.row(label,()=>{
      pending=null;
      if(tour.moving)pending=action;
      else action();
    });
  }
  function menu(){
    ui.page('Explore the retreat');
    select('Return to the centre',()=>go('room'));
    if(tour.view!=='desk')select('Approach the desk',()=>go('desk'));
    for(const id of ['window','pet','rest','mac','journal','moments','papers','camera','lamp','cup']){
      if(id==='window'&&tour.view==='outside')continue;
      if(id==='papers'&&!el('papers'))continue;
      select(id==='rest'&&pet.asleep?'Wake Xiaoman':labels[id],()=>{
        if(id==='moments'||id==='journal')return ui.reading(id==='journal'?'blogs':'moments');
        if((id==='camera'||id==='cup')&&tour.view!=='desk')return go('desk',id);
        invoke(id);
      });
    }
    select(env.paused?'Resume ambient motion':'Pause ambient motion',()=>{env.paused=!env.paused});
    select('Replay arrival',()=>go('entry'));
    select('Clear local memories',ui.forget);
    ui.row('Back to the site',site);
  }
  function eventPoint(e){return {x:e.clientX/innerWidth*2-1,y:1-e.clientY/innerHeight*2}}
  function target({x,y}){
    if(tour.view==='outside')return 'return';
    return pick(x,y);
  }
  // Empty woodwork and non-interactive furnishings may be examined.
  // Give the window, desk, camera and all their original actions priority.
  const detail=id=>tour.view==='room'&&(!id||id==='decor');
  let tap;
  function focus(point){
    tap=hover=null;hint('');delete canvas.dataset.target;
    tour.focus(point);
  }
  canvas.onpointerdown=e=>{
    if(!e.isPrimary||e.button||tour.moving)return;
    canvas.setPointerCapture(e.pointerId);
    drag={...eventPoint(e),id:e.pointerId,moved:false};
    hover=null;hint('');delete canvas.dataset.target;
  };
  canvas.onpointermove=e=>{
    if(!e.isPrimary||tour.moving)return;
    const p=eventPoint(e);
    if(drag){
      const dx=p.x-drag.x,dy=p.y-drag.y;
      if(!drag.moved&&Math.hypot(dx*innerWidth,dy*innerHeight)<12)return;
      // Positive yaw looks left, so dragging left reveals the right side.
      tour.drag(dx,dy);Object.assign(drag,p,{moved:true});
    }else if(e.pointerType!=='touch'){
      pet.watch(p);hover=p;
    }
  };
  canvas.onpointerup=e=>{
    if(drag?.id!==e.pointerId)return;
    const click=!drag.moved;
    drag=null;
    const last=tap;
    tap=null;
    if(!click)return;
    const point=eventPoint(e),id=target(point);
    if(!detail(id))return invoke(id);
    if(last&&e.timeStamp-last.timeStamp<350&&
       Math.hypot(e.clientX-last.clientX,e.clientY-last.clientY)<24){
      focus(tour.focused?null:point);
    }else tap=e;
  };
  canvas.onlostpointercapture=canvas.onpointercancel=()=>{drag=null};
  canvas.onpointerleave=()=>{
    pet.actor.target=hover=null;
    delete canvas.dataset.target;
    if(elapsed<=0)hint('');
  };
  let wheel=0,lastWheel=0;
  canvas.addEventListener('wheel',e=>{
    if(e.ctrlKey||e.metaKey)return;
    e.preventDefault();
    const gap=e.timeStamp-lastWheel;lastWheel=e.timeStamp;
    if(tour.moving||drag){wheel=0;return}
    wheel=(gap>200?0:wheel)+e.deltaY*(e.deltaMode?20:1);
    if(Math.abs(wheel)<42)return;
    // Pick at the wheel event itself, even before the next hover frame.
    const point=eventPoint(e),id=target(point);
    if(tour.focused){
      if(wheel>0)focus(null);
    }else if(wheel<0&&id==='window')invoke('window');
    else if(wheel<0&&detail(id))focus(point);
    else if(tour.view==='room'&&wheel<0)go('desk');
    else if(wheel>0&&tour.view!=='room')back();
    wheel=0;
  },{passive:false});
  addEventListener('keydown',e=>{
    if(canvas.closest('[inert]')||dialog()||e.defaultPrevented||e.metaKey||e.altKey||e.ctrlKey||e.isComposing)return;
    if(tour.view==='entry')return;
    if(e.key==='Escape'){
      if(!e.repeat)back();
    }
    else if(e.code==='KeyH')menu();
    else if(e.key==='ArrowDown')back();
    else if(e.key==='ArrowUp'||(['Space','Enter'].includes(e.code)&&!e.target.closest('button,a'))){
      if(e.repeat||tour.moving||drag)return;
      if((hover?target(hover):canvas.dataset.target)==='window')invoke('window');
      else if(e.key==='ArrowUp')go('desk');
      else if(tour.view==='outside')back();
      else invoke('desk');
    }else return;
    e.preventDefault();
  });
  return {invoke,pick,welcome:ui.welcome,project:ui.project,refresh:ui.refresh,tick(dt){
    if(old!==tour.view){
      old=tour.view;document.body.dataset.view=old;
      opts.main.dataset.stage=old;
      hint('');
    }
    if(tour.moving)return;
    if(follow&&['down','settle','sleep'].includes(pet.phase)){
      follow=false;
      if(!dialog()&&tour.view==='room')go('rest');
    }
    if(pending&&!dialog()&&!tour.moving){
      const action=pending;pending=null;action();
      hover=null;
    }
    if(hover&&!dialog()&&!tour.moving){
      const id=target(hover);hover=null;
      if(id==='decor'||(id==='cup'&&tour.view!=='desk')){
        delete canvas.dataset.target;hint('');return;
      }
      if(id==='mac')ui.prepare();
      if(id==='papers'&&canvas.dataset.target!==id)opts.desk.sheen();
      if(id)canvas.dataset.target=id;else delete canvas.dataset.target;
      const wall=id==='print'||(id==='camera'&&tour.view!=='desk');
      if(id==='journal'&&tour.view!=='desk')hint(ui.bookLabel);
      else if(id==='moments')hint(ui.letterLabel);
      else hint(wall?'View photo':labels[id]||(id==='return'?'Return to the study':''));
    }
    if(elapsed>0&&(elapsed-=dt)<=0)hint('');
  }};
}
