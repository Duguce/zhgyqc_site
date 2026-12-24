import {lastWrite} from './writes.js';
import {playback} from './playback.js';

let selected;
export function rolls({lab,album,panel,output,update,cell,putDown}) {
  const {list,read,project}=lab;
  const play=playback(lab,album,panel,output,update);
  let photos=[],index=0,mode,prior,request=0;
  const invalidate=()=>++request;
  async function refresh(transition){
    const ticket=invalidate();
    // A new shutter or album request can supersede us while the eyepiece lowers.
    const pending=Promise.resolve(lastWrite).catch(()=>{}).then(()=>list());
    const [items]=await Promise.all([pending,transition]);
    if(ticket!==request)return false;
    photos=items;
    return true;
  }
  function first(){
    index=Math.max(0,photos.indexOf(selected));
  }
  function showLocal(next) {
    mode = next;
    const ticket = ++request;
    selected=photos[index];
    return play(photos,index,mode,()=>ticket===request);
  }
  function step(delta) {
    index = (index+delta%photos.length+photos.length)%photos.length;
    return showLocal(mode);
  }
  async function projectLocal(id,ticket) {
    const photo=await read(id).catch(()=>null);
    if (ticket!==request) return;
    const projection=photo && await project(photo).catch(()=>null);
    if (ticket!==request) return;
    if (projection) putDown(projection);
    else output.value='Photo unavailable';
  }
  function press(part,hit){
    if (part==='album') return showLocal(mode==='album'?'single':'album');
    if (part==='info') {
      if (mode==='info') return showLocal(prior);
      prior = mode;
      return showLocal('info');
    }
    if (part==='back') return showLocal(mode==='info'?prior:'single');
    if (part==='display' || part==='ok') {
      if (mode==='album') {
        if (hit) {
          const slot = cell(hit.u,hit.v);
          if (slot<0 || index-index%6+slot>=photos.length) return;
          index = index-index%6+slot;
        }
        return showLocal('single');
      }
    } else if (part!=='project') return;
    if (panel.dataset.photo) projectLocal(panel.dataset.photo,++request);
  }
  return {invalidate,refresh,first,showLocal,step,press,
    get count(){return photos.length},
    select(id){selected=id},
    latest(){return projectLocal(photos[0],request)}
  };
}
