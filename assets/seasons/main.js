import { watchWeather } from 'js/weather/source.mjs';
import { moonPath } from 'js/weather/sky.mjs';
import { termAt } from './calendar.mjs';
import { terms, houSource } from './content.mjs';
import { clock, dateOf, monthDay, minTime, endTime, pageAt, scrollTerms, previewTime } from './view.mjs';
import { paint } from './landscape.js';
import { motion, details } from './motion.js';
import { dress, greet, printPet } from './mascot.js';

const byId = (id) => document.getElementById(id);
const write = (id, value) => {
  const el = byId(id);
  if (el.textContent !== value) el.textContent = value;
};
const ribbon = byId('ribbon'),
  date = byId('date'),
  canvas = byId('land'),
  pet = byId('pet');
const painting = canvas.parentNode;
const animation = motion(byId('breeze'));
const labels = ['初候', '二候', '三候'];
const skies = { clear: '晴', rain: '雨', clouds: '多云', overcast: '阴', fog: '雾', snow: '雪' };
const narrow = matchMedia('(max-width: 680px)');
let view,
  selection = null,
  reading = null,
  timer,
  paintKey,
  scrollYear,
  previousLayer,
  greetingTimer;
const paused = () => painting.classList.contains('still');
const stripButtons = terms.map(({ name }, index) => {
  const b = document.createElement('button');
  b.textContent = name;
  b.onclick = () => {
    if (!dragged) selectTerm(index);
  };
  return b;
});
ribbon.append(...stripButtons);
const quarters = [...document.querySelectorAll('[data-quarter]')];
quarters.forEach((btn, i) => (btn.onclick = () => selectTerm(i * 6)));
const phases = labels.map((label, i) => {
  const b = document.createElement('button');
  b.onclick = () => chooseHou(i);
  byId('phases').append(b);
  return b;
});
function chooseHou(i) {
  phases.forEach((b, k) => {
    b.setAttribute('aria-pressed', String(i === k));
  });
  write('meaning', view.phases[i].text);
}
byId('reference').href = houSource.url;
write('reference', '《' + houSource.title + '》');

function focusTerm(smooth = false) {
  const active = stripButtons[view.index];
  ribbon.scrollTo({
    left: active.offsetLeft + (active.offsetWidth - ribbon.clientWidth) / 2,
    behavior: smooth && !paused() ? 'smooth' : 'instant'
  });
}
function drawScene() {
  const portrait = narrow.matches;
  const ratio = Math.min(window.devicePixelRatio || 1, 2, 2900 / canvas.clientWidth);
  const w = Math.round(canvas.clientWidth * ratio),
    h = Math.round(canvas.clientHeight * ratio);
  if (!w || !h) return;
  const key = [
    w,
    h,
    portrait,
    view.index,
    view.sky,
    view.wind,
    view.intensity,
    view.live,
    view.dark,
    view.night,
    view.daylight,
    view.phase.toFixed(3)
  ].join('-');
  if (paintKey === key) return;
  // Keep the previous landscape in place while the next ink wash develops.
  previousLayer?.remove();
  if (paintKey && canvas.width === w && canvas.height === h && !paused() && !document.hidden) {
    const old = document.createElement('canvas');
    old.width = w;
    old.height = h;
    old.setAttribute('aria-hidden', 'true');
    old.getContext('2d').drawImage(canvas, 0, 0);
    canvas.after(old);
    previousLayer = old;
    old.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 550, easing: 'ease-out' }).onfinish = () => {
      old.remove();
      if (previousLayer === old) previousLayer = null;
    };
  }
  paintKey = key;
  canvas.width = w;
  canvas.height = h;
  paint(canvas, view, { portrait });
  animation.update(view, portrait);
}

