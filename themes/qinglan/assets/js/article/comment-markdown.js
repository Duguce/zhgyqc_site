// A deliberately small Markdown subset for untrusted comments. Only create
// known elements and append text. Images become links, never remote embeds.
function add(parent, tag) {
  const node = document.createElement(tag);
  parent.append(node);
  return node;
}

function webLink(value) {
  if (!/^https?:\/\//i.test(value)) return;
  try {
    const url = new URL(value);
    if (!url.username && !url.password) return url.href;
  } catch { /* Keep malformed links as text. */ }
}

function inline(parent, line) {
  const tokens = /`([^`]+)`|!?\[([^[\]]*)\]\(([^\s()<>\[\]]+)\)|(\*{1,2}|\b_{1,2})([^\s*_][^*_]*?)\4/g;
  let offset = 0;
  for (const match of line.matchAll(tokens)) {
    if (match.index > offset) parent.append(line.slice(offset, match.index));
    const [raw, code, label, address, marker, emphasis] = match;
    if (code) {
      add(parent, 'code').append(code);
    } else if (marker) {
      add(parent, marker.length === 2 ? 'strong' : 'em').append(emphasis);
    } else {
      const href = webLink(address);
      if (href) {
        const link = add(parent, 'a');
        link.href = href;
        link.rel = 'nofollow ugc noopener noreferrer';
        link.target = '_blank';
        link.append(label.trim() || address);
      } else parent.append(raw);
    }
    offset = match.index + raw.length;
  }
  if (offset < line.length) parent.append(line.slice(offset));
}

export function renderMarkdown(text) {
  const fragment = document.createDocumentFragment();
  const lines = text.split(/\r\n?|\n/);
  let block;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line.trim()) {
      block = null;
      continue;
    }
    const fence = line.match(/^ {0,3}(`{3,}|~{3,})/);
    if (fence) {
      const start = ++i;
      while (i < lines.length) {
        const end = lines[i].match(/^ {0,3}(`{3,}|~{3,})\s*$/);
        if (end && end[1].startsWith(fence[1])) break;
        i++;
      }
      add(add(fragment, 'pre'), 'code').append(lines.slice(start, i).join('\n'));
      block = null;
      continue;
    }
    const quote = line.match(/^ {0,3}> ?(.*)$/);
    const item = line.match(/^ {0,3}(?:[-+*]|(\d{1,9})\.)\s+(.+)$/);
    const tag = quote ? 'blockquote' : item ? (item[1] ? 'ol' : 'ul') : 'p';
    if (block?.localName !== tag) {
      block = add(fragment, tag);
      if (tag === 'ol') block.start = Number(item[1]);
    } else if (!item) add(block, 'br');
    if (item) inline(add(block, 'li'), item[2]);
    else inline(block, quote ? quote[1] : line);
  }
  return fragment;
}
