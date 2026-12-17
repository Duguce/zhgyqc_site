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
  await page.clock.setFixedTime(new Date('2026-07-05T14:00:00Z'));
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
  // The base renderer and controller load in parallel. Reduced motion
  // still remembers visits, but never loads the optional scene modules.
  const parts = () => assets().map(url => url.split('.')[0]).sort();
  const core = ['/xiaoman/days', '/xiaoman/motion', '/xiaoman/pet'];
  assert.deepEqual(parts(), core);
  assert.equal(requests.includes('/api/weather'), false);
  const url = page.url();
  const wheelModule = page.waitForResponse(r => new URL(r.url()).pathname.startsWith('/xiaoman/wheel.'));
  await press(pet);
  const wheel = page.locator('#wheel:not([inert])');
  await wheel.waitFor();
  assert.ok(gzipSync(await (await wheelModule).body()).length < 6 * 1024);
  assert.deepEqual(parts(), [...core, '/xiaoman/wheel']);
  const circle = await wheel.boundingBox(), center = await pet.boundingBox();
  assert.equal(circle.width, 224);
  assert.equal(circle.height, circle.width);
  assert.ok(circle.x >= 0 && circle.x + circle.width <= width && circle.y + circle.height <= 844);
  assert.ok(Math.abs(circle.x + 112 - center.x - center.width / 2) < 1);
  assert.ok(Math.abs(circle.y + 112 - center.y - center.height / 2) < 1);
  assert.deepEqual(await wheel.locator('button').allTextContents().then(list => list.map(t => t.trim())),
    ['Pet', 'Feed', 'Sleep', 'Reset']);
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
    assert.equal(await pet.getAttribute('aria-expanded'), 'false');
    await send('touchStart', [{ x: 96, y: 213 }]);
    await page.locator('#wheel:not([inert])').waitFor();
    await send('touchEnd', []);
    assert.equal(await pet.getAttribute('aria-expanded'), 'true');
    await page.keyboard.press('Escape');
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
  await page.locator('#wheel:not([inert])').waitFor();
  await page.keyboard.press('Escape');
  assert.deepEqual(await pet.boundingBox(), end);
  await pet.press('ArrowRight');
  assert.equal((await pet.boundingBox()).x, end.x + 12);
  const saved = await pet.boundingBox();
  await page.setViewportSize({ width: touch ? 1360 : 390, height: 844 });
  await page.waitForTimeout(100);
  assert.ok((await pet.boundingBox()).x > (touch ? 1195 : 225));
  await page.setViewportSize({ width, height: 844 });
  await page.waitForTimeout(100);
  assert.deepEqual(await pet.boundingBox(), saved);
  await page.keyboard.press('Escape');
  await page.locator('#xm > button').evaluate(el => el.click());
  assert.equal((await pet.boundingBox()).x, end.x + 12);
  await pet.press('Shift+F10');
  await page.locator('#wheel:not([inert])').waitFor();
  await pet.press('ArrowLeft');
  await page.locator('[data-pick=Reset]:focus').waitFor();
  await page.keyboard.press('Enter');
  assert.ok((await pet.boundingBox()).x > width - 165);
  await pet.press('ArrowLeft');
  await pet.press('Home');
  assert.ok((await pet.boundingBox()).x > width - 165);
  await page.setViewportSize({ width: 320, height: 480 });
  await page.waitForTimeout(150);
  const resized = await pet.boundingBox();
  assert.ok(resized.x + resized.width < 320 && resized.y + resized.height < 480);
  await page.close();
  console.log(touch ? 'Touch drag OK' : 'Mouse drag OK');
}

