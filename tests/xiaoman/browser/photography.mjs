import assert from 'node:assert/strict';

export async function photography(browser,baseURL) {
  const page=await browser.newPage({baseURL,viewport:{width:1280,height:820}});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.setDefaultTimeout(12000);
  const press=k=>page.keyboard.press(k);
  const wait=attrs=>page.locator('#inspect[open]'+attrs).waitFor();
  const pose=name=>page.waitForFunction(n=>document.querySelector('#resident').dataset.sitting===n,name);
  try {
    // This case verifies the vector wrist transform. The 3D shutter and
    // wrist are exercised by model.mjs and the headless skeleton check.
    await page.goto('/nest/?xiaoman=2d&weather=snow&period=day#desk');
    if (!await page.evaluate(()=>!!document.createElement('canvas').getContext('webgl2'))) return;
    await page.locator('.lens.rendered').waitFor();
    await page.locator('.camera').click();
    await page.waitForFunction(()=>document.querySelector('#inspect').style.getPropertyValue('--lift')==='1');
    await wait('[data-mode=live]');
    const rear=await page.locator('#inspect > canvas').boundingBox();
    const mm=rear.width*.94/144;
    const x=rear.x+rear.width/2,y=rear.y+rear.height/2;
    // Pull the shutter-speed dial just over halfway, then let it seat at 1 s.
    await page.mouse.move(x+14*mm,y-40*mm);
    await page.mouse.down();
    await page.mouse.move(x+14*mm+8.5,y-40*mm);
    await page.mouse.up();
    await press('v');
    await wait('[data-finder=open]');
    await pose('portrait');
    await page.evaluate(()=>{
      const pet=document.querySelector('#resident'), panel=document.querySelector('#inspect');
      window.beats=[];
      const sample=()=>window.beats.push([performance.now(),pet.dataset.sitting,panel.dataset.review]);
      new MutationObserver(sample).observe(pet,{attributeFilter:['data-sitting']});
      new MutationObserver(sample).observe(panel,{attributeFilter:['data-review']});
    });
    await page.keyboard.down('f');
    await wait('[data-focus=locked]');
    await press('Space');
    await page.keyboard.up('f');
    await wait('[data-review=exposing]');
    await press('Space');
    // Saving PNGs may finish after review. Observe the actual pose clock
    // instead of polling for a short-lived storage status.
    await page.waitForFunction(()=>window.beats.some(([,name])=>name==='surprise'));
    const beats=await page.evaluate(()=>window.beats);
    const start=beats.find(b=>b[2]==='exposing');
    const live=beats.find(b=>!b[2] && b[0]>start[0]);
    const writing=beats.find(b=>b[2]==='writing');
    assert.ok(writing && writing[0]-start[0]>900);
    assert.ok(live && live[0]>writing[0]);
    assert.ok(beats.every(([,name,review])=>!review || name==='portrait'));
    assert.ok(beats.find(b=>b[1]==='surprise')[0]-live[0]>50);
    await press('Space');
    await pose('paw');
    const wrist=page.locator('#resident .wave');
    await page.waitForFunction(()=>document.querySelector('#resident').shadowRoot.querySelector('.wave').hasAttribute('transform'));
    await page.keyboard.down('f');
    await wait('[data-focus=locked]');
    const held=await wrist.getAttribute('transform');
    await page.waitForTimeout(320);
    assert.equal(await wrist.getAttribute('transform'),held);
    await page.keyboard.up('f');
    await press('Escape');
    await wait(':not([data-finder])');
    await press('a');
    await wait('[data-roll=nest][data-mode=single]');
    await page.waitForFunction(()=>!document.querySelector('#resident').hasAttribute('data-sitting'));
    await page.waitForFunction(()=>!document.querySelector('#resident').shadowRoot.querySelector('.wave').hasAttribute('transform'));
    await press('Backspace');
    await wait('[data-mode=live]');
    await page.mouse.click(x-30*mm,y+6*mm);
    await wait('[data-focus=locked]');
    await page.waitForTimeout(380);
    assert.equal(await page.locator('#resident').getAttribute('data-sitting'),null);
    await page.emulateMedia({reducedMotion:'reduce'});
    await press('Enter');
    await page.waitForTimeout(380);
    assert.equal(await page.locator('#resident').getAttribute('data-sitting'),null);
    assert.deepEqual(errors,[]);
  } finally { await page.close(); }
}
