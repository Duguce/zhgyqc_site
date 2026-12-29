import { compareVenues, ranked, searchArea, shortlist } from './meet-ranking.mjs';
import { formatDuration } from './route.mjs';
import { icon } from './icons.js';

const modes = { transit: '公交地铁', walking: '步行', riding: '骑行', driving: '驾车' };
const priorities = { balance: '时间均衡', total: '总耗时最短', longest: '照顾最远者' };
const colors = ['#41698a', '#927039', '#437965', '#85639b', '#a35466', '#476078'];
const categories = ['咖啡馆', '餐厅', '商场', '公园', '景点', '不限'];
const empty = () => ({ place: null, mode: 'transit' });
const letter = index => 'ABCDEF'[index];
const duration = seconds => seconds ? formatDuration(seconds) : '0分钟';

function el(tag, className = '', text = '') {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  return node;
}

function button(label, click, id, className = '') {
  const item = el('button', className, label);
  item.type = 'button';
  if (id) item.id = 'meet-' + id;
  item.onclick = click;
  return item;
}

function group(title, choices, selected, field, select) {
  const box = el('div', 'mode-field');
  box.setAttribute('role', 'group');
  box.setAttribute('aria-label', title);
  const list = el('div', 'mode-options');
  for (const [key, label] of Object.entries(choices)) {
    const item = button(label, () => {
      for (const other of list.children) other.setAttribute('aria-pressed', String(other === item));
      select(key);
    });
    item.dataset[field] = key;
    item.setAttribute('aria-pressed', String(key === selected));
    list.append(item);
  }
  box.append(el('div', 'mode-label', title), list);
  return box;
}

function badge(index) {
  const node = el('span', 'meet-letter', letter(index));
  node.style.backgroundColor = colors[index];
  return node;
}

