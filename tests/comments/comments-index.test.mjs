import assert from 'node:assert/strict';
import {generateKeyPairSync} from 'node:crypto';
import {test} from 'node:test';
import {buildIndex} from '../../scripts/site/comments-index.mjs';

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
