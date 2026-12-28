import assert from 'node:assert/strict';

const path = 'blogs/2026-06-28-my-reading-list-2024-2025/';
const photo = 'https://images.example.org/trail(2).jpg?size=640';

// Feed the paste listener without granting browser clipboard access or
// disturbing a user's real clipboard. False means the browser keeps control.
async function paste(field, text) {
  return field.evaluate((input, value) => {
    const event = new Event('paste', { bubbles: true, cancelable: true });
    Object.defineProperty(event, 'clipboardData', { value: { getData: () => value } });
    input.dispatchEvent(event);
    return event.defaultPrevented;
  }, text);
}

async function checkTyping(field) {
  for (const [shortcut, result] of [
    ['Control+b', '**内容**'], ['Meta+i', '*内容*'], ['Control+k', '[内容](https://)']
  ]) {
    await field.fill('内容');
    await field.selectText();
    await field.press(shortcut);
    assert.equal(await field.inputValue(), result);
  }
  assert.equal(await field.evaluate(el => el.value.slice(el.selectionStart, el.selectionEnd)), 'https://');
  assert.equal(await paste(field, photo), false, 'Do not replace an existing link destination');
  await field.evaluate(el => {
    el.dispatchEvent(new Event('compositionstart'));
    for (const key of ['b', 'Enter']) el.dispatchEvent(new KeyboardEvent('keydown', {
      key, ctrlKey: true, bubbles: true, cancelable: true
    }));
    el.dispatchEvent(new Event('compositionend'));
    el.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', metaKey: true, isComposing: true }));
  });
  assert.equal(await field.inputValue(), '[内容](https://)');
  for (const [first, next] of [
    ['- 文字', '- '], ['  + 缩进', '  + '], ['9. 条目', '10. '], ['- [x] 任务', '- [ ] ']
  ]) {
    await field.fill(first);
    await field.press('Enter');
    assert.equal(await field.inputValue(), first + '\n' + next);
    await field.press('Enter');
    assert.equal(await field.inputValue(), first + '\n');
  }
  await field.fill('- 另起一行');
  await field.press('Shift+Enter');
  assert.equal(await field.inputValue(), '- 另起一行\n');
  await field.fill('~~~\n- code');
  await field.press('Enter');
  assert.equal(await field.inputValue(), '~~~\n- code\n');
  assert.equal(await paste(field, photo), false);
  await field.fill('1) 下一项');
  await field.evaluate(el => el.dispatchEvent(new InputEvent('beforeinput', {
    inputType: 'insertLineBreak', bubbles: true, cancelable: true
  })));
  assert.equal(await field.inputValue(), '1) 下一项\n2) ');
}

