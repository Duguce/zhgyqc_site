import { keyframes } from './keyframes.mjs';

export function library($,title,actor,change) {
  const strip = $('clips');
  // Snapshot a single detached rig at a time. Only visible thumbnails get decoded.
  const pending = new Set();
  let busy = false;
  function schedule() {
    if (busy || !pending.size) return;
    busy = true;
    (window.requestIdleCallback || window.setTimeout)(() => {
      busy = false;
      const [button] = pending;
      if (!button) return;
      pending.delete(button);
      observer.unobserve(button);
      const name = button.value;
      const root = document.createElement('div').attachShadow({mode:'open'});
      const preview = actor(root,id => id === 'action' ? name : $(id).defaultValue || $(id).options[0].value);
      try {
        const time = keyframes[name] ?? preview.length * .5;
        for (let i=0;i<12;i++) preview.advance(time/12);
        const svg = new XMLSerializer().serializeToString(root.getElementById('xiaoman'));
        const img = button.firstChild;
        const url = URL.createObjectURL(new Blob([svg],{type:'image/svg+xml'}));
        img.onload = img.onerror = () => URL.revokeObjectURL(url);
        img.src = url;
      } finally {
        preview.dispose();
      }
      schedule();
    });
  }
  const observer = new IntersectionObserver(entries => {
    for (const e of entries) {
      if (e.isIntersecting) pending.add(e.target);
      else pending.delete(e.target);
    }
    schedule();
  },{root:strip});
  const buttons = new Map();
  for (const group of $('action').children) {
    $('category').add(new Option(group.label));
    for (const item of group.children) {
      const button = document.createElement('button');
      const img = new Image();
      img.alt = '';
      button.append(img,title(item.value));
      button.value = item.value;
      button.dataset.group = group.label;
      button.onclick = () => change(item.value);
      buttons.set(item.value,button);
      strip.append(button);
      observer.observe(button);
    }
  }
  function filter() {
    const term = $('search').value.toLowerCase().replaceAll(' ','');
    const category = $('category');
    let count = 0;
    for (const [name,button] of buttons) {
      button.hidden = !name.toLowerCase().includes(term) ||
        !!(category.selectedIndex && category.value !== button.dataset.group);
      if (!button.hidden) count++;
    }
    $('count').textContent = count;
    $('empty').hidden = count > 0;
    strip.scrollLeft = 0;
  }
  $('search').oninput = $('category').onchange = filter;
  filter();
  return {active(name) {
    for (const [id,el] of buttons) el.setAttribute('aria-pressed',id===name);
  }};
}

export function timeline($,title,change,jump) {
  const marks = new Map(Object.entries(keyframes).map(([name,t])=>[name,new Set([t])]));
  const queue = [];
  let clip, length, time, current = -1;
  function position(t) {
    time = Math.round(t*1000)/1000;
    const label = marks.get(clip)?.has(time) ? '− Keyframe' : '+ Keyframe';
    if ($('mark').textContent !== label) $('mark').textContent = label;
  }
  function render(name,duration) {
    clip = name;
    length = duration;
    if (current >= 0 && queue[current] !== clip) { current = -1; list(); }
    $('marks').replaceChildren();
    for (const t of [...marks.get(name) || []].sort((a,b)=>a-b)) {
      const pin = document.createElement('button');
      pin.title = 'Jump to ' + t + ' s';
      pin.setAttribute('aria-label',pin.title);
      pin.style.left = 100*t/length + '%';
      pin.onclick = () => jump(t);
      $('marks').append(pin);
    }
    position(time);
  }
  $('mark').onclick = () => {
    const points = marks.get(clip) || new Set();
    if (!points.delete(time)) points.add(time);
    marks.set(clip,points);
    render(clip,length);
  };
  function list() {
    $('sequence').disabled = $('clear').disabled = !queue.length;
    $('queue').replaceChildren();
    queue.forEach((name,i) => {
      const chip = document.createElement('button');
      chip.textContent = (i+1)+' · '+title(name)+' ×';
      chip.setAttribute('aria-label','Remove '+title(name)+' at position '+(i+1));
      if (i===current) chip.setAttribute('aria-current','step');
      chip.onclick = () => {
        queue.splice(i,1);
        if (current === i) current = -1;
        else if (current > i) current--;
        list();
      };
      $('queue').append(chip);
    });
  }
  $('add').onclick = () => { queue.push(clip); list(); };
  $('clear').onclick = () => { queue.length = 0; current = -1; list(); };
  function start(index=0) {
    if (!queue.length) return false;
    current = index % queue.length;
    change(queue[current]);
    list();
    return true;
  }
  return {render,position,start,next:()=>current>=0 && start(current+1)};
}

const joints = [
  ['rig',560,1050],['torso',560,820,0],['faceBase',560,560,1],['cloud',1005,832,0],
  ['ear_R',880,245,2],['ear_L',880,245,2],['wing_R',840,840,1],['wing_L',840,840,1],
  ['hand_R',670,937,1],['hand_L',670,937,1],['leg_R',665,1140,0],['leg_L',665,1140,0]
];
function skeleton(root,enabled) {
  const svg = root.getElementById('xiaoman');
  if (!svg) return;
  let layer = root.getElementById('joints');
  if (!enabled) return layer?.remove();
  if (!layer) {
    svg.insertAdjacentHTML('beforeend','<g id="joints" stroke="#14685e" stroke-width="8" fill="#fff5c9"><path fill="none"/></g>');
    layer = root.getElementById('joints');
    for (const joint of joints) layer.insertAdjacentHTML('beforeend','<circle r="18"/>');
  }
  const inverse = svg.getScreenCTM().inverse();
  const points = joints.map(([id,x,y]) =>
    new DOMPoint(x,y).matrixTransform(inverse.multiply(root.getElementById(id).getScreenCTM())));
  let lines = '';
  points.forEach(({x,y},i) => {
    const parent = points[joints[i][3]];
    if (parent) lines += 'M'+parent.x+' '+parent.y+'L'+x+' '+y;
    layer.children[i+1].setAttribute('transform','translate('+x+' '+y+')');
  });
  layer.firstChild.setAttribute('d',lines);
}

export function inspector($,root,peer) {
  let start = performance.now(), frames = 0;
  function reset(on) {
    start = performance.now();
    frames = 0;
    $('fps').textContent = on ? 'Sampling…' : 'Paused';
  }
  function draw(split,playing) {
    const enabled = $('bones').getAttribute('aria-pressed') === 'true';
    skeleton(root,enabled);
    if (split) skeleton(peer,enabled);
    const now = performance.now();
    frames++;
    if (playing && now-start < 500 && $('nodes').textContent) return;
    if (playing && now > start) $('fps').textContent = (1000*frames/(now-start)).toFixed(1)+' fps';
    frames = 0;
    start = now;
    const size = performance.getEntriesByType('resource')
      .filter(r => /\.(js|css)(\?|$)/.test(r.name))
      .reduce((total,r)=>total+r.encodedBodySize,0);
    $('bytes').textContent = size ? (size/1024).toFixed(1)+' KiB JS + CSS' : 'Size unavailable';
    $('nodes').textContent = (root.querySelectorAll('svg *').length+peer.querySelectorAll('svg *').length)+' SVG nodes';
  }
  return {draw,reset};
}
