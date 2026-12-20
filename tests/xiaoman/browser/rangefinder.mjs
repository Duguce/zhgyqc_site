import assert from 'node:assert/strict';

// Exercise the same WebGL stage as the full-motion suite, even on software
// renderers. Wait for the live sensor and the completion of the pickup.
export async function rangefinder(page) {
  const panel=page.locator('#inspect');
  const start=Date.now();
  const report=step=>console.log('Camera +'+((Date.now()-start)/1000).toFixed(1)+'s',step);
  await page.keyboard.press('ArrowUp');
  await page.waitForFunction(()=>document.querySelector('main').dataset.stage==='desk' && !retreat.tour.moving);
  await page.keyboard.press('h');
  await page.getByRole('button',{name:'Inspect camera'}).press('Enter');
  await page.locator('main[data-stage=shooting]').waitFor();
  await page.waitForFunction(()=>{
    const d=document.querySelector('#inspect');
    return d.open && d.style.getPropertyValue('--lift')==='1';
  });
  report('pickup complete');
  // SwiftShader reads four full-size layers and a portrait before the first
  // live frame. Give just this cold operation a separate, bounded budget.
  await page.locator('#inspect[open][data-mode=live][data-roll=live]').waitFor({
    state:'attached',timeout:process.env.CI ? 180000 : 60000
  });
  report('live sensor ready');
  await page.keyboard.press('v');
  await page.locator('#inspect[data-finder=open]').waitFor();
  await page.keyboard.press('Escape');
  await page.locator('#inspect:not([data-finder])').waitFor();
  // Hold focus and use the second detent. A synthetic Space tap can turn
  // into a long press when the software renderer blocks input dispatch.
  await page.keyboard.down('f');
  try {
    await page.locator('#inspect[data-focus=locked]').waitFor();
    await page.keyboard.press('Space');
  } finally {
    await page.keyboard.up('f');
  }
  // The visual review expires after 850 ms. Persistence may finish later
  // on software WebGL, so observe the completed write instead.
  await page.waitForFunction(()=>document.querySelector('#inspect output').value==='Photo saved');
  report('photo saved');
  await page.keyboard.press('a');
  await page.locator('#inspect[data-roll=nest][data-mode=single]').waitFor();
  assert.ok(await panel.getAttribute('data-photo'));
  await page.keyboard.press('Escape');
  await page.locator('#inspect[data-mode=live]').waitFor();
  await page.keyboard.press('Escape');
  await panel.waitFor({state:'hidden'});
  await page.locator('main[data-stage=desk]').waitFor();
}