async function touchCompanion() {
  const page = await browser.newPage({ baseURL, viewport: { width: 390, height: 844 }, hasTouch: true });
  page.setDefaultTimeout(5000);
  page.on('pageerror', err => errors.push(err.message));
  await page.clock.setFixedTime(new Date('2026-11-02T11:00:00Z'));
  const character = page.waitForResponse(r => new URL(r.url()).pathname.startsWith('/xiaoman/character.'));
  await page.goto('/?weather=snow&period=night');
  await page.locator('#xm > button').tap();
  assert.ok(gzipSync(await (await character).body()).length < 4 * 1024);
  const pet = page.locator('#messenger');
  const action = name => page.locator('dialog[data-action="' + name + '"] #messenger').waitFor();
  await action('idle');
  const box = await pet.boundingBox();
  const x = box.x + box.width / 2, y = box.y + box.height / 2;
  const head = { x, y: y - 15 };
  const session = await page.context().newCDPSession(page);
  const send = (type, ...touchPoints) => session.send('Input.dispatchTouchEvent', { type, touchPoints });
  await send('touchStart', head);
  await send('touchMove', { ...head, x: x + 13 });
  await send('touchMove', { ...head, x: x - 7 });
  await send('touchEnd');
  await action('pet');
  await page.touchscreen.tap(x, head.y);
  await page.touchscreen.tap(x, head.y);
  await action('shy');
  await page.touchscreen.tap(x + 20, y + 9);
  await action('tail');
  await page.touchscreen.tap(x - 20, y + 9);
  await action('spread');
  assert.deepEqual(await pet.boundingBox(), box);
  const memory = () => page.evaluate(() => JSON.parse(localStorage.getItem('xiaoman.memory.v1')));
  const saved = await memory();
  assert.equal(saved.days, 1);
  assert.equal(saved.pats, 2);
  assert.equal(saved.dates.snow, saved.first);
  assert.equal(saved.dates.discovery, saved.first);
  assert.ok(saved.scores[3] > 0);
  await page.touchscreen.tap(x, head.y);
  await action('menu');
  await page.keyboard.press('Escape');
  await action('idle');
  await pet.evaluate(el => Promise.all(el.parentElement.getAnimations().map(a => a.finished)));
  await send('touchStart', head);
  await send('touchMove', { ...head, x: x + 12 });
  await send('touchCancel');
  assert.deepEqual(await pet.boundingBox(), box);
  await send('touchStart', head);
  await send('touchMove', { x: 124, y: 397 });
  await action('drag');
  await send('touchEnd');
  await action('land');
  assert.ok((await pet.boundingBox()).x < 140);
  await page.goto('/?xiaoman=auto&welcome=anniversary&trait=playful&holiday=christmas');
  await page.locator('dialog[data-greeting=anniversary] #anniversary').waitFor({ state: 'attached' });
  assert.equal(await page.locator('#celebrate').getAttribute('opacity'), '0');
  await pet.press('Shift+F10');
  await action('menu');
  assert.equal(await page.locator('#anniversary').getAttribute('opacity'), '0');
  assert.deepEqual(await memory(), saved);
  await page.close();
  console.log('Forehead, stroke, wing, tail, touch cancellation, drag, local memories and anniversary OK');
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
  await action('menu');
  await pet.click();
  await action('happy');
  await pet.hover();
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
  await page.locator('dialog[data-still] #messenger').waitFor();
  const still = await pose();
  await page.waitForTimeout(250);
  assert.equal(still, await pose());
  await pet.click();
  await page.locator('#wheel:not([inert])').waitFor();
  await pet.click();
  assert.equal(await pose(), still);
  await page.keyboard.press('Escape');
  await feather.waitFor();
  await page.close();
  console.log('Motion, reduced motion, scroll and dismissal OK');
}

async function actions() {
  const page = await browser.newPage({ baseURL, viewport: { width: 390, height: 844 }, hasTouch: true, colorScheme: 'dark' });
  page.setDefaultTimeout(4500);
  page.on('pageerror', err => errors.push(err.message));
  await page.goto('/?weather=snow&period=night&temp=-8');
  await page.locator('#xm > button').tap();
  const pet = page.locator('#messenger');
  const ring = page.locator('#wheel:not([inert])');
  const choice = label => ring.getByRole('button', { name: label, exact: true });
  const action = name => page.locator('dialog[data-action="' + name + '"] #messenger').waitFor();
  await page.locator('dialog:not(.flying) #messenger').waitFor();
  await pet.click({ delay: 550 });
  await choice('Pet').tap();
  await action('pet');
  await page.locator('#open_L[opacity="0"]').waitFor({ state: 'attached' });
  await pet.tap();
  await choice('Feed').tap();
  await action('feed');
  await page.locator('#bite1[r="85"]').waitFor({ state: 'attached' });
  await pet.tap();
  await choice('Sleep').tap();
  await action('yawn');
  assert.equal(await page.locator('#cookie').getAttribute('opacity'), '0');
  assert.equal(await page.locator('#letter').getAttribute('opacity'), '1');
  await action('sleep');
  await pet.click({ button: 'right' });
  await choice('Wake up').tap();
  await action('wake');
  await pet.press('Shift+F10');
  await ring.waitFor();
  await page.mouse.click(10, 300);
  await ring.waitFor({ state: 'hidden' });
  await page.keyboard.press('Escape');
  await page.locator('#xm > button').waitFor();
  await page.close();
  console.log('Wheel gestures, petting, feeding, sleep, wake and click away OK');
}

