import { duration, secrets } from '../core/actions.mjs';
import { createBehavior, conditions } from '../core/behavior.mjs';
import { traits } from '../core/memory.mjs';
import { createPose } from '../animation/motion.js';
import { createFrame } from '../runtime/frame.mjs';
import { createLife } from '../runtime/life.js';
import { createStage } from '../runtime/stage.js';
import { createScenes } from '../animation/scenes.js';
import { character } from '../animation/character.js';
import { createExtras } from '../animation/extras.js';
import { mount } from '../ui/wheel.js';

export function actor(root, value, panel) {
  let length;
  const controller = new AbortController();
  const { signal } = controller;
  root.innerHTML = `<style>${STYLES}
    dialog {position:absolute;top:32px;--size:64px}
    * {transition:none!important;animation:none!important}
  </style><dialog open><div class="perch"><span id="shade"></span>
    <button id="messenger" tabindex="-1"><span id="pet">${ART}</span></button>
    </div><button hidden id="dismiss"></button></dialog>`;
  const dialog = root.querySelector('dialog');
  const random = () => .42;
  const behavior = createBehavior(random);
  const s = behavior.state;
  const renderFrame = createFrame(createPose(root));
  const dock = { size:64, headerHeight: () => 0, point:{ x:innerWidth/2, y:innerHeight/2+32 } };
  const wheel = mount(root, dock, () => {}, (node,type,fn) => node.addEventListener(type,fn,{signal}));
  const scores = traits.map(v => +(v === value('trait')));
  const personality = character(() => scores, signal);
  let extras;
  const life = createLife(root, signal, {
    mood:value('mood'), random,
    stage(rig) {
      extras = createExtras(rig);
      return createStage(rig,dialog,signal,{ random, scenes:createScenes(rig) });
    }
  });
  s.days = {
    pose(state,p,rig) {
      personality.pose(state,p,'',0);
      extras.pose(state,p,state.action in secrets ? state.action : null,state.time-state.start);
    },
    draw(state,rig) { personality.draw(state,rig); extras.draw(); },
    note(state,snack,still) { if (still) extras.clear(); }
  };
  const sky = value('sky'), period = value('period'), season = value('season');
  Object.assign(dialog.dataset,{sky,period,season});
  if (panel) Object.assign(panel.dataset,{sky,period,season});

  const sun = {dawn:0,morning:.24,afternoon:.76,dusk:1}[period] ?? .81;
  s.weather = conditions({sky,period:period === 'night' ? 'night' : 'day',season,temperature:value('temp'),
    flow:+value('flow')/100,intensity:+value('intensity')/100,sun});
  s.wind = s.weather.wind;
  s.rain = +s.weather.rain;
  s.snow = s.weather.snow ? .8 * (1-.65*s.weather.thaw) : 0;
  s.impact = .86;
  s.dx = -32;
  s.dy = 21;
  select(value('action'));
  return { select, paint, advance, state:s, get length(){ return length; }, dispose:()=>controller.abort() };

  function select(name) {
    wheel.hide();
    if (s.action === 'drag') behavior.interact('drop');
    behavior.act(name);
    if (name === 'menu') wheel.show(s);
    if (name === 'sleep' || name === 'snackDream') s.curl = s.rest = 1;
    if (name === 'wake') s.curl = 1;
    s.gaze = name === 'curious' || value('mood') === 'curious' ? [1,-.65] : [0,0];
    length = Number.isFinite(duration[name]) ? duration[name] : 5;
  }
  function paint() {
    renderFrame(s, wheel, life);
  }
  function advance(dt) {
    if (s.action === 'drag') behavior.interact('drag',850*Math.sin(5*s.time),410*Math.cos(4*s.time));
    behavior.tick(dt);
    if (s.action === 'snackDream') s.curl = s.rest = 1;
    paint();
  }
}
