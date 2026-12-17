import assert from 'node:assert/strict';
import { gzipSync } from 'node:zlib';

export async function drag(openPage, touch) {
  const width = touch ? 390 : 1360;
  const page = await openPage({
    viewport: { width, height: 844 }, hasTouch: touch, reducedMotion: 'reduce'
  });
  page.setDefaultTimeout(4000);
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
  const saved = await pet.boundingBox();
  // Firefox can round each fractional CSS coordinate independently.
  assert.ok(Math.abs(saved.x - end.x - 12) < .001, 'Expected a 12px keyboard step');
  await page.setViewportSize({ width: touch ? 1360 : 390, height: 844 });
  await page.waitForTimeout(100);
  assert.ok((await pet.boundingBox()).x > (touch ? 1195 : 225));
  await page.setViewportSize({ width, height: 844 });
  await page.waitForTimeout(100);
  assert.deepEqual(await pet.boundingBox(), saved);
  await page.keyboard.press('Escape');
  await page.locator('#xm > button').evaluate(el => el.click());
  assert.deepEqual(await pet.boundingBox(), saved);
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

export async function touchCompanion(openPage) {
  const page = await openPage({ viewport: { width: 390, height: 844 }, hasTouch: true });
  page.setDefaultTimeout(5000);
  await page.clock.setFixedTime(new Date('2026-11-02T11:00:00Z'));
  const character = page.waitForResponse(r => new URL(r.url()).pathname.startsWith('/xiaoman/life.'));
  await page.goto('/?weather=snow&period=night');
  await page.locator('#xm > button').tap();
  assert.ok(gzipSync(await (await character).body()).length < 14 * 1024);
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

export async function gestures(openPage) {
  const page = await openPage({ viewport: { width: 1360, height: 844 } });
  page.setDefaultTimeout(5000);
  await page.addInitScript(() => { Math.random = () => .5; });
  const hover = page.waitForResponse(r => new URL(r.url()).pathname.startsWith('/xiaoman/hover.'));
  await page.goto('/?xiaoman=auto&weather=clear');
  const pet = page.locator('#messenger');
  const action = name => page.locator('dialog[data-action="' + name + '"] #messenger').waitFor();
  await action('idle');
  const box = await pet.boundingBox();
  const move = (x, y) => page.mouse.move(box.x + (.5 + x) * box.width, box.y + (.5 + y) * box.height);
  await move(0, -.29);
  assert.ok(gzipSync(await (await hover).body()).length < 2560);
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
