import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { createEngine } from '../../assets/site-search/engine.mjs';

// The synonym groups use JSON-compatible YAML so these tests need no packages.
const synonyms = JSON.parse(readFileSync(new URL('../../data/search/synonyms.yaml', import.meta.url)));
const documents = [
  { type: 'moment', title: 'From Day to Dusk at Beihai Park', url: '/moments/beihai/', date: '2026-08-23',
    keywords: ['Beijing', 'City Walk'], body: 'Evening Lights at Beihai Park | 华灯初上的北海公园' },
  { type: 'photo', title: 'The White Dagoba across Beihai Lake', url: '/photos/#day', date: '2026-08-23' },
  { type: 'photo', title: 'The White Dagoba reflected at dusk', url: '/photos/#night', date: '2026-08-23',
    keywords: ['Beihai Park'] },
  { type: 'photo', title: 'The Xi’an Bell Tower lit at night', url: '/photos/#xian', date: '2025-12-06' },
  { type: 'blog', title: '我的阅读书单-2024&2025', url: '/blogs/reading/', date: '2026-06-28',
    author: 'Yu Ching San', summary: '十本书', body: '📚'.repeat(80) + '\n6 活着 余华 ⭐⭐⭐⭐⭐\n' + '其他书目'.repeat(40) },
  { type: 'blog', title: 'WSL2网络代理配置（实现自由切换）', url: '/blogs/wsl/', date: '2023-12-12' },
  { type: 'blog', title: 'A/B试验概述', url: '/blogs/ab/' },
  { type: 'blog', title: '上传大模型到huggingface的方法（不用梯子）', url: '/blogs/huggingface/' },
  { type: 'blog', title: '决策树算法概述', url: '/blogs/tree/', keywords: ['Machine Learning'] },
  { type: 'moment', title: 'Looking Up: Two Faces of the Moon', url: '/moments/moon/', keywords: ['Night Sky'] },
  { type: 'moment', title: 'Autumn Trails: Legends of Fenghuangling', url: '/moments/trails/', keywords: ['Hiking'] },
  { type: 'moment', title: 'At the Crossroads', summary: 'AI-Generated Image', url: '/moments/reflection/' },
  { type: 'photo', title: 'Snow rests on glossy green leaves', url: '/photos/#snow' },
  { type: 'photo', title: 'A rainbow over the Oriental Pearl Tower', keywords: ['Shanghai Bund rainbow'], url: '/photos/#rainbow' }
];
const search = createEngine(documents, synonyms);
const urls = query => search(query).results.map(result => result.doc.url);

test('Chinese place names, pinyin with tone marks and source titles share the same results', () => {
  for (const query of ['北海', '北海公园', 'Beihai', 'Běi Hǎi', '北海 2026', 'beihaigongyuan']) {
    assert.deepEqual(urls(query), ['/moments/beihai/', '/photos/#day', '/photos/#night'], query);
  }
  assert.deepEqual(urls('北京 Beihai'), ['/moments/beihai/']);
  const xian = search('西安').results[0];
  assert.ok(xian.terms.includes('Xi’an'), 'keep the source apostrophe for highlights');
  assert.deepEqual(urls("Xi'an"), urls('西安'));
});

test('month and day queries filter document dates, while year terms can find retrospective titles', () => {
  const expected = urls('北海');
  for (const query of ['2026年8月', '2026/08', '２０２６．０８', '2026 8', '202608', 'August 2026',
    '北海８月', '2026年8月23日', '2026-08-23', 'Beihai 2026-8']) {
    assert.deepEqual(urls(query), expected, query);
  }
  assert.deepEqual(urls('2026年13月'), []);
  assert.deepEqual(urls('北海 2026-06'), []);
  assert.deepEqual(urls('书单 2024'), ['/blogs/reading/']);
  assert.deepEqual(urls('2024&2025'), ['/blogs/reading/']);
});

test('blog authors, bilingual reading lists, full-width punctuation and short technical terms', () => {
  for (const query of ['Yu Ching San', 'Reading List', 'Book Recommendations', '读书清单']) {
    assert.deepEqual(urls(query), ['/blogs/reading/'], query);
  }
  for (const query of ['LLM', '大语言模型', 'Hugging Face']) {
    assert.deepEqual(urls(query), ['/blogs/huggingface/'], query);
  }
  assert.deepEqual(urls('ML'), ['/blogs/tree/']);
  for (const query of ['AI', '人工智能', 'Artificial Intelligence']) {
    assert.deepEqual(urls(query), ['/moments/reflection/'], query);
  }
  assert.deepEqual(urls('ＷＳＬ２，代理'), ['/blogs/wsl/']);
  assert.deepEqual(urls('WSL'), ['/blogs/wsl/']);
  assert.deepEqual(urls('Ａ／Ｂ'), ['/blogs/ab/']);
});

