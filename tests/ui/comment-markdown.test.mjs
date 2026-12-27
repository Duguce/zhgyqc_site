import { test } from 'node:test';
import assert from 'node:assert/strict';
import { renderMarkdown } from '../../themes/qinglan/assets/js/article/comment-markdown.js';

// Record the exact nodes and text emitted without pulling a DOM library into CI.
class Node {
  constructor(localName) {
    this.localName = localName;
    this.nodes = [];
  }
  append(node) { this.nodes.push(node); }
  set innerHTML(_) { assert.fail('Comments must not inject HTML'); }
}
globalThis.document = {
  createDocumentFragment: () => new Node('#fragment'),
  createElement: tag => new Node(tag),
};

test('comment paragraphs, emphasis, quotes and lists preserve reading order', () => {
  const result = renderMarkdown('一行\r\n**重点** *斜体*\n\n未完\n> 引用\n> 下一行\n- a\n- b\n3. _c_');
  const [first, second, quote, list, ordered] = result.nodes;
  assert.deepEqual(result.nodes.map(n => n.localName), ['p', 'p', 'blockquote', 'ul', 'ol']);
  assert.deepEqual(first.nodes.map(n => n.localName || n), ['一行', 'br', 'strong', ' ', 'em']);
  assert.equal(first.nodes[2].nodes[0], '重点');
  assert.deepEqual(second.nodes, ['未完']);
  assert.deepEqual(quote.nodes.map(n => n.localName || n), ['引用', 'br', '下一行']);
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
  assert.equal(code.localName, 'pre');
  assert.equal(code.nodes[0].nodes[0], '  <img>\n```');
  assert.equal(unclosed.nodes[0].nodes[0], '**literal**');
});

test('unsafe destinations and HTML remain inert text, images only become links', () => {
  for (const url of ['javascript:alert', 'data:text/html,x', '//example.org', 'https://a@example.org', 'https://']) {
    const raw = '<img src=x onerror=alert(1)> [test](' + url + ')';
    assert.equal(renderMarkdown(raw).nodes[0].nodes.join(''), raw);
  }
  const [link, , image] = renderMarkdown('[read](https://example.org) ![photo](https://img.example.org/p.png)').nodes[0].nodes;
  assert.equal(link.href, 'https://example.org/');
  assert.match(link.rel, /\bnoopener\b/);
  assert.match(link.rel, /\bnoreferrer\b/);
  assert.equal(image.localName, 'a');
  assert.deepEqual(image.nodes, ['photo']);
});
