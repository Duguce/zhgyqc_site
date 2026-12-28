import { whenVisible } from './comment-visibility.js';

// Only registered grammars can form a module path. No auto-detection, no CDN.
const base = '/js/article/vendor/highlight-11.13.0/';
const aliases = new Map([
  ['py', 'python'], ['c++', 'cpp'], ['sh', 'bash'], ['shell', 'bash'], ['js', 'javascript'],
  ['ts', 'typescript'], ['html', 'xml'], ['rs', 'rust'], ['yml', 'yaml'], ['golang', 'go']
]);
const languages = new Set('bash c cpp css go java javascript json python rust sql typescript xml yaml'.split(' '));
// Use the article's Chroma palette, with only known classes mapped from the token tree.
const colors = new Map(Object.entries({
  keyword: 'k', type: 'kt', literal: 'kc', string: 's', regexp: 'sr', number: 'm',
  comment: 'c', meta: 'cp', title: 'nf', name: 'nt', built_in: 'nb', attr: 'nc'
}));

async function highlight(code, source, label) {
  const lang = aliases.get(label) || label;
  if (!languages.has(lang) || source.length > 6000 || !code.isConnected) return;
  const [{ default: hljs }, { default: grammar }] = await Promise.all([
    import(base + 'core.js'), import(base + lang + '.js')
  ]);
  if (!code.isConnected) return;
  if (!hljs.getLanguage(lang)) hljs.registerLanguage(lang, grammar);
  const result = hljs.highlight(source, { language: lang, ignoreIllegals: true });
  // Never pass serialized highlighting markup through an HTML parser.
  const fragment = document.createDocumentFragment();
  const stack = [fragment];
  result._emitter.walk({
    addText(text) { stack[stack.length - 1].append(text); },
    openNode({ scope }) {
      const parent = stack[stack.length - 1];
      const cls = colors.get(scope?.split('.')[0]);
      if (!cls) { stack.push(parent); return; }
      const span = document.createElement('span');
      span.className = cls;
      parent.append(span);
      stack.push(span);
    },
    closeNode() { stack.pop(); }
  });
  if (fragment.textContent === source) code.replaceChildren(fragment);
}

export function codeBlock(source, info, zh, highlightAllowed) {
  const label = /^[a-z0-9+#.-]{1,24}(?=\s|$)/i.exec(info.trim())?.[0].toLowerCase() || '';
  const lang = label || (zh ? '代码' : 'Code');
  const block = document.createElement('div');
  block.className = 'qc-code chroma';
  const header = document.createElement('div');
  header.className = 'qc-code-header';
  const copy = document.createElement('button');
  copy.type = 'button';
  copy.textContent = zh ? '复制' : 'Copy';
  copy.setAttribute('aria-live', 'polite');
  let timer;
  copy.onclick = async () => {
    clearTimeout(timer);
    try {
      await navigator.clipboard.writeText(source);
      copy.textContent = zh ? '已复制' : 'Copied';
    } catch {
      copy.textContent = zh ? '请手动复制' : 'Copy manually';
    }
    timer = setTimeout(() => { copy.textContent = zh ? '复制' : 'Copy'; }, 2000);
  };
  header.append(lang, copy);
  const pre = document.createElement('pre');
  pre.tabIndex = 0;
  pre.setAttribute('role', 'region');
  pre.setAttribute('aria-label', label ? lang + (zh ? ' 代码' : ' code') : lang);
  const code = document.createElement('code');
  code.append(source);
  pre.append(code);
  block.append(header, pre);
  const lines = source.split('\n').length;
  function colorize() {
    if (!highlightAllowed) return;
    highlightAllowed = false;
    whenVisible(pre, () => highlight(code, source, label).catch(() => {}));
  }
  if (lines > 12 || source.length > 2000) {
    const toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.className = 'qc-code-toggle';
    function expand(open) {
      pre.hidden = !open;
      toggle.setAttribute('aria-expanded', String(open));
      toggle.textContent = open ? (zh ? '收起代码' : 'Collapse code') :
        (zh ? '展开代码' : 'Expand code') + ' · ' + lines + (zh ? ' 行' : ' lines');
      if (open) colorize();
    }
    expand(false);
    toggle.onclick = () => expand(pre.hidden);
    block.append(toggle);
  } else colorize();
  return block;
}