async function personality() {
  const page = await browser.newPage({ baseURL, viewport: { width: 390, height: 844 }, hasTouch: true });
  page.setDefaultTimeout(4500);
  page.on('pageerror', err => errors.push(err.message));
  const details = page.waitForResponse(r => new URL(r.url()).pathname.startsWith('/xiaoman/life.'));
  await page.goto('/?xiaoman=auto&weather=clear&season=summer&temp=33');
  assert.ok(gzipSync(await (await details).body()).length < 6 * 1024);
  const pet = page.locator('#messenger');
  const dialog = page.locator('#xm dialog');
  const action = name => page.locator('dialog[data-action="' + name + '"] #messenger').waitFor();
  const pick = async name => {
    await pet.press('Shift+F10');
    await page.locator('#wheel:not([inert]) [data-pick=' + name + ']').tap();
  };
  await action('idle');
  // Tap the original point. The second tap can land over a moving sector.
  const r = await pet.boundingBox();
  for (let i = 0; i < 3; i++) {
    await page.touchscreen.tap(r.x + r.width / 2, r.y + r.height / 2);
    await page.waitForTimeout(180);
  }
  await action('play');
  assert.equal(await dialog.getAttribute('data-mood'), 'playful');
  for (let i = 0; i < 3; i++) await pick('Pet');
  await action('shy');
  await page.locator('#flushed[opacity="0.84"]').waitFor({ state: 'attached' });
  await pick('Feed');
  await action('feed');
  assert.equal(await page.locator('#bendR').getAttribute('visibility'), 'hidden');
  const food = () => dialog.getAttribute('data-snack');
  const first = await food();
  assert.ok(['watermelon', 'iceCream', 'lemonade'].includes(first));
  await pick('Feed');
  await action('feed');
  assert.notEqual(await food(), first);
  await page.waitForTimeout(420);
  const start = await pet.boundingBox();
  await page.mouse.move(start.x + start.width / 2, start.y + start.height / 2);
  await page.mouse.down();
  for (const x of [110, 265, 110, 265, 110]) {
    await page.mouse.move(x, 410);
    await page.waitForTimeout(58);
  }
  await page.mouse.up();
  await action('tumble');
  assert.equal(await food(), null);
  assert.equal(await dialog.getAttribute('data-mood'), 'dizzy');
  const landing = await pet.boundingBox();
  await page.locator('#sparkles[opacity="1"]').waitFor({ state: 'attached' });
  assert.deepEqual(await pet.boundingBox(), landing);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await action('idle');
  assert.equal(await page.locator('#sparkles').getAttribute('opacity'), '0');
  await pick('Feed');
  await action('feed');
  assert.ok(await food());
  await page.close();
  console.log('Corner taps, shy pose, seasonal food, dizzy landing and motion preferences OK');
}

