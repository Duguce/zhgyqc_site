import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

// Use the shared AMap fixture but run the actual dynamically loaded planner,
// map controller, card renderer and download pipeline.
export async function checkWander(page, site) {
  await page.setViewportSize({width: 390, height: 844});
  await page.goto(site + '/features/city-spots/');
  await page.waitForSelector('.map-ready');
  const tab = page.locator('.city-modes [data-workspace="wander"]');
  await tab.click();
  await page.waitForSelector('#wander-generate');
  await page.click('#locate');
  await page.locator('.w-start strong', {hasText:'我的位置'}).waitFor();
  assert.doesNotMatch(await page.innerText('.w-start'), /私人定位地址|116\.39/);
  await page.click('[data-w-interest="自然"]');
  assert.equal(await page.getAttribute('[data-w-interest="随机"]', 'aria-pressed'), 'false');
  await page.check('#wander-blind');
  assert.equal(await page.isChecked('#wander-loop'), true);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.click('#wander-generate');
  await page.waitForSelector('#wander-arrive');
  assert.equal(await page.getAttribute('.city-spots-shell', 'data-sheet'), 'half');
  assert.ok(await page.isHidden('#poi-keyword'));
  assert.equal(await page.locator('.w-trail strong').count(), 2, 'only the start and first stop are disclosed');
  assert.equal(await page.locator('#wander-plan, #wander-export').count(), 0, 'no route leaks in blind mode');
  assert.match(await page.innerText('.w-trail'), /尚未揭晓/);

  const current = page.locator('.w-trail [aria-current="step"] strong');
  const original = await current.innerText();
  await page.click('[data-w-swap="1"]');
  await page.waitForSelector('#wander-arrive');
  const changed = await current.innerText();
  assert.notEqual(changed, original);
  await page.click('#wander-arrive');
  await page.waitForSelector('[data-w-swap="2"]');
  assert.match(await page.innerText('.w-trail'), /已到达/);
  assert.notEqual(await current.innerText(), changed);
  await page.click('#wander-reveal');
  assert.equal(await page.locator('.w-locked').count(), 0);
  const stops = await page.locator('.w-trail strong').allTextContents();
  assert.equal(stops.length, 4);
  assert.equal(stops.at(-1), '返回 ' + stops[0]);
  await page.evaluate(() => {
    const draw = CanvasRenderingContext2D.prototype.fillText;
    window.cardText = [];
    CanvasRenderingContext2D.prototype.fillText = function (text, ...args) {
      window.cardText.push(text);
      return draw.call(this, text, ...args);
    };
  });
  const [download] = await Promise.all([page.waitForEvent('download'), page.click('#wander-export')]);
  const labels = await page.evaluate(() => window.cardText.join(''));
  assert.match(labels, /我的位置/);
  assert.doesNotMatch(labels, /私人定位地址|116\.39/);
  assert.ok(await page.evaluate(() => !performance.getEntriesByType('resource').some(r =>
    /city-cards\./.test(r.name))));
  assert.match(download.suggestedFilename(), /^城市漫游-.*\.png$/);
  const png = await readFile(await download.path());
  assert.equal(png.subarray(1, 4).toString(), 'PNG');
  assert.ok(png.readUInt32BE(16) >= 720 && png.readUInt32BE(20) > 720);

  await page.click('#wander-plan');
  await page.waitForSelector('#export-route-image:enabled');
  assert.deepEqual(await page.locator('#pinned-places .place-meta strong').allTextContents(), stops.slice(0, 3));
  assert.ok(await page.isChecked('#plan-loop'));
  assert.ok(await page.isChecked('#route-mode input[value="walking"]'));
  assert.equal(await page.locator('.stay-info:not(:empty)').count(), 2);
  await tab.click();
  await page.waitForSelector('[data-w-swap="2"]');
  assert.deepEqual(await page.locator('.w-trail strong').allTextContents(), stops, 'preserve walk and progress');
  await page.setViewportSize({width: 320, height: 665});
  assert.ok(await page.evaluate(() => {
    const area = document.querySelector('#wander-panel .mode-scroll');
    const actions = document.querySelector('#wander-panel .mode-actions');
    return area.scrollWidth <= area.clientWidth && actions.getBoundingClientRect().bottom <= innerHeight + 1;
  }));
}
