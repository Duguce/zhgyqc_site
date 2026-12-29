import assert from 'node:assert/strict';

export async function checkSiteSearch(browser, site, localResponse, checkAccessibility) {
  const base = site + '/features/search/';
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' });
  const errors = [];
  const indices = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/*', route => {
    if (route.request().url().includes('/search/index.')) indices.push(route.request().url());
    return localResponse(route);
  });
  const query = page.locator('#query');
  const clear = page.locator('#clear');
  const filter = type => page.locator('[data-type="' + type + '"]');
  const ready = () => page.waitForSelector('#search-ui:not([aria-busy]) #query');
  const search = async (word, selector) => {
    await query.fill(word);
    await page.waitForFunction(([word, selector]) =>
      history.state?.siteSearch?.q === word && document.querySelector(selector), [word, selector]);
  };
  const fits = () => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
  try {
    await page.goto(site + '/features/');
    assert.equal(indices.length, 0);
    assert.equal(await page.locator('footer a[href$="/features/search/"], .nav-links a[href$="/features/search/"]').count(), 0);
    assert.deepEqual(await page.locator('.feature-entry h2').allTextContents(), ['City Spots', 'Site Search', 'Seasons']);
    assert.deepEqual(await page.locator('.feature-entry[href$="/features/search/"] .feature-entry__modes span').allTextContents(),
      ['Posts', 'Moments', 'Photos']);
    await page.click('.feature-entry[href$="/features/search/"]');
    await ready();
    assert.equal(await page.locator('.app-header h1').innerText(), 'Site Search');
    assert.equal(await page.getAttribute('.app-header a', 'href'), '/features/');
    assert.deepEqual(await page.locator('.filters button').allTextContents(), ['全部', '文章', '随记', '摄影']);
    assert.equal(await query.evaluate(node => node === document.activeElement), false);
    assert.equal(await page.locator('#results img').count(), 0);
    assert.equal(await page.locator('#topics button:visible').count(), 6);
    assert.equal(indices.length, 1);
    await checkAccessibility?.(page);

    // A partially composed word must not search, submit or leave a recent query.
    await query.evaluate(node => {
      node.focus();
      node.dispatchEvent(new CompositionEvent('compositionstart'));
      node.value = 'bei';
      node.dispatchEvent(new InputEvent('input', {isComposing: true}));
      node.form.requestSubmit();
    });
    assert.ok(await page.locator('#matches').isHidden());
    await query.evaluate(node => {
      node.value = '北海';
      node.dispatchEvent(new CompositionEvent('compositionend'));
    });
    await page.waitForSelector('.moment mark');
    assert.equal(await page.locator('.photo').count(), 2);
    assert.equal(await page.locator('#results img').count(), 3);
    assert.deepEqual(await page.locator('.filters span').allTextContents(), ['3', '0', '1', '2']);
    assert.equal(await page.locator('#recent li').count(), 0);
    await checkAccessibility?.(page);
    await query.press('ArrowDown');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'result-0');
    await page.keyboard.press('ArrowUp');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'query');
    await filter('photo').click();
    await page.selectOption('#sort', 'oldest');
    assert.equal(await page.locator('.photo img').count(), 2);
    assert.equal(await page.locator('.moment').count(), 0);
    assert.equal(page.url(), base);
    assert.equal(indices.length, 1);
    await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', {value:{writeText: url => { window.copied = url; }}}));
    await page.click('#share');
    const url = await page.evaluate(() => window.copied);
    assert.equal(new URLSearchParams(new URL(url).hash.slice(1)).get('q'), '北海');
    await page.goto(site + '/404.html');
    assert.equal(await page.locator('main a[href$="/features/search/"]').count(), 1);
    await page.goto(url);
    await ready();
    assert.equal(page.url(), base);
    assert.equal(await query.inputValue(), '北海');
    assert.equal(await page.inputValue('#sort'), 'oldest');
    assert.equal(await filter('photo').getAttribute('aria-pressed'), 'true');
    await page.locator('.photo .primary').first().click();
    await page.waitForSelector('.photo-wall dialog[open]');
    await page.goBack();
    await ready();
    assert.equal(await query.inputValue(), '北海');
    assert.equal(await filter('photo').getAttribute('aria-pressed'), 'true');

    await clear.click();
    await search('余华', '.blog .excerpt mark');
    assert.match(await page.innerText('.excerpt'), /许三观卖血记/);
    await query.press('ArrowDown');
    await page.keyboard.press('Enter');
    await page.waitForSelector('[data-search-visit]');
    assert.ok(await page.evaluate(() => {
      const rect = [...document.querySelectorAll('td')].find(td => td.innerText.includes('余华'))?.getBoundingClientRect();
      return rect?.top > 0 && rect.bottom < innerHeight;
    }));
    await page.goBack();
    await ready();
    assert.equal(await query.inputValue(), '余华');
    await clear.click();
    assert.equal(await page.locator('#recent li').count(), 2);
    await page.getByRole('button', {name:'移除 余华'}).click();
    assert.equal(await page.locator('#recent li').count(), 1);
    await page.click('#forget');
    assert.ok(await page.locator('#recent').isHidden());
    await page.click('[data-theme-toggle]');
    await page.setViewportSize({ width: 320, height: 655 });
    await search('Beihaii', '#suggestion:not([hidden])');
    await page.click('#suggestion');
    assert.equal(await query.inputValue(), 'Beihai');
    assert.equal(await page.locator('#results .primary').count(), 3);
    assert.ok(await fits());
    await page.click('.moment .primary');
    await page.waitForURL(/\/moments\/[^/]+\/$/);
    await page.keyboard.press('Control+k');
    await ready();
    assert.equal(page.url(), base);
    assert.ok(await query.evaluate(node => node === document.activeElement));
    for (const type of ['tool', 'paper']) {
      await page.goto(base + '#q=Beihai&type=' + type);
      await page.waitForSelector('.moment');
      assert.equal(await filter('all').getAttribute('aria-pressed'), 'true');
      assert.equal(page.url(), base);
    }
    await search('City Spots', '#empty:not([hidden])');
    await search('xVerify', '#empty:not([hidden])');
    await search('<img src=x onerror=alert(0)>', '#empty:not([hidden])');
    await query.press('Enter');
    await clear.click();
    assert.equal(await page.locator('#recent img').count(), 0);
    await filter('photo').click();
    assert.ok(await page.locator('.photo').count() > 10);
    const dates = () => page.locator('.photo .meta').allTextContents();
    const newest = await dates();
    assert.deepEqual(newest, [...newest].sort().reverse());
    await page.selectOption('#sort', 'oldest');
    assert.deepEqual(await dates(), [...newest].reverse());
    await page.selectOption('#sort', 'newest');
    assert.ok(await page.locator('.photo img').evaluateAll(imgs => imgs.every(img => {
      const ratio = parseFloat(getComputedStyle(img).aspectRatio);
      return ratio > 0 && Math.abs(img.width - ratio * img.height) < 2;
    })));
    assert.ok(await fits());
    const result = page.locator('.photo .primary').nth(9);
    await result.focus();
    const y = await page.evaluate(() => scrollY);
    assert.ok(y > 0);
    await result.press('Enter');
    await page.waitForSelector('.photo-wall dialog[open]');
    await page.goBack();
    await ready();
    await page.waitForFunction(top => Math.abs(scrollY - top) < 3, y);
    // A second shared link may target the already open search document.
    await page.goto(base + '#q=WSL');
    await page.waitForSelector('.blog mark');
    assert.equal(await query.inputValue(), 'WSL');
    assert.equal(page.url(), base);
    await page.goBack();
    await page.waitForSelector('.photo .primary');
    assert.equal(await filter('photo').getAttribute('aria-pressed'), 'true');
    assert.deepEqual(errors, []);
  } finally { await page.close(); }

  const offline = await browser.newPage();
  try {
    await offline.addInitScript(() => {
      for (const prop of ['sessionStorage', 'localStorage']) {
        Object.defineProperty(window, prop, { get() { throw new Error('Storage unavailable'); } });
      }
    });
    await offline.route('**/*', localResponse);
    await offline.route('**/search/index.*.json', route => route.fulfill({status:503, body:''}), { times:1 });
    await offline.goto(base);
    await offline.waitForSelector('#retry');
    assert.deepEqual(await offline.locator('#fallback nav a').evaluateAll(links => links.map(link => link.pathname)),
      ['/blogs/', '/moments/', '/photos/']);
    await offline.fill('#query', 'WSL');
    await offline.click('#retry');
    await offline.waitForSelector('#results .blog');
    await offline.press('#query', 'Enter');
    await offline.click('#clear');
    assert.equal(await offline.locator('#recent li').count(), 1);
  } finally { await offline.close(); }
}
