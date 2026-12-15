// Run against a local Hugo server with params.companion.enabled set to true.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { gzipSync } from 'node:zlib';

const playwright = createRequire(import.meta.url)('playwright');
const browser = await playwright[process.env.UI_BROWSER || 'chromium'].launch({ channel: process.env.UI_CHANNEL });
const baseURL = 'http://127.0.0.1:1313';
const errors = [];

async function journey(width, sky, period) {
  const mobile = width < 1160;
  const page = await browser.newPage({
    baseURL, viewport: { width, height: 844 }, hasTouch: mobile,
    colorScheme: period === 'night' ? 'dark' : 'light', reducedMotion: 'reduce'
  });
  page.setDefaultTimeout(4000);
  const requests = [];
  page.on('pageerror', err => errors.push(err.message));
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
  assert.equal(await dialog.getAttribute('data-sky'), sky);
  assert.equal(await dialog.getAttribute('data-period'), period);
  assert.equal(await dialog.evaluate(el => el.matches(':modal')), false);
  const corner = await pet.boundingBox();
  assert.ok(corner.x > width - 165 && corner.y > 500);
  assert.equal(assets().length, 1);
  assert.equal(requests.includes('/api/weather'), false);
  const url = page.url();
  await press(pet);
  await press(pet);
  assert.equal(page.url(), url);
  assert.equal(await dialog.locator('article, a, img, #prompt').count(), 0);
  assert.equal(requests.some(path => path.startsWith('/moments/')), false);
  assert.deepEqual(await page.locator('.hero').boundingBox(), before);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
  await page.keyboard.press('Escape');
  await feather.waitFor();
  assert.equal(await feather.evaluate(el => el.matches(':focus')), true);
  await press(feather);
  await page.locator('#dismiss').click();
  await feather.waitFor();
  assert.equal(await dialog.count(), 0);
  await page.close();
  console.log(width, sky, period, 'OK');
}

async function drag(touch) {
  const width = touch ? 390 : 1360;
  const page = await browser.newPage({
    baseURL, viewport: { width, height: 844 }, hasTouch: touch, reducedMotion: 'reduce'
  });
  page.setDefaultTimeout(4000);
  page.on('pageerror', err => errors.push(err.message));
  await page.goto('/?weather=clear');
  await page.locator('#xm > button').click();
  const pet = page.locator('#messenger');
  const start = await pet.boundingBox();
  const x = start.x + start.width / 2, y = start.y + start.height / 2;
  if (touch) {
    const session = await page.context().newCDPSession(page);
    const send = (type, touchPoints) => session.send('Input.dispatchTouchEvent', { type, touchPoints });
    await send('touchStart', [{ x, y }]);
    await send('touchMove', [{ x: 244, y: 515 }]);
    await send('touchMove', [{ x: 96, y: 213 }]);
    await send('touchEnd', []);
  } else {
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(96, 213, { steps: 10 });
    await page.mouse.up();
  }
  const end = await pet.boundingBox();
  assert.ok(Math.abs(end.x + end.width / 2 - 96) < 2 && Math.abs(end.y + end.height / 2 - 213) < 2);
  assert.equal(await page.evaluate(() => scrollY), 0);
  await page.evaluate(() => window.scrollTo({ top: 540, behavior: 'instant' }));
  await page.waitForTimeout(250);
  assert.deepEqual(await pet.boundingBox(), end);
  if (touch) await pet.tap();
  else await pet.click();
  assert.deepEqual(await pet.boundingBox(), end);
  await pet.press('ArrowRight');
  assert.equal((await pet.boundingBox()).x, end.x + 12);
  await pet.press('Home');
  assert.ok((await pet.boundingBox()).x > width - 165);
  await page.setViewportSize({ width: 320, height: 480 });
  await page.waitForTimeout(150);
  const resized = await pet.boundingBox();
  assert.ok(resized.x + resized.width < 320 && resized.y + resized.height < 480);
  await page.close();
  console.log(touch ? 'Touch drag OK' : 'Mouse drag OK');
}

