// Loaded on selection or on a direct link. Keep the source DOM untouched:
// code copying, the reader bookmark and MathJax all depend on those nodes.
const quoteId = /^#quote-(\d{1,6})-([a-z0-9]{1,7})-(\d{1,7})-(\d{1,4})-([a-z0-9]{1,7})$/;
const asElement = node => node.nodeType === 1 ? node : node.parentElement;
const escape = text => text.replace(/([\\`*_[\]<>~|$!#])/g, '\\$1').replace(/^(\s*)([-+]|\d+\.) /gm, '$1\\$2 ');

// A compact text fingerprint, never used as an element ID or selector.
function fingerprint(value) {
  let n = 2166136261;
  for (let i = 0; i < value.length; i++) n = Math.imul(n ^ value.charCodeAt(i), 16777619);
  return (n >>> 0).toString(36);
}

function partsFor(block) {
  const parts = [];
  let text = '';
  function visit(node) {
    let value;
    if (node.nodeType === Node.TEXT_NODE) value = node.data;
    else if (node.nodeType !== Node.ELEMENT_NODE || node.matches('button,script,style,.code-lang,.code-tools,[hidden]')) return;
    else if (node.matches('mjx-container')) {
      const item = window.MathJax?.startup?.document?.getMathItemsWithin([node])?.[0];
      if (!item) return;
      const sep = item.display ? '$$' : '$';
      value = sep + item.math.trim() + sep;
    } else {
      for (const child of node.childNodes) visit(child);
      return;
    }
    if (!value) return;
    parts.push({ node, offset: text.length, value });
    text += value;
  }
  visit(block);
  return { text, parts };
}

function excerpt(block, range) {
  const { text, parts } = partsFor(block);
  let start, end;
  const lines = [];
  for (const { node, offset, value } of parts) {
    if (!range.intersectsNode(node)) continue;
    const plain = node.nodeType === Node.TEXT_NODE;
    const from = plain && range.startContainer === node ? range.startOffset : 0;
    const to = plain && range.endContainer === node ? range.endOffset : value.length;
    if (to <= from) continue;
    start ??= offset + from;
    end = offset + to;
    const code = asElement(node).closest('pre');
    const fragment = value.slice(from, to);
    lines.push(plain && !code ? escape(fragment) : fragment);
  }
  if (start === undefined) return;
  const raw = text.slice(start, end);
  if (!raw.trim()) return;
  const code = asElement(range.startContainer).closest('pre') || (block.matches('pre') ? block : null);
  let content = lines.join('').trimEnd();
  if (code && code.contains(range.endContainer)) {
    const lang = /language-([\w+-]+)/.exec(code.querySelector('code')?.className)?.[1] || '';
    const fence = '`'.repeat(Math.max(3, ...Array.from(content.matchAll(/`+/g), m => m[0].length + 1)));
    content = [fence + lang, content, fence].join('\n');
  }
  return { content, key: [fingerprint(text), start, raw.length, fingerprint(raw)].join('-') };
}

export function attach(body, panel, zh, insert) {
  const article = body.closest('article');
  const end = body.querySelector('.scholar-lastupdate');
  const blocks = () => {
    const nodes = Array.from(body.children);
    return nodes.slice(0, nodes.indexOf(end));
  };
  const t = (cn, en) => zh ? cn : en;
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'scholar-quote';
  button.hidden = true;
  button.setAttribute('aria-keyshortcuts', 'Alt+Q');
  button.title = t('选中后按 Alt + Q 引用', 'Press Alt + Q to quote the selection');
  const status = document.createElement('span');
  status.className = 'scholar-quote-status';
  status.setAttribute('role', 'status');
  article.append(button, status);
  let selected, frame, notice, highlight;

  function tell(message) {
    status.textContent = message;
    clearTimeout(notice);
    notice = setTimeout(() => { status.textContent = ''; }, 4600);
  }

  function hide() {
    selected = null;
    button.hidden = true;
  }

  function position() {
    if (!selected) return;
    const rect = selected.range.getBoundingClientRect();
    const viewport = window.visualViewport;
    const width = viewport?.width || innerWidth;
    const height = viewport?.height || innerHeight;
    const top = viewport?.offsetTop || 0;
    const left = viewport?.offsetLeft || 0;
    const below = matchMedia('(pointer: coarse)').matches && rect.bottom + 72 < height + top;
    const space = below ? 24 : 10;
    const y = below || rect.top < top + 116 ? rect.bottom + space : rect.top - button.offsetHeight - space;
    const x = (rect.left + rect.right - button.offsetWidth) / 2;
    button.style.left = Math.max(left + 8, Math.min(left + width - button.offsetWidth - 8, x)) + 'px';
    button.style.top = y + 'px';
    button.style.visibility = rect.bottom < top || rect.top > top + height || y + button.offsetHeight > height + top
      ? 'hidden' : '';
  }

  function update() {
    const selection = getSelection();
    if (!selection?.rangeCount || selection.isCollapsed || !panel.isConnected ||
        document.activeElement?.matches('textarea,input,[contenteditable]')) return hide();
    const range = selection.getRangeAt(0);
    const first = asElement(range.startContainer);
    const last = asElement(range.endContainer);
    if (!body.contains(first) || !body.contains(last) || first.closest('button,form') || last.closest('button,form')) return hide();
    const comment = first.closest('.qc-list .qc-text');
    if (comment) {
      if (!comment.contains(last) || panel.querySelector('.qc-locked') || !range.toString().trim()) return hide();
    } else {
      if (!end || !(last.compareDocumentPosition(end) & Node.DOCUMENT_POSITION_FOLLOWING) ||
          last.contains(end) || first.contains(end)) return hide();
    }
    selected = { range: range.cloneRange(), comment };
    button.textContent = comment ? t('引用回复', 'Quote reply') : t('引用到评论', 'Quote in comment');
    button.setAttribute('aria-label', button.textContent);
    button.hidden = false;
    position();
  }

  function quote() {
    if (!selected) return;
    const { range, comment } = selected;
    if (comment) {
      comment.dispatchEvent(new CustomEvent('qinglan:quote', { detail: range.toString().trim() }));
    } else {
      const source = blocks();
      const start = source.findIndex(block => range.intersectsNode(block));
      const pieces = [];
      let length = 0, id;
      for (let i = start; i >= 0 && i < source.length && range.intersectsNode(source[i]); i++) {
        const part = excerpt(source[i], range);
        if (!part) continue;
        id ??= i + '-' + part.key;
        length += part.content.length;
        if (length > 1200) return tell(t('请缩短选区后再引用。', 'Select a shorter passage to quote.'));
        pieces.push(part.content);
      }
      if (!pieces.length) return hide();
      const url = new URL(location.pathname, location.origin);
      url.hash = 'quote-' + id;
      const link = '[' + t('查看原文', 'View passage') + '](' + url.href + ')';
      const markdown = [...pieces, link].join('\n\n').split('\n').map(line => '> ' + line).join('\n');
      window.dispatchEvent(new Event('qinglan:quoting'));
      insert(markdown);
    }
    hide();
  }

  function schedule() {
    if (!selected || frame) return;
    frame = requestAnimationFrame(() => { frame = 0; position(); });
  }
  button.addEventListener('pointerdown', event => event.preventDefault());
  button.addEventListener('click', quote);
  document.addEventListener('selectionchange', update);
  document.addEventListener('keydown', event => {
    if (!selected || event.isComposing) return;
    if (event.key === 'Escape') hide();
    if (event.altKey && event.code === 'KeyQ' && !event.ctrlKey && !event.metaKey) {
      event.preventDefault();
      quote();
    }
  });
  window.addEventListener('scroll', schedule, { passive: true, capture: true });
  window.addEventListener('resize', schedule);
  window.visualViewport?.addEventListener('resize', schedule);
  update();

  // The index is only a hint. Reordered paragraphs are matched by content;
  // a changed passage must never silently jump to a different paragraph.
  async function locate() {
    const hash = location.hash;
    highlight?.();
    const match = quoteId.exec(hash);
    if (!match) return;
    const [, index, signature, offset, length, snippet] = match;
    if (document.getElementById('MathJax-script')) {
      if (document.readyState === 'loading') {
        await new Promise(resolve => document.addEventListener('DOMContentLoaded', resolve, { once: true }));
      }
      await window.MathJax?.startup?.promise?.catch(() => {});
    }
    if (hash !== location.hash) return;
    const source = blocks();
    const start = Number(offset), stop = start + Number(length);
    const original = source[index];
    for (const block of [original, ...source.filter(node => node !== original)]) {
      if (!block) continue;
      const { text, parts } = partsFor(block);
      if (fingerprint(text) !== signature || stop > text.length || stop <= start ||
          fingerprint(text.slice(start, stop)) !== snippet) continue;
      const from = parts.find(p => p.offset + p.value.length > start);
      const to = parts.find(p => p.offset + p.value.length >= stop);
      const range = document.createRange();
      if (from.node.nodeType === 3) range.setStart(from.node, start - from.offset);
      else range.setStartBefore(from.node);
      if (to.node.nodeType === 3) range.setEnd(to.node, stop - to.offset);
      else range.setEndAfter(to.node);
      const mark = window.CSS?.highlights;
      if (mark && from.node.nodeType === 3 && to.node.nodeType === 3) mark.set('passage', new Highlight(range));
      else block.classList.add('scholar-quoted');
      const top = range.getBoundingClientRect().top;
      window.scrollBy({ top: top - innerHeight * .35, behavior: 'instant' });
      if (!block.hasAttribute('tabindex')) {
        block.tabIndex = -1;
        block.addEventListener('blur', () => block.removeAttribute('tabindex'), { once: true });
      }
      block.focus({ preventScroll: true });
      const timer = setTimeout(() => highlight(), 4200);
      highlight = () => {
        clearTimeout(timer);
        mark?.delete('passage');
        block.classList.remove('scholar-quoted');
        highlight = null;
      };
      return;
    }
    tell(t('原文可能已修改，暂时无法定位这段引用。', 'This passage may have changed. The quote could not be located.'));
  }
  window.addEventListener('hashchange', locate);
  panel.addEventListener('click', event => {
    const link = event.target.closest('a.qc-source');
    if (link && !event.defaultPrevented && !event.button && link.hash === location.hash &&
        !(event.ctrlKey || event.metaKey || event.shiftKey || event.altKey)) {
      event.preventDefault();
      window.dispatchEvent(new Event('qinglan:quoting'));
      locate();
    }
  });
  locate();
}