// Origins and invitation contents live only for this tab's current document.
// Switching panels keeps the comparison without sending any new requests.
export function createMeet(root, api) {
  const scroll = el('div', 'mode-scroll');
  const actions = el('div', 'mode-actions');
  root.replaceChildren(scroll, actions);
  let origins, category, priority, editing, venues, active, inviting, time, note;
  let job, exportJob, visible = false;

  function cancel() {
    job?.abort();
    job = null;
    exportJob = null;
  }

  function reset() {
    cancel();
    origins = [empty(), empty()];
    category = '咖啡馆';
    priority = 'balance';
    editing = null;
    venues = [];
    active = null;
    inviting = false;
    time = note = '';
    scroll.scrollTop = 0;
    if (visible) render();
    else { scroll.replaceChildren(); actions.replaceChildren(); }
  }
  reset();

  function draw() {
    const pins = origins.flatMap(({place}, i) => place ? [{...place, label: letter(i), color: colors[i]}] : []);
    const legs = [];
    if (active) {
      pins.push({...active.place, label: '会', color: '#a44e38'});
      active.segments.forEach((segment, index) => {
        const {place, mode} = origins[index];
        if (segment.seconds) legs.push({from: place, to: active.place, segment, mode, color: colors[index]});
      });
    }
    api.draw(pins, legs);
  }

  function invalidate() {
    cancel();
    venues = [];
    active = null;
    inviting = false;
    editing = null;
    api.status('');
  }

  function pick(index) {
    editing = index;
    for (const row of root.querySelectorAll('[data-meet-origin]')) {
      row.setAttribute('aria-pressed', String(Number(row.dataset.meetOrigin) === index));
    }
    api.focusSearch('选择 ' + letter(index) + ' 起点');
  }

  function add(place) {
    const index = editing ?? origins.findIndex(o => !o.place);
    if (index < 0 && origins.length >= 6) {
      api.status('最多 6 人，点选已有出发点可替换。');
      return;
    }
    invalidate();
    if (index < 0) origins.push({...empty(), place});
    else origins[index].place = place;
    render();
    scroll.querySelectorAll('.meet-person')[index < 0 ? origins.length - 1 : index]
      .scrollIntoView({block:'nearest'});
  }

  function person({place, mode}, i) {
    const row = el('div', 'meet-person');
    const name = button('', () => pick(i));
    name.dataset.meetOrigin = i;
    name.setAttribute('aria-pressed', String(i === editing));
    name.append(badge(i), el('span', place ? '' : 'mode-muted', place?.name || '选择出发点'));
    name.title = place ? [place.name, place.address].filter(Boolean).join(' · ') : '选择出发点';
    const choice = el('label', 'meet-mode');
    const select = el('select');
    select.setAttribute('aria-label', letter(i) + ' 的交通方式');
    for (const [key, label] of Object.entries(modes)) select.add(new Option(label, key));
    select.value = mode;
    select.onchange = () => {
      invalidate();
      origins[i].mode = select.value;
      render();
      scroll.querySelectorAll('.meet-mode select')[i].focus();
    };
    choice.innerHTML = icon('down');
    choice.prepend(select);
    const remove = button('', () => {
      invalidate();
      if (origins.length > 2) origins.splice(i, 1);
      else origins[i].place = null;
      render();
      scroll.querySelectorAll('[data-meet-origin]')[Math.min(i, origins.length - 1)].focus();
    }, '', 'meet-remove');
    remove.setAttribute('aria-label', '移除 ' + letter(i) + ' 的出发点');
    remove.innerHTML = icon('close');
    remove.disabled = !place && origins.length <= 2;
    row.append(name, choice, remove);
    return row;
  }

  function preferences() {
    const header = el('div', 'meet-heading');
    const plus = button('添加出发点', () => {
      invalidate();
      origins.push(empty());
      render();
      pick(origins.length - 1);
    }, 'add', 'mode-link');
    plus.insertAdjacentHTML('afterbegin', icon('plus'));
    plus.disabled = origins.length >= 6;
    header.append(el('h2', 'mode-label', '从哪里出发？'), plus);
    scroll.append(header, ...origins.map(person),
      group('想在哪里见面？', Object.fromEntries(categories.map(c => [c,c])), category,
        'meetCategory', key => { category = key; api.status(''); }),
      group('优先考虑', priorities, priority, 'priority', key => { priority = key; }));
    const find = button('寻找会面地点', findPlaces, 'find', 'primary');
    find.disabled = origins.some(o => !o.place);
    const clear = button('清空', () => { reset(); api.status(''); }, 'clear');
    clear.disabled = origins.length === 2 && origins.every(o => !o.place);
    actions.append(find, clear);
  }

  async function findPlaces() {
    if (job || origins.some(o => !o.place)) return;
    const task = job = new AbortController();
    const {signal} = task;
    const snapshot = origins.slice();
    editing = null;
    scroll.inert = true;
    const stop = button('取消', () => {
      invalidate();
      render();
    }, 'stop');
    const status = el('span', 'mode-muted', '正在搜索附近地点…');
    status.setAttribute('role', 'status');
    actions.replaceChildren(status, stop);
    stop.focus({preventScroll:true});
    api.status('');
    try {
      const {center, radius} = searchArea(snapshot);
      const keywords = category === '不限' ? categories.slice(0, -1) : [category];
      const nearby = [];
      for (const keyword of keywords) {
        nearby.push(...await api.nearby(center, keyword, radius, signal));
      }
      signal.throwIfAborted();
      const choices = shortlist(snapshot, nearby, priority);
      if (!choices.length) throw new Error('附近没有合适的地点，请换个类别。');
      const showProgress = (done, count) => { status.textContent = '正在比较行程 · ' + done + ' / ' + count; };
      showProgress(0, choices.length);
      let limited = false;
      const results = await compareVenues(snapshot, choices, api.route, signal, showProgress, () => { limited = true; });
      signal.throwIfAborted();
      venues = ranked(results, priority);
      active = venues[0];
      scroll.scrollTop = 0;
      api.revealMap();
      if (limited) api.status('查询受限，仅展示已算出的 ' + results.length + ' 个地点。');
      else if (results.length < choices.length) api.status('仅展示所有人都能到达的地点。');
    } catch (error) {
      if (!signal.aborted) {
        task.abort();
        api.status(error.message || '无法比较路线，请更换交通方式或重试。');
      }
    } finally {
      if (job === task) {
        job = null;
        render();
        root.querySelector(active ? '#meet-edit' : '#meet-find').focus({preventScroll:true});
      }
    }
  }

  function commuteTimes(venue) {
    const chart = el('div', 'meet-chart');
    const longest = Math.max(1, venue.longest);
    venue.segments.forEach(({seconds}, i) => {
      const {place, mode} = origins[i];
      const row = el('div', 'meet-trip');
      const bar = el('div', 'meet-bar');
      const fill = el('span');
      fill.style.width = (100 * seconds / longest) + '%';
      fill.style.backgroundColor = colors[i];
      bar.append(fill);
      const departure = el('span', 'meet-from', place.name);
      departure.title = place.name;
      row.append(badge(i), departure, el('span', 'mode-muted', modes[mode]), bar, el('span','',duration(seconds)));
      chart.append(row);
    });
    if (venue.segments.some(segment => segment.seconds && !segment.path?.length)) {
      chart.append(el('div', 'mode-muted', '无轨迹的路段以直线示意。'));
    }
    return chart;
  }

  function recommendations() {
    const header = el('div','meet-heading');
    const edit = button('修改条件', () => {
      invalidate();
      scroll.scrollTop = 0;
      render();
      api.expand();
      scroll.querySelector('[data-meet-origin]').focus({preventScroll:true});
    }, 'edit', 'mode-link');
    header.append(el('h2', 'mode-label', '推荐地点 · ' + priorities[priority]), edit);
    scroll.append(header);
    venues.forEach((venue, i) => {
      const select = button('', () => {
        active = venue;
        render();
        api.revealMap();
        const row = root.querySelector('[data-venue="' + i + '"]');
        row.focus({preventScroll:true});
        scroll.scrollTop = row.offsetTop - scroll.offsetTop;
      }, '', 'meet-venue');
      select.dataset.venue = i;
      select.setAttribute('aria-pressed', String(active === venue));
      const title = el('span', 'meet-name');
      title.append(el('span','mode-muted',String(i+1).padStart(2,'0')),el('strong','',venue.place.name));
      if (active === venue) title.insertAdjacentHTML('beforeend',icon('check'));
      const summary = '最长 ' + duration(venue.longest) + ' · 相差 ' + duration(venue.gap) +
        (priority === 'total' ? ' · 合计 ' + duration(venue.total) : '');
      select.append(title);
      if (venue.place.address) select.append(el('span', 'mode-muted', venue.place.address));
      select.append(el('span','meet-summary',summary));
      scroll.append(select);
      if (active === venue) scroll.append(commuteTimes(venue));
    });
    actions.append(button('生成邀请', () => {
      inviting = true;
      scroll.scrollTop = 0;
      render();
      api.expand();
    }, 'invite', 'primary'), button('加入路线', () => api.toPlan([active.place]), 'plan'),
    button('从此漫游', () => api.toWander(active.place), 'wander'));
  }

  function invitation() {
    const {place} = active;
    const heading = el('div', 'meet-heading');
    heading.append(el('h2','mode-label','聚会邀请'),button('返回推荐', () => {
      inviting = false;
      render();
      api.revealMap();
    }, 'back', 'mode-link'));
    const when = el('input');
    when.id = 'meet-time';
    when.type = 'datetime-local';
    when.value = time;
    when.oninput = () => { time = when.value; };
    const memo = el('textarea');
    memo.id = 'meet-note';
    memo.value = note;
    memo.maxLength = 60;
    memo.rows = 2;
    memo.oninput = () => { note = memo.value; };
    scroll.append(heading,el('strong','meet-destination',place.name),el('div','mode-muted',place.address));
    for (const [input, label] of [[when, '聚会时间（选填）'],[memo, '备注（选填）']]) {
      const field = el('label','mode-field meet-field');
      field.append(el('span','mode-label',label), input);
      scroll.append(field);
    }
    scroll.append(el('p','mode-muted','邀请图含地点导航二维码，不含大家的出发点。'));
    const save = button('导出邀请图', async () => {
      if (!when.reportValidity() || exportJob) return;
      const task = exportJob = {};
      save.disabled = true;
      try {
        await api.exportMeet({place, time: time.replace('T',' '), note: note.trim()});
      } catch (error) {
        if (task === exportJob) api.status(error.message || '邀请图导出失败，请重试。');
      } finally {
        if (task === exportJob) {
          exportJob = null;
          save.disabled = false;
        }
      }
    }, 'export', 'primary');
    actions.append(save);
  }

  function render() {
    root.classList.toggle('has-journey', !!active && !inviting);
    scroll.inert = false;
    scroll.replaceChildren();
    actions.replaceChildren();
    if (inviting) invitation();
    else if (active) recommendations();
    else preferences();
    draw();
  }

  return {
    add, reset,
    show() { visible = true; render(); },
    hide() { visible = false; cancel(); editing = null; },
    get hasData() { return origins.some(o => o.place); }
  };
}