async function motion() {
  const page = await browser.newPage({ baseURL, viewport: { width: 1360, height: 768 }, reducedMotion: 'no-preference' });
  page.setDefaultTimeout(4000);
  page.on('pageerror', err => errors.push(err.message));
  await page.goto('/?weather=clear');
  const feather = page.locator('#xm > button');
  await feather.click();
  const head = page.locator('#faceBase');
  const pose = () => head.getAttribute('transform');
  const first = await pose();
  await page.waitForTimeout(500);
  assert.notEqual(first, await pose());
  await page.locator('dialog:not(.flying) #messenger').waitFor();
  const pet = page.locator('#messenger');
  const action = name => page.locator('dialog[data-action="' + name + '"] #messenger').waitFor();
  await pet.hover();
  await action('curious');
  await pet.click();
  await action('happy');
  await page.mouse.down();
  await page.mouse.move(240, 430, { steps: 6 });
  await action('drag');
  await page.mouse.up();
  await action('land');
  await page.waitForTimeout(700);
  assert.equal(await page.locator('#xm dialog').getAttribute('data-action'), 'idle');
  assert.equal(await page.locator('dialog.left #messenger').count(), 1);
  await pet.press('Home');
  const corner = await page.locator('#messenger').boundingBox();
  await page.evaluate(() => window.scrollTo({ top: 960, behavior: 'instant' }));
  await page.waitForTimeout(250);
  assert.deepEqual(await page.locator('#messenger').boundingBox(), corner);
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.waitForTimeout(100);
  const still = await pose();
  await page.waitForTimeout(250);
  assert.equal(still, await pose());
  await page.locator('#messenger').dblclick();
  assert.equal(await pose(), still);
  await page.keyboard.press('Escape');
  await feather.waitFor();
  await page.close();
  console.log('Motion, reduced motion, scroll and dismissal OK');
}

async function sleepCycle() {
  const page = await browser.newPage({ baseURL, viewport: { width: 1360, height: 768 } });
  page.on('pageerror', err => errors.push(err.message));
  // Advance through the idle sequence without a minute of wall-clock waits.
  await page.clock.install({ time: new Date('2026-07-05T14:00:00Z') });
  await page.clock.pauseAt(new Date('2026-07-05T14:00:01Z'));
  await page.goto('/?weather=clear&period=night&temp=33');
  // Pin the first idle action so we can inspect the wings mid-stroke.
  await page.evaluate(() => { Math.random = () => 0; });
  const module = page.waitForResponse(r => new URL(r.url()).pathname.startsWith('/xiaoman/'));
  await page.locator('#xm > button').evaluate(el => el.click());
  assert.ok(gzipSync(await (await module).body()).length < 20 * 1024);
  const pet = page.locator('#messenger');
  await pet.waitFor();
  assert.equal(await page.locator('.weather-layer').getAttribute('data-temperature'), '33');
  const action = () => page.locator('#xm dialog').getAttribute('data-action');
  await page.clock.runFor(5100);
  assert.equal(await action(), 'fan');
  await page.locator('.weather-layer').evaluate(el => {
    Object.assign(el.dataset, { sky: 'snow', temperature: '-4', season: 'winter' });
  });
  await page.clock.runFor(12200);
  assert.equal(await action(), 'flake');
  assert.equal(await page.locator('#flake').getAttribute('opacity'), '1');
  await page.clock.runFor(42700);
  assert.equal(await action(), 'sleep');
  assert.equal(await page.locator('#open_R').getAttribute('opacity'), '0');
  assert.equal(await page.locator('#blanket').getAttribute('visibility'), 'visible');
  await pet.evaluate(el => el.click());
  await page.clock.runFor(300);
  assert.equal(await action(), 'wake');
  await page.clock.runFor(1500);
  assert.equal(await action(), 'idle');
  assert.equal(await page.locator('#blanket').getAttribute('visibility'), 'hidden');
  assert.equal(await page.locator('#xm dialog article, #xm dialog a').count(), 0);
  await page.close();
  console.log('Night sleep, curled tail and wake OK');
}

