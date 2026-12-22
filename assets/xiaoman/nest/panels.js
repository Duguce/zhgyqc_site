import {library} from './papers.js';
import {sceneMemory} from './memory/state.mjs';
import {localKeepsakes} from '../core/keepsakes.mjs';

export function panels({el,catalog,desk,pet,env,camera,files}){
  const memory=localKeepsakes(),sync=library(memory,()=>pet.react('Listen'));
  const panel=el('projector'),monitor=panel.querySelector('.monitor'),card=el('card'),list=el('list');
  const folder=document.querySelector('.folder');
  el('papers')?.addEventListener('close',refresh);
  card.onclick=e=>{
    if(e.target!==card)return;
    const r=card.getBoundingClientRect();
    if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)card.close();
  };
  let last,closePrint;
  function refresh(){
    last=sceneMemory(catalog,memory);
    desk.remember(last);
    sync();
    desk.saved(folder.classList.contains('filled'));
    return last;
  }
  function tea(){
    memory.stamp('tea');
    desk.tea();
  }
  function restore(){
    refresh();
    const elapsed=memory.age('tea');
    if(elapsed!=null)desk.cool(elapsed,env.cold);
  }
  function welcome(quiet=false){
    const away=memory.age('visit');
    memory.stamp('visit');
    if(memory.age('tea')==null)memory.stamp('tea');
    if(quiet||away!=null&&away<90)return;
    pet.react(env.night?'Listen':env.sun<.28?'Wink':'Wave');
  }
  function forget(){
    page('Clear local memories?');
    row('Keep memories',()=>{});
    row('Clear reading, papers, moments, prints and visit times',()=>{
      const cleared=memory.forget();
      sync.clear?.();desk.cool(0,0);refresh();
      document.dispatchEvent(new Event('nest-memory-reset'));
      if(!cleared)page('Device storage unavailable');
    });
  }
  restore();
  addEventListener('pageshow',restore);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)restore()});
  addEventListener('storage',ev=>{if(memory.changed(ev.key))restore()});
  function page(title,kind='menu'){
    card.dataset.kind=kind;
    el('title').textContent=title;list.replaceChildren();
    if(!card.open)card.showModal();
    list.scrollTop=0;
  }
  function row(label,action){
    if(!action)return;
    const link=typeof action==='string',item=document.createElement(link?'a':'button');
    item.textContent=label;
    if(link)item.href=action;
    else item.onclick=()=>{card.close();action()};
    list.append(item);
    return item;
  }
  function reading(section){
    const journal=section==='blogs',entry=journal?last.reading:last.note;
    page(journal?'Reading journal':'Letters from the road',section);
    if(entry)row(entry.label||entry.title,entry.path).className='resume';
    const items=Object.values(catalog[section]?.items||{}).sort((a,b)=>b.date.localeCompare(a.date));
    for(const item of items.filter(x=>x.path!==entry?.path?.split('#')[0]).slice(0,5)){
      const link=row(item.title,item.path);
      const date=document.createElement('time');
      date.dateTime=item.date.replaceAll('.','-');
      date.textContent=item.date;
      link.append(date);
    }
    const archive=row(journal?'All posts':'All moments',catalog[section]?.path);
    if(archive)archive.className='archive';
  }
  let web,pending,session=0;
  function prepare(){
    // Warm only on intent. A failed request must leave the study usable.
    return pending??=import(files.browser).then(({browser})=>{
      panel.querySelector('.notice').textContent='';
      web=browser(panel,catalog,close);
      return web;
    }).catch(()=>{pending=null;return null});
  }
  const expand=panel.querySelector('.expand');
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  let closing=false;
  function beam(){
    const spot=desk.mac.localToWorld(camera.position.clone().set(0,52,0)).project(camera);
    panel.style.setProperty('--x',(spot.x+1)*50+'%');
    panel.style.setProperty('--y',(1-spot.y)*50+'%');
  }
  function animate(reverse){
    const rect=monitor.getBoundingClientRect();
    const dx=parseFloat(panel.style.getPropertyValue('--x'))*.01*innerWidth-rect.left-rect.width*.5;
    const dy=parseFloat(panel.style.getPropertyValue('--y'))*.01*innerHeight-rect.bottom;
    return monitor.animate([{transform:'translate('+dx+'px,'+dy+'px) scale(.06,.01)',opacity:0},
      {transform:'none',opacity:1}],{duration:reduced.matches?0:reverse?275:477,
      direction:reverse?'reverse':'normal',easing:'cubic-bezier(.25,.81,.24,1)',fill:'backwards'});
  }
  function project(url){
    if(panel.open)return;
    if(!web)panel.querySelector('form').onsubmit=event=>event.preventDefault();
    env.holo=1;beam();panel.showModal();
    panel.dataset.phase='opening';
    animate(false).finished.then(()=>{
      if(panel.open&&!closing)panel.dataset.phase='open';
    }).catch(()=>{});
    if(url?.showPrint)closePrint=url.showPrint(panel);
    else {
      const id=++session;
      prepare().then(client=>{
        if(id!==session||!panel.open||closing)return;
        if(client)client.start(url);
        else {
          panel.querySelector('.notice').textContent='Screen unavailable';
          panel.querySelector('.retry').hidden=true;
        }
      });
    }
  }
  async function close(){
    if(closing||!panel.open)return;
    session++;closing=true;env.holo=0;panel.dataset.phase='closing';
    await animate(true).finished.catch(()=>{});
    panel.close();delete panel.dataset.phase;closePrint?.();closePrint=null;web?.reset();panel.classList.remove('large');
    expand.setAttribute('aria-pressed','false');closing=false;refresh();
  }
  expand.onclick=()=>expand.setAttribute('aria-pressed',String(panel.classList.toggle('large')));
  panel.querySelector('.close').onclick=close;
  panel.oncancel=e=>{e.preventDefault();close()};
  panel.onclick=e=>{if(!monitor.contains(e.target))close()};
  addEventListener('resize',()=>{if(panel.open)beam()});
  function book(){
    if(last.reading)location.assign(last.reading.path);
    else pet.react('Listen');
  }
  function letter(){
    const path=last.note?.path||catalog.moments?.path;
    if(path)location.assign(path);
  }
  return {page,row,reading,prepare,project,refresh,tea,welcome,forget,book,letter,
    get bookLabel(){return last.reading?.label||'Read with Xiaoman'},
    get letterLabel(){return last.note?'Revisit · '+last.note.title:'Explore Moments'}
  };
}
