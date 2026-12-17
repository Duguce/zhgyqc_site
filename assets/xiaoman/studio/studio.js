// Hugo server only. Reuse the production rig and a fixed clock, with no
// page observers, visitor history, storage or requests for live weather.
import { duration, episodes, scenes, secrets } from '../core/actions.mjs';
import { createBehavior, conditions } from '../core/behavior.mjs';
import { traits } from '../core/memory.mjs';
import { createPose } from '../animation/motion.js';
import { renderFrame } from '../runtime/frame.mjs';
import { createLife } from '../runtime/life.js';
import { createStage } from '../runtime/stage.js';
import { createScenes } from '../animation/scenes.js';
import { character } from '../animation/character.js';
import { createExtras } from '../animation/extras.js';
import { mount } from '../ui/wheel.js';

const $ = id => document.getElementById(id);
const root = $('actor').attachShadow({ mode:'open' });
const title = name => name[0].toUpperCase() + name.slice(1).replace(/[A-Z]/g, c => ' ' + c.toLowerCase());
const value = id => $(id).value;
const actions = Object.keys(duration);
for (const [label, items] of [
  ['Discoveries', Object.keys(secrets)], ['Weather & play', Object.keys(episodes)],
  ['Stories', Object.keys(scenes)], ['Everyday', actions.filter(k => !(k in scenes || k in episodes || k in secrets))]
]) {
  const group = document.createElement('optgroup');
  group.label = label;
  for (const item of items) group.append(new Option(title(item), item));
  $('action').append(group);
}
for (const [id, opts] of Object.entries({
  trait: traits, mood: ['calm','happy','curious','wary','sleepy'],
  sky: ['clear','clouds','overcast','rain','snow','fog'], season: ['spring','summer','autumn','winter'],
  theme: ['light','dark'], period: ['day','night'], rate: [1,.5,.25,.1], zoom: [1,2,4,8]
})) {
  for (const v of opts) $(id).add(new Option(typeof v === 'number' ? v + '×' : title(v), v));
}
$('zoom').value = innerWidth < 600 ? 2 : 4;

// A bookmarked clip starts in its natural setting. Subsequent changes to
// the action selector preserve the environment for side-by-side comparisons.
const presets = {
  wish: {period:'night'}, reading:{period:'night'}, fireflies:{period:'night',season:'summer'},
  snowPal:{sky:'snow',season:'winter',temp:-8}, leafCrown:{season:'autumn'}, windCatch:{flow:90}
};
function bookmark() {
  const name = location.hash.slice(1);
  $('action').value = actions.includes(name) ? name : 'butterfly';
  for (const [key,v] of Object.entries(presets[name] || {})) $(key).value = v;
  update(true);
}
let controller, s, wheel, life, pose, behavior, length, elapsed, last, playing, frame;
const step = 1 / 30;
function build() {
  controller?.abort();
  controller = new AbortController();
  const { signal } = controller;
  root.innerHTML = `<style>${STYLES}
    dialog {position:absolute;top:32px;--size:64px}
    * {transition:none!important;animation:none!important}
  </style><dialog open><div class="perch"><span id="shade"></span>
    <button id="messenger" tabindex="-1"><span id="pet">${ART}</span></button>
    </div><button hidden id="dismiss"></button></dialog>`;
  const dialog = root.querySelector('dialog');
  const random = () => .42;
  behavior = createBehavior(random);
  s = behavior.state;
  pose = createPose(root);
  const dock = { size:64, headerHeight: () => 0, point:{ x:innerWidth/2, y:innerHeight/2+32 } };
  wheel = mount(root, dock, () => {}, (node,type,fn) => node.addEventListener(type,fn,{signal}));
  const scores = traits.map(v => +(v === value('trait')));
  const personality = character(root, () => scores, signal);
  let extras;
  life = createLife(root, signal, {
    mood:value('mood'), random,
    stage(rig) {
      extras = createExtras(rig);
      return createStage(rig,dialog,signal,{ random, scenes:createScenes(rig) });
    }
  });
  s.days = {
    pose(state,p,rig) {
      personality.pose(state,p,rig,'',0);
      extras.pose(state,p,state.action in secrets ? state.action : null,state.time-state.start);
    },
    draw(state,rig) { personality.draw(state,rig); extras.draw(); },
    note(state,snack,still) { if (still) extras.clear(); }
  };
  const sky = value('sky'), period = value('period'), season = value('season');
  for (const el of [dialog,$('frame')]) Object.assign(el.dataset,{sky,period,season});
  document.documentElement.dataset.theme = value('theme');
  s.weather = conditions({ sky,period,season,temperature:value('temp'),flow:+value('flow')/100,intensity:.75,sun:.81 });
  s.wind = s.weather.wind;
  s.rain = +s.weather.rain;
  s.snow = s.weather.snow ? .8 * (1-.65*s.weather.thaw) : 0;
  s.impact = .86;
  s.dx = -32;
  s.dy = 21;
  elapsed = 0;
  select(value('action'));
}

