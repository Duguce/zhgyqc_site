import { test } from 'node:test';
import assert from 'node:assert/strict';
import { prepareMarkdown, renderMarkdown } from '../../themes/qinglan/assets/js/article/comment-markdown.js';
import { allowedTeX } from '../../themes/qinglan/assets/js/article/comment-math.js';

await prepareMarkdown(() => import('../../themes/qinglan/assets/js/article/vendor/markdown-it-15.2.2.mjs'));

// Record the exact nodes and text emitted without pulling a DOM library into CI.
class Node {
  constructor(localName) {
    this.localName = localName;
    this.nodes = [];
    this.attributes = {};
  }
  append(...nodes) { this.nodes.push(...nodes); }
  setAttribute(name, value) { this.attributes[name] = value; }
  removeAttribute(name) { delete this.attributes[name]; }
  replaceChildren(...nodes) { this.nodes = nodes; }
  get textContent() {
    return this.nodes.map(node => typeof node === 'string' ? node : node.textContent).join('');
  }
  set textContent(value) { this.replaceChildren(value); }
  findAll(tag) {
    return this.nodes.flatMap(node => typeof node === 'string' ? [] :
      [...(node.localName === tag ? [node] : []), ...node.findAll(tag)]);
  }
  set innerHTML(_) { assert.fail('Comments must not inject HTML'); }
}
globalThis.document = {
  createDocumentFragment: () => new Node('#fragment'),
  createElement: tag => new Node(tag),
};

test('plain comments need no parser; a failed module leaves the full Markdown source', async () => {
  const { renderMarkdown: render, prepareMarkdown: ready } =
    await import('../../themes/qinglan/assets/js/article/comment-markdown.js?offline');
  let requests = 0;
  document.querySelector = () => { requests++; return null; };
  try {
    const plain = render('谢谢 @reader\nhttps://example.org/a_b_c?ref=it#section');
    assert.equal(plain.textContent, '谢谢 @reader\nhttps://example.org/a_b_c?ref=it#section');
    assert.deepEqual(plain.findAll('a').map(a => a.href), ['https://github.com/reader', 'https://example.org/a_b_c?ref=it#section']);
    assert.equal(requests, 0);
    for (const raw of ['> quote', '**strong**', '[source](https://example.org/#quote-test)']) {
      const fragment = render(raw);
      assert.equal(fragment.textContent, raw);
      assert.equal(fragment.findAll('a').length, 0);
    }
    assert.equal(requests, 1);
    await ready();
    assert.equal(render('**still here**').textContent, '**still here**');
    assert.equal(requests, 1);
  } finally { delete document.querySelector; }
});

test('only quote references to this exact article stay in the same tab', () => {
  globalThis.location = new URL('https://example.org/article/#giscus-comments');
  try {
    const source = renderMarkdown('[原文](https://example.org/article/#quote-id)').findAll('a')[0];
    assert.equal(source.className, 'qc-source');
    assert.equal(source.target, undefined);
    for (const prefix of ['https://example.org/other/', 'http://example.org/article/',
      'https://example.org/article/?ref=abc', 'https://example.org.invalid/article/']) {
      assert.equal(renderMarkdown('[原文](' + prefix + '#quote-id)').findAll('a')[0].target, '_blank');
    }
    assert.equal(renderMarkdown('https://example.org/article/#other').findAll('a')[0].target, '_blank');
  } finally { delete globalThis.location; }
});

test('comment paragraphs, emphasis, quotes and lists preserve reading order', () => {
  const result = renderMarkdown('一行\r\n**重点** *斜体*\n\n未完\n> 引用\n> 下一行\n- a\n- b\n3. _c_');
  const [first, second, quote, list, ordered] = result.nodes;
  assert.deepEqual(result.nodes.map(n => n.localName), ['p', 'p', 'blockquote', 'ul', 'ol']);
  assert.deepEqual(first.nodes.map(n => n.localName || n), ['一行', 'br', 'strong', ' ', 'em']);
  assert.equal(first.nodes[2].nodes[0], '重点');
  assert.deepEqual(second.nodes, ['未完']);
  assert.deepEqual(quote.nodes[0].nodes.map(n => n.localName || n), ['引用', 'br', '下一行']);
  assert.deepEqual(list.nodes.map(n => n.nodes[0]), ['a', 'b']);
  assert.equal(ordered.start, 3);
  assert.equal(ordered.nodes[0].nodes[0].localName, 'em');
});

test('inline and fenced code stay literal, including unclosed fences', () => {
  const [paragraph, code, unclosed] = renderMarkdown(
    '`[test](https://example.org)`\n````js\n  <img>\n```\n````\n~~~\n**literal**'
  ).nodes;
  assert.equal(paragraph.nodes[0].localName, 'code');
  assert.equal(paragraph.nodes[0].nodes[0], '[test](https://example.org)');
  assert.equal(code.findAll('pre')[0].nodes[0].textContent, '  <img>\n```');
  assert.equal(unclosed.findAll('code')[0].textContent, '**literal**');
  assert.equal(code.findAll('img').length, 0);
});

test('unsafe destinations and HTML stay inert, external images wait for a click', () => {
  for (const url of ['javascript:alert', 'data:text/html,x', '//example.org', 'https://a@example.org', 'https://']) {
    const raw = '<img src=x onerror=alert(1)> [test](' + url + ')';
    assert.equal(renderMarkdown(raw).nodes[0].nodes.join(''), raw);
  }
  const [link, , image] = renderMarkdown('[read](https://example.org) ![photo](https://img.example.org/p.png)').nodes[0].nodes;
  assert.equal(link.href, 'https://example.org/');
  assert.match(link.rel, /\bnoopener\b/);
  assert.match(link.rel, /\bnoreferrer\b/);
  assert.equal(image.findAll('a')[0].textContent, 'photo');
  assert.equal(image.findAll('img').length, 0);
  assert.equal(image.findAll('button')[0].textContent, 'Load image · img.example.org');
});