function update() {
  clearTimeout(timer);
  const live = selection === null,
    now = Date.now();
  const ms = selection ?? Math.max(minTime, Math.min(endTime - 1, now));
  const prev = view;
  view = pageAt(ms, live, reading, document.documentElement.dataset.theme === 'dark');
  const { index, start, end, name, hou, poem, phase, sunrise, sunset } = view;
  const changed = prev?.start !== start;
  if (changed) {
    write('greeting', '');
    write('term-name', name);
    write('seal', view.season);
    byId('verse').replaceChildren(poem.lines[0], document.createElement('br'), poem.lines[1]);
    write('poet', view.byline);
    byId('poet').href = poem.url;
    write('hou-heading', name + '三候');
    write('note', view.note);
    dress(pet, index);
    phases.forEach((b, i) => {
      const title = document.createElement('span');
      title.textContent = labels[i];
      b.replaceChildren(title, view.phases[i].name);
    });
    const choices = scrollTerms(view);
    scrollYear = choices;
    stripButtons.forEach((b, i) => {
      const t = choices[i];
      b.disabled = t.end <= minTime || t.start >= endTime;
      b.setAttribute('aria-label', terms[i].name + ' ' + dateOf(t.start));
      if (i === index) b.setAttribute('aria-current', 'true');
      else b.removeAttribute('aria-current');
    });
    quarters.forEach((b, i) => {
      b.disabled = stripButtons[i * 6].disabled;
      b.setAttribute('aria-pressed', String(Math.floor(index / 6) === i));
    });
    byId('previous').disabled = start <= minTime;
    byId('following').disabled = end >= endTime;
    focusTerm(!!prev);
  }
  if (changed || prev?.hou !== hou || prev?.date !== view.date || prev?.live !== live) {
    write('stage', labels[hou] + ' · ' + view.phases[hou].name);
    phases.forEach((b, i) => b.classList.toggle('current', i === hou));
    chooseHou(hou);
    write('status', view.date + ' ' + name + ' ' + byId('stage').textContent);
    write('stamp', view.date.replaceAll('-', '.'));
    write('lunar', view.lunar);
    date.value = view.date;
  }
  write('sunrise', clock(sunrise));
  write('sunset', clock(sunset));
  const minutes = Math.round((sunset - sunrise) / 60000);
  write('duration', Math.floor(minutes / 60) + '时' + String(minutes % 60).padStart(2, '0') + '分');
  write('phase', view.moonName);
  byId('moon-face').setAttribute('d', moonPath(phase));
  byId('today').hidden = live;
  const temp = Number.isFinite(view.temperature) ? ' ' + Math.round(view.temperature) + '°C' : '';
  write('weather', live ? (skies[view.sky] ?? '') + temp : '游览');
  byId('attribution').hidden = !view.sky;
  const next = terms[(index + 1) % 24].name;
  const left = end - ms;
  const countdown =
    left >= 86400000
      ? Math.floor(left / 86400000) + ' 天'
      : left >= 3600000
        ? Math.floor(left / 3600000) + ' 小时'
        : Math.ceil(left / 60000) + ' 分钟';
  write(
    'crossing',
    monthDay(start) +
      ' ' +
      clock(start) +
      ' 交节　·　' +
      (live ? '距' + next + '还有 ' + countdown : next + ' ' + monthDay(end) + ' ' + clock(end))
  );
  drawScene();
  if (live && !document.hidden) timer = setTimeout(update, 60000 - (Date.now() % 60000) + 20);
}

