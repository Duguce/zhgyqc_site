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
    id, login, body, version: '1'.repeat(64), avatar: '', url, replies: [], reactions: [], createdAt: '2026-06-29T00:00:00Z'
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
  let reads = 0, failRead = false, expired = false, rejectReaction;
  const idle = () => panel.locator('.qc-feed:not([aria-busy])').waitFor();
  try {
    await page.addInitScript(() => Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: async text => { window.copiedCommentLink = text; } }
    }));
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
      const response = { ok: true };
      if (payload.action === 'comment') {
        response.comment = { ...sample('mine', reader.login, payload.body), canEdit: true, canDelete: true };
        thread.comments.push(response.comment);
      } else if (payload.action === 'reply') {
        parent.replies.push(sample('newreply', reader.login, payload.body));
      } else if (payload.action === 'edit') {
        response.comment = thread.comments.find(c => c.id === 'mine');
        response.comment.body = payload.body;
      } else if (payload.action === 'react') {
        if (rejectReaction) {
          await rejectReaction;
          return route.fulfill({ status: 429, json: { error: 'limit' } });
        }
        parent.reactions = payload.active ? [{ content: payload.reaction, count: 1, viewerHasReacted: true }] : [];
        response.reactions = parent.reactions;
      } else if (payload.action === 'logout') thread.viewer = null;
      return route.fulfill({ json: response });
    });

    await page.goto(blog);
    assert.equal(await panel.getAttribute('data-path'), path);
    assert.equal(requests.some(u => /api\/comments|discussion-built|discussion-all|giscus\.app/.test(u)), false);
    await panel.locator('summary').press('Enter');
    await first.locator('.qc-owner').waitFor();
    assert.equal(await panel.locator('.qc-menu button').count(), 0);
    await first.locator('.qc-trigger').first().click();
    assert.equal(await first.getByRole('button', { name: '删除评论' }).count(), 0);
    await first.getByRole('button', { name: '复制评论链接' }).click();
    assert.equal(await page.evaluate(() => window.copiedCommentLink), blog + '#comment-first');
    await first.locator('.qc-trigger').first().click();
    await page.keyboard.press('Escape');
    assert.equal(await first.locator('.qc-trigger').first().getAttribute('aria-expanded'), 'false');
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
    await field.focus();
    await panel.getByRole('button', { name: '更多格式' }).click();
    await panel.getByRole('button', { name: '任务', exact: true }).click();
    assert.equal(await field.inputValue(), '- [ ] 任务');
    await field.fill(draft);
    await panel.locator('.qc-preview-toggle').click();
    assert.equal(await panel.locator('blockquote').textContent(), '测试引用');
    assert.equal(await panel.locator('pre code').textContent(), 'const value = 3');
    await panel.locator('.qc-signin').click();
    await panel.locator('.qc-session').waitFor();
    assert.equal(await field.inputValue(), draft);
    assert.equal(writes.length, 0);
    const initialReads = reads;
    const firstNode = await first.elementHandle();
    await panel.locator('.qc-submit').click();
    await own.locator('pre').waitFor();
    assert.equal(writes[0].headers['x-qinglan-comments'], '1');
    assert.equal(writes[0].headers.origin, site);
    assert.equal(writes[0].path, path);
    assert.equal(await field.inputValue(), '');
    await own.locator('.qc-trigger').click();
    await own.getByRole('button', { name: '编辑', exact: true }).click();
    await own.locator('textarea').fill('edited');
    await own.locator('.qc-submit').click();
    await panel.locator('.qc-text').getByText('edited', { exact: true }).waitFor();
    assert.equal(writes.at(-1).id, 'mine');
    assert.equal(writes.at(-1).baseVersion, '1'.repeat(64));

    const heart = first.locator('.qc-heart').first();
    let release;
    rejectReaction = new Promise(resolve => { release = resolve; });
    await heart.click();
    try {
      await first.locator('.qc-heart[aria-pressed=true]').waitFor();
      assert.equal(await panel.locator('.qc-feed').getAttribute('aria-busy'), 'true');
    } finally { release(); }
    await panel.getByText(/请求过于频繁/).waitFor();
    assert.equal(await heart.getAttribute('aria-pressed'), 'false');
    rejectReaction = null;
    await heart.click();
    await idle();
    await first.locator('.qc-heart[aria-pressed=true]').waitFor();
    assert.equal(writes.at(-1).reaction, 'HEART');
    await heart.click();
    await idle();
    await first.locator('.qc-heart[aria-pressed=true]').waitFor({ state: 'hidden' });
    assert.equal(writes.at(-1).active, false);
    const more = first.locator('.qc-more').first();
    await more.press('Enter');
    await page.keyboard.press('ArrowLeft');
    assert.equal(await page.locator('.qc-picker :focus').getAttribute('aria-label'), '关注');
    await page.keyboard.press('Escape');
    assert.equal(await more.getAttribute('aria-expanded'), 'false');
    assert.ok(await more.evaluate(el => el === document.activeElement));
    await more.click();
    await first.locator('.qc-picker [data-reaction=ROCKET]').click();
    await idle();
    await first.locator('.qc-reactions [data-reaction=ROCKET]').waitFor();
    assert.ok(await panel.evaluate(el => el.scrollWidth <= el.clientWidth));
    assert.equal(reads, initialReads);
    assert.ok(await firstNode.evaluate(node => node.isConnected));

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
    await page.goto(blog + '#comment-child');
    await panel.locator('.qc-locked').waitFor();
    await panel.locator('#comment-child.qc-target').waitFor();
    assert.equal(await panel.locator('textarea').count(), 0);
    await checkPagingAndControls(page, blog, sample, url);
    assert.deepEqual(errors, []);
  } finally {
    await page.close();
  }
}

