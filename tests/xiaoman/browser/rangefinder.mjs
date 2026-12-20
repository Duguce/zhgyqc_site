import assert from 'node:assert/strict';

// Exercise the same WebGL stage as the full-motion suite, even on software
// renderers. Wait for the live sensor and the completion of the pickup.
export async function rangefinder(page) {
  const panel=page.locator('#inspect');
  await page.keyboard.press('ArrowUp');
  await page.locator('main[data-stage=desk]').waitFor();
  await page.keyboard.press('h');
  await page.getByRole('button',{name:'Inspect camera'}).click();
  await page.waitForFunction(()=>{
    const d=document.querySelector('#inspect');
    return d.open && d.dataset.mode==='live' && d.style.getPropertyValue('--lift')==='1';
  });
  assert.equal(await page.locator('main').getAttribute('data-stage'),'shooting');
  await page.keyboard.press('v');
  await page.locator('#inspect[data-finder=open]').waitFor();
  await page.keyboard.press('Escape');
  await page.locator('#inspect:not([data-finder])').waitFor();
  await page.keyboard.press('Space');
  // The visual review expires after 850 ms. Persistence may finish later
  // on software WebGL, so observe the completed write instead.
  await page.waitForFunction(()=>document.querySelector('#inspect output').value==='Photo saved');
  await page.keyboard.press('a');
  await page.locator('#inspect[data-roll=nest][data-mode=single]').waitFor();
  assert.ok(await panel.getAttribute('data-photo'));
  await page.keyboard.press('Escape');
  await page.locator('#inspect[data-mode=live]').waitFor();
  await page.keyboard.press('Escape');
  await panel.waitFor({state:'hidden'});
  await page.locator('main[data-stage=desk]').waitFor();
}
