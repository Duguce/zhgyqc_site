import { tabState } from '../core/continuity.mjs';
import { createBehavior, conditions } from '../core/behavior.mjs';
import { createPose } from '../animation/motion.js';
import { character } from '../animation/character.js';
import { createScenes } from '../animation/scenes.js';
import { createLife } from '../runtime/life.js';
import { createStage } from '../runtime/stage.js';
import { renderFrame } from '../runtime/frame.mjs';
import { choose } from '../core/traits.mjs';
import { cityDay, meet, rememberedTraits } from '../core/memory.mjs';

// This room has its own visible-time clock and no page observers, wheel or
// discovery tracking. Only a deliberate pat contributes to affinity.
export function resident(host, visit) {
  const basket = document.querySelector('.basket');
  const root = host.attachShadow({mode:'open'});
  root.innerHTML = `<style>${STYLES}
    dialog {position:absolute;--size:inherit}
    #messenger {cursor:pointer;touch-action:manipulation}
    #shade {background:radial-gradient(ellipse closest-side,#3d170c 40%,transparent)}
    #pet {filter:drop-shadow(0 3px 2px #5222084a) sepia(var(--warmth)) brightness(var(--pet-light))}
    .perch::before {content:'';position:absolute;inset:88% 2% -5%;background:radial-gradient(ellipse closest-side,#4820128a,transparent)}
  </style><dialog open aria-label="Xiaoman"><div class="perch">
    <span id="shade"></span>
    <button id="messenger" aria-label="Pet Xiaoman"><span id="pet">${ART}</span></button>
  </div></dialog>`;
  const dialog = root.querySelector('dialog');
  const button = root.getElementById('messenger');
  const signal = new AbortController().signal;
  const continuity = tabState();
  const behavior = createBehavior();
  const state = behavior.state;
  let scores = rememberedTraits();
  window.addEventListener('storage', event => {
    if (!event.key || event.key === 'xiaoman.memory.v1') scores = rememberedTraits();
  });
  const pose = createPose(root);
  const companion = character(root, () => scores, signal);
  const life = createLife(root, signal, {
    stage: rig => createStage(rig, dialog, signal, {scenes:createScenes(rig)})
  });
  // The window is closed. Soften outside temperatures and keep precipitation
  // and outdoor-only stories away from the carpet.
  function climate(data, solar) {
    if (Number.isFinite(data.utcOffset)) visit.offset = data.utcOffset;
    state.weather = conditions({
      period: solar.day ? 'day' : 'night', sun: solar.progress, season: solar.season,
      temperature: 20 + .65*(data.temperature-20), flow:.09*data.wind,
      sky: data.sky === 'clear' ? 'clear' : 'clouds'
    });
  }
  state.days = {
    pose(s,p,rig) { companion.pose(s,p,rig,'',0); },
    draw: companion.draw, note() {},
    pick: (pool,random,feeling,w) => choose(pool,random,scores,feeling,w)
  };
  const welcome = new Map([['blogs','study'],['moments','inspect'],['photos','scan']]);
  function draw(dt) {
    behavior.tick(dt);
    for (let i=0; i<2; i++) state.look[i] += (state.gaze[i]-state.look[i]) * (1-Math.exp(-10*dt));
    renderFrame(state,pose,null,life);
    const action = state.action || 'idle';
    if (dialog.dataset.action !== action) {
      dialog.dataset.action = action;
      const resting = action === 'sleep';
      if (resting && state.source !== 'idle') continuity.note('sleep');
      host.classList.toggle('resting',resting);
      basket.setAttribute('aria-pressed',String(resting));
      basket.setAttribute('aria-label',resting ? 'Wake Xiaoman' : 'Put Xiaoman to bed');
      button.setAttribute('aria-label',action === 'sleep' ? 'Wake Xiaoman' : 'Pet Xiaoman');
    }
  }
  function respond(name, still, passive = false) {
    const asleep = state.action === 'sleep';
    if (passive && (asleep || state.action === 'yawn')) return;
    if (asleep) continuity.note('wake');
    if (name === 'pet' && !asleep) {
      continuity.note('pet');
      const day = cityDay(Date.now(), visit.offset);
      let storage;
      try { storage = localStorage; } catch { /* Storage disabled. */ }
      const memory = meet(storage, day);
      memory.note('pet', day);
      scores = memory.scores;
    }
    behavior.interact('move');
    behavior.act(asleep ? 'wake' : name);
    if (still) {
      draw(0);
      draw(.9);
    }
  }
  function resume(still) {
    if (!continuity.resume(behavior, true)) return false;
    draw(0);
    if (still) draw(.9);
    return true;
  }
  window.addEventListener('pagehide', () => continuity.leave(state));
  window.addEventListener('pageshow', event => {
    if (!event.persisted) return;
    scores = rememberedTraits();
    resume(matchMedia('(prefers-reduced-motion: reduce), (forced-colors: active)').matches);
  });
  function greet(still) {
    if (resume(still)) return;
    draw(0);
    respond(welcome.get(visit.from) || 'wag',still);
  }
  return {button,climate,draw,respond,greet,gaze:state.gaze};
}
