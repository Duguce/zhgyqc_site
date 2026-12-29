// Check the deployed files, including project sites served from a subdirectory.
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { join, sep } from 'node:path';
import { gzipSync } from 'node:zlib';

const page = 'features/search/index.html';
const fullSearch = /\/(?:search\/index\.[a-f0-9]{64}\.json|js\/site-search\.[a-f0-9]{64}\.js)/;
const text = value => typeof value === 'string' && value.trim().length > 0;
const words = values => Array.isArray(values) && values.every(text);
const fields = ['type', 'title', 'url', 'date', 'summary', 'keywords'];
const article = [...fields, 'author', 'sections', 'body'];
const schema = {
  blog: { path: /^blogs\/.+\/$/, keys: article },
  moment: { path: /^moments\/.+\/$/, keys: [...article, 'thumb'] },
  photo: { path: /^photos\/#.+$/, keys: [...fields, 'thumb', 'ratio'] },
};

export async function checkSearch(build) {
  const files = new Set((await readdir(build, {recursive: true})).map(file => file.split(sep).join('/')));
  const search = await readFile(join(build, page), 'utf8');
  const index = search.match(/\bdata-index=["']?(\/(?:[^"'\s>]+\/)?)(search\/index\.[a-f0-9]{64}\.json)(?=["'\s>])/);
  assert.ok(index, 'Missing fingerprinted search index URL on ' + page);
  const [, base, json] = index;

  async function budget(file, kib) {
    assert.ok(files.has(file), 'Missing search asset ' + file);
    const source = await readFile(join(build, file));
    const bytes = gzipSync(source).length;
    assert.ok(bytes <= kib * 1024, file + ' exceeds ' + kib + ' KiB gzip at ' + bytes + ' bytes');
    console.log(file.replace(/\.[a-f0-9]{64}\./, '.'), '(gzip bytes)', bytes, 'of', kib * 1024);
    return source;
  }
  const home = await readFile(join(build, 'index.html'), 'utf8');
  const engine = search.match(/<script\b[^>]*\bsrc=["']?[^"'\s>]*\/(js\/site-search\.[a-f0-9]{64}\.js)/);
  const shortcut = home.match(/<script\b[^>]*\bsrc=["']?[^"'\s>]*\/(js\/search-shortcut(?:\.min)?\.[a-f0-9]{64}\.js)/);
  assert.ok(engine && shortcut, 'Missing search engine or home shortcut');
  await budget(engine[1], 20);
  await budget(shortcut[1], 2);
  const payload = JSON.parse(await budget(json, 100));
  assert.deepEqual(Object.keys(payload).sort(), ['documents', 'synonyms']);
  const {documents, synonyms} = payload;
  assert.ok(Array.isArray(synonyms) && synonyms.every(words), 'Invalid search synonyms');
  assert.ok(Array.isArray(documents) && documents.length, 'Empty search index');

  // JSON destinations are invisible to the HTML link checker. Resolve them
  // against the published file list, without requesting any external links.
  const fragments = new Map();
  function local(url) {
    assert.ok(text(url) && url.startsWith(base) && !url.startsWith('//'), 'Non-local search URL ' + url);
    const [path, hash] = url.slice(base.length).split('#');
    const file = decodeURIComponent(path) + (!path || path.endsWith('/') ? 'index.html' : '');
    assert.ok(files.has(file) && file !== page, 'Invalid search destination ' + url);
    if (hash) {
      assert.ok(file.endsWith('.html'), 'Invalid search anchor ' + url);
      if (!fragments.has(file)) fragments.set(file, new Set());
      fragments.get(file).add(decodeURIComponent(hash));
    }
  }
  const urls = new Set();
  for (const doc of documents) {
    assert.ok(Object.hasOwn(schema, doc.type) && text(doc.title) && text(doc.url), 'Invalid search entry ' + doc.url);
    // A strict allowlist guards against accidentally exporting full image
    // metadata or front matter when the gallery gains new fields.
    const { path, keys } = schema[doc.type];
    assert.ok(Object.keys(doc).every(key => keys.includes(key)), 'Unexpected search field in ' + doc.url);
    assert.ok(path.test(doc.url.slice(base.length)), 'Wrong search destination for ' + doc.type + ': ' + doc.url);
    assert.ok(words(doc.keywords) && typeof doc.summary === 'string' && typeof doc.date === 'string', 'Invalid metadata in ' + doc.url);
    if (doc.type === 'photo') {
      assert.ok(Number.isFinite(doc.ratio) && doc.ratio > 0 && text(doc.thumb), 'Invalid photo preview ' + doc.url);
    } else {
      assert.ok(words(doc.sections) && typeof doc.body === 'string' && typeof doc.author === 'string', 'Invalid article in ' + doc.url);
    }
    assert.ok(!urls.has(doc.url), 'Duplicate search URL ' + doc.url);
    urls.add(doc.url);
    local(doc.url);
    if (doc.thumb) {
      assert.match(doc.thumb, /\.webp$/, 'Expected a WebP thumbnail for ' + doc.url);
      local(doc.thumb);
    }
  }
  for (const file of files) {
    if (!file.endsWith('.html') || file === page) continue;
    const source = file === 'index.html' ? home : await readFile(join(build, file), 'utf8');
    assert.ok(!fullSearch.test(source), file + ' loads the full search index or engine');
    if (!fragments.has(file)) continue;
    const ids = new Set(Array.from(source.matchAll(/\sid=["']?([^"'\s>]+)/g), m => m[1]));
    for (const hash of fragments.get(file)) assert.ok(ids.has(hash), 'Missing search anchor ' + file + '#' + hash);
  }
}
