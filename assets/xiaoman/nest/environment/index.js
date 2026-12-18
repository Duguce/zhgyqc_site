import { skies } from 'js/weather/source.mjs';
import { localSky, moonPhase, moonPath, seasonBlend } from 'js/weather/sky.mjs';
import { lighting, seasons, settle, times } from './light.mjs';
import { precipitation } from './precipitation.js';

function followTheme(override, update) {
  const root = document.documentElement;
  const media = matchMedia('(prefers-color-scheme: dark)');
  if (['light','dark'].includes(override)) {
    root.dataset.theme = override;
    return;
  }
  function sync() {
    let theme = root.dataset.default;
    try { theme = localStorage.getItem('site-theme') || theme; } catch { /* private browsing */ }
    root.dataset.theme = ['light','dark'].includes(theme) ? theme : media.matches ? 'dark' : 'light';
    update();
  }
  window.addEventListener('storage', e => { if (!e.key || e.key === 'site-theme') sync(); });
  window.addEventListener('pageshow', e => { if (e.persisted) sync(); });
  media.addEventListener('change',sync);
}

// The fragment is a one-frame bridge from the previous page. No assumption
// about the viewer's location when opening a room directly without weather.
function fallback(hints, dark) {
  const day = hints.period ? hints.period !== 'night' : !dark;
  return { sky: skies.includes(hints.sky) ? hints.sky : 'clouds', day,
    sun: Math.min(1,Math.max(0,Number(hints.sun ?? .5) || 0)),
    temperature: Number(hints.temperature ?? 18), wind:Math.max(-1,Math.min(1,+hints.flow || 0)),
    clouds:.3, intensity:Math.min(1,Math.max(0,+hints.intensity || 0)),
    utcOffset:Math.abs(+hints.utcOffset) <= 50400 ? +hints.utcOffset : undefined };
}

export function environment(room, hints, reduced, pet, connect) {
  const root = document.documentElement;
  const config = document.querySelector('meta[name="site-weather"]');
  const params = new URLSearchParams(location.search);
  const sample = config?.hasAttribute('data-preview') && skies.includes(params.get('weather'));
  const preview = key => sample ? params.get(key) : null;
  const lamp = room.querySelector('.lamp');
  const ridge = room.querySelector('.ridge');
  const cap = room.querySelector('.snowcap');
  const bough = document.querySelector('.bough');
  // The wide view already has painted foliage. Only the square crop
  // needs a separate seasonal foreground.
  const needsBranch = matchMedia('(39/50 < aspect-ratio <= 3/2)');
  function branches() {
    if (!needsBranch.matches) {
      bough.removeAttribute('src');
      return;
    }
    const path = root.classList.contains('bare') ? bough.dataset.winter : bough.dataset.bloom;
    if (bough.getAttribute('src') !== path) {
      bough.hidden = false;
      bough.src = path;
    }
  }
  needsBranch.addEventListener('change', branches);
  const glass = precipitation(room.querySelector('canvas'));
  const moon = room.querySelector('.moon path');
  const stars = room.querySelector('.stars');
  for (let i = 1; i <= 70; ++i) {
    const star = document.createElement('i');
    star.style.cssText = `left:${i*61.803%100}%;top:${(i*i*9.42)%62}%;opacity:${.3+i%7/10};width:${1+i%3*.55}px`;
    stars.append(star);
  }

  const task = room.querySelector('.task-light');
  let manual = history.state?.lamp, auto, data, depth, target;
  function lightLamp() {
    const lit = manual ?? auto;
    lamp.dataset.hint = lit ? 'Turn off the lamp' : 'Turn on the lamp';
    lamp.setAttribute('aria-pressed',String(lit));
    task.setAttribute('aria-label',lamp.dataset.hint);
    task.setAttribute('aria-pressed',String(lit));
    room.classList.toggle('lit',lit);
    if (history.state?.lamp !== manual) history.replaceState({...history.state,lamp:manual},'');
  }
  window.addEventListener('popstate',lightLamp);
  lamp.onclick = () => {
    manual = manual === undefined ? !auto : undefined;
    lightLamp();
    if (room.classList.contains('lit')) pet.lampOn();
  };
  function cover(value) {
    depth = value;
    if (cap && value > .001 && !cap.hasAttribute('src')) cap.src = cap.dataset.src;
    room.style.setProperty('--snow', value.toFixed(4));
  }

  let period = preview('period');
  room.addEventListener('settled', () => paint(data));
  function paint(observation) {
    data = observation;
    if (room.hasAttribute('data-moving')) return;
    const dark = root.dataset.theme === 'dark';
    const now = Date.now();
    const current = observation || fallback(hints,dark);
    const weather = {...current, temperature:Number.isFinite(current.temperature) ? current.temperature : 18};
    const solar = localSky(weather,now);
    if (Object.hasOwn(times,period)) solar.progress = times[period];
    const season = preview('season') || (!observation && hints.season);
    if (seasons.includes(season)) solar.season = season;
    const weights = seasons.includes(season) ? seasons.map(s => +(season === s)) : seasonBlend(weather,now);
    const phase = preview('phase');
    const lunar = phase && +phase >= 0 && +phase <= 1 ? +phase : moonPhase(now);
    moon.setAttribute('d',moonPath(lunar));
    Object.assign(root.dataset,{ sky:weather.sky, season:solar.season,
      period:solar.day ? 'day' : 'night', wind:weather.wind < 0 ? 'west' : 'east' });
    root.toggleAttribute('data-twilight', Math.abs(solar.twilight) > .45);
    root.classList.toggle('bare',weights[0] > .64);
    branches();
    const scene = lighting(weather,solar,weights,dark,lunar);
    for (const [name,v] of Object.entries(scene.vars)) root.style.setProperty('--'+name,v);
    root.toggleAttribute('data-hot',scene.vars.heat > .1);
    auto = scene.lamp;
    if (manual === auto) manual = undefined;
    lightLamp();
    // Show established snow immediately on entry. Later changes settle over time.
    if (!target || reduced.matches || !observation) cover(scene.snow);
    target = observation && {snow:scene.snow, temperature:weather.temperature, rain:weather.sky === 'rain'};
    glass.update(weather,scene.afterDark,reduced.matches);
    pet.climate(weather,solar);
  }
  followTheme(preview('theme'),() => paint(data));
  reduced.addEventListener('change', () => paint(data));
  connect(paint);
  // Local time-lapse for weather and light changes without a second timer.
  const to = preview('to');
  let change = skies.includes(to) || Object.hasOwn(times,to) ? 9 : 0;
  window.addEventListener('pageshow', e => {
    if (e.persisted) paint(data);
  });
  function draw(dt) {
    if (change > 0 && (change -= dt) <= 0) {
      if (skies.includes(to)) {
        const temperature = Number(preview('endTemp') ?? data.temperature);
        paint({...data,sky:to,temperature,clouds:to==='clear' ? .1 : .84});
      } else {
        period = to;
        paint({...data,day:to!=='night',twilight:to==='dawn' ? -1 : to==='dusk' ? 1 : 0});
      }
    }
    glass.draw(dt);
    if (target && depth !== target.snow) {
      const next = settle(depth,target.snow,target.temperature,target.rain,dt);
      cover(Math.abs(next-target.snow) < .001 ? target.snow : next);
    }
  }
  return {ridge,draw};
}
