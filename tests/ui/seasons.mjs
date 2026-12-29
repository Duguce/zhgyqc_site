import assert from 'node:assert/strict';

export async function checkSeasons(browser, site, localResponse, checkAccessibility) {
  const page = await browser.newPage({
    viewport: { width: 1280, height: 800 }, reducedMotion: 'no-preference', timezoneId: 'America/New_York'
  });
  const errors = [];
  const text = id => page.locator('#' + id).textContent();
  const fits = () => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
  const pick = async value => {
    const input = page.locator('#date');
    await input.fill(value);
    await input.dispatchEvent('change');
    await input.blur();
  };
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/*', localResponse);
  try {
    await page.clock.setFixedTime(new Date('2026-05-21T00:36:00Z'));
    await page.goto(site + '/features/seasons/');
    assert.equal(await text('term-name'), '立夏');
    assert.equal(await page.locator('#ribbon button').count(), 24);
    assert.equal(await page.locator('#still').count(), 0);
    await page.locator('.painting:not(.still)').waitFor();
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.locator('.painting.still').waitFor();
    await checkAccessibility?.(page);
    await pick('2026-05-21');
    assert.equal(await text('term-name'), '小满');
    assert.equal(await text('weather'), '游览');
    await page.locator('#phases button').last().click();
    const explanation = await text('meaning');
    await page.click('#pet');
    assert.match(await text('greeting'), /节气/);
    assert.equal(await text('meaning'), explanation);
    await page.click('#today');
    assert.equal(await text('term-name'), '立夏');
    await page.keyboard.press('ArrowRight');
    assert.equal(await text('term-name'), '小满');
    await pick('1901-01-01');
    assert.ok(await page.locator('#previous').isDisabled());
    await pick('2100-12-31');
    assert.ok(await page.locator('#following').isDisabled());
    await page.setViewportSize({ width: 320, height: 640 });
    await pick('2026-12-22');
    await page.click('#following');
    assert.equal(await text('term-name'), '小寒');
    assert.match(await text('stamp'), /^2027\.01\./);
    await page.click('[data-quarter="0"]');
    await page.click('[data-theme-toggle]');
    assert.equal(await text('term-name'), '立春');
    assert.ok(await fits());
    for (const [id, title] of [['wallpaper', '壁纸'], ['postcard', '明信片']]) {
      await page.click('#' + id);
      await page.locator('#studio[open]').waitFor();
      assert.ok((await text('save-title')).includes(title));
      await page.waitForFunction(() => {
        const proof = document.getElementById('proof');
        return proof.width > 0 && proof.getContext('2d').getImageData(2, 2, 1, 1).data[3] > 0;
      });
      assert.ok(await fits());
      await page.keyboard.press('Escape');
      await page.locator('#studio').waitFor({ state: 'hidden' });
    }
    assert.deepEqual(errors, []);
  } finally {
    await page.close();
  }
}