function select(name) {
  wheel.hide();
  if (s.action === 'drag') behavior.interact('drop');
  behavior.act(name);
  if (name === 'menu') wheel.show(s);
  if (name === 'sleep' || name === 'snackDream') s.curl = s.rest = 1;
  if (name === 'wake') s.curl = 1;
  if (name === 'curious' || value('mood') === 'curious') s.gaze = [1,-.65];
  length = Number.isFinite(duration[name]) ? duration[name] : 5;
}
function paint() {
  renderFrame(s, pose, wheel, life);
}
function advance(dt) {
  if (s.action === 'drag') behavior.interact('drag',850*Math.sin(5*s.time),410*Math.cos(4*s.time));
  behavior.tick(dt);
  if (s.action === 'snackDream') s.curl = s.rest = 1;
  paint();
}
function display() {
  $('time').textContent = elapsed.toFixed(2) + ' / ' + length.toFixed(2) + ' s';
  $('seek').max = length;
  $('seek').value = elapsed;
}
function seek(seconds, reset = false) {
  if (reset || seconds < elapsed) {
    build();
    paint();
  }
  const end = Math.max(0,Math.min(seconds,length-.00001));
  while (elapsed < end) {
    const dt = Math.min(end-elapsed,step);
    advance(dt);
    elapsed += dt;
  }
  display();
}
function animate(now) {
  if (!playing || document.hidden) return;
  if (last == null) last = now;
  const dt = Math.min(.15,(now-last)/1000)*Number(value('rate'));
  if (dt >= step) {
    last = now;
    if (elapsed + dt >= length) seek(0,true);
    else seek(elapsed + dt);
  }
  frame = requestAnimationFrame(animate);
}
function play(on) {
  cancelAnimationFrame(frame);
  last = null;
  playing = on;
  $('play').textContent = on ? 'Ⅱ' : '▶';
  $('play').setAttribute('aria-label',on?'Pause':'Play');
  if (on && !document.hidden) frame = requestAnimationFrame(animate);
}
function update(reset = false) {
  const name = value('action');
  $('group').textContent = $('action').selectedOptions[0].parentNode.label;
  $('label').textContent = title(name);
  $('degrees').textContent = value('temp') + ' °C';
  $('breeze').textContent = value('flow') + '%';
  scale();
  if (reset) history.replaceState(null,'','#'+name);
  seek(reset ? 0 : elapsed,true);
}
$('play').onclick = () => play(!playing);
$('replay').onclick = () => { seek(0,true); play(true); };
$('seek').oninput = () => { play(false); seek(+$('seek').value,true); };
function scale() {
  const menu = value('action') === 'menu';
  $('zoom').disabled = menu;
  $('actor').style.setProperty('--scale',menu ? 1 : value('zoom'));
}
$('zoom').onchange = scale;
for (const el of document.querySelectorAll('aside select,aside input')) el.oninput = () => update(el.id === 'action');
document.addEventListener('visibilitychange',() => play(playing));
document.addEventListener('keydown',e => {
  if (e.target !== document.body) return;
  if (e.key === ' ') play(!playing);
  else if (['ArrowLeft','ArrowRight'].includes(e.key)) {
    play(false);
    seek(elapsed + (e.key === 'ArrowLeft' ? -step : step));
  } else return;
  e.preventDefault();
});
window.addEventListener('hashchange',bookmark);
bookmark();
play(!matchMedia('(prefers-reduced-motion: reduce)').matches);

// Test the real, mounted rig across interruptions without resetting its DOM.
window.studio = {
  actions, duration: () => length, seek(t) { play(false); seek(t,true); },
  select, advance, paint, state:() => s
};
