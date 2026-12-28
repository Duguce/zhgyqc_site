import assert from 'node:assert/strict';

const article = '/blogs/2023-06-18-knn/';
const url = 'https://github.com/Duguce/zhgyqc_site/discussions/7';

async function select(target, length) {
  await target.evaluate((element, length) => {
    document.activeElement?.blur();
    const range = document.createRange();
    range.selectNodeContents(element);
    if (length) range.setEnd(document.createTreeWalker(element, NodeFilter.SHOW_TEXT).nextNode(), length);
    const selection = getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
    element.scrollIntoView({ block: 'center', behavior: 'instant' });
  }, length);
}

export async function checkCommentQuotes(browser, site, localResponse) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' });
  page.setDefaultTimeout(7500);
  const errors = [], requests = [], writes = [];
  let pageAway = false;
  page.on('pageerror', error => errors.push(error.message));
  const sample = (id, login, body) => ({ id, login, body, avatar: '', url, createdAt: new Date().toISOString(),
    replies: [], reactions: [], canEdit: login === 'Reader', version: 'a'.repeat(64) });
  const original = sample('first', 'Author', '引用这句话，保留后半句。');
  const thread = { viewer: { login: 'Reader' }, comments: [original],
    discussion: { id: 'topic', url, locked: false, reactions: [] } };
  const field = page.locator('.qc-feed > form textarea');
  const preview = page.locator('.qc-feed > form .qc-preview-toggle');
  const button = page.locator('.scholar-quote');
  const paragraph = page.locator('.scholar-body__content > p').first();
  const highlight = () => page.waitForFunction(() =>
    CSS.highlights?.has('passage') || document.querySelector('.scholar-quoted'));
  try {
    await page.route('**/*', localResponse);
    await page.route(site + '/api/comments*', route => {
      const request = route.request(), query = new URL(request.url()).searchParams;
      if (request.method() === 'GET') {
        requests.push(Object.fromEntries(query));
        if (query.get('focus') === 'gone') return route.fulfill({ status: 404, json: { error: 'not-found' } });
        if (query.get('parent')) return route.fulfill({ json: { viewer: thread.viewer, replies: original.replies } });
        if (pageAway && !query.get('focus')) {
          return route.fulfill({ json: { ...thread, comments: [original], nextCursor: 'beyond-first-page' } });
        }
        return route.fulfill({ json: thread });
      }
      const payload = request.postDataJSON();
      writes.push(payload);
      if (payload.action === 'edit') {
        pageAway = true;
        thread.comments[1].body = '在另一标签页保存了修改';
        thread.comments[1].version = 'b'.repeat(64);
        return route.fulfill({ status: 409, json: { error: 'conflict' } });
      }
      if (payload.action === 'reply') {
        original.replies.push({ ...sample('child', 'Reader', payload.body), parentId: original.id });
        return route.fulfill({ status: 502, json: { error: 'uncertain' } });
      }
      if (payload.action === 'react') {
        thread.viewer = { login: 'SomeoneElse' };
        return route.fulfill({ status: 502, json: { error: 'unavailable' } });
      }
      if (payload.body !== '请求没有到达') thread.comments.push(sample('mine', 'Reader', payload.body));
      return route.abort();
    });
    await page.goto(site + article + '?test=selection');
    await page.locator('.scholar-body__content.math-ready').waitFor();
    await select(paragraph, 8);
    await button.waitFor();
    assert.equal(await page.evaluate(() => getSelection().toString()), '本文分享第一个机');
    assert.deepEqual(requests, []);
    await page.keyboard.press('Escape');
    await button.waitFor({ state: 'hidden' });
    await select(paragraph, 9);
    await button.click();
    await field.waitFor();
    const first = await field.inputValue();
    assert.ok(first.startsWith('> 本文分享第一个机器'));
    assert.ok(first.includes('[查看原文](' + site + article + '#quote-'));
    assert.ok(!first.includes('?test'));
    assert.equal(requests.length, 1);
    await preview.click();
    const jump = page.locator('.qc-preview .qc-source');
    await jump.waitFor();
    await paragraph.evaluate(p => p.before(document.createElement('hr')));
    await jump.click();
    await highlight();
    assert.equal(requests.length, 1, 'Quoting from a page with a query must not reload the page');
    assert.ok(await paragraph.evaluate(el => el.getBoundingClientRect().top < innerHeight / 2));
    const hash = new URL(page.url()).hash;
    assert.match(hash, /^#quote-/);

    // Keyboard action from an existing preview must preserve the draft.
    await select(page.locator('.scholar-body__content mjx-container[display]').first());
    await button.waitFor();
    await page.keyboard.press('Alt+q');
    await field.waitFor();
    assert.ok((await field.inputValue()).includes(first.trim()));
    assert.match(await field.inputValue(), /\$\$d\(.*\\sqrt.*\$\$/);
    await field.fill('');
    await select(page.locator('.scholar-body__content pre code .line').first());
    await button.click();
    assert.match(await field.inputValue(), /^> `{3}python\n> .+/);
    await field.fill(first);
    await page.locator('.qc-feed > form .qc-submit').click();
    await page.locator('#comment-mine .qc-source').waitFor();
    assert.equal(requests.at(-1).sort, 'newest');
    assert.equal(writes.length, 1);
    assert.equal(await field.inputValue(), '');
    await paragraph.evaluate(p => { p.textContent = '已经改写的内容'; });
    await page.locator('#comment-mine .qc-source').click();
    await page.locator('.scholar-quote-status').getByText(/原文可能已修改/).waitFor();

    await page.setViewportSize({ width: 320, height: 740 });
    await select(page.locator('#comment-first .qc-text p'), 5);
    await button.click();
    const reply = page.locator('#comment-first textarea');
    assert.ok((await reply.inputValue()).includes('> 引用这句话'));
    assert.ok(!(await reply.inputValue()).includes('保留后半句'));
    await reply.press('Control+Enter');
    await page.locator('#comment-child').waitFor();
    assert.equal(requests.at(-1).parent, 'first');
    assert.equal(writes.length, 2);
    await field.fill('请求没有到达');
    await field.press('Control+Enter');
    await page.getByText(/仍无法确认/).waitFor();
    assert.equal(await field.inputValue(), '请求没有到达');
    assert.equal(writes.length, 3);

    const own = page.locator('#comment-mine');
    await own.locator('.qc-trigger').click();
    await own.getByRole('button', { name: '编辑', exact: true }).click();
    await own.locator('textarea').fill('我的编辑');
    await own.locator('.qc-submit').click();
    await own.getByText(/原评论已更改/).waitFor();
    await own.locator('.qc-refresh').click();
    await own.locator('.qc-review').waitFor();
    assert.equal(requests.at(-1).focus, 'mine');
    assert.equal(await own.locator('textarea').inputValue(), '我的编辑');
    assert.equal(await own.locator('.qc-submit').isDisabled(), true);
    assert.equal(writes.length, 4);
    await page.locator('#comment-first .qc-heart').first().click();
    await page.getByText(/登录账号已变化/).waitFor();
    assert.equal(await page.locator('.qc-session').count(), 0);
    assert.equal(writes.length, 5);
    pageAway = false;
    thread.viewer = { login: 'Reader' };
    await page.goto(site + article + '#comment-gone');
    await page.getByText(/已隐藏或不可用/).waitFor();
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    await page.goto(site + article + hash);
    await page.reload();
    await highlight();
    assert.equal(await page.locator('.scholar-comments[open]').count(), 0);
    assert.deepEqual(errors, []);
  } finally {
    await page.close();
  }
}
