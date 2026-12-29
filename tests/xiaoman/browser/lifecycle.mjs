import assert from 'node:assert/strict';
import { gzipSync } from 'node:zlib';

export async function calendar(openPage) {
  const page = await openPage({ viewport: { width: 390, height: 844 }, hasTouch: true });
  page.setDefaultTimeout(5000);
  const record = () => page.evaluate(() => localStorage.getItem('xiaoman.memory.v1'));
  const pet = page.locator('#messenger');
  const dialog = page.locator('#xm dialog');
  const now = date => page.clock.setFixedTime(new Date(date + 'T11:00:00Z'));
  await now('2026-10-01');
  const days = page.waitForResponse(r => new URL(r.url()).pathname.startsWith('/xiaoman/days.'));
  await page.goto('/?weather=clear');
  assert.equal(await record(), null);
  await page.locator('#xm > button').tap();
  assert.ok(gzipSync(await (await days).body()).length < 4 * 1024);
  await page.locator('dialog[data-action="idle"] #messenger').waitFor();
  const scarf = () => page.locator('#scarfRed stop').nth(1).evaluate(async el => {
    await Promise.all(el.getAnimations().map(animation => animation.finished));
    return getComputedStyle(el).stopColor;
  });
  assert.equal(await page.locator('.weather-layer').getAttribute('data-term'), 'qiufen');
  assert.equal(await scarf(), 'rgb(212, 150, 60)');
  await pet.press('Shift+F10');
  await page.locator('#wheel:not([inert]) [data-pick=Pet]').tap();
  await page.locator('dialog[data-action="pet"] #messenger').waitFor();
  assert.equal(JSON.parse(await record()).days, 1);
  for (const [date, greeting] of [
    ['2026-10-01', 'wave'], ['2026-10-02', 'wag'], ['2026-10-09', 'bound'], ['2026-11-08', 'reunion']
  ]) {
    await now(date);
    await page.goto('/?xiaoman=auto');
    await page.locator('dialog[data-greeting="' + greeting + '"] #messenger').waitFor();
  }
  const saved = await record();
  assert.equal(JSON.parse(saved).visits, 4);
  assert.equal(JSON.parse(saved).days, 1);
  await now('2026-10-09'); // Non-red scarf so the holiday override is observable.
  const holiday = page.waitForResponse(r => new URL(r.url()).pathname.startsWith('/xiaoman/holiday.'));
  await page.goto('/?xiaoman=auto&weather=snow&holiday=christmas');
  assert.ok(gzipSync(await (await holiday).body()).length < 3 * 1024);
  await page.locator('#celebrate[opacity="1"]').waitFor({ state: 'attached' });
  assert.equal(await dialog.getAttribute('data-holiday'), 'christmas');
  assert.equal(await page.locator('.weather-layer').getAttribute('data-season'), 'autumn');
  assert.equal(await scarf(), 'rgb(213, 61, 43)');
  await pet.press('Shift+F10');
  await page.locator('#wheel:not([inert])').waitFor();
  await page.locator('#celebrate[opacity="0"]').waitFor({ state: 'attached' });
  assert.equal(await record(), saved);
  await now('2026-12-31');
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', { get() { throw new Error('Blocked'); } });
  });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/?weather=clear');
  await page.locator('#xm > button').tap();
  await page.locator('dialog[data-holiday=newyear] #headpiece').waitFor({ state: 'attached' });
  assert.equal(await page.locator('#celebrate').getAttribute('opacity'), '0');
  await pet.tap();
  await page.locator('#wheel:not([inert])').waitFor();
  await page.close();
  const offline = await openPage();
  await offline.clock.install({ time: new Date('2026-05-21T00:36:58Z') });
  await offline.clock.pauseAt(new Date('2026-05-21T00:36:59Z'));
  await offline.route('**/api/weather*', route => route.abort());
  await offline.goto('/');
  const layer = offline.locator('.weather-layer');
  assert.equal(await layer.getAttribute('data-term'), 'lixia');
  await offline.clock.runFor(1100);
  assert.equal(await layer.getAttribute('data-term'), 'xiaoman');
  assert.equal(await layer.getAttribute('data-sky'), null);
  await offline.close();
  console.log('Visit memory, reunions, isolated previews, seasonal outfits and blocked storage OK');
}

export async function sleepCycle(openPage) {
  const page = await openPage({ viewport: { width: 1360, height: 768 } });
  // Advance through the idle sequence without a minute of wall-clock waits.
  await page.clock.install({ time: new Date('2026-07-05T14:00:00Z') });
  await page.clock.pauseAt(new Date('2026-07-05T14:00:01Z'));
  await page.goto('/?weather=clear&period=night&temp=33');
  // Pin the first idle action so we can inspect the wings mid-stroke.
  await page.evaluate(() => { Math.random = () => 0; });
  const part = name => page.waitForResponse(r => new URL(r.url()).pathname.startsWith('/xiaoman/' + name + '.'));
  const module = part('pet'), rig = part('motion'), drawing = part('drawing');
  // These assertions inspect vector joints, which stay dormant in 3D.
  await page.locator('#xm > button').evaluate(el => { delete el.dataset.driver; el.click(); });
  const baseBytes = gzipSync(await (await module).body()).length + gzipSync(await (await drawing).body()).length;
  assert.ok(baseBytes < 18 * 1024);
  assert.ok(baseBytes + gzipSync(await (await rig).body()).length <= 19 * 1024);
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
  assert.equal(await action(), 'tidy');
  await page.clock.runFor(3800);
  assert.equal(await action(), 'idle');
  assert.equal(await page.locator('#blanket').getAttribute('visibility'), 'hidden');
  assert.equal(await page.locator('#xm dialog article, #xm dialog a').count(), 0);
  await page.close();
  console.log('Night sleep, curled tail and wake OK');
}

export async function environment(openPage) {
  const page = await openPage({ viewport: { width: 1360, height: 844 } });
  await page.clock.install({ time: new Date('2026-07-05T14:00:00Z') });
  await page.clock.pauseAt(new Date('2026-07-05T14:00:01Z'));
  await page.goto('/?weather=clear&period=dawn&wind=-1&temp=32');
  await page.evaluate(() => { Math.random = () => 0; });
  // These assertions inspect vector joints, which stay dormant in 3D.
  await page.locator('#xm > button').evaluate(el => { delete el.dataset.driver; el.click(); });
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
