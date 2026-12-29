import { createEngine } from './engine.mjs';
import { renderResults } from './results.js';
import { initialState, readRecent, saveRecent, saveState, shareURL } from './state.js';

const $ = selector => document.querySelector(selector);
const filters = [...document.querySelectorAll('.filters button')];
const input = $('#query');
const sort = $('#sort');
let type;
let recent = readRecent();
let composing = false;
let engine;
let browse;
let pending;
let copyTimer;

function save() {
  saveState(input.value.trim(), type, sort.value);
}

function remember() {
  const q = input.value.trim();
  if (q) {
    recent = [q, ...recent.filter(word => word !== q)].slice(0, 5);
    saveRecent(recent);
    renderRecent();
  }
  save();
}

function renderRecent() {
  $('#recent').hidden = !recent.length;
  const list = $('#recent ul');
  list.replaceChildren(...recent.map((word, index) => {
    const item = document.createElement('li');
    const query = document.createElement('button');
    query.textContent = word;
    query.onclick = () => choose(word);
    const remove = document.createElement('button');
    remove.textContent = '×';
    remove.setAttribute('aria-label', '移除 ' + word);
    remove.onclick = () => {
      recent.splice(index, 1);
      saveRecent(recent);
      renderRecent();
      (list.children[Math.min(index, recent.length - 1)]?.lastChild || input).focus();
    };
    item.append(query, remove);
    return item;
  }));
}

function choose(word) {
  input.value = word;
  type = 'all';
  render();
  remember();
}

function dated(a, b) {
  return (sort.value === 'oldest' ? 1 : -1) * a.doc.date.localeCompare(b.doc.date);
}

function render() {
  clearTimeout(pending);
  pending = null;
  clearTimeout(copyTimer);
  const q = input.value.trim();
  const active = !!q || type !== 'all';
  $('#search').classList.toggle('active', active);
  $('#clear').hidden = !input.value;
  for (const button of filters) {
    button.setAttribute('aria-pressed', String(button.dataset.type === type));
  }
  if (!engine) return;
  const { results, suggestion } = q ? engine(q) : browse;
  const filtered = results.filter(item => type === 'all' || item.doc.type === type);
  sort.options[0].textContent = q ? '相关程度' : '默认顺序';
  if (sort.value !== 'relevance' || !q) filtered.sort(dated);
  $('#discover').hidden = active;
  $('#matches').hidden = !active;
  $('#copy-url').hidden = true;
  $('#empty').hidden = filtered.length > 0;
  $('#reset').textContent = type === 'all' ? '重新搜索' : '查看全部类型';
  const total = '找到 ' + filtered.length + ' 条结果';
  $('#count').textContent = total;
  $('#announce').textContent = active ? total : '';
  for (const button of filters) {
    const key = button.dataset.type;
    const count = key === 'all' ? results.length : results.filter(r => r.doc.type === key).length;
    button.querySelector('span').textContent = active ? count : '';
    button.classList.toggle('none', count === 0);
  }
  $('#suggestion').hidden = !suggestion;
  if (suggestion) {
    $('#suggestion').textContent = '已显示「' + suggestion + '」的结果，使用此关键词';
    $('#suggestion').onclick = () => choose(suggestion);
  }
  renderResults($('#results'), active ? filtered : [], remember);
  window.scrollTo(0, 0);
  save();
}

function clearQuery() {
  type = 'all';
  input.value = '';
  sort.value = 'relevance';
  render();
  input.focus();
}

// Do not move the topic list between pointerdown and click as the keyboard closes.
input.addEventListener('focus', () => $('#search').classList.add('compact'));
document.addEventListener('click', () => {
  if (document.activeElement !== input) $('#search').classList.remove('compact');
});
input.addEventListener('compositionstart', () => {
  composing = true;
  clearTimeout(pending);
});
input.addEventListener('compositionend', () => {
  composing = false;
  render();
});
input.addEventListener('input', event => {
  if (composing || event.isComposing) return;
  clearTimeout(pending);
  pending = setTimeout(render, 45);
});
$('form').onsubmit = event => {
  event.preventDefault();
  if (composing) return;
  render();
  remember();
  if (matchMedia('(pointer: coarse)').matches) input.blur();
};
$('#clear').onclick = clearQuery;
$('#reset').onclick = () => {
  if (type === 'all') return clearQuery();
  type = 'all';
  render();
  input.focus();
};
for (const button of filters) {
  button.id = 'filter-' + button.dataset.type;
  button.onclick = () => { type = button.dataset.type; render(); };
}
for (const button of document.querySelectorAll('#topics button')) {
  button.onclick = () => choose(button.textContent.trim());
}
$('#forget').onclick = () => {
  recent = [];
  saveRecent(recent);
  renderRecent();
  input.focus();
};
sort.onchange = render;

