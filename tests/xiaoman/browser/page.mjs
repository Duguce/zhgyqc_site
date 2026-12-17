import assert from 'node:assert/strict';
import { gzipSync } from 'node:zlib';

export async function pageReactions(openPage) {
  const page = await openPage({ viewport: { width: 1360, height: 768 }, colorScheme: 'light' });
  page.setDefaultTimeout(4500);
  await page.clock.install({ time: new Date('2026-07-05T14:00:00Z') });
  await page.clock.pauseAt(new Date('2026-07-05T14:00:01Z'));
  const requests = [];
  page.on('request', req => requests.push(new URL(req.url()).pathname));
  await page.addInitScript(() => { Math.random = () => 0; });
  await page.goto('/?xiaoman=auto&weather=clear&period=day');
  await page.evaluate(() => document.fonts.ready);
  await page.locator('#sparkles').waitFor({ state: 'attached' });
  const dialog = page.locator('#xm dialog'), pet = page.locator('#messenger');
  const tick = n => page.clock.runFor(n);
  const expect = async action => assert.equal(await dialog.getAttribute('data-action'), action);
  const anchor = await pet.boundingBox();
  const card = page.locator('.pub-item').first();
  const snapshot = () => card.evaluate(el => [el.innerHTML, el.offsetTop, el.offsetWidth, el.offsetHeight]);
  const before = await snapshot();
  await tick(2100);
  assert.ok(!requests.some(path => path.startsWith('/xiaoman/scenes.')));
  const scenes = page.waitForResponse(r => new URL(r.url()).pathname.startsWith('/xiaoman/scenes.'));
  const toggle = () => page.locator('[data-theme-toggle]').evaluate(el => el.click());
  await toggle();
  assert.ok(gzipSync(await (await scenes).body()).length < 6 * 1024);
  await page.locator('#snowball').waitFor({ state: 'attached' });
  await tick(280);
  await expect('dim');
  await toggle();
  await tick(640);
  await expect('shield');
  assert.equal(await page.locator('#bendL').getAttribute('visibility'), 'visible');
  await tick(1920);
  const center = selector => page.locator(selector).first().evaluate(el => {
    el.scrollIntoView({ block: 'center', behavior: 'instant' });
    window.dispatchEvent(new Event('scroll'));
  });
  await center('.timeline');
  await tick(550);
  await expect('notice');
  await tick(2100);
  await center('.pub-item');
  await tick(1560);
  await expect('study');
  assert.equal(await page.locator('#spectacles').getAttribute('opacity'), '1');
  assert.deepEqual(await snapshot(), before);
  assert.deepEqual(await pet.boundingBox(), anchor);
  const ring = page.locator('#wheel:not([inert])');
  const menu = async () => {
    await pet.press('Shift+F10');
    await ring.waitFor();
  };
  const pick = async label => {
    await menu();
    await ring.locator('[data-pick="' + label + '"]').evaluate(el => el.click());
    await tick(80);
  };
  await pick('Pet');
  await expect('pet');
  assert.equal(await page.locator('#spectacles').getAttribute('opacity'), '0');
  await tick(2700);
  await expect('cuddle');
  await pick('Feed');
  await tick(3100);
  await expect('sated');
  await tick(4600);
  await card.evaluate(el => el.dispatchEvent(new PointerEvent('pointerover', { bubbles: true, pointerType: 'mouse' })));
  await tick(870);
  await expect('glance');
  await tick(1800);
  await page.evaluate(() => {
    window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' });
    window.dispatchEvent(new Event('scroll'));
  });
  await tick(145);
  await expect('breeze');
  await tick(850);
  await expect('farewell');
  await tick(2600);
  const visibility = hidden => page.evaluate(value => {
    Object.defineProperty(document, 'hidden', { value, configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  }, hidden);
  await visibility(true);
  const frozen = await page.locator('#faceBase').getAttribute('transform');
  await tick(14000);
  assert.equal(await page.locator('#faceBase').getAttribute('transform'), frozen);
  await visibility(false);
  await tick(510);
  await expect('return');
  await menu();
  await toggle();
  await tick(1600);
  await expect('menu');
  await page.keyboard.press('Escape');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await toggle();
  await center('.timeline');
  await tick(1000);
  await expect('idle');
  assert.equal(await page.locator('#spectacles').getAttribute('opacity'), '0');
  assert.ok(!await page.locator('#rig').evaluate(el => /NaN|undefined/.test(el.innerHTML)));
  await page.close();
  console.log('Page reactions, scene budget, chained gestures, tab pause and publication stability OK');
}

export async function recovery(openPage) {
  const page = await openPage({ viewport: { width: 1360, height: 768 } });
  page.setDefaultTimeout(4000);
  await page.route('**/api/weather*', route => route.fulfill({ status: 503, body: '{}' }));
  await page.route('**/xiaoman/*.js', route => route.abort(), { times: 1 });
  await page.route('**/xiaoman/life.*.js', route => route.abort(), { times: 1 });
  await page.route('**/xiaoman/days.*.js', route => route.abort(), { times: 1 });
  await page.goto('/');
  const feather = page.locator('#xm > button');
  await feather.click();
  await page.getByRole('button', { name: /Try again/ }).click();
  const dialog = page.locator('#xm dialog');
  await page.locator('dialog[data-sky=""][data-mood]').waitFor({state:'attached'});
  assert.equal(await dialog.getAttribute('data-sky'), '');
  await page.locator('.weather-layer').evaluate(el => {
    Object.assign(el.dataset, { sky: 'rain', period: 'night', tone: 'cool' });
  });
  await page.locator('#xm dialog[data-sky=rain][data-period=night] #messenger').waitFor();
  await page.waitForTimeout(1750);
  const pet = page.locator('#messenger');
  await page.route('**/xiaoman/wheel.*.js', route => route.abort(), { times: 1 });
  await pet.click();
  await page.locator('#messenger[title*="Try again"]').waitFor();
  assert.equal(await pet.getAttribute('aria-expanded'), 'false');
  await pet.click();
  await page.locator('#wheel:not([inert])').waitFor();
  await page.keyboard.press('Escape');
  assert.equal(await pet.getAttribute('aria-expanded'), 'false');
  await page.keyboard.press('Escape');
  await feather.waitFor();
  await page.close();
  console.log('Offline, retry, weather change and departure OK');
}

export async function optionalSiteElements(openPage) {
  const page = await openPage({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
  page.setDefaultTimeout(5000);
  await page.clock.setFixedTime(new Date('2026-12-23T20:00:00Z'));
  await page.goto('/?weather=clear');
  await page.evaluate(() => {
    document.querySelector('.weather-layer')?.remove();
    document.querySelector('.header')?.classList.remove('header');
    document.querySelector('.wrapper')?.classList.remove('wrapper');
  });
  await page.locator('#xm > button').evaluate(el => el.click());
  // The offline default is already Dec 24 in Beijing.
  await page.locator('dialog[data-holiday=christmas] #messenger').waitFor();
  await page.evaluate(() => {
    const weather = document.createElement('div');
    weather.className = 'weather-layer';
    Object.assign(weather.dataset, { sky: 'rain', utcOffset: '0' });
    document.body.append(weather);
  });
  await page.locator('dialog[data-sky=rain]:not([data-holiday]) #messenger').waitFor();
  await page.locator('.weather-layer').evaluate(el => {
    const replacement = el.cloneNode();
    Object.assign(replacement.dataset, { sky: 'snow', utcOffset: '28800' });
    el.replaceWith(replacement);
  });
  await page.locator('dialog[data-sky=snow][data-holiday=christmas] #messenger').press('Shift+F10');
  await page.locator('#wheel:not([inert])').waitFor();
  await page.close();
  console.log('Missing page landmarks, replaced weather layer and city day boundary OK');
}