async function gestures() {
  const page = await browser.newPage({ baseURL, viewport: { width: 1360, height: 844 } });
  page.setDefaultTimeout(5000);
  page.on('pageerror', err => errors.push(err.message));
  await page.addInitScript(() => { Math.random = () => .5; });
  const stage = page.waitForResponse(r => new URL(r.url()).pathname.startsWith('/xiaoman/stage.'));
  await page.goto('/?xiaoman=auto&weather=clear');
  assert.ok(gzipSync(await (await stage).body()).length < 6 * 1024);
  const pet = page.locator('#messenger');
  const action = name => page.locator('dialog[data-action="' + name + '"] #messenger').waitFor();
  await action('idle');
  const box = await pet.boundingBox();
  const move = (x, y) => page.mouse.move(box.x + (.5 + x) * box.width, box.y + (.5 + y) * box.height);
  await move(0, -.29);
  await action('nuzzle');
  await pet.press('Shift+F10');
  await action('menu');
  await page.keyboard.press('Escape');
  await action('idle');
  await page.waitForTimeout(3600);
  await move(0, 0);
  await action('sneeze');
  await page.waitForTimeout(3600);
  for (let i = 0; i <= 22; i++) {
    const a = Math.PI * i / 11;
    await move(.59 * Math.cos(a), .59 * Math.sin(a));
    await page.waitForTimeout(40);
  }
  await action('circle');
  await page.waitForTimeout(3600);
  for (const x of [-.59, .59, -.59, .59, -.59]) {
    await move(x, 0);
    await page.waitForTimeout(54);
  }
  await action('swat');
  assert.deepEqual(await pet.boundingBox(), box);
  await page.goto('/?xiaoman=auto&weather=snow&temp=-7&idle=snowball');
  await action('idle');
  await page.locator('#snowball[opacity="1"]').waitFor({ state: 'attached', timeout: 9000 });
  await pet.press('Shift+F10');
  await action('menu');
  assert.equal(await page.locator('#snowball').getAttribute('opacity'), '0');
  await page.keyboard.press('Escape');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.locator('dialog[data-still] #messenger').waitFor();
  await move(0, -.29);
  await page.waitForTimeout(1050);
  assert.equal(await page.locator('#xm dialog').getAttribute('data-action'), 'idle');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.locator('dialog:not([data-still]) #messenger').waitFor();
  await page.waitForTimeout(150);
  await move(.04, -.28);
  await action('nuzzle');
  await page.close();
  console.log('Mouse dwell, orbit, swat, stable anchor and weather prop interruption OK');
}

async function calendar() {
  const page = await browser.newPage({ baseURL, viewport: { width: 390, height: 844 }, hasTouch: true });
  page.setDefaultTimeout(5000);
  page.on('pageerror', err => errors.push(err.message));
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
  const holiday = page.waitForResponse(r => new URL(r.url()).pathname.startsWith('/xiaoman/holiday.'));
  await page.goto('/?xiaoman=auto&weather=snow&holiday=christmas');
  assert.ok(gzipSync(await (await holiday).body()).length < 3 * 1024);
  await page.locator('#celebrate[opacity="1"]').waitFor({ state: 'attached' });
  assert.equal(await dialog.getAttribute('data-holiday'), 'christmas');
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
  console.log('Visit memory, reunions, isolated previews, seasonal outfits and blocked storage OK');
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
  const part = name => page.waitForResponse(r => new URL(r.url()).pathname.startsWith('/xiaoman/' + name + '.'));
  const module = part('pet'), rig = part('motion');
  await page.locator('#xm > button').evaluate(el => el.click());
  const baseBytes = gzipSync(await (await module).body()).length;
  assert.ok(baseBytes < 18 * 1024);
  assert.ok(baseBytes + gzipSync(await (await rig).body()).length < 21 * 1024);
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

async function pageReactions() {
  const page = await browser.newPage({ baseURL, viewport: { width: 1360, height: 768 }, colorScheme: 'light' });
  page.setDefaultTimeout(4500);
  page.on('pageerror', err => errors.push(err.message));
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

try {
  for (const [width, sky, period] of [
    [320, 'clear', 'day'], [390, 'snow', 'night'], [768, 'fog', 'day'], [1024, 'rain', 'night'],
    [1160, 'clouds', 'day'], [1280, 'overcast', 'night'], [1360, 'clear', 'day'], [1920, 'snow', 'night']
  ]) await journey(width, sky, period);
  await motion();
  await actions();
  await personality();
  await calendar();
  await gestures();
  await environment();
  await avoidance();
  await sleepCycle();
  await drag(false);
  if (browser.browserType().name() === 'chromium') {
    await drag(true);
    await touchCompanion();
  }
  await pageReactions();
  await recovery();
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