$('#share').onclick = async () => {
  const url = shareURL(input.value.trim(), type, sort.value);
  try {
    await navigator.clipboard.writeText(url);
    $('#announce').textContent = $('#count').textContent = '链接已复制';
    clearTimeout(copyTimer);
    copyTimer = setTimeout(() => {
      $('#count').textContent = '找到 ' + $('#results').querySelectorAll('.primary').length + ' 条结果';
    }, 1800);
  } catch {
    const field = $('#copy-url');
    field.value = url;
    field.hidden = false;
    field.focus();
    field.select();
  }
};

window.addEventListener('keydown', event => {
  if (composing || event.isComposing || event.keyCode === 229 || event.defaultPrevented) return;
  if ((event.metaKey || event.ctrlKey) && !event.altKey && !event.shiftKey && event.key.toLowerCase() === 'k') {
    event.preventDefault();
    input.focus();
    input.select();
    return;
  }
  if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey || event.target === sort) return;
  if (event.key === 'Escape') {
    event.preventDefault();
    if (input.value || type !== 'all') clearQuery();
    else {
      input.blur();
      $('#search').classList.remove('compact');
    }
    return;
  }
  const fromInput = event.target === input;
  if ((!fromInput && !event.target.matches?.('.primary')) || !['ArrowDown', 'ArrowUp'].includes(event.key)) return;
  event.preventDefault();
  if (fromInput && pending) render();
  const links = [...document.querySelectorAll('#results .primary')];
  const current = links.indexOf(event.target);
  const next = event.key === 'ArrowDown' ? current + 1 : current - 1;
  if (next < 0) input.focus();
  else if (links[next]) {
    links[next].focus({ preventScroll: true });
    links[next].scrollIntoView({ block: 'nearest' });
  }
});

// The form works while the index is in flight. Never overwrite text entered
// during a slow request with the query from the original URL.
let restorePosition;
function restore() {
  const state = initialState(filters, sort);
  input.value = state.q;
  type = state.type;
  render();
  restorePosition = () => {
    if (state.q !== input.value || type !== state.type) return;
    if (state.focus) document.getElementById(state.focus)?.focus({ preventScroll: true });
    window.scrollTo(0, state.top);
  };
  if (engine || state.focus === 'query') restorePosition();
  save();
}

async function load() {
  $('#search-ui').setAttribute('aria-busy', 'true');
  $('#message').textContent = '正在载入搜索…';
  $('#retry').hidden = true;
  try {
    const response = await fetch($('#search').dataset.index);
    if (!response.ok) throw new Error('Index unavailable');
    const { documents, synonyms } = await response.json();
    // A stale response must never bring a removed category back into “全部”.
    const types = new Set(filters.slice(1).map(button => button.dataset.type));
    const entries = documents.filter(doc => types.has(doc.type) &&
      /^\/(?![\\/])/.test(doc.url) && (!doc.thumb || /^\/(?![\\/])/.test(doc.thumb)));
    if (!entries.length) throw new Error('Empty search index');
    engine = createEngine(entries, synonyms);
    browse = { results: entries.map(doc => ({ doc, terms: [], snippet: doc.summary })) };
  } catch {
    $('#message').textContent = '暂时无法载入搜索，可直接浏览以下栏目。';
    $('#retry').hidden = false;
    $('#search-ui').removeAttribute('aria-busy');
    return;
  }
  $('#fallback').hidden = true;
  renderRecent();
  for (const button of document.querySelectorAll('#topics button')) {
    button.hidden = !engine(button.textContent.trim()).results.length;
  }
  $('#explore').hidden = !$('#topics button:not([hidden])');
  if (!composing) {
    render();
    restorePosition();
    save();
  }
  $('#search-ui').removeAttribute('aria-busy');
}
$('#retry').onclick = load;
if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
$('#search-ui').hidden = false;
$('#discover').hidden = true;
restore();
window.addEventListener('pagehide', save);
window.addEventListener('popstate', restore);
window.addEventListener('hashchange', () => { if (location.hash) restore(); });
load();
