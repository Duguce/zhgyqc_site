import MarkdownIt from './vendor/markdown-it-15.2.2.mjs';
import { codeBlock } from './comment-code.js';
import { mathNode, mathRule } from './comment-math.js';

// Parse tokens only. Preview and published comments share this allowlist;
// neither Markdown HTML nor the renderer's HTML output ever enters the DOM.
const maxNesting = 12;
const parser = new MarkdownIt({ html: false, maxNesting, breaks: true });
parser.validateLink = raw => !!webLink(raw);
parser.inline.ruler.before('escape', 'qc_math', mathRule);
const allowed = new Set('p ol ul li blockquote em strong s h1 h2 h3 h4 h5 h6 table thead tbody tr th td'.split(' '));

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
  anchor.target = '_blank';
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
      node.append(++ctx.formulas <= 12 ? mathNode(content.trim(), raw, token.block) : raw);
    } else if (type === 'fence' || type === 'code_block') {
      node.append(codeBlock(content.replace(/\n$/, ''), token.info, ctx.zh, ++ctx.snippets <= 8));
    } else if (nesting && allowed.has(tag)) {
      if (nesting < 0) { stack.pop(); continue; }
      const target = tag === 'table' ? add(node, 'div', 'qc-table') : node;
      if (tag === 'table') target.tabIndex = 0;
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

export function renderMarkdown(text, zh = false) {
  const fragment = document.createDocumentFragment();
  // GitHub can hold longer legacy comments. Keep the full text readable when
  // the input exceeds our parser/DOM budget, including sparse wide tables.
  if (text.length <= 10000) {
    try {
      const tokens = parser.parse(text, {});
      const count = tokens.reduce((sum, t) => sum + 1 + (t.children?.length || 0), 0);
      // At the parser's block nesting limit it can truncate the inner text.
      if (count <= 1800 && !tokens.some(t => t.level >= maxNesting - 1 || t.children?.some(child => child.level > 16))) {
        draw(fragment, tokens, { zh, formulas: 0, images: 0, snippets: 0 });
        return fragment;
      }
    } catch { /* A single malformed comment shouldn't stop the discussion. */ }
  }
  const plain = document.createDocumentFragment();
  add(plain, 'p', 'qc-plain').append(text);
  return plain;
}
