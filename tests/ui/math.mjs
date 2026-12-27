import assert from 'node:assert/strict';

// The runner serves only the local build. Count the actual typeset equations,
// including the three inline probabilities in the decision-tree article.
export async function checkMath(page, site) {
  const viewport = page.viewportSize();
  const requests = [];
  const record = request => {
    if (/\/mathjax\//i.test(request.url())) requests.push(request.url());
  };
  page.on('request', record);
  for (const [slug, total, displays] of [
    ['2023-06-18-knn', 11, 2],
    ['2023-06-19-ab-test', 4, 3],
    ['2023-07-22-decision-tree', 8, 1]
  ]) {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(site + '/blogs/' + slug + '/');
    const body = page.locator('.scholar-body__content.math-ready');
    await body.waitFor({ state: 'attached' });
    await page.evaluate(() => document.fonts.ready);
    assert.equal(await body.locator('mjx-container[jax="CHTML"]').count(), total, slug);
    assert.equal(await body.locator('mjx-container[display="true"]').count(), displays, slug);
    assert.equal(await body.locator('mjx-merror').count(), 0, slug);
    const fonts = await page.evaluate(() => [...document.fonts]
      .filter(f => /MJX/.test(f.family)).map(f => f.status));
    assert.ok(fonts.includes('loaded') && !fonts.includes('error'), slug + ' math fonts');

    await page.setViewportSize({ width: 320, height: 800 });
    assert.ok(await body.evaluate(el => el.scrollWidth <= el.clientWidth + 1 &&
      document.documentElement.scrollWidth <= innerWidth), slug + ' narrow screen');
    if (slug === '2023-06-19-ab-test') {
      const long = body.locator('mjx-container[display="true"]').first();
      assert.ok(await long.evaluate(el => {
        if (getComputedStyle(el).overflowX !== 'auto') return false;
        const math = el.querySelector('mjx-math');
        const start = math.getBoundingClientRect().left >= el.getBoundingClientRect().left - 1;
        el.scrollLeft = el.scrollWidth;
        return start && el.scrollLeft > 0 && math.getBoundingClientRect().right <= el.getBoundingClientRect().right + 1;
      }), 'Long equation must scroll from start to finish inside the article');
    }
  }
  assert.deepEqual(requests.filter(url => !url.startsWith(site + '/mathjax/')), [], 'External math requests');
  requests.length = 0;
  await page.setViewportSize(viewport);
  await page.goto(site + '/blogs/2023-12-31-my-reading-list-2023/');
  page.off('request', record);
  assert.deepEqual(requests, [], 'Non-math article requested MathJax');
  assert.equal(await page.locator('#MathJax-script, mjx-container').count(), 0);
}
