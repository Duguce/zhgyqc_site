import assert from 'node:assert/strict';

// Run against the same offline Hugo output as the rest of the UI checks.
export async function checkGallery(page, site) {
  const base = site + '/photos/';
  const wall = page.locator('main.photo-wall');
  const home = wall.getByRole('link', {name:'Home', exact:true});
  const prints = wall.locator('.photo-wall__tile');
  const active = wall.locator('.spread.is-active');
  const viewer = wall.locator('dialog[open]');
  const full = viewer.locator('img:not([data-preview])');
  const expectSeries = n => wall.locator('.spread.is-active[data-series="' + n + '"]').waitFor();
  const turn = wall.locator('[data-turn="1"]');
  const select = async n => {
    const count = await wall.locator('.spread').count();
    const start = Number(await active.getAttribute('data-series'));
    for (let i = start; i % count !== n; i++) {
      await turn.click();
      await expectSeries((i + 1) % count);
    }
  };
  await page.setViewportSize({width:1280, height:800});
  await page.goto(base);
  await page.evaluate(() => document.fonts.ready);
  assert.equal(await wall.locator('h1').innerText(), 'Photographs');
  assert.equal(await wall.locator('h1 a, a:has(h1)').count(), 0);
  assert.equal(await home.evaluate(a => a.href), site + '/');
  assert.equal(await wall.locator('.series-list').count(), 0);
  const ids = await prints.evaluateAll(links => links.map(a => a.id));
  assert.equal(ids.length, new Set(ids).size);
  assert.ok(ids.includes('great-wall-along-the-ridge'));
  assert.equal(await wall.locator('img[loading=eager]').count(), 2);
  assert.equal(await active.locator('a').count(), 2);
  await page.locator('[data-light=day]').click();
  const day = wall.locator('[data-print=beihai-white-dagoba-day]');
  const dusk = wall.locator('[data-print=beihai-white-dagoba-night]');
  assert.ok((await day.boundingBox()).width > (await dusk.boundingBox()).width);
  await day.click();
  await full.waitFor();
  await viewer.locator('[data-details]').click();
  assert.match(await viewer.locator('[data-exposure]').innerText(), /13.85 mm.*ISO 2000/);
  assert.match(await viewer.locator('[data-moment]').getAttribute('href'), /beihai-park-stroll/);
  await page.keyboard.press('Escape');
  await viewer.locator('#print-details').waitFor({state:'hidden'});
  await full.dblclick();
  await viewer.locator('.is-zoomed').waitFor();
  await page.keyboard.press('0');
  await page.keyboard.press('Escape');
  await viewer.waitFor({state:'hidden'});
  assert.equal(page.url(), base);
  assert.ok(await day.evaluate(a => a === document.activeElement));

  await page.keyboard.press('ArrowRight');
  await expectSeries(1);
  await wall.evaluate(element => {
    for (const deltaY of [30, 30, 110, 50, 28, 15, 10, 4]) {
      element.dispatchEvent(new WheelEvent('wheel', {deltaY, cancelable:true, bubbles:true}));
    }
  });
  await expectSeries(2);
  assert.equal(await active.getAttribute('data-layout'), 'moon');
  const box = await active.locator('a').first().boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 - 100, box.y + box.height / 2, {steps:6});
  await page.mouse.up();
  await expectSeries(3);
  assert.equal(await viewer.count(), 0);

  for (const [width,height] of [[320,640],[390,844],[844,390],[1366,768]]) {
    await page.setViewportSize({width,height});
    assert.ok(await home.locator('svg').isVisible());
    assert.equal(await home.locator('span').isVisible(), width > 560);
    assert.ok(await home.evaluate(a => {
      const rect = a.getBoundingClientRect();
      const title = a.closest('header').querySelector('h1').getBoundingClientRect();
      return rect.width >= 44 && rect.height >= 44 && rect.left >= title.right &&
        rect.right <= a.nextElementSibling.getBoundingClientRect().left;
    }), 'Home link overlaps gallery navigation at ' + width);
    const pager = await wall.locator('.series-paging').boundingBox();
    assert.ok(Math.abs(pager.x + pager.width / 2 - width / 2) < 1);
    for (let i = 0; i < await wall.locator('[data-series]').count(); i++) {
      await select(i);
      await expectSeries(i);
      assert.ok(await active.evaluate(el => {
        const bounds = el.getBoundingClientRect();
        const footer = document.querySelector('.gallery-foot').getBoundingClientRect();
        return bounds.left >= 0 && bounds.right <= innerWidth + 1 && bounds.bottom <= footer.top + 1;
      }), 'Series ' + i + ' overlaps footer or screen edge at ' + width);
    }
  }
  await wall.locator('button[data-mode=index]').click();
  await wall.locator('.is-arranged').waitFor();
  assert.equal(await wall.locator('.photo-wall__tile:visible').count(), ids.length);
  const dates = await prints.evaluateAll(list => list.map(el => el.dataset.sort));
  assert.deepEqual(dates, [...dates].sort().reverse());
  await prints.last().click();
  await full.waitFor();
  const scroll = await page.evaluate(() => scrollY);
  await page.goBack();
  await viewer.waitFor({state:'hidden'});
  assert.equal(await page.evaluate(() => scrollY), scroll);
  assert.ok(await prints.last().evaluate(a => a === document.activeElement));

  await wall.locator('button[data-mode=selected]').click();
  await expectSeries(7);
  await turn.click();
  await expectSeries(0);
  await wall.locator('[data-turn="-1"]').click();
  await expectSeries(7);
  assert.deepEqual(await prints.evaluateAll(links => links.map(a => a.id)), ids);

  await page.goto(base + '#great-wall-along-the-ridge');
  await full.waitFor();
  await viewer.locator('[data-details]').click();
  assert.ok(await viewer.locator('[data-moment]').isHidden());
  await viewer.locator('[data-close]').click();
  await viewer.waitFor({state:'hidden'});
  assert.equal(page.url(), base);
  assert.ok(await wall.locator('#great-wall-along-the-ridge').isVisible());
  await page.setViewportSize({width:320,height:780});
  await home.click();
  await page.waitForURL(site + '/');
}

