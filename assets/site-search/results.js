import { locatePassage } from './state.js';

const labels = { blog: 'Blog', moment: 'Moment' };

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}

// Only highlight literal source text, never interpret a query or excerpt as HTML.
function highlight(node, text, terms) {
  if (!terms.length) {
    node.textContent = text;
    return;
  }
  const parts = terms.filter(Boolean).sort((a, b) => b.length - a.length)
    .map(word => word.replace(/[.*+?^$(){}|[\]\\]/g, '\\$&'));
  if (!parts.length) return;
  const matches = new RegExp(parts.join('|'), 'giu');
  let cursor = 0;
  for (const { index, 0: hit } of text.matchAll(matches)) {
    node.append(text.slice(cursor, index), element('mark', hit));
    cursor = index + hit.length;
  }
  node.append(text.slice(cursor));
}

function result(item, index, onOpen, previews) {
  const { doc, terms, snippet } = item;
  const row = element('article', '', 'result ' + doc.type);
  const primary = element('a');
  primary.href = doc.url;
  primary.id = 'result-' + index;
  primary.className = 'primary';
  primary.addEventListener('click', event => {
    locatePassage(event, item);
    onOpen();
  });
  if (doc.thumb) {
    let image = previews.get(doc.url);
    if (!image) {
      image = element('img');
      image.alt = '';
      image.loading = 'lazy';
      image.decoding = 'async';
      image.src = doc.thumb;
    }
    if (doc.type === 'photo') row.style.setProperty('--ratio', doc.ratio);
    primary.append(image);
  }
  const copy = element('div', '', 'copy');
  const meta = element('p', '', 'meta');
  const detail = doc.type === 'photo' ? '' : snippet;
  const info = [labels[doc.type], doc.date];
  // Give context for matches found only in a tag, e.g. Beijing or City Walk.
  const visible = [doc.title, detail, ...info].join(' ').toLowerCase();
  if (!terms.some(word => visible.includes(word.toLowerCase()))) {
    info.push(terms.find(word => word.length <= 28 && doc.keywords?.includes(word)));
  }
  highlight(meta, info.filter(Boolean).join('  ·  '), terms);
  const title = element('h2');
  highlight(title, doc.title, terms);
  copy.append(meta, title);
  if (detail) {
    const summary = element('p', '', 'excerpt');
    highlight(summary, detail, terms);
    copy.append(summary);
  }
  primary.append(copy);
  row.append(primary);
  return row;
}

export function renderResults(container, items, onOpen) {
  const fragment = document.createDocumentFragment();
  // Retain decoded thumbnails when reordering or narrowing the current list.
  const previews = new Map(Array.from(container.querySelectorAll('img'), img => [img.parentElement.getAttribute('href'), img]));
  let photos;
  let pair;
  items.forEach((item, i) => {
    if (item.doc.type === 'photo') {
      if (!photos) {
        photos = element('div', '', 'photographs');
        fragment.append(photos);
      }
      // Desktop lays out all prints together. Small screens use two per row.
      if (!pair || pair.childElementCount === 2) {
        pair = element('div', '', 'print-pair');
        photos.append(pair);
      }
    } else photos = pair = null;
    (pair || fragment).append(result(item, i, onOpen, previews));
  });
  container.replaceChildren(fragment);
}
