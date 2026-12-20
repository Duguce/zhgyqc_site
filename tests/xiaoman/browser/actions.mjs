import assert from 'node:assert/strict';
import { gzipSync } from 'node:zlib';

export async function motion(openPage) {
  const page = await openPage({ viewport: { width: 1360, height: 768 }, reducedMotion: 'no-preference' });
  page.setDefaultTimeout(4000);
  await page.goto('/?weather=clear');
  const feather = page.locator('#xm > button');
  await feather.click();
  // Check the visible renderer. SVG joints intentionally sleep during WebGL.
  const actor = page.locator('#xm dialog:not([data-arriving])');
  const pose = () => actor.evaluate(el => el.dataset.model === '3d'
    ? el.querySelector('.companion-model').toDataURL()
    : el.querySelector('#faceBase').getAttribute('transform'));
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

export async function actions(openPage) {
  const page = await openPage({ viewport: { width: 390, height: 844 }, hasTouch: true, colorScheme: 'dark' });
  page.setDefaultTimeout(4500);
  await page.goto('/?weather=snow&period=night&temp=-8');
  // Explicitly exercise fallback eyelids and the letter under the wheel.
  await page.locator('#xm > button').evaluate(el=>{delete el.dataset.driver});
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

export async function personality(openPage) {
  const page = await openPage({ viewport: { width: 390, height: 844 }, hasTouch: true });
  page.setDefaultTimeout(4500);
  const details = page.waitForResponse(r => new URL(r.url()).pathname.startsWith('/xiaoman/life.'));
  await page.goto('/?xiaoman=auto&weather=clear&season=summer&temp=33');
  assert.ok(gzipSync(await (await details).body()).length < 14 * 1024);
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
