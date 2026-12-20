import assert from 'node:assert/strict';
import { gzipSync } from 'node:zlib';

export async function journey(openPage, width, sky, period) {
  const mobile = width < 1160;
  const page = await openPage({
    viewport: { width, height: 844 }, hasTouch: mobile,
    colorScheme: period === 'night' ? 'dark' : 'light', reducedMotion: 'reduce'
  });
  page.setDefaultTimeout(4000);
  await page.clock.setFixedTime(new Date('2026-07-05T14:00:00Z'));
  const requests = [];
  page.on('request', req => requests.push(new URL(req.url()).pathname));
  await page.goto('/?weather=' + sky + '&period=' + period);
  await page.evaluate(() => document.fonts.ready);
  const feather = page.locator('#xm > button');
  const pet = page.locator('#messenger');
  const press = el => mobile ? el.tap() : el.press('Enter');
  const assets = () => requests.filter(url => url.startsWith('/xiaoman/'));
  assert.equal(assets().length, 0);
  assert.equal(await feather.isVisible(), true);
  const box = await feather.boundingBox();
  assert.ok(box.x + box.width <= width && box.width >= 44 && box.y >= 60);
  const plume = await page.locator('.landscape #xm-plume').boundingBox();
  assert.ok(plume && plume.x >= box.x && plume.x + plume.width <= box.x + box.width &&
    plume.y >= box.y && plume.y + plume.height <= box.y + box.height);
  const before = await page.locator('.hero').boundingBox();
  await press(feather);
  await pet.waitFor();
  const dialog = page.locator('#xm dialog');
  await page.locator('dialog[data-sky="'+sky+'"]').waitFor({state:'attached'});
  assert.equal(await dialog.getAttribute('data-sky'), sky);
  assert.equal(await dialog.getAttribute('data-period'), period);
  assert.equal(await dialog.evaluate(el => el.matches(':modal')), false);
  const corner = await pet.boundingBox();
  assert.ok(corner.x > width - 165 && corner.y > 500);
  // The base renderer and controller load in parallel. Reduced motion
  // still remembers visits, but never loads the optional scene modules.
  const parts = () => assets().map(url => url.split('.')[0]).sort();
  const core = ['/xiaoman/days', '/xiaoman/drawing', '/xiaoman/motion', '/xiaoman/pet'];
  assert.deepEqual(parts(), core);
  assert.ok(!requests.some(path=>path.startsWith('/models/xiaoman/')));
  assert.equal(requests.includes('/api/weather'), false);
  const url = page.url();
  const wheelModule = page.waitForResponse(r => new URL(r.url()).pathname.startsWith('/xiaoman/wheel.'));
  await press(pet);
  const wheel = page.locator('#wheel:not([inert])');
  await wheel.waitFor();
  assert.ok(gzipSync(await (await wheelModule).body()).length < 6.5 * 1024);
  assert.deepEqual(parts(), [...core, '/xiaoman/wheel']);
  const circle = await wheel.boundingBox(), center = await pet.boundingBox();
  assert.equal(circle.width, 224);
  assert.equal(circle.height, circle.width);
  assert.ok(circle.x >= 0 && circle.x + circle.width <= width && circle.y + circle.height <= 844);
  assert.ok(Math.abs(circle.x + 112 - center.x - center.width / 2) < 1);
  assert.ok(Math.abs(circle.y + 112 - center.y - center.height / 2) < 1);
  assert.deepEqual(await wheel.locator('button').allTextContents().then(list => list.map(t => t.trim())),
    ['Pet', 'Feed', 'Sleep', 'Nest', 'Reset']);
  await press(pet);
  assert.equal(await pet.getAttribute('aria-expanded'), 'false');
  assert.deepEqual(await pet.boundingBox(), corner);
  assert.equal(page.url(), url);
  assert.equal(await dialog.locator('article, a, img, #prompt').count(), 0);
  assert.equal(requests.some(path => path.startsWith('/moments/')), false);
  assert.deepEqual(await page.locator('.hero').boundingBox(), before);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
  await page.keyboard.press('Escape');
  await feather.waitFor();
  assert.equal(await feather.evaluate(el => el.matches(':focus')), true);
  await press(feather);
  await pet.waitFor();
  await page.locator('#dismiss').waitFor();
  await page.locator('#dismiss').click();
  await feather.waitFor();
  assert.equal(await dialog.count(), 0);
  if (width === 390 || width === 1280) {
    await press(feather);
    await press(pet);
    const select = el => mobile ? el.tap() : el.click();
    await select(wheel.locator('[data-pick=Nest]'));
    await page.waitForURL(url=>url.pathname==='/nest/');
    await page.locator('#world').waitFor({state:'attached'});
    const target = new URL(page.url());
    assert.equal(target.searchParams.get('weather'),sky);
    assert.equal(target.searchParams.get('period'),period);
    assert.ok(target.hash.includes('from=home'));
    // Leaving while WebKit is decoding creates spurious load errors. Check
    // the real return path after either a complete frame or a link-only visit.
    await page.locator('main[data-stage=room]:not([inert]), [data-unavailable] .arr-links').waitFor({timeout:90000});
    if(await page.locator('[data-unavailable]').count()){
      assert.equal(await page.evaluate(()=>!!document.getElementById('world').getContext('webgl2')),false);
      await page.goBack();
    }else{
      await page.keyboard.press('Escape');
    }
    await page.waitForURL(url,{timeout:15000});
  }
  await page.close();
  console.log(width, sky, period, 'OK');
}

export async function avoidance(openPage) {
  for (const width of [320, 390, 768, 1024]) {
    const page = await openPage({ viewport: { width, height: 844 }, reducedMotion: 'reduce' });
    await page.goto('/?weather=clear');
    await page.evaluate(() => document.fonts.ready);
    await page.locator('#xm > button').click();
    const pet = page.locator('#messenger');
    await pet.waitFor();
    for (const card of await page.locator('.pub-item').all()) {
      await card.evaluate(el => window.scrollBy({ top: el.getBoundingClientRect().top - 485, behavior: 'instant' }));
      await page.waitForTimeout(260);
      const collisions = await pet.evaluate(el => {
        const box = el.getBoundingClientRect();
        return [...document.querySelectorAll('.pub-item a, .pub-item img')].filter(item =>
          [...item.getClientRects()].some(r => r.left < box.right && r.right > box.left &&
            r.top < box.bottom && r.bottom > box.top)).length;
      });
      assert.equal(collisions, 0, 'Publication link or thumbnail obscured at ' + width);
    }
    await page.close();
  }
  console.log('Automatic docking around publications OK');
}
