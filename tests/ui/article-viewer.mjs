import assert from 'node:assert/strict';

const stroll = '/moments/2026-08-23-beihai-park-stroll/';

export async function checkArticleViewer(browser, site, localResponse) {
  const page = await browser.newPage({ viewport: { width: 1360, height: 900 }, reducedMotion: 'reduce' });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.setDefaultTimeout(6500);
  try {
    await page.route('**/*', localResponse);
    const requests = [];
    page.on('request', r => requests.push(r.url()));
    // Even if the first responsive candidate fails, retry must keep srcset
    // selection and the original zoom target intact.
    await page.route('**/*-day_hu*800x0*.webp', route => route.abort(), { times: 1 });
    await page.goto(site + stroll);
    const thumbnail = page.locator('img[data-full-src]').first();
    await page.locator('.scholar-image-error button').click();
    await page.locator('.scholar-image-error').waitFor({ state: 'detached' });
    assert.ok(await thumbnail.getAttribute('srcset'));
    await thumbnail.scrollIntoViewIfNeeded();
    const [inline, original] = await thumbnail.evaluate(async img => {
      await img.decode();
      return [img.currentSrc, new URL(img.dataset.fullSrc, location.href).href];
    });
    const dialog = page.locator('.scholar-lightbox[open]');
    const preview = dialog.locator('img');
    const retry = dialog.locator('.scholar-lightbox__retry');
    const trigger = thumbnail.locator('..');
    const scroll = await page.evaluate(() => scrollY);
    // Fail the larger WebP independently of the already decoded inline file.
    await page.route('**/*-day_hu*1200x0*.webp', route => route.abort(), { times: 1 });
    await thumbnail.click();
    await retry.waitFor();
    assert.equal(await preview.evaluate(img => img.src), inline);
    assert.equal(await dialog.locator('a').evaluate(a => a.href), original);
    await retry.click();
    await dialog.locator('img[src*="1200x0"]').waitFor();
    assert.ok(await retry.isHidden());
    assert.ok(!requests.includes(original));

    await preview.hover();
    await page.mouse.wheel(0, -200);
    await dialog.locator('.is-zoomed').waitFor();
    await dialog.locator('img[src*="1600x0"]').waitFor();
    assert.ok(!requests.includes(original));
    await page.keyboard.press('+');
    await page.waitForFunction(url => document.querySelector('.scholar-lightbox img')?.src === url, original);
    const left = (await preview.boundingBox()).x;
    await page.keyboard.press('ArrowRight');
    assert.ok((await preview.boundingBox()).x < left);
    await page.keyboard.press('0');
    assert.equal(await dialog.locator('.is-zoomed').count(), 0);
    await page.keyboard.press('Escape');
    await dialog.waitFor({ state: 'detached' });
    await page.waitForFunction(() => !document.documentElement.style.overflow);
    assert.ok(await trigger.evaluate(el => el === document.activeElement));
    assert.ok(Math.abs(await page.evaluate(() => scrollY) - scroll) < 2);

    // Closing a preview while its sharp version is in flight must not
    // replace the next image when that previous request finishes.
    let delayed;
    const pattern = '**/*-night_hu*1200x0*.webp';
    await page.route(pattern, route => { delayed = route; }, { times: 1 });
    await Promise.all([
      page.waitForRequest(pattern),
      page.locator('img[data-full-src]').nth(1).click()
    ]);
    await preview.evaluate(img => img.decode());
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.documentElement.style.overflow);
    await thumbnail.click();
    await localResponse(delayed);
    await dialog.locator('img[src*="-day_hu"][src*="1200x0"]').waitFor();
    await page.keyboard.press('Escape');

    // The old full-image link remains available to modified clicks and no-JS readers.
    await page.goto(site + '/blogs/2023-03-18-steps-to-run-a-django-blog-project-in-aliyun/');
    const link = page.locator('.scholar-body__content figure a').first();
    const before = page.url();
    await link.press('Enter');
    await preview.evaluate(img => img.decode());
    assert.equal(await dialog.locator('a').evaluate(a => a.href), await link.evaluate(a => a.href));
    await dialog.locator('.scholar-lightbox__close').click();
    assert.equal(page.url(), before);
    assert.deepEqual(errors, []);
  } finally {
    await page.close();
  }
  if (browser.browserType().name() === 'chromium') await touchViewer(browser, site, localResponse);
}

async function touchViewer(browser, site, localResponse) {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true
  });
  page.setDefaultTimeout(6000);
  try {
    await page.route('**/*', localResponse);
    await page.goto(site + stroll);
    const photo = page.locator('img[data-full-src]').first();
    await photo.tap();
    const frame = page.locator('.scholar-lightbox__frame');
    const preview = frame.locator('img');
    const client = await page.context().newCDPSession(page);
    const touch = (type, xs) => client.send('Input.dispatchTouchEvent', {
      type, touchPoints: xs.map((x, id) => ({ x, y: 390, id: id + 1 }))
    });
    await touch('touchStart', [150, 240]);
    await touch('touchMove', [60, 330]);
    await touch('touchEnd', []);
    await frame.locator('img[src$=".jpg"]').waitFor();
    const left = (await preview.boundingBox()).x;
    await touch('touchStart', [240]);
    await touch('touchMove', [110]);
    await touch('touchEnd', []);
    assert.ok((await preview.boundingBox()).x < left - 80);
    await page.touchscreen.tap(195, 390);
    await page.touchscreen.tap(195, 390);
    await page.locator('.scholar-lightbox .is-zoomed').waitFor({ state: 'detached' });
    await page.setViewportSize({ width: 690, height: 320 });
    assert.ok(await frame.evaluate(el => el.clientHeight > 150 && el.scrollWidth <= innerWidth));
    await page.locator('.scholar-lightbox__close').tap();
    await page.locator('.scholar-lightbox').waitFor({ state: 'hidden' });
  } finally {
    await page.close();
  }
}