test('a body match returns the literal anchor and a short excerpt around it', () => {
  for (const query of ['余华', '活着', 'Yu Hua', 'huo zhe', '余华 活着']) {
    const [hit] = search(query).results;
    assert.equal(hit.doc.url, '/blogs/reading/');
    assert.equal(hit.bodyHit, true);
    assert.ok(hit.snippet.includes(hit.terms[0]));
    assert.ok(hit.snippet.includes('活着 余华'));
    assert.ok(hit.snippet.length <= 120 && hit.snippet.isWellFormed());
  }
  assert.equal(search('北海').results[0].bodyHit, false);
  assert.equal(search('北京').results[0].bodyHit, false);
});

test('only matching book rows are shown, with compact ratings and literal passage anchors', () => {
  const doc = { type: 'blog', title: '阅读书单', url: '/books/', body: [
    '序号 书名 作者 推荐指数', '4 掌舵三部曲 龙在宇 ⭐⭐⭐⭐', '5 许三观卖血记 余华 ⭐⭐⭐⭐⭐',
    '6 活着 余华 ⭐⭐⭐⭐⭐', '7 未来简史 尤瓦尔·赫拉利 ⭐⭐⭐⭐', '8 兄弟 余华 ⭐⭐⭐⭐'
  ].join('\n') };
  const books = createEngine([doc], synonyms);
  const result = books('Yu Hua').results[0];
  assert.equal(result.snippet, '许三观卖血记 余华 · 5 星　/　活着 余华 · 5 星');
  assert.equal(result.terms[0], '余华');
  assert.equal(books('活着').results[0].snippet, '活着 余华 · 5 星');
  assert.equal(books('未来简史').results[0].snippet, '未来简史 尤瓦尔·赫拉利 · 4 星');
  assert.ok(doc.body.includes('6 活着 余华 ⭐⭐⭐⭐⭐'));
});

test('passage excerpts stay in the matched paragraph', () => {
  const find = createEngine([{ title: '阅读笔记', url: '/notes/', body: '引言\n第一段的细节\n下一段的话题' }]);
  assert.equal(find('细节').results[0].snippet, '第一段的细节');
});

test('all suggested topics resolve and photo and travel aliases match specific metadata', () => {
  for (const topic of ['秋天', '阅读书单', '北京', '机器学习', '城市漫步', '月亮']) {
    assert.ok(urls(topic).length > 0, topic);
  }
  assert.deepEqual(urls('城市漫步'), ['/moments/beihai/']);
  assert.deepEqual(urls('爬山'), ['/moments/trails/']);
  assert.deepEqual(urls('夜景'), ['/photos/#xian', '/moments/beihai/']);
  assert.deepEqual(urls('夜空'), ['/moments/moon/']);
  assert.deepEqual(urls('上海 彩虹'), ['/photos/#rainbow']);
  assert.deepEqual(urls('上海外滩'), ['/photos/#rainbow']);
  assert.deepEqual(urls('雪'), ['/photos/#snow']);
});

test('split adjacent known topics only when the exact Chinese phrase has no matches', () => {
  assert.deepEqual(urls('上海彩虹'), ['/photos/#rainbow']);
  assert.deepEqual(urls('西安夜景'), urls('西安 夜景'));
  assert.deepEqual(urls('上海彩虹桥'), []);
  const literal = { title: '上海彩虹', url: '/blogs/rainbow/' };
  const find = createEngine([...documents, literal], synonyms);
  assert.deepEqual(find('上海彩虹').results.map(r => r.doc), [literal]);
});

test('rank titles above sections, metadata and body, then keep the best result per URL', () => {
  const rank = createEngine([
    { title: 'Guide', url: '/1', body: '安装流程' },
    { title: 'Guide', url: '/2', keywords: ['安装流程'] },
    { title: 'Guide', url: '/3', sections: ['安装流程'] },
    { title: '安装流程', url: '/4', date: '2024' },
    { title: '安装流程', url: '/1', date: '2025' }
  ]);
  const { results } = rank('安装');
  assert.deepEqual(results.map(r => r.doc.url), ['/1', '/4', '/3', '/2']);
  assert.equal(results[0].doc.title, '安装流程');
  assert.ok(results.every((r, i) => !i || results[i - 1].score >= r.score));
  assert.equal(results[2].bodyHit, true);
});

test('suggest one correction for long English typos, never guess abbreviations or mid-word matches', () => {
  for (const query of ['Beihi', 'Beihaii', 'Beixai', 'Behiai']) {
    const { results, suggestion } = search(query);
    assert.equal(suggestion, 'Beihai');
    assert.deepEqual(results.map(r => r.doc.url), urls('Beihai'));
    assert.ok(results[0]?.terms.includes('Beihai'));
  }
  assert.equal(search('Beihaii 2026').suggestion, 'Beihai 2026');
  assert.equal(search('beih').suggestion, '');
  assert.deepEqual(urls('beih'), ['/moments/beihai/', '/photos/#day', '/photos/#night']);
  for (const query of ['CL', 'ACM', 'ihai', 'bxhay', 'Beihaii 2025']) {
    assert.deepEqual(search(query), { results: [], suggestion: '' }, query);
  }
});

test('empty, punctuation-only, unknown and oversized inputs produce no suggestions', () => {
  for (const query of [undefined, '', ' ', '【】！', '.*+?[]{}', '羽毛笔', 'a'.repeat(1000)]) {
    assert.deepEqual(search(query), { results: [], suggestion: '' });
  }
});
