import { codeBlock } from './comment-code.js';
import { mathNode, mathRule } from './comment-math.js';

const maxNesting = 12;
const allowed = new Set('p ol ul li blockquote em strong s h1 h2 h3 h4 h5 h6 table thead tbody tr th td'.split(' '));
let parser, loading;

async function localParser() {
  const source = document.querySelector('.scholar-comments')?.dataset.commentParser;
  if (!/^\/js\/article\/comment-parser\.[a-f0-9]{64}\.js$/.test(source)) throw new Error('Missing comment parser');
  return import(source);
}

// Share a single module request across all comments and previews. The parser
// supplies tokens only; neither its HTML renderer nor raw HTML enters the DOM.
export function prepareMarkdown(load = localParser) {
  if (!loading) {
    loading = load().then(({ default: MarkdownIt }) => {
      const md = new MarkdownIt({ html: false, maxNesting, breaks: true });
      md.validateLink = raw => !!webLink(raw);
      md.inline.ruler.before('escape', 'qc_math', mathRule);
      parser = md;
    }).catch(() => { /* Keep the original source readable. */ });
  }
  return loading;
}

function add(parent, tag, cls) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  parent.append(node);
  return node;
}

function webLink(raw) {
  if (!/^https?:\/\//i.test(raw) || /[\s\\\x00-\x1f]/.test(raw)) return;
  try {
    const url = new URL(raw);
    if (!url.username && !url.password) return url;
  } catch { /* Keep malformed links as text. */ }
}

function link(parent, url) {
  const anchor = add(parent, 'a');
  anchor.href = url.href;
  anchor.rel = 'nofollow ugc noopener noreferrer';
  if (typeof location !== 'undefined' && url.origin === location.origin &&
    url.pathname === location.pathname && !url.search && url.hash.startsWith('#quote-')) {
    anchor.className = 'qc-source';
  } else anchor.target = '_blank';
  return anchor;
}

function autoLinks(parent, value) {
  const pattern = /(^|[\s(（，、。:：])(@[a-z\d](?:[a-z\d-]{0,37}[a-z\d])?(?![\w-])|https?:\/\/[^\s<>"'，。！？、（）]+)/gi;
  let offset = 0;
  for (const match of value.matchAll(pattern)) {
    // Trim sentence punctuation while retaining balanced URL parentheses.
    const raw = match[2];
    let end = raw.length;
    let extra = 0;
    for (const char of raw) {
      if (char === '(') extra--;
      if (char === ')') extra++;
    }
    while (end) {
      const last = raw[end - 1];
      if (last === ')' && extra > 0) extra--;
      else if (!/[.,:;!?\]]/.test(last)) break;
      end--;
    }
    const label = raw.slice(0, end);
    const dest = webLink(label.startsWith('@') ? 'https://github.com/' + label.slice(1) : label);
    if (!dest) continue;
    const start = match.index + match[1].length;
    if (start > offset) parent.append(value.slice(offset, start));
    link(parent, dest).append(label);
    offset = start + label.length;
  }
  if (offset < value.length) parent.append(value.slice(offset));
}

function image(parent, token, ctx) {
  const url = webLink(token.attrGet('src'));
  const alt = token.content.trim() || (ctx.zh ? '图片' : 'Image');
  if (!url) { parent.append(alt); return; }
  const holder = add(parent, 'span', 'qc-photo');
  const anchor = link(holder, url);
  anchor.append(alt);
  if (url.protocol !== 'https:' || url.port || ++ctx.images > 6) return;
  // Never initiate an arbitrary third-party or same-site GET on a reader's
  // behalf. User-provided off-site illustrations require an explicit click.
  const trusted = (url.hostname === 'github.com' && /^\/user-attachments\/assets\/[\da-f-]{36}$/i.test(url.pathname))
    || url.hostname === 'user-images.githubusercontent.com'
    || url.hostname === 'private-user-images.githubusercontent.com';
  function load() {
    const img = document.createElement('img');
    img.referrerPolicy = 'no-referrer';
    img.alt = alt;
    img.loading = 'lazy';
    img.decoding = 'async';
    img.onerror = () => {
      anchor.removeAttribute('data-qc-image');
      anchor.removeAttribute('aria-label');
      anchor.replaceChildren(alt + (ctx.zh ? '（查看原图）' : ' (open original)'));
    };
    anchor.setAttribute('data-qc-image', '');
    anchor.setAttribute('aria-label', (ctx.zh ? '放大图片：' : 'Enlarge image: ') + alt);
    anchor.replaceChildren(img);
    img.src = url.href;
  }
  if (trusted) load();
  else {
    const control = add(holder, 'button', 'qc-photo-load');
    control.type = 'button';
    control.textContent = (ctx.zh ? '加载图片 · ' : 'Load image · ') + url.hostname;
    control.onclick = () => {
      control.remove();
      load();
      anchor.focus({ preventScroll: true });
    };
  }
}

function task(parent, child, zh) {
  if (child?.type !== 'text') return;
  const check = /^\[([ xX])\]\s+/.exec(child.content);
  if (!check) return;
  const box = add(parent, 'input');
  Object.assign(box, { type: 'checkbox', disabled: true, checked: check[1] !== ' ' });
  box.setAttribute('aria-label', zh ? '任务' : 'Task');
  child.content = child.content.slice(check[0].length);
}

function draw(parent, tokens, ctx) {
  const stack = [parent];
  let inLink = false;
  for (const [i, token] of tokens.entries()) {
    const { type, tag, nesting, content } = token;
    if (token.hidden) continue;
    const node = stack[stack.length - 1];
    if (type === 'inline') {
      if (tokens[i - 2]?.type === 'list_item_open') task(node, token.children[0], ctx.zh);
      draw(node, token.children, ctx);
    } else if (type === 'text') {
      if (inLink) node.append(content);
      else autoLinks(node, content);
    } else if (type === 'softbreak' || type === 'hardbreak') add(node, 'br');
    else if (type === 'hr') add(node, 'hr');
    else if (type === 'code_inline') add(node, 'code').append(content);
    else if (type === 'link_open') {
      const url = webLink(token.attrGet('href'));
      stack.push(url ? link(node, url) : node);
      inLink = true;
    } else if (type === 'link_close') {
      inLink = false;
      stack.pop();
    } else if (type === 'image') {
      if (inLink) node.append(content || token.attrGet('src'));
      else image(node, token, ctx);
    } else if (type === 'qc_math' || (type === 'fence' && token.info.trim() === 'math')) {
      const raw = token.markup && type === 'qc_math' ? token.markup : content;
      node.append(++ctx.formulas <= 12 ? mathNode(content.trim(), raw, token.block, ctx.zh) : raw);
    } else if (type === 'fence' || type === 'code_block') {
      node.append(codeBlock(content.replace(/\n$/, ''), token.info, ctx.zh, ++ctx.snippets <= 8));
    } else if (nesting && allowed.has(tag)) {
      if (nesting < 0) { stack.pop(); continue; }
      const target = tag === 'table' ? add(node, 'div', 'qc-table') : node;
      if (tag === 'table') {
        target.tabIndex = 0;
        target.setAttribute('role', 'region');
        target.setAttribute('aria-label', ctx.zh ? '表格' : 'Table');
      }
      const child = add(target, tag);
      if (tag === 'ol') child.start = Number(token.attrGet('start')) || 1;
      if (tag === 'td' || tag === 'th') {
        const align = /^text-align:(left|right|center)$/.exec(token.attrGet('style'));
        if (align) child.className = 'qc-' + align[1];
      }
      stack.push(child);
    }
  }
}

function formatted(text, zh) {
  try {
    const tokens = parser.parse(text, {});
    const count = tokens.reduce((sum, t) => sum + 1 + (t.children?.length || 0), 0);
    // At the parser's block nesting limit it can truncate the inner text.
    if (count > 1800 || tokens.some(t => t.level >= maxNesting - 1 ||
      t.children?.some(child => child.level > 16))) return;
    const fragment = document.createDocumentFragment();
    draw(fragment, tokens, { zh, formulas: 0, images: 0, snippets: 0 });
    return fragment;
  } catch { /* A single malformed comment shouldn't stop the discussion. */ }
}

// Ignore punctuation within bare URLs, but keep Markdown around links.
function needsParser(text) {
  if (/^(?: {4}|\t| {0,3}(?:>|(?:#{1,6}|[-+*]|\d{1,9}[.)])(?:\s|$)|(?:-+|=+)[ \t]*$))/m.test(text)) return true;
  const prose = text.replace(/(^|[\s(（，、。:：])https?:\/\/[^\s<>"'，。！？、（）]+/gi, '$1');
  if (/[`\\]|~~|\]\(|\]:|<https?:|&(?:#|[a-z]+;)/i.test(prose)) return true;
  if (prose.includes('|') && /[\r\n]/.test(prose)) return true;
  return ['$', '*', '_'].some(mark => prose.indexOf(mark) !== prose.lastIndexOf(mark));
}

export function renderMarkdown(text, zh = false) {
  const withinBudget = text.length <= 10000;
  const rich = withinBudget && needsParser(text);
  if (rich && parser) {
    const result = formatted(text, zh);
    if (result) return result;
  }
  const fragment = document.createDocumentFragment();
  const paragraph = add(fragment, 'p', 'qc-plain');
  if (withinBudget && !rich) autoLinks(paragraph, text);
  else paragraph.append(text);
  if (rich && !parser) {
    prepareMarkdown().then(() => {
      // An edit, refresh or collapsed excerpt may already have replaced it.
      if (!parser || !paragraph.isConnected) return;
      const result = formatted(text, zh);
      if (result) paragraph.replaceWith(result);
    });
  }
  return fragment;
}