// The focused reply appears both in the deep-link response and the next
// page. Duplicate rows or a sort confined to the first page are regressions.
async function checkPagingAndControls(page, blog, sample, url) {
  const panel = page.locator('.scholar-comments');
  const older = panel.locator('#comment-older');
  const recent = panel.locator('#comment-recent');
  const direct = panel.locator('#comment-direct');
  const viewer = { login: 'Duguce' };
  const discussion = { url, id: 'topic', canLock: true, reactions: [], locked: false };
  const late = sample('direct', 'Reader', 'A reply beyond the initial page');
  const head = { ...sample('older', 'Reader', 'First'), canDelete: true, replyCount: 2,
    replies: [sample('early', 'Author', 'Existing reply')], replyCursor: 'reply-page' };
  const next = { ...sample('recent', 'Reader', 'word '.repeat(200)), canHide: true, canDelete: true };
  const writes = [];
  const queries = [];
  await page.route('**/api/comments*', async route => {
    const request = route.request();
    const params = new URL(request.url()).searchParams;
    if (request.method() === 'GET') {
      queries.push(Object.fromEntries(params));
      if (params.get('focus') === late.id) {
        return route.fulfill({ json: { viewer, comments: [{ ...head, replies: [...head.replies, late] }] } });
      }
      if (params.get('parent') === head.id) {
        return route.fulfill({ json: { viewer, replies: [late], nextCursor: null, totalCount: 2 } });
      }
      const newest = params.get('sort') === 'newest';
      const lastPage = !!params.get('cursor');
      const comments = [newest !== lastPage ? next : head];
      return route.fulfill({ json: { viewer, discussion, comments, totalCount: 2,
        nextCursor: lastPage ? null : 'next-page' } });
    }
    const payload = request.postDataJSON();
    writes.push(payload);
    const result = { ok: true };
    if (payload.action === 'lock' || payload.action === 'unlock') {
      discussion.locked = payload.action === 'lock';
    } else if (payload.action === 'hide' || payload.action === 'restore') {
      const hidden = payload.action === 'hide';
      result.comment = { ...next, hidden, body: hidden ? '' : next.body };
    } else if (payload.action === 'reply') {
      result.comment = { ...sample('added', viewer.login, payload.body), parentId: head.id };
    } else if (payload.action !== 'delete') {
      return route.fulfill({ status: 409, json: { error: 'duplicate' } });
    }
    return route.fulfill({ json: result });
  });
  const menu = async (scope, label) => {
    await scope.locator('.qc-trigger').first().click();
    await scope.getByRole('button', { name: label, exact: true }).click();
  };
  const confirm = page.locator('.qc-confirm');
  const idle = () => panel.locator('.qc-feed:not([aria-busy])').waitFor();
  await page.setViewportSize({ width: 320, height: 760 });
  await page.goto(blog + '?fixture=paged#comment-direct');
  await direct.waitFor();
  await idle();
  assert.equal(queries.at(-1).focus, late.id);
  await older.locator('.qc-load-replies').click();
  await idle();
  assert.equal(queries.at(-1).cursor, head.replyCursor);
  assert.equal(await direct.count(), 1);
  await panel.locator('.qc-top select').selectOption('newest');
  await recent.waitFor();
  assert.equal(queries.at(-1).sort, 'newest');
  await panel.locator('.qc-feed > .qc-load').click();
  await older.waitFor();
  assert.equal(queries.at(-1).cursor, 'next-page');
  assert.equal(await panel.locator('.qc-comment').first().getAttribute('id'), 'comment-recent');
  await recent.locator('.qc-expand').click();
  assert.equal(await recent.locator('.qc-expand').getAttribute('aria-expanded'), 'true');
  await recent.locator('.qc-expand').click();
  assert.ok(await recent.locator('time').getAttribute('title'));

  await menu(older, '删除评论');
  await panel.getByText(/已有回复/).waitFor();
  assert.equal(await confirm.count(), 0);
  await menu(recent, '删除评论');
  await confirm.waitFor();
  assert.equal(await confirm.evaluate(el => el.ownerDocument.activeElement.textContent), '取消');
  await confirm.getByRole('button', { name: '取消' }).click();
  assert.equal(writes.length, 0);
  await menu(recent, '隐藏评论');
  await confirm.locator('select').selectOption('SPAM');
  await confirm.getByRole('button', { name: '确认隐藏' }).click();
  await recent.locator('.qc-minimized').waitFor();
  assert.equal(writes.at(-1).classifier, 'SPAM');
  assert.equal(writes.at(-1).id, 'recent');
  assert.equal(await recent.locator('.qc-text').count(), 0);
  await menu(recent, '恢复评论');
  await recent.locator('.qc-expand').waitFor();
  assert.equal(writes.at(-1).action, 'restore');
  await menu(recent, '删除评论');
  await confirm.getByRole('button', { name: '确认删除' }).click();
  await recent.waitFor({ state: 'detached' });
  assert.equal(writes.at(-1).action, 'delete');
  assert.equal(writes.at(-1).id, 'recent');

  const reads = queries.length;
  await menu(older, '引用回复');
  const editor = older.locator('.qc-editor');
  const draft = editor.locator('textarea');
  assert.match(await draft.inputValue(), /^> First/);
  await draft.fill('引用后的回复');
  await draft.selectText();
  await editor.getByRole('button', { name: '加粗' }).click();
  assert.equal(await draft.inputValue(), '**引用后的回复**');
  await editor.getByRole('button', { name: '更多格式' }).click();
  await editor.getByRole('button', { name: '公式', exact: true }).waitFor();
  assert.ok(await panel.evaluate(el => el.scrollWidth <= el.clientWidth));
  await editor.locator('.qc-submit').click();
  await older.locator('#comment-added').waitFor();
  assert.equal(writes.at(-1).id, 'older');
  assert.equal(queries.length, reads);

  const main = panel.locator('.qc-feed > form');
  await main.locator('textarea').fill('duplicate');
  await main.locator('.qc-submit').click();
  await panel.getByText(/已提交相同内容/).waitFor();
  assert.equal(await main.locator('textarea').inputValue(), 'duplicate');
  await menu(panel.locator('.qc-top'), '锁定讨论');
  await confirm.getByRole('button', { name: '确认锁定' }).click();
  await panel.locator('.qc-locked').waitFor();
  assert.equal(writes.at(-1).id, 'topic');
  await menu(panel.locator('.qc-top'), '解锁讨论');
  await main.waitFor();
  assert.equal(await main.locator('textarea').inputValue(), 'duplicate');
  assert.equal(writes.at(-1).action, 'unlock');
}
