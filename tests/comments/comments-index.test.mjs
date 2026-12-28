import assert from 'node:assert/strict';
import {generateKeyPairSync} from 'node:crypto';
import {test} from 'node:test';
import {buildIndex, checkAssociations} from '../../scripts/site/comments-index.mjs';

const config = `
    [params.giscus]
      native = true
      repo = "Duguce/zhgyqc_site"
      repoId = "repo"
      categoryId = "general"

    [params.logo]
      repo = "another"
`;
const env = {
  COMMENTS_CLIENT_ID: 'app',
  COMMENTS_INSTALLATION_ID: '123',
  COMMENTS_PRIVATE_KEY: generateKeyPairSync('rsa', {modulusLength: 2048}).privateKey
    .export({type: 'pkcs8', format: 'pem'}).replaceAll('\n', '\\n')
};
const row = {title:'blogs/hello/', number:7, id:'discussion'};
function page(nodes, cursor = null, overrides = {}) {
  return {data:{node:{isPrivate:false, nameWithOwner:'Duguce/zhgyqc_site',
    discussions:{nodes, pageInfo:{hasNextPage: !!cursor, endCursor: cursor}}, ...overrides}}};
}

test('discussion index is optional and limited to the configured site', async t => {
  const fetch = t.mock.method(globalThis, 'fetch', () => { throw Error('unexpected'); });
  assert.equal(await buildIndex(config, {}), null);
  assert.equal(await buildIndex(config.replace('Duguce/', 'secondary/'), env), null);
  assert.equal(await buildIndex(config.replace('native = true', 'native = false'), env), null);
  assert.equal(fetch.mock.callCount(), 0);
});

test('public index keeps first exact article references and uses only read access', async t => {
  const responses = [
    {token:'temporary'},
    page([row, {...row,title:'blogs/hello'}, {...row,title:'not an article/'}], 'c'),
    page([{...row,id:'duplicate'}, {title:'moments/photo/',id:'photo',number:9}])
  ];
  const fetch = t.mock.method(globalThis, 'fetch', async (url, opts) => {
    assert.equal(opts.redirect, 'error');
    assert.equal(opts.method, 'POST');
    const body = JSON.parse(opts.body);
    if (responses.length === 3) {
      assert.equal(url, 'https://api.github.com/app/installations/123/access_tokens');
      assert.deepEqual(body, {repositories:['zhgyqc_site'],permissions:{discussions:'read'}});
    } else {
      assert.equal(url, 'https://api.github.com/graphql');
      assert.equal(opts.headers.Authorization, 'Bearer temporary');
      assert.deepEqual(body.variables, {repo:'repo',category:'general',cursor:responses.length===2 ? null : 'c'});
    }
    return {ok:true, json:() => responses.shift()};
  });
  const result = await buildIndex(config, env);
  assert.deepEqual({...result}, {'blogs/hello/':{id:'discussion',number:7}, 'moments/photo/':{id:'photo',number:9}});
  assert.equal(fetch.mock.callCount(), 3);
});

test('failed, private or repeated pages never yield a partial discussion index', async t => {
  const data = [];
  t.mock.method(globalThis, 'fetch', async () => ({ok:true, json:() => data.shift()}));
  for (const result of [page([row],null,{isPrivate:true}), page([row],null,{nameWithOwner:'other/site'}),
    {errors:[{message:'denied'}]},page([row],'c')]) {
    data.push({token:'temporary'}, page([row],'c'), result);
    await assert.rejects(buildIndex(config, env));
  }
});

test('association audit compares exact topics to published pages without additional requests', async t => {
  const responses = [
    {token: 'temporary'}, page([row, {...row, number: 8, title: '/blogs/Invalid user text'}], 'c'),
    page([{...row, number: 11, id: 'secondary'}, {...row, number: 12, title: 'moments/old/', id: 'orphan-id'}])
  ];
  const fetch = t.mock.method(globalThis, 'fetch', async () => ({ok: true, json: () => responses.shift()}));
  const messages = [];
  for (const method of ['warn', 'log']) t.mock.method(console, method, message => messages.push(message));
  const issues = [];
  const index = await buildIndex(config, env, issues);
  const csv = [
    'path,slug,title,date,expiryDate,publishDate,draft,permalink,kind,section',
    'content/blogs/hello.md,,"A title, with a comma",,,,false,https://example.org/blogs/hello/,page,blogs',
    'content/moments/new/index.md,,Post,,,,false,https://example.org/moments/new/,page,moments',
    'content/blogs/_index.md,,Blog,,,,false,https://example.org/blogs/,section,blogs',
    'content/other.md,,Other,,,,false,https://example.org/other/,page,other'
  ].join('\r\n');
  checkAssociations(index, issues, () => csv);
  assert.equal(fetch.mock.callCount(), 3);
  assert.deepEqual(issues, [
    {kind:'invalid', number:8}, {kind:'duplicate', number:11, kept:7}, {kind:'orphan', number:12}
  ]);
  assert.equal(index['blogs/hello/'].number, 7);
  assert.equal(index['moments/old/'].number, 12);
  assert.match(messages[0], /no comments yet.*1$/);
  assert.equal(messages[1], 'moments/new/');
  assert.doesNotMatch(messages.join(' '), /Invalid user text|orphan-id|secondary|temporary/);
});

test('Hugo list failures are non-fatal and cannot mark every article as orphaned', t => {
  const messages = [];
  t.mock.method(console, 'warn', text => messages.push(text));
  for (const list of [() => { throw Error('private'); }, () => 'unexpected format']) {
    const issues = [];
    checkAssociations({'blogs/hello/': {id:'id', number:7}}, issues, list);
    assert.deepEqual(issues, []);
  }
  assert.equal(messages.length, 2);
  assert.doesNotMatch(messages.join(' '), /private|unexpected/);
});
