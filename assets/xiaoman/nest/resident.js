import { driver } from '../loading/driver.js';
import { duration } from '../core/actions.mjs';
import { tabState } from '../core/continuity.mjs';
import { createBehavior, conditions } from '../core/behavior.mjs';
import { createPose } from '../animation/motion.js';
import { character } from '../animation/character.js';
import { createScenes } from '../animation/scenes.js';
import { createLife } from '../runtime/life.js';
import { createStage } from '../runtime/stage.js';
import { createFrame } from '../runtime/frame.mjs';
import { choose } from '../core/traits.mjs';
import { cityDay, meet, rememberedTraits } from '../core/memory.mjs';

// This room has its own visible-time clock and no page observers, wheel or
// discovery tracking. Only a deliberate pat contributes to affinity.
export function resident(host, visit, drawing) {
  const basket = document.querySelector('.basket');
  const root = host.attachShadow({mode:'open'});
  root.innerHTML = `<style>${STYLES}
    dialog {position:absolute;--size:calc(var(--depth,1) * var(--body-size))}
    :host {--body-size:var(--size)}
    #messenger {cursor:pointer;touch-action:manipulation}
    #shade {background:radial-gradient(ellipse closest-side,#3d170c 40%,transparent)}
    #pet {
      filter:sepia(calc(var(--warmth) * .64 + .13 * var(--glow,0)))
        brightness(calc(var(--pet-light) + .09 * var(--glow,0)))
        drop-shadow(calc(-.011 * var(--size) * var(--cast-x)) calc(-.007 * var(--size))
          calc(.008 * var(--size)) rgb(255 186 94 / var(--rim-light)))
        drop-shadow(0 3px 2px #5222084a)
    }
    #shade {translate:calc(23% * var(--glow,0)) 0}
    .perch::before {content:'';position:absolute;inset:88% 2% -5%;background:radial-gradient(ellipse closest-side,#4820128a,transparent)}
    #letter {display:none}
  </style><dialog open aria-label="Xiaoman"><div class="perch">
    <span id="shade"></span>
    <button id="messenger" aria-label="Pet Xiaoman"><span id="pet">${drawing}</span></button>
  </div></dialog>`;
  const dialog = root.querySelector('dialog');
  const button = root.getElementById('messenger');
  const lifetime = new AbortController();
  const {signal} = lifetime;
  window.addEventListener('pagehide', e => { if (!e.persisted) lifetime.abort(); }, {signal});
  const continuity = tabState();
  const behavior = createBehavior();
  const state = behavior.state;
  let model, walks, reduced, sky, sun, deskPose, leaf, lampAt = -Infinity;
  function explore(media) {
    reduced = media;
    const engine = driver(MODEL_DRIVER,media,8000).then(create => {
      if (!signal.aborted) model = create(root,media,signal);
    });
    let loading;
    function sync() {
      if (walks) {
        walks.reset(media.matches);
        draw(0);
      } else if (!media.matches && !loading) {
        // The room is fully interactive even if the optional gait fails.
        loading = import(host.dataset.roam).then(module => {
          walks = module.roam(host,behavior,visit,continuity);
          walks.climate(sky,sun);
        }).catch(() => { loading = null; });
      }
    }
    media.addEventListener('change',sync);
    sync();
    return {engine, gait:loading, prepared:engine.then(() => model?.ready)};
  }
  // Sample the final pose without advancing behaviour, walks or the greeting.
  function prime() {
    renderFrame(state,null,life);
    return !model?.waiting;
  }
  let scores = rememberedTraits();
  window.addEventListener('storage', event => {
    if (!event.key || event.key === 'xiaoman.memory.v1') scores = rememberedTraits();
  });
  const renderFrame = createFrame(createPose(root), (s, cues) => model?.(s, cues, walks?.step, sky));
  const companion = character(() => scores, signal);
  const life = createLife(root, signal, {
    stage: rig => createStage(rig, dialog, signal, {scenes:createScenes(rig)})
  });
  // The window is closed. Soften outside temperatures and keep precipitation
  // and outdoor-only stories away from the carpet.
  function climate(data, solar) {
    sky = data.sky;
    sun = solar.progress;
    walks?.climate(sky,sun);
    if (Number.isFinite(data.utcOffset)) visit.offset = data.utcOffset;
    state.weather = conditions({
      period: solar.day ? 'day' : 'night', sun: solar.progress, season: solar.season,
      temperature: 20 + .65*(data.temperature-20), flow:.09*data.wind,
      sky: data.sky === 'clear' ? 'clear' : 'clouds'
    });
    // Outdoor illumination and the indoor behaviour temperature are independent.
    state.weather.outside = data.temperature;
  }
  state.days = {
    pose(s,p) {
      companion.pose(s,p,'',0);
      walks?.pose(p);
      if (host.classList.contains('at-desk')) deskPose?.(s,p,leaf);
      else if (!reduced?.matches && s.action !== 'sleep' && s.action !== 'yawn') {
        const t = s.time-lampAt;
        if (t < .78) {
          const close = Math.min(1,t/.09)*Math.exp(-5*Math.max(0,t-.13));
          p.lids = Math.max(p.lids,.78*close);
        }
      }
    },
    draw: companion.draw, note() {},
    pick: (pool,random,feeling,w) => host.classList.contains('at-desk') ? 'breath' : choose(pool,random,scores,feeling,w)
  };
  const welcome = new Map([['blogs','study'],['moments','inspect'],['photos','scan']]);
  function draw(dt, page) {
    leaf = page;
    if (!reduced?.matches) walks?.tick(dt);
    behavior.tick(dt);
    // A drowsy peek should not start a trip to the basket behind the rail.
    if (state.action === 'yawn' && (host.closest('.crossing') ||
        (host.classList.contains('at-desk') && state.time-state.start >= duration.yawn-.1))) {
      behavior.interact('move');
      behavior.act('breath','idle');
    }
    for (let i=0; i<2; i++) state.look[i] += (state.gaze[i]-state.look[i]) * (1-Math.exp(-10*dt));
    renderFrame(state,null,life);
    if (!dialog.hasAttribute('data-model')) walks?.draw();
    const action = state.action || 'idle';
    if (dialog.dataset.action !== action) {
      dialog.dataset.action = action;
      const resting = action === 'sleep';
      if (walks && (reduced.matches || (resting && host.dataset.spot!=='bed'))) walks.reset();
      if (resting && state.source !== 'idle') continuity.note('sleep');
      host.classList.toggle('resting',resting);
      basket.setAttribute('aria-pressed',String(resting));
      basket.setAttribute('aria-label',resting ? 'Wake Xiaoman' : 'Put Xiaoman to bed');
      button.setAttribute('aria-label',action === 'sleep' ? 'Wake Xiaoman' : 'Pet Xiaoman');
    }
  }
  function respond(name, still, passive = false) {
    const asleep = state.action === 'sleep' || state.action === 'yawn';
    if (passive && asleep) return;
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
    if (!still && walks?.input(name,passive)) return;
    behavior.interact('move');
    behavior.act(asleep ? 'wake' : name);
    if (still) {
      draw(0);
      draw(.9);
    }
  }
  function resume(still) {
    if (!continuity.resume(behavior, true)) return false;
    walks?.reset();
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
    visit.perch = history.state?.perch;
    if (resume(still)) return;
    if (history.state?.returnTo && visit.perch !== 'bed') return draw(0);
    // A quiet arrival on a snowy night. Explicit invitations and recent
    // interactions take precedence, and this never writes a sleep record.
    if (!visit.from && sky === 'snow' && state.weather.night) {
      behavior.act('sleep','idle');
      state.rest = state.curl = 1;
      draw(0);
      return;
    }
    draw(0);
    respond(welcome.get(visit.from) || 'wag',still);
  }
  return {
    get activeModel(){ return dialog.hasAttribute('data-model') && !host.classList.contains('resting'); },
    button,climate,draw,respond,greet,explore,prime,gaze:state.gaze,
    lampOn() { lampAt = state.time; },
    onDeskPose(fn) { deskPose = fn; }
  };
}
