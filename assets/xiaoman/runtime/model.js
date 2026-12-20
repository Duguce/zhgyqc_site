import { restricted } from '../loading/driver.js';

// The site chooses one silhouette before flight. The room can prepare
// its resident independently while the room and desk are being painted.
export function dimensional(root,media,lifetime) {
  const dialog=root.querySelector('dialog');
  let scope,player;
  const host=root.host;
  const site=!host.closest('.room');
  const feather=site && host.previousElementSibling;
  function reveal() {
    delete dialog.dataset.arriving;
    if(feather) delete feather.dataset.wait;
  }
  const style=document.createElement('style');
  style.textContent=MODEL_STYLE;
  root.append(style);
  let gl,paused;
  const motion=matchMedia('(prefers-reduced-motion: reduce)');
  const colors=matchMedia('(forced-colors: active)');
  const choice=new URLSearchParams(location.search).get('xiaoman');
  const connection=navigator.connection;
  // Explicit 3D skips the network heuristic, never accessibility or data saving.
  const blocked = () => motion.matches || colors.matches || restricted(choice,media);
  let prepared, watchdog, priming=false, frames = 0, lastWidth;
  const ready = new Promise(resolve => { prepared = resolve; });
  function finished() {
    clearTimeout(watchdog);
    prepared();
  }
  function stop(reason) {
    finished();
    reveal();
    scope?.abort();
    if(gl&&!gl.isContextLost())gl.getExtension('WEBGL_lose_context')?.loseContext();
    gl=null;
    player=scope=null;
    delete root.companionPortrait;
    dialog.removeAttribute('data-model');
    if(reason) dialog.dataset.renderer=reason;
  }
  async function sync() {
    const next=blocked();
    if(paused===next||lifetime.aborted)return;
    // Accessibility can always switch to SVG. Never upgrade an already
    // visible actor until the next visit or summon.
    const locked=paused!==undefined;
    paused=next;
    if(locked && !next)return;
    if(paused)return stop('vector');
    const controller=scope=new AbortController();
    const {signal}=controller;
    const fail=()=>{if(!signal.aborted)stop('fallback')};
    if(site) {
      dialog.dataset.arriving='';
      if(feather) feather.dataset.wait='';
    }
    watchdog=setTimeout(fail,site?6000:30000);
    signal.addEventListener('abort',()=>clearTimeout(watchdog),{once:true});
    try {
      if(!window.WebGL2RenderingContext)return fail();
      dialog.dataset.renderer='loading';
      gl=document.createElement('canvas').getContext('webgl2',{alpha:true,antialias:true});
      if(!gl)return fail();
      const url=MODEL_MODULE;
      root.companionEngine=import(url);
      const [module,bytes]=await Promise.all([
        root.companionEngine,
        fetch(MODEL_ASSET,{signal,priority:'auto'}).then(r=>{
          if(!r.ok)throw Error('Model unavailable');
          return r.arrayBuffer();
        })
      ]);
      if(signal.aborted)return;
      const app=await module.prepare(root,bytes,signal,fail,gl);
      if(!signal.aborted) {
        player=app;
        // The room may still be decoding its desk. Do not time that against
        // the model. Its first-frame deadline starts on the first draw.
        if(!site)clearTimeout(watchdog);
        prepared();
      }
    }catch {fail()}
  }
  // A combined media query can miss one edge when preferences and
  // viewport size change together. Listen to the individual signals too.
  for(const query of [media,motion,colors])query.addEventListener('change',sync,{signal:lifetime});
  connection?.addEventListener?.('change',sync,{signal:lifetime});
  window.addEventListener('pagehide',event=>{
    if(!event.persisted)stop();
  },{signal:lifetime});
  lifetime.addEventListener('abort',()=>{
    if(!player || !host.isConnected || media.matches || document.hidden)return stop();
    // Dismissal still samples the return flight after input is disconnected.
    const end=new MutationObserver(()=>{
      if(!host.isConnected){end.disconnect(); stop()}
    });
    end.observe(host.parentNode,{childList:true});
  },{once:true});
  sync();
  function draw(state,cues,step,sky){
    // Some engines update matches before dispatching a change event.
    if(!lifetime.aborted && paused!==blocked())sync();
    if(site && scope && !dialog.hasAttribute('data-model') && ['drag','menu'].includes(state.action))stop('fallback');
    if(!player || document.hidden)return;
    const committed=dialog.hasAttribute('data-model');
    if(!site && !committed && !priming) {
      priming=true;
      watchdog=setTimeout(()=>stop('fallback'),5000);
    }
    // Never change silhouettes during a flight, transition or exposure.
    if(!site && !committed && (state.action==='fly'||state.action==='drag'||
        host.classList.contains('travelling')||host.closest('[data-posing],[data-moving]')))return;
    try {
      const drawn=player.render(state,cues,step,sky);
      if(gl?.isContextLost())return stop('fallback');
      if(!drawn)frames=0;
      if(!committed && drawn) {
        // Never count a resize or a skipped draw as a stable presentation.
        const width=gl.drawingBufferWidth;
        frames=width===lastWidth ? frames+1 : 1;
        lastWidth=width;
        if(frames<3)return true;
        finished();
        reveal();
        dialog.dataset.model='3d';
        dialog.dataset.renderer='webgl';
        root.companionPortrait=player.portrait;
      }
      return dialog.hasAttribute('data-model');
    }catch(error){
      stop('fallback');
      console.warn('Xiaoman returned to the vector renderer.',error);
    }
  }
  return Object.defineProperties(draw,{
    ready:{value:ready},
    prepared:{get:()=>!!player},
    waiting:{get:()=>dialog.dataset.renderer==='loading'}
  });
}
