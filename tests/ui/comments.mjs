import assert from 'node:assert/strict';

// Route every request locally, including the OAuth return. No browser test
// should sign a real visitor in or leave a comment on the public repository.
export async function checkComments(browser, site, localResponse) {
  const page = await browser.newPage({
    viewport: { width: 320, height: 760 }, reducedMotion: 'reduce', colorScheme: 'dark'
  });
  page.setDefaultTimeout(6500);
  const errors = [], writes = [], requests = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('request', request => requests.push(request.url()));
  const path = 'blogs/2026-06-28-my-reading-list-2024-2025/';
  const blog = site + '/' + path;
  const url = 'https://github.com/Duguce/zhgyqc_site/discussions/7';
  const sample = (id, login, body) => ({
    id, login, body, avatar: '', url, replies: [], reactions: [], createdAt: '2026-06-29T00:00:00Z'
  });
  const parent = sample('first', 'Reader', 'A **book** and an <img src=x onerror=alert(1)>');
  parent.replies.push(sample('child', 'Duguce', '你好'));
  const second = sample('second', 'Another-reader', 'Long text ' + 'word'.repeat(100));
  const thread = { viewer: null, discussion: { url, id: 'topic', locked: false, reactions: [] },
    comments: [parent, second] };
  const reader = { login: 'Example', avatar: '' };
  const panel = page.locator('.scholar-comments');
  const field = panel.locator('.qc-feed > form textarea');
  const first = panel.locator('.qc-comment').first();
  const own = panel.locator('.qc-comment').filter({ has: page.locator('.qc-meta strong', { hasText: 'Example' }) });
  let reads = 0, failRead = false, expired = false;
  try {
    await page.route('**/*', localResponse);
    await page.route('**/api/comments*', async route => {
      const request = route.request();
      const query = new URL(request.url()).searchParams;
      if (request.method() === 'GET') {
        if (query.get('path') !== path) {
          return route.fulfill({ json: { viewer: null, discussion: null, comments: [] } });
        }
        if (query.get('action') === 'login') {
          thread.viewer = reader;
          return route.fulfill({ contentType: 'text/html',
            body: '<script>location.replace("/' + path + '#giscus-comments")</script>' });
        }
        if (failRead) return route.abort();
        reads++;
        return route.fulfill({ json: thread });
      }
      const payload = request.postDataJSON();
      writes.push({ ...payload, headers: await request.allHeaders() });
      if (expired) return route.fulfill({ status: 401, json: { error: 'unauthorized' } });
      if (payload.action === 'comment') {
        thread.comments.push({ ...sample('mine', reader.login, payload.body), canEdit: true });
      } else if (payload.action === 'reply') {
        parent.replies.push(sample('newreply', reader.login, payload.body));
      } else if (payload.action === 'edit') {
        thread.comments.find(c => c.id === 'mine').body = payload.body;
      } else if (payload.action === 'react') {
        parent.reactions = payload.active ? [{ content: payload.reaction, count: 1, viewerHasReacted: true }] : [];
      } else if (payload.action === 'logout') thread.viewer = null;
      return route.fulfill({ json: { ok: true } });
    });

    await page.goto(blog);
    assert.equal(await panel.getAttribute('data-path'), path);
    assert.equal(requests.some(u => /api\/comments|discussion-built|discussion\.min|giscus\.app/.test(u)), false);
    await panel.locator('summary').press('Enter');
    await first.locator('.qc-owner').waitFor();
    assert.equal(await first.locator('img').count(), 0);
    assert.equal(await first.locator('.qc-text strong').textContent(), 'book');
    assert.ok(await panel.evaluate(el => el.scrollWidth <= el.clientWidth));
    await panel.locator('select').selectOption('newest');
    assert.equal(await first.locator('.qc-meta strong').first().textContent(), 'Another-reader');
    await panel.locator('summary').click();
    await panel.locator('summary').click();
    assert.equal(reads, 1);
    await page.locator('[data-theme-toggle]').click();
    assert.equal(await page.locator('html').getAttribute('data-theme'), 'light');
    const draft = '看完了 **书单**\n\n> 测试引用\n\n```js\nconst value = 3\n```';
    await field.fill(draft);
    await panel.locator('.qc-preview-toggle').click();
    assert.equal(await panel.locator('blockquote').textContent(), '测试引用');
    assert.equal(await panel.locator('pre code').textContent(), 'const value = 3');
    await panel.locator('.qc-signin').click();
    await panel.locator('.qc-session').waitFor();
    assert.equal(await field.inputValue(), draft);
    assert.equal(writes.length, 0);
    await panel.locator('.qc-submit').click();
    await own.locator('pre').waitFor();
    assert.equal(writes[0].headers['x-qinglan-comments'], '1');
    assert.equal(writes[0].headers.origin, site);
    assert.equal(writes[0].path, path);
    assert.equal(await field.inputValue(), '');
    await own.getByRole('button', { name: '编辑' }).click();
    await own.locator('textarea').fill('edited');
    await own.locator('.qc-submit').click();
    await panel.locator('.qc-text').getByText('edited', { exact: true }).waitFor();
    assert.equal(writes.at(-1).id, 'mine');

    const heart = first.locator('.qc-heart').first();
    await heart.click();
    await first.locator('.qc-heart[aria-pressed=true]').waitFor();
    assert.equal(writes.at(-1).reaction, 'HEART');
    await heart.click();
    await first.locator('.qc-heart[aria-pressed=true]').waitFor({ state: 'hidden' });
    assert.equal(writes.at(-1).active, false);
    await first.locator('.qc-more').first().click();
    await first.locator('.qc-picker [data-reaction=ROCKET]').click();
    await first.locator('.qc-reactions [data-reaction=ROCKET]').waitFor();
    assert.ok(await panel.evaluate(el => el.scrollWidth <= el.clientWidth));

    const reply = first.locator('.qc-reply').first();
    await reply.getByRole('button', { name: '回复' }).click();
    assert.equal(await reply.locator('textarea').inputValue(), '@Duguce ');
    await reply.locator('textarea').fill('@Duguce 谢谢');
    expired = true;
    await reply.locator('.qc-submit').click();
    await panel.getByText(/请重新登录/).waitFor();
    expired = false;
    await reply.locator('.qc-signin').click();
    await panel.locator('.qc-session').waitFor();
    assert.equal(await reply.locator('textarea').inputValue(), '@Duguce 谢谢');
    failRead = true;
    await reply.locator('.qc-submit').click();
    await panel.getByText(/操作已完成/).waitFor();
    assert.equal(writes.at(-1).id, 'child');
    const sent = writes.length;
    failRead = false;
    await panel.locator('.qc-notice button').click();
    await first.getByText('@Duguce 谢谢', { exact: true }).waitFor();
    assert.equal(writes.length, sent);
    assert.equal(requests.some(u => u.includes('giscus.app')), false);

    await panel.locator('.qc-session button').click();
    await panel.locator('.qc-signin').waitFor();
    await field.fill('local only');
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(site + '/moments/2026-06-01-capturing-the-moon/?comments=auth-error#giscus-comments');
    await panel.getByText(/Sign-in was cancelled/).waitFor();
    assert.equal(await field.inputValue(), '');
    assert.ok(!page.url().includes('auth-error'));
    thread.discussion.locked = true;
    await page.goto(blog + '#giscus-comments');
    await panel.locator('.qc-locked').waitFor();
    assert.equal(await panel.locator('textarea').count(), 0);
    assert.deepEqual(errors, []);
  } finally {
    await page.close();
  }
}
