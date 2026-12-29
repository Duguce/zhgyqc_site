import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

// Uses the same offline map as checkCitySpots. No external requests, location
// permissions or genuine departure addresses are needed for the invitation.
export async function checkMeet(page, site) {
  const tab = name => page.locator('.city-modes [data-workspace="' + name + '"]');
  const screen = page.locator('#meet-panel');
  const viewport = page.viewportSize();
  const fits = () => screen.evaluate(panel =>
    document.documentElement.scrollWidth <= innerWidth &&
    [...panel.querySelectorAll('.mode-scroll, .mode-actions')].every(box => box.scrollWidth <= box.clientWidth + 1));
  await page.setViewportSize({width: 1280, height: 840});
  await tab('meet').click();
  await page.waitForSelector('#meet-find');
  assert.ok(await page.isDisabled('#meet-find'));
  for (const i of [0, 1]) {
    await page.fill('#poi-keyword', '私人出发点');
    await page.click('#search-poi');
    await page.click('[data-result-index="' + i + '"]');
    assert.match(await page.innerText('[data-meet-origin="' + i + '"]'), new RegExp('私人出发点' + (i + 1)));
    assert.equal(await page.locator('#search-results li').count(), 0);
  }
  assert.ok(await page.isEnabled('#meet-find'));
  await page.click('#meet-add');
  assert.ok(await page.isDisabled('#meet-find'));
  await screen.locator('.meet-remove').last().click();
  const modes = screen.locator('.meet-mode select');
  await modes.nth(0).selectOption('transit');
  await modes.nth(1).selectOption('riding');
  await page.click('[data-meet-category="公园"]');
  await page.click('[data-priority="total"]');
  for (const selected of ['[data-meet-category="公园"]','[data-priority="total"]']) {
    assert.equal(await page.getAttribute(selected, 'aria-pressed'), 'true');
  }
  await page.setViewportSize({width: 320, height: 690});
  assert.ok(await fits());
  await page.evaluate(() => { window.limitNextTransit = true; });
  await page.click('#meet-find');
  await page.waitForSelector('#meet-invite', {timeout: 15000});
  assert.equal(await page.evaluate(() => window.limitNextTransit), false);
  assert.equal(await page.innerText('#map-status'), '');
  assert.ok(await screen.locator('[data-venue]').count() >= 3);
  assert.equal(await screen.locator('.meet-trip').count(), 2);
  assert.match(await page.innerText('.meet-chart'), /公交地铁/);
  assert.match(await page.innerText('.meet-chart'), /骑行/);
  await page.click('[data-venue="1"]');
  assert.equal(await page.getAttribute('[data-venue="1"]','aria-pressed'), 'true');
  const destination = await page.innerText('[data-venue="1"] strong');
  assert.ok(await fits());

  await page.click('#meet-invite');
  assert.equal(await page.innerText('.meet-destination'), destination);
  await page.fill('#meet-time', '2028-04-16T14:30');
  await page.fill('#meet-note', '在南门附近见面');
  assert.ok(await fits());
  const [download] = await Promise.all([page.waitForEvent('download'), page.click('#meet-export')]);
  assert.match(download.suggestedFilename(), /^相约见面-北京.*\.png$/);
  const png = await readFile(await download.path());
  assert.equal(png.subarray(1, 4).toString(), 'PNG');
  assert.ok(png.readUInt32BE(16) >= 600 && png.readUInt32BE(20) >= 600);
  await page.click('#meet-back');

  // Existing Wander drafts ask before replacement. Ordinary mode switches
  // must keep the chosen venue, and the planner should inherit it alone.
  const accept = dialog => dialog.accept();
  page.once('dialog', accept);
  try {
    await page.click('#meet-wander');
    await page.waitForSelector('.w-start strong');
    assert.equal(await page.innerText('.w-start strong'), destination);
  } finally {
    page.off('dialog', accept);
  }
  await tab('meet').click();
  await page.waitForSelector('[data-venue="1"][aria-pressed="true"]');
  await page.click('#meet-plan');
  await page.waitForSelector('#pinned-places .station');
  assert.equal(await page.innerText('#stat-pins'), '1');
  assert.equal(await page.innerText('#pinned-places .place-meta strong'), destination);
  assert.equal(page.url(), site + '/features/city-spots/');
  assert.ok(await page.evaluate(() => !JSON.stringify([localStorage, sessionStorage]).includes('私人出发点')));
  await page.click('#clear-pins');
  await page.setViewportSize(viewport);
}