function browse(ms) {
  selection = ms;
  update();
}
function openTerm(t) {
  if (!t || t.end <= minTime || t.start >= endTime) return;
  browse(previewTime(dateOf(Math.max(minTime, t.start))));
}
function selectTerm(i) {
  openTerm(scrollYear[i]);
}
function shift(direction) {
  openTerm(termAt(direction < 0 ? view.start - 1 : view.end));
}
byId('previous').onclick = () => shift(-1);
byId('following').onclick = () => shift(1);
byId('today').onclick = () => browse(null);
date.onchange = () => {
  const value = previewTime(date.value);
  if (value !== null) browse(value);
};
date.onblur = () => {
  if (previewTime(date.value) === null) date.value = view.date;
};
pet.onclick = () => {
  const wish = greet(pet, paused());
  write('greeting', wish);
  clearTimeout(greetingTimer);
  greetingTimer = setTimeout(() => write('greeting', ''), 3500);
};
document.addEventListener('keydown', (e) => {
  if (byId('studio').open || e.target === date || e.metaKey || e.altKey || e.ctrlKey || e.shiftKey) return;
  if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
  e.preventDefault();
  shift(e.key === 'ArrowLeft' ? -1 : 1);
  if (ribbon.contains(e.target)) stripButtons[view.index].focus({ preventScroll: true });
});
// Touch scrolling on the ribbon stays native. A swipe over the picture
// changes one term; intentional horizontal mouse drags scroll the ribbon.
let origin,
  dragged = false;
ribbon.onpointerdown = (e) => {
  dragged = false;
  if (e.pointerType === 'mouse' && e.button === 0) origin = { x: e.clientX, scroll: ribbon.scrollLeft };
};
ribbon.onpointermove = (e) => {
  if (!origin || !(e.buttons & 1)) return;
  const dx = origin.x - e.clientX;
  if (Math.abs(dx) > 5 && !dragged) {
    dragged = true;
    ribbon.setPointerCapture(e.pointerId);
  }
  if (dragged) ribbon.scrollLeft = origin.scroll + dx;
};
ribbon.onpointerup = ribbon.onpointercancel = () => {
  origin = null;
  setTimeout(() => (dragged = false), 0);
};
let swipe;
painting.onpointerdown = (e) => {
  if (e.isPrimary && !e.target.closest('input,button,label,a'))
    swipe = { x: e.clientX, y: e.clientY, id: e.pointerId };
};
painting.onpointercancel = () => (swipe = null);
painting.onpointerup = (e) => {
  if (swipe?.id !== e.pointerId) return;
  const dx = swipe.x - e.clientX;
  if (Math.abs(dx) > 56 && Math.abs(dx) > Math.abs(swipe.y - e.clientY) * 1.6) shift(Math.sign(dx));
  swipe = null;
};

let loading = false;
for (const kind of ['wallpaper', 'postcard'])
  byId(kind).onclick = async () => {
    if (loading) return;
    loading = true;
    animation.suspend(true);
    // Printed ink follows the light in the picture, independent of site chrome.
    const snapshot = { ...view, dark: view.night };
    try {
      const [printer, mascot] = await Promise.all([
        import(byId('seasons').dataset.printer),
        printPet(pet.querySelector('svg'))
      ]);
      const draw = (output, opts) => {
        paint(output, snapshot, opts);
        details(output, snapshot, opts.portrait, 0, false, opts.clockSpace);
      };
      printer.openPrint(kind, snapshot, draw, mascot);
    } catch (error) {
      animation.suspend(false);
      const status = byId('status');
      status.className = 'notice';
      status.textContent = '预览加载失败，请稍后再试。';
      setTimeout(() => {
        status.className = 'visually-hidden';
        status.textContent = '';
      }, 3500);
      console.error(error);
    } finally {
      loading = false;
    }
  };
byId('studio').addEventListener('close', () => animation.suspend(false));
update();
new ResizeObserver(() => {
  drawScene();
  focusTerm();
}).observe(painting);
new MutationObserver(update).observe(document.documentElement, {
  attributes: true,
  attributeFilter: ['data-theme']
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden) clearTimeout(timer);
  else update();
});
window.addEventListener('pageshow', (event) => {
  if (event.persisted) update();
});
const meta = document.querySelector('meta[name="site-weather"]');
if (meta)
  watchWeather(
    meta,
    (data) => {
      reading = data;
      if (selection === null) update();
    },
    () => {},
    false
  );
