import assert from 'node:assert/strict';

export async function continuity(browser,baseURL) {
  const page = await browser.newPage({baseURL,viewport:{width:390,height:790},reducedMotion:'reduce'});
  page.setDefaultTimeout(8000);
  const errors = [];
  page.on('pageerror',err => errors.push(err.message));
  const gesture = name => page.locator('dialog[data-action="'+name+'"] #messenger').waitFor();
  const pet = page.locator('#messenger');
  const summon = async () => {
    const feather = page.locator('#xm > button');
    if (await feather.isVisible()) await feather.press('Enter');
    await pet.waitFor();
  };
  const pick = name => page.locator('#wheel:not([inert]) [data-pick='+name+']');
  const hints = page.locator('link[rel=prefetch][href*="/nest/"]');
  const feeds = () => page.evaluate(() => JSON.parse(localStorage.getItem('xiaoman.memory.v1'))?.feeds);
  const ready = () => page.locator('.room.ready').waitFor();

  try {
    await page.goto('/?nest=classic&weather=clear&period=day');
    await summon();
    await pet.press('Enter');
    await pick('Feed').focus();
    await page.waitForTimeout(240);
    assert.equal(await hints.count(),0);
    await pick('Nest').focus();
    await hints.first().waitFor({state:'attached'});
    const urls = await hints.evaluateAll(links => links.map(link => link.href));
    assert.equal(urls.length,6);
    for (const asset of ['fixtures','worktop']) assert.ok(urls.some(url=>url.includes('/'+asset+'.')));
    assert.ok(!urls.some(url=>/\/(table|surface|folio)\./.test(url)));
    assert.ok(urls.some(url => url.includes('/loft.')));
    assert.ok(!urls.some(url => /\/(study|square|snow)\./.test(url)));
    await pick('Feed').press('Enter');
    await gesture('feed');
    await page.waitForFunction(() => JSON.parse(localStorage.getItem('xiaoman.memory.v1'))?.feeds === 1);
    await pet.press('Shift+F10');
    await pick('Nest').press('Enter');
    await ready();
    await gesture('sated');
    assert.equal(await feeds(),1);
    await page.locator('.basket').click();
    await gesture('sleep');
    await page.keyboard.press('Escape');
    await page.waitForURL(url => url.pathname === '/');
    await summon();
    await gesture('sleep');
    await pet.press('Enter');
    await page.locator('dialog:not([data-action="sleep"]) #messenger').waitFor();
    await page.keyboard.press('Alt+Shift+n');
    await ready();
    assert.equal(await page.locator('.basket').getAttribute('aria-pressed'),'false');
    assert.equal(await feeds(),1);
    assert.deepEqual(errors,[]);
    console.log('Nest prefetch intent, satiety, sleep, wake and bond counts OK');
  } finally {
    await page.close();
  }
}