test('headings, strikethrough, nested task lists, aligned tables and quotes', () => {
  const result = renderMarkdown([
    '## A ~~draft~~', '', '> a', '> > b', '', '- [ ] first', '  - [x] next',
    '', 'A|B', ':---|---:', '*alpha*|**beta**'
  ].join('\n'));
  assert.equal(result.findAll('h2')[0].findAll('s')[0].textContent, 'draft');
  assert.equal(result.findAll('blockquote')[0].findAll('blockquote')[0].textContent, 'b');
  assert.equal(result.findAll('ul')[0].findAll('ul').length, 1);
  assert.deepEqual(result.findAll('input').map(t => [t.type, t.disabled, t.checked]),
    [['checkbox', true, false], ['checkbox', true, true]]);
  assert.deepEqual(result.findAll('td').map(c => [c.className, c.textContent]),
    [['qc-left', 'alpha'], ['qc-right', 'beta']]);
});

test('profile mentions and HTTP URLs stay out of code, links and email addresses', () => {
  const result = renderMarkdown('你好，@octo-cat https://example.org/foo. [@other](https://example.net) name@example.com\n~~~\n@no\n~~~');
  assert.deepEqual(result.findAll('a').map(a => a.href),
    ['https://github.com/octo-cat', 'https://example.org/foo', 'https://example.net/']);
  assert.equal(result.findAll('code')[0].textContent, '@no');
  assert.equal(renderMarkdown('(https://example.org/a_(b)).').findAll('a')[0].href, 'https://example.org/a_(b)');
});

test('GitHub attachments support zoom and failure links, lookalike hosts stay inert', () => {
  const path = '/user-attachments/assets/abcde000-abcd-abcd-abcd-abcdef123456';
  const src = 'https://github.com' + path;
  const photo = renderMarkdown('![cat](' + src + ')');
  const image = photo.findAll('img')[0], anchor = photo.findAll('a')[0];
  assert.equal(image.src, src);
  assert.equal(image.referrerPolicy, 'no-referrer');
  assert.equal(image.loading, 'lazy');
  assert.equal(anchor.attributes['data-qc-image'], '');
  image.onerror();
  assert.equal(anchor.attributes['data-qc-image'], undefined);
  assert.equal(anchor.attributes['aria-label'], undefined);
  assert.equal(anchor.href, src);
  assert.match(anchor.textContent, /cat/);
  for (const host of ['https://github.com.example.org', 'http://github.com', 'https://github.com:3000']) {
    const raw = '![caption](' + host + path + ')';
    assert.equal(renderMarkdown(raw).findAll('img').length, 0);
  }
  const disguised = renderMarkdown('[![img](https://github.com' + path + ')](https://example.org)');
  assert.equal(disguised.findAll('a').length, 1);
  assert.equal(disguised.findAll('img').length, 0);
});

test('TeX stays separate from Markdown and has bounded, isolated commands', () => {
  const math = renderMarkdown('From $a_b * c$ to \\(x^2\\).\n\n$$\n\\frac{x}{2}\n$$\n\n~~~math\n\\mathcal{L}\n~~~');
  assert.deepEqual(math.findAll('span').map(n => [n.className, n.textContent]), [
    ['qc-math', '$a_b * c$'], ['qc-math', '\\(x^2\\)'], ['qc-math qc-display', '$$\n\\frac{x}{2}\n$$'],
    ['qc-math qc-display', '\\mathcal{L}\n']
  ]);
  assert.equal(renderMarkdown('Only $3 to $5 each.').findAll('span').length, 0);
  assert.equal(renderMarkdown('~~~js\n$x$\n~~~').findAll('span').length, 0);
  assert.ok(allowedTeX('\\mathcal{L} = \\sum_{i=1}^{n}\\frac{x_i}{2}'));
  assert.ok(allowedTeX('p = 95\\%'));
  assert.ok(allowedTeX('\\begin{pmatrix} 1 & 2 \\\\ 3 & 4 \\end{pmatrix}'));
  for (const unsafe of ['\\href{https://example.org}{x}', '\\require{html}', '\\style{height:100vh}{a}',
    'x% text', 'x\\\\% text', 'x\\\\[99999em] y', 'a&'.repeat(70), 'x\\\\'.repeat(25), '\\begin{matrix}'.repeat(6),
    '\\def\\x{\\x}\\x', '\\begin{evil}', '\\csname', '^^', '{'.repeat(16) + 'x' + '}'.repeat(16), 'x'.repeat(769)]) {
    assert.equal(allowedTeX(unsafe), false, unsafe.slice(0, 24));
  }
});

test('long code can be expanded without changing its source or trusting language labels', () => {
  const text = 'a\n'.repeat(13) + 'last';
  const result = renderMarkdown('~~~../../evil\n' + text + '\n~~~');
  assert.equal(result.findAll('pre')[0].hidden, true);
  const [, toggle] = result.findAll('button');
  assert.equal(toggle.attributes['aria-expanded'], 'false');
  toggle.onclick();
  assert.equal(result.findAll('pre')[0].hidden, false);
  assert.equal(toggle.attributes['aria-expanded'], 'true');
  assert.equal(result.findAll('code')[0].textContent, text);
});

test('excessive text or token counts use a literal readable fallback', () => {
  for (const raw of ['abc'.repeat(4000), '**x** '.repeat(900), '> '.repeat(100) + 'ok', '1. '.repeat(50) + 'ok']) {
    const result = renderMarkdown(raw);
    assert.equal(result.nodes[0].className, 'qc-plain');
    assert.equal(result.textContent, raw);
  }
});
