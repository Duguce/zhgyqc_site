import assert from 'node:assert/strict';

const blog = '/blogs/2026-06-28-my-reading-list-2024-2025/';
const mathBlog = '/blogs/2023-06-18-knn/';
const url = 'https://github.com/Duguce/zhgyqc_site/discussions/7';
const trustedHost = 'https://user-images.githubusercontent.com';
const outside = 'https://media.example.org';
const formulas = String.raw`行内 $x^2$ 和独立公式

$$\mathcal{L} = \mathcal{L}_{CE} + \lambda \mathcal{L}_{KL}$$`;
const sample = (id, body) => ({
  id, login: 'Reader', avatar: '', createdAt: '2026-06-29T00:00:00Z',
  body, url, canEdit: true, canDelete: true, canHide: true, reactions: [], replies: []
});

// Exercise the shipped bundles with the network intercepted, even on pages
// that load the article's own equation renderer before opening comments.
export async function checkRichComments(browser, site, localResponse) {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
  page.setDefaultTimeout(9000);
  const errors = [], requests = [];
  const thread = { viewer: { login: 'Reader' }, discussion: { id: 'thread', url, canLock: true,
    reactions: [], locked: false }, comments: [
    sample('math', formulas),
    sample('code', '```python\ndef score(a):\n    return a ** 2\n```'),
    sample('image', '![山景](' + trustedHost + '/scenery.png)\n\n![自行加载](' + outside + '/sample.png)'),
    sample('long', '```js\n' + 'const term = 42;\n'.repeat(15) + '```'),
  ] };
  const panel = page.locator('.qc');
  const field = panel.locator('.qc-feed > form textarea');
  const preview = panel.locator('.qc-feed > form .qc-preview');
  const fit = async () => assert.ok(await panel.evaluate(el =>
    el.scrollWidth <= el.clientWidth + 1 && document.documentElement.scrollWidth <= innerWidth + 1
  ), 'Comment content must not widen the page');
  page.on('pageerror', error => errors.push(error.message));
  page.on('request', req => requests.push(req.url()));
  try {
    await page.route('**/*', localResponse);
    await page.route(site + '/api/comments*', route => {
      assert.equal(route.request().method(), 'GET');
      return route.fulfill({json: thread});
    });
    const image = route => route.fulfill({contentType: 'image/svg+xml',
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="320" height="120"><rect width="320" height="120" fill="#718d82"/></svg>'});
    await page.route(trustedHost + '/scenery.png', image);
    await page.route(outside + '/sample.png', image);
    await page.goto(site + blog);
    assert.equal(requests.some(u => /api\/comments|discussion-built|discussion-all|\/mathjax\/|\/vendor\/highlight|comment-(?:parser|viewer)/.test(u)), false);
    // Withhold the UI bundle until the API request starts. This catches a
    // serial module -> API waterfall without relying on timing thresholds.
    let release;
    const bundleReady = new Promise(resolve => { release = resolve; });
    await page.route('**/discussion-built*.js', async route => {
      await bundleReady;
      await localResponse(route);
    }, { times: 1 });
    try {
      await Promise.all([
        page.waitForRequest(site + '/api/comments*'),
        page.locator('.scholar-comments summary').click()
      ]);
    } finally {
      release();
    }
    const math = panel.locator('#comment-math mjx-container');
    await panel.locator('#comment-math .qc-math').first().scrollIntoViewIfNeeded();
    await math.nth(1).waitFor();
    assert.equal(await math.count(), 2);
    assert.equal(requests.filter(u => u.includes('comment-parser.')).length, 1);
    // Check that the inline expression has a real glyph, not just a MathJax wrapper.
    assert.ok(await math.first().evaluate(async node => {
      const glyph = node.querySelector('mjx-c');
      if (!glyph || !glyph.getBoundingClientRect().width) return false;
      await document.fonts.ready;
      return document.fonts.check('16px MJXTEX-I') &&
        !['', 'none', 'normal'].includes(getComputedStyle(glyph, '::before').content);
    }));
    await panel.locator('#comment-code pre').scrollIntoViewIfNeeded();
    await panel.locator('#comment-code .chroma .k').first().waitFor();
    assert.equal(requests.filter(u => u.startsWith(site + '/api/comments?')).length, 1);
    assert.equal(requests.filter(u => u.endsWith('/python.js')).length, 1);
    assert.equal(requests.some(u => u.includes('comment-viewer') || u.startsWith(outside)), false);
    await fit();

    const photo = panel.locator('#comment-image');
    await photo.locator('[data-qc-image] img').click();
    const viewer = page.locator('.scholar-lightbox[open]');
    await viewer.waitFor();
    assert.equal(await viewer.locator('img').getAttribute('referrerpolicy'), 'no-referrer');
    assert.equal(await viewer.locator('.scholar-lightbox__caption').textContent(), '山景');
    await page.keyboard.press('Escape');
    await viewer.waitFor({state: 'hidden'});
    await photo.locator('.qc-photo-load').click();
    await photo.locator('img[alt="自行加载"]').waitFor();
    await page.waitForFunction(() => document.querySelector('img[alt="自行加载"]')?.naturalWidth > 0);
    assert.equal(requests.filter(u => u.startsWith(outside)).length, 1);
    const expand = panel.locator('#comment-long .qc-code-toggle');
    assert.equal(await expand.getAttribute('aria-expanded'), 'false');
    assert.equal(requests.some(u => u.endsWith('/javascript.js')), false);
    await expand.click();
    await panel.locator('#comment-long pre').scrollIntoViewIfNeeded();
    await panel.locator('#comment-long code .k').first().waitFor();
    await fit();

    await field.fill('片段');
    await field.selectText();
    await panel.getByRole('button', { name: '加粗', exact: true }).click();
    assert.equal(await field.inputValue(), '**片段**');
    await panel.locator('.qc-toolbar-more').click();
    await panel.getByRole('button', {name:'表格', exact:true}).waitFor();
    await fit();
    await field.fill([
      '## **示例** ~~删除~~ @Duguce',
      '- [x] 第一项\n  - 第二项',
      '| Group | Value |\n| :--- | ---: |\n| A | ' + 'abc'.repeat(80) + ' |',
      '> 引用\n> > 内层',
      formulas,
      '<script>ignored</script> $\\href{https://example.org}{bad}$',
      '```js\nconst enabled = true;\n```'
    ].join('\n\n'));
    await panel.locator('.qc-preview-toggle').click();
    await preview.locator('.qc-display mjx-container').waitFor();
    await preview.locator('.chroma .k').first().waitFor();
    assert.equal(await preview.locator('script, iframe, img, a[href*="example.org"]').count(), 0);
    assert.equal(await preview.locator('s, h2, table, blockquote blockquote, input[type="checkbox"]:checked:disabled').count(), 5);
    assert.equal(await preview.locator('a[href="https://github.com/Duguce"]').count(), 1);
    assert.equal(await preview.locator('.qc-math mjx-container').count(), 2);
    for (const width of [320, 390, 768, 1360]) {
      await page.setViewportSize({width, height: 820});
      await fit();
    }
    await page.goto(site + mathBlog + '#giscus-comments');
    await page.locator('.scholar-body__content.math-ready').waitFor({state:'attached'});
    await panel.locator('#comment-math .qc-display').scrollIntoViewIfNeeded();
    await panel.locator('#comment-math .qc-display mjx-container').waitFor();
    assert.equal(await page.locator('.scholar-body__content mjx-container:not(.qc *)').count(), 11);
    assert.equal(requests.filter(u => u.includes('/mathjax/') && u.endsWith('.js')).length, 2);
    assert.equal(requests.some(u => u.includes('giscus.app') || u.includes('cdnjs.cloudflare.com')), false);

    const openThread = async comments => {
      thread.comments = comments;
      requests.length = 0;
      await page.goto(site + blog);
      await page.locator('.scholar-comments summary').click();
      await panel.locator('.qc-text').first().waitFor();
    };
    await page.setViewportSize({width: 320, height: 760});
    await page.emulateMedia({colorScheme: 'dark'});
    await openThread([sample('plain', '谢谢 @reader https://example.org/a_b_c?ref=it#section')]);
    assert.equal(await panel.locator('#comment-plain .qc-text a').count(), 2);
    assert.equal(requests.some(u => /comment-parser|\/mathjax\/|\/vendor\/highlight/.test(u)), false);
    await fit();

    // Keep expensive enhancements outside the initial viewport until needed.
    const gap = Array.from({length: 4}, (_, i) => sample('plain' + i, '文字'.repeat(240)));
    const wide = '$$' + 'x_i + '.repeat(40) + 'x_n$$';
    await openThread([...gap, sample('below', wide + '\n\n~~~go\nfunc run() {}\n~~~')]);
    const below = panel.locator('#comment-below');
    const equation = below.locator('.qc-display');
    await equation.waitFor({state:'attached'});
    assert.ok(await equation.evaluate(el => el.getBoundingClientRect().top > innerHeight));
    assert.equal(requests.some(u => /\/mathjax\/|\/vendor\/highlight/.test(u)), false);
    await equation.scrollIntoViewIfNeeded();
    await equation.locator('mjx-container').waitFor();
    await below.locator('pre').scrollIntoViewIfNeeded();
    await below.locator('code .k').first().waitFor();
    assert.equal(requests.filter(u => u.endsWith('/go.js')).length, 1);
    assert.ok(await equation.evaluate(el => {
      el.scrollLeft = el.scrollWidth;
      return el.tabIndex === 0 && el.scrollLeft > 0;
    }), 'The long equation must scroll independently');
    await fit();

    // A blocked optional parser should never blank a comment or turn
    // unparsed markup into an active link or image.
    await page.route('**/comment-parser.*.js', route => route.abort(), {times: 1});
    const source = '**原文** ![图片](' + trustedHost + '/scenery.png)';
    await Promise.all([
      page.waitForEvent('requestfailed', request => request.url().includes('comment-parser.')),
      openThread([sample('fallback', source)])
    ]);
    const fallback = panel.locator('#comment-fallback .qc-text');
    assert.equal(await fallback.textContent(), source);
    assert.equal(await fallback.locator('a, img, strong').count(), 0);
    assert.equal(requests.filter(u => u.includes('comment-parser.')).length, 1);
    assert.equal(requests.some(u => u.startsWith(trustedHost)), false);
    assert.deepEqual(errors, []);
  } finally {
    await page.close();
  }
}
