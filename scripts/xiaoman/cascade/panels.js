import {browser} from '../../../assets/xiaoman/nest/workstation/browser.js';
import {library} from '../../../assets/xiaoman/nest/papers.js';
import {sceneMemory} from '../../../assets/xiaoman/nest/memory/state.mjs';
import {localKeepsakes} from '../../../assets/xiaoman/core/keepsakes.mjs';
import {V} from './studio.js';

export function panels({el,catalog,desk,pet,env,camera}){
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
  refresh();
  addEventListener('pageshow',refresh);
  addEventListener('storage',ev=>{if(memory.changed(ev.key))refresh()});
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
  function picture(src,alt){
    const pic=document.createElement('img');
    pic.src=src;pic.alt=alt;list.append(pic);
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
  function prints(){
    page('Photo wall','photos');
    for(const item of last.prints){
      picture(item.src,item.alt);
      row(item.alt||'View photograph',item.path);
    }
    row('All photographs',catalog.photos?.path);
  }
  const web=browser(panel,catalog,close);
  const expand=panel.querySelector('.expand');
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  let closing=false;
  function beam(){
    const spot=desk.mac.localToWorld(V(0,52,0)).project(camera);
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
    env.holo=1;beam();panel.showModal();
    panel.dataset.phase='opening';
    animate(false).finished.then(()=>{
      if(panel.open&&!closing)panel.dataset.phase='open';
    }).catch(()=>{});
    if(url?.showPrint)closePrint=url.showPrint(panel);
    else web.start(url);
  }
  async function close(){
    if(closing||!panel.open)return;
    closing=true;env.holo=0;panel.dataset.phase='closing';
    await animate(true).finished.catch(()=>{});
    panel.close();delete panel.dataset.phase;closePrint?.();closePrint=null;web.reset();panel.classList.remove('large');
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
  return {page,row,reading,prints,project,refresh,book,letter,
    get bookLabel(){return last.reading?.label||'Read with Xiaoman'},
    get letterLabel(){return last.note?'Revisit · '+last.note.title:'Explore Moments'}
  };
}
