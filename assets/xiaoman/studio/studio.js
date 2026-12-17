// Hugo server only. Reuse the production rig and a fixed clock, with no
// page observers, visitor history, storage or requests for live weather.
import { duration, episodes, scenes, secrets } from '../core/actions.mjs';
import { traits } from '../core/memory.mjs';
import { actor } from './actor.js';
import { library, inspector, timeline } from './tools.js';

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
  theme: ['light','dark'], period: ['day','dawn','morning','afternoon','dusk','night'], rate: [1,.5,.25,.1], zoom: [1,2,4,8]
})) {
  for (const v of opts) $(id).add(new Option(typeof v === 'number' ? v + '×' : title(v), v));
}
$('zoom').value = innerWidth < 600 ? 2 : 4;

// A bookmarked clip starts in its natural setting. Subsequent changes to
// the action selector preserve the environment for side-by-side comparisons.
const defaults = {sky:'clear',season:'spring',period:'day',temp:18,flow:20};
const presets = {
  probe:{sky:'rain',temp:7,season:'spring'}, bundle:{sky:'snow',temp:-10,season:'winter'},
  melt:{sky:'snow',temp:2,season:'winter'}, evening:{period:'dusk',flow:32,temp:19},
  fan:{season:'summer',temp:35}, wipe:{season:'summer',temp:35},
  wish: {period:'night'}, reading:{period:'night'}, fireflies:{period:'night',season:'summer'},
  snowPal:{sky:'snow',season:'winter',temp:-8}, leafCrown:{season:'autumn'}, windCatch:{flow:90}
};
function bookmark() {
  const name = location.hash.slice(1);
  $('action').value = actions.includes(name) ? name : 'butterfly';
  for (const [key,v] of Object.entries({...defaults,...presets[name]})) $(key).value = v;
  const compare = new URLSearchParams(location.search).get('compare');
  if (compare && Number.isFinite(+compare) && +compare >= -20 && +compare <= 40) {
    for (const id of ['sky','season','trait','mood','period']) $('b-'+id).value = value(id);
    $('b-temp').value = compare;
    comparison(true);
  }
  update(true);
}
const peer = $('peer').attachShadow({mode:'open'});
$('other').querySelector('.sun').after($('frame').querySelector('.mountains').cloneNode(true));
const step = 1 / 30;
const comparing = () => $('compare').getAttribute('aria-pressed') === 'true';
let left, right, elapsed, last, playing, frame, remainder;
const tools = inspector($,root,peer);
const clips = library($,title,actor,change);
const track = timeline($,title,name => change(name,true),jump);

function change(name, carry = false) {
  $('action').value = name;
  update(true,carry);
}
function jump(t) { play(false); seek(t,true); }
function build() {
  left?.dispose();
  right?.dispose();
  left = actor(root,value,$('frame'));
  right = comparing() ? actor(peer,id => $('b-'+id)?.value ?? value(id),$('other')) : null;
  if (!right) peer.replaceChildren();
  else $('peer-title').textContent = title(value('b-sky')) + ' · ' + value('b-temp') + ' °C';
  document.documentElement.dataset.theme = value('theme');
  elapsed = 0;
}
function select(name) { left.select(name); right?.select(name); }
function paint() { left.paint(); right?.paint(); }
function advance(dt) {
  left.advance(dt);
  right?.advance(dt);
}
function display() {
  $('time').textContent = elapsed.toFixed(2) + ' / ' + left.length.toFixed(2) + ' s';
  $('seek').max = left.length;
  $('seek').value = elapsed;
  track.position(elapsed);
  tools.draw(!!right,playing);
}
function seek(seconds, reset = false) {
  if (reset || seconds < elapsed) {
    build();
    paint();
  }
  const end = Math.max(0,Math.min(seconds,left.length-.00001));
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
  remainder += Math.min(.15,(now-last)/1000)*Number(value('rate'));
  last = now;
  const ticks = Math.floor(remainder/step);
  if (ticks) {
    const dt = ticks*step;
    remainder -= dt;
    if (elapsed + dt >= left.length) {
      if (!track.next()) seek(0,true);
    } else seek(elapsed + dt);
  }
  frame = requestAnimationFrame(animate);
}
function play(on) {
  cancelAnimationFrame(frame);
  last = null;
  remainder = 0;
  playing = on;
  $('play').textContent = on ? 'Ⅱ' : '▶';
  $('play').setAttribute('aria-label',on?'Pause':'Play');
  tools.reset(on);
  if (on && !document.hidden) frame = requestAnimationFrame(animate);
}
function update(reset = false, carry = false) {
  const name = value('action');
  $('group').textContent = comparing() ? title(value('sky')) + ' · ' + value('temp') + ' °C' :
    $('action').selectedOptions[0].parentNode.label;
  $('label').textContent = title(name);
  $('degrees').textContent = value('temp') + ' °C';
  $('breeze').textContent = value('flow') + '%';
  $('strength').textContent = value('intensity') + '%';
  const url = new URL($('nest-preview').href);
  url.search = new URLSearchParams({
    weather:value('sky'), season:value('season'), period:value('period'), theme:value('theme'),
    temp:value('temp'), wind:+value('flow')/100, intensity:+value('intensity')/100
  });
  $('nest-preview').href = url;
  scale();
  if (reset) {
    history.replaceState(null,'','#'+name);
    clips.active(name);
  }
  // Queue playback keeps both rigs alive. Seeking still reconstructs a
  // deterministic standalone frame, independent of playback history.
  if (carry) {
    select(name);
    elapsed = 0;
    paint();
    display();
  } else seek(reset ? 0 : elapsed,true);
  track.render(name,left.length);
}
$('play').onclick = () => play(!playing);
$('replay').onclick = () => { seek(0,true); play(true); };
$('seek').oninput = () => { play(false); seek(+$('seek').value,true); };
function scale() {
  const menu = value('action') === 'menu';
  $('zoom').disabled = menu;
  const zoom = menu ? 1 : +value('zoom');
  for (const id of ['actor','peer']) $(id).style.setProperty('--scale',zoom);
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
for (const id of ['trait','mood','sky','period','season']) {
  $('b-'+id).innerHTML = $(id).innerHTML;
}
for (const [id,setting] of Object.entries({sky:'snow',period:'night',season:'winter',trait:traits[2]})) {
  $('b-'+id).value = setting;
}
function comparison(enabled) {
  $('compare').setAttribute('aria-pressed',enabled);
  $('panels').classList.toggle('split',enabled);
  $('other').hidden = $('alternative').hidden = !enabled;
}
$('compare').onclick = () => {
  comparison(!comparing());
  update();
};
$('bones').onclick = () => {
  const el = $('bones');
  el.setAttribute('aria-pressed',el.getAttribute('aria-pressed')!=='true');
  tools.draw(!!right,playing);
};
$('sequence').onclick = () => {
  if (track.start()) play(true);
};
window.addEventListener('hashchange',bookmark);
bookmark();
play(!matchMedia('(prefers-reduced-motion: reduce)').matches);

// Test the real, mounted rig across interruptions without resetting its DOM.
window.studio = {
  actions, duration: () => left.length, seek(t) { play(false); seek(t,true); },
  select, advance, paint, state:() => left.state
};