export async function checkCommentEditor(browser, site, localResponse) {
  const page = await browser.newPage({ viewport: { width: 320, height: 680 }, reducedMotion: 'reduce' });
  page.setDefaultTimeout(7500);
  const errors = [], writes = [];
  const url = 'https://github.com/Duguce/zhgyqc_site/discussions/7';
  const mine = { url, id: 'mine', login: 'Reader', avatar: '', body: '旧评论', canEdit: true,
    replies: [], reactions: [], version: 'a'.repeat(64), createdAt: '2026-06-29T00:00:00Z' };
  const thread = { viewer: { login: mine.login }, comments: [mine],
    discussion: { id: 'topic', url, reactions: [], locked: false } };
  const main = page.locator('.qc-feed > form');
  const field = main.locator('textarea');
  const draft = main.locator('.qc-draft');
  page.on('pageerror', error => errors.push(error.message));
  try {
    await page.route('**/*', localResponse);
    await page.route(site + '/api/comments*', route => {
      const req = route.request();
      if (req.method() === 'GET') return route.fulfill({ json: thread });
      const payload = req.postDataJSON();
      writes.push(payload);
      return route.fulfill({ json: { ok: true, comment: { ...mine, body: payload.body } } });
    });
    await page.goto(site + '/' + path + '#giscus-comments');
    await checkTyping(field);
    await field.fill('');
    for (const raw of ['https://example.org/', 'http://example.org/image.png',
      'https://guest@example.org/image.png', 'javascript:alert(1)', photo + '\ntext']) {
      assert.equal(await paste(field, raw), false);
    }
    assert.equal(await paste(field, photo), true);
    assert.equal(await field.inputValue(), '![图片](https://images.example.org/trail%282%29.jpg?size=640)');
    await main.locator('.qc-paste-link').click();
    assert.equal(await field.inputValue(), photo);
    assert.ok(await field.evaluate(el => document.activeElement === el));
    await field.fill('');
    await main.locator('.qc-toolbar-more').click();
    const examples = main.getByRole('button', { name: '公式示例' });
    await examples.click();
    await main.locator('.qc-math-samples').waitFor();
    for (const width of [320, 390, 768, 1280]) {
      await page.setViewportSize({ width, height: 680 });
      assert.ok(await main.evaluate(el => el.scrollWidth <= el.clientWidth + 1 &&
        document.documentElement.scrollWidth <= innerWidth + 1));
    }
    await page.keyboard.press('Escape');
    assert.equal(await examples.getAttribute('aria-expanded'), 'false');
    await examples.click();
    await main.getByRole('button', { name: '求和' }).click();
    assert.equal(await field.inputValue(), '$$\\sum_{i=1}^{n} x_i$$');
    await main.locator('.qc-preview-toggle').click();
    await main.locator('.qc-preview .qc-display').waitFor();
    await main.locator('.qc-preview-toggle').click();
    assert.ok(await field.evaluate(el => document.activeElement === el));
    const initial = await field.evaluate(el => el.clientHeight);
    await field.fill('长段落\n'.repeat(40));
    const height = await field.evaluate(el => el.clientHeight);
    assert.ok(height > initial && height < 340);
    await field.fill('还没写完');
    assert.equal(await field.evaluate(el => el.clientHeight), initial);
    assert.match(await draft.textContent(), /此标签页/);
    await page.reload();
    assert.equal(await field.inputValue(), '还没写完');
    assert.match(await draft.textContent(), /恢复/);

    // A saved edit has a base revision. Reloading must not turn that edit
    // into an unchecked overwrite when someone has changed the source.
    const article = page.locator('#comment-mine');
    await article.locator('.qc-trigger').click();
    await article.getByRole('button', { name: '编辑', exact: true }).click();
    const edit = article.locator('textarea');
    await edit.fill('保留我的改动');
    mine.version = 'b'.repeat(64);
    mine.body = '最新原文';
    await page.reload();
    assert.equal(await edit.inputValue(), '保留我的改动');
    assert.ok(await article.locator('.qc-submit').isDisabled());
    await article.locator('.qc-review summary').click();
    assert.deepEqual(await article.locator('.qc-review p').allTextContents(), ['旧评论', '最新原文']);
    await article.locator('.qc-review button').click();
    assert.equal(writes.length, 0);
    await edit.press('Control+Enter');
    await article.getByText('保留我的改动', { exact: true }).waitFor();
    assert.equal(writes.length, 1);
    assert.equal(writes[0].baseVersion, mine.version);

    await page.evaluate(path => sessionStorage.setItem('qinglan:comments:' + path,
      JSON.stringify([['active', 'edit:mine'], ['edit:mine', '旧草稿']])), path);
    await page.reload();
    assert.equal(await edit.inputValue(), '旧草稿');
    assert.ok(await article.locator('.qc-submit').isDisabled());
    await article.locator('.qc-review summary').click();
    assert.deepEqual(await article.locator('.qc-review p').allTextContents(), ['最新原文']);
    await page.addInitScript(() => {
      const save = Storage.prototype.setItem;
      Storage.prototype.setItem = function (key, value) {
        if (key.startsWith('qinglan:comments:')) throw new DOMException('Storage full', 'QuotaExceededError');
        return save.call(this, key, value);
      };
    });
    await page.reload();
    await field.fill('请不要丢失');
    assert.match(await draft.textContent(), /无法暂存/);
    assert.equal(await field.inputValue(), '请不要丢失');
    assert.equal(writes.length, 1);
    assert.deepEqual(errors, []);
  } finally {
    await page.close();
  }
}