async function environment() {
  const page = await browser.newPage({ baseURL, viewport: { width: 1360, height: 844 } });
  page.on('pageerror', err => errors.push(err.message));
  await page.clock.install({ time: new Date('2026-07-05T14:00:00Z') });
  await page.clock.pauseAt(new Date('2026-07-05T14:00:01Z'));
  await page.goto('/?weather=clear&period=dawn&wind=-1&temp=32');
  await page.evaluate(() => { Math.random = () => 0; });
  await page.locator('#xm > button').evaluate(el => el.click());
  const pet = page.locator('#messenger');
  await pet.waitFor();
  const layer = page.locator('.weather-layer');
  assert.equal(await layer.getAttribute('data-flow'), '-1');
  await page.clock.runFor(4800);
  const face = page.locator('#face');
  const shadow = () => page.locator('#shade').evaluate(el => el.style.transform);
  const dawn = await shadow();
  assert.ok(Number(await face.getAttribute('cx')) < .3);
  // Interrupt an extended wing. Its angle should carry into the next frame.
  const wing = () => page.locator('#wing_R').getAttribute('transform');
  const before = await wing();
  await pet.evaluate(el => el.click());
  await page.clock.runFor(32);
  const angle = transform => Number(transform.match(/rotate[(]([-0-9.]+)/)[1]);
  assert.ok(Math.abs(angle(before) - angle(await wing())) < 5);
  await layer.evaluate(el => Object.assign(el.dataset, { sun: '1', flow: '1' }));
  await page.clock.runFor(450);
  assert.ok(Number(await face.getAttribute('cx')) > .7);
  assert.notEqual(await shadow(), dawn);
  await layer.evaluate(el => { el.dataset.sky = 'rain'; });
  await page.clock.runFor(600);
  assert.ok(Number(await page.locator('#rainR').getAttribute('opacity')) > .5);
  await layer.evaluate(el => Object.assign(el.dataset, { sky: 'snow', temperature: '-8' }));
  await page.clock.runFor(2200);
  assert.equal(await page.locator('#snowcap').getAttribute('opacity'), '1');
  assert.equal(await page.locator('#rainR').getAttribute('opacity'), '0');
  await page.close();
  console.log('Gesture blending, daylight, rainfall and snow cover OK');
}

async function avoidance() {
  for (const width of [320, 390, 768, 1024]) {
    const page = await browser.newPage({ baseURL, viewport: { width, height: 844 }, reducedMotion: 'reduce' });
    page.on('pageerror', err => errors.push(err.message));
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

async function recovery() {
  const page = await browser.newPage({ baseURL, viewport: { width: 1360, height: 768 } });
  page.setDefaultTimeout(4000);
  page.on('pageerror', err => errors.push(err.message));
  await page.route('**/api/weather*', route => route.fulfill({ status: 503, body: '{}' }));
  await page.route('**/xiaoman/*.js', route => route.abort(), { times: 1 });
  await page.goto('/');
  const feather = page.locator('#xm > button');
  await feather.click();
  await page.getByRole('button', { name: /Try again/ }).click();
  const dialog = page.locator('#xm dialog');
  assert.equal(await dialog.getAttribute('data-sky'), '');
  await page.locator('.weather-layer').evaluate(el => {
    Object.assign(el.dataset, { sky: 'rain', period: 'night', tone: 'cool' });
  });
  await page.locator('#xm dialog[data-sky=rain][data-period=night] #messenger').waitFor();
  await page.waitForTimeout(1750);
  await page.keyboard.press('Escape');
  await feather.waitFor();
  await page.close();
  console.log('Offline, retry, weather change and departure OK');
}

try {
  for (const [width, sky, period] of [
    [320, 'clear', 'day'], [390, 'snow', 'night'], [768, 'fog', 'day'], [1024, 'rain', 'night'],
    [1160, 'clouds', 'day'], [1280, 'overcast', 'night'], [1360, 'clear', 'day'], [1920, 'snow', 'night']
  ]) await journey(width, sky, period);
  await motion();
  await environment();
  await avoidance();
  await sleepCycle();
  await drag(false);
  if (browser.browserType().name() === 'chromium') await drag(true);
  await recovery();
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
