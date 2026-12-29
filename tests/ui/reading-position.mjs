import assert from 'node:assert/strict';

export async function checkReadingPosition(page, site) {
  const path = '/blogs/2023-04-04-steps-to-reinstall-mysql_8.0-on-aliyun-ubuntu/';
  const key = 'qinglan.reading:' + path;
  const index = site + '/blogs/';
  const viewport = page.viewportSize();
  const heading = '添加-mysql-80-的-apt-源';
  const open = async (suffix = '') => {
    await page.goto(site + path + suffix);
    await page.evaluate(() => document.fonts.ready);
  };
  const aligned = id => page.waitForFunction(id => {
    const offset = document.querySelector('.wrapper > .header').offsetHeight + 20;
    return Math.abs(document.getElementById(id).getBoundingClientRect().top - offset) < 5;
  }, id, { timeout: 4000 });

  await page.setViewportSize({ width: 1280, height: 800 });
  await open();
  await page.evaluate(id => {
    const offset = document.querySelector('.wrapper > .header').offsetHeight + 20;
    window.scrollBy({ top: document.getElementById(id).getBoundingClientRect().top - offset, behavior: 'instant' });
  }, heading);
  await page.waitForFunction(key => localStorage.getItem(key), key, { timeout: 3000 });
  const mark = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), key);

  // A lookup opens once, without losing a bookmark or writing the query in the URL.
  const passage = 'site-search.passage.v1';
  const lookup = async (terms, suffix = '', saved = Date.now()) => {
    await page.goto(index);
    await page.evaluate(([key, record]) => sessionStorage.setItem(key, JSON.stringify(record)),
      [passage, { path, terms, saved }]);
    await page.goto(site + path + suffix, { referer: site + '/features/search/' });
    await page.evaluate(() => document.fonts.ready);
    assert.equal(await page.evaluate(key => sessionStorage.getItem(key), passage), null);
  };
  await lookup(['删除匿名用户']);
  assert.equal(page.url(), site + path);
  await page.waitForFunction(() => CSS.highlights?.has('search-passage') ||
    document.querySelector('.scholar-search-hit'), null, { timeout: 2000 });
  const hit = await page.getByText('删除匿名用户', { exact: false }).boundingBox();
  assert.ok(hit.y > 0 && hit.y < 700);
  await page.waitForTimeout(600);
  assert.equal(await page.evaluate(key => localStorage.getItem(key), key), JSON.stringify(mark));
  await lookup([]);
  assert.equal(await page.evaluate(() => scrollY), 0);
  await lookup(['删除匿名用户'], '', 1);
  await aligned(heading);

  await lookup(['删除匿名用户'], '#步骤');
  await aligned('步骤');
  assert.equal(await page.evaluate(key => localStorage.getItem(key), key), JSON.stringify(mark));

  // A phone wraps the same paragraphs into more lines. Resume at the heading.
  await page.goto(index);
  await page.setViewportSize({ width: 390, height: 844 });
  await open();
  await aligned(heading);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  await page.evaluate(() => window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }));
  await page.waitForFunction(key => !localStorage.getItem(key), key, { timeout: 3000 });

  // Ignore expired or superseded content even when the path is unchanged.
  for (const change of [{ version: 'previous-edition' }, { saved: 1 }]) {
    await page.goto(index);
    await page.evaluate(([key, mark]) => localStorage.setItem(key, JSON.stringify(mark)), [key, { ...mark, ...change }]);
    await open();
    assert.equal(await page.evaluate(() => scrollY), 0);
    assert.equal(await page.evaluate(key => localStorage.getItem(key), key), null);
  }

  // A bookmark from a different tab must not override the browser's Back entry.
  await page.goto(index);
  await page.evaluate(([key, mark]) => localStorage.setItem(key, JSON.stringify(mark)), [key, mark]);
  await page.goBack();
  assert.equal(await page.evaluate(() => scrollY), 0);
  await page.evaluate(key => localStorage.removeItem(key), key);

  await page.addInitScript(() => {
    if (location.search !== '?blocked-storage') return;
    Object.defineProperty(window, 'localStorage', {
      get() { throw new DOMException('Blocked storage', 'SecurityError'); }
    });
  });
  await open('?blocked-storage#步骤');
  await aligned('步骤');
  await page.setViewportSize(viewport);
}