// Chromium's touch dispatcher exercises implicit pointer capture on images.
// A mouse drag alone cannot detect a swipe interrupted by lostpointercapture.
export async function checkTouchGallery(browser, localResponse, site) {
  const page = await browser.newPage({
    viewport:{width:390, height:844}, hasTouch:true, isMobile:true, reducedMotion:'reduce'
  });
  page.setDefaultTimeout(6000);
  try {
    await page.route('**/*', localResponse);
    await page.goto(site + '/photos/');
    const client = await page.context().newCDPSession(page);
    const touch = (type, points) => client.send('Input.dispatchTouchEvent', {
      type, touchPoints:points.map(([x,y], i) => ({x,y,id:i + 1}))
    });
    const swipe = async () => {
      await touch('touchStart', [[300,380]]);
      for (const x of [270,220,175,130,90]) await touch('touchMove', [[x,380]]);
      await touch('touchEnd', []);
    };
    await swipe();
    await page.locator('.spread.is-active[data-series="1"]').waitFor();
    await page.locator('.spread.is-active a').first().tap();
    const full = page.locator('dialog img:not([data-preview])');
    await full.waitFor();
    await touch('touchStart', [[160,410],[230,410]]);
    await touch('touchMove', [[110,410],[280,410]]);
    await touch('touchEnd', []);
    await page.locator('.is-zoomed').waitFor();
    const before = await full.boundingBox();
    const url = page.url();
    await swipe();
    assert.ok((await full.boundingBox()).x < before.x - 60);
    assert.equal(page.url(), url);
    await page.touchscreen.tap(155,400);
    await page.touchscreen.tap(155,400);
    await page.locator('.is-zoomed').waitFor({state:'detached'});
    await swipe();
    await page.waitForURL('**/*#*white-dog');
    await page.locator('[data-close]').tap();
    await page.locator('dialog').waitFor({state:'hidden'});
    for (let i = 2; i <= 5; i++) {
      await page.locator('[data-turn="1"]').tap();
      await page.locator('.spread.is-active[data-series="' + i + '"]').waitFor();
    }
    const strip = page.locator('.print-scroll');
    await strip.waitFor();
    await swipe();
    await page.waitForFunction(() => document.querySelector('.print-scroll').scrollLeft > 40);
    assert.ok(await strip.isVisible());
  } finally {
    await page.close();
  }
}
