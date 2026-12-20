import assert from 'node:assert/strict';

export async function desk(browser,baseURL) {
  await checkApproach(browser,baseURL);
  const page = await browser.newPage({baseURL,viewport:{width:1280,height:800},reducedMotion:'reduce'});
  page.setDefaultTimeout(6000);
  const errors = [], resources = [];
  page.on('pageerror',err=>errors.push(err.message));
  page.on('request',req=>{
    if (/\/nest\/(table|surface)\./.test(req.url())) resources.push(req.url());
  });
  const el = selector => page.locator(selector);
  const escape = () => page.keyboard.press('Escape');
  const seated = () => el('.seated #desk:not([inert]) .table').waitFor();
  const returned = () => el('main[data-stage=room] .floor #resident:not(.at-desk)').waitFor({state:'attached'});
  try {
    await page.goto('/nest/?weather=clear&period=day');
    await el('.room.ready').waitFor();
    assert.equal(resources.length,3,'Desk code, stylesheet and plate are ready on arrival');
    assert.ok(await el('.surface').first().evaluate(img=>img.complete && img.naturalWidth>2000));
    await el('.desk-camera').hover();
    await el('.lens.catchlight').waitFor({state:'attached'});
    await el('.lens.catchlight').waitFor({state:'detached'});

    // The old floor folio and the separate bottom lip are gone. Check that
    // each control actually receives a pointer at the new camera position.
    for (const [width,height] of [[375,900],[390,844],[320,568],[820,1024],[1366,1024],[844,390],[1280,800]]) {
      await page.setViewportSize({width,height});
      const blocked = await page.evaluate(() =>
        ['#sit','.lamp','.book','.folder','.desk-camera','.letter','.bell','.basket','.print.first','.print.second'].filter(selector => {
          const node = document.querySelector(selector);
          const r = node.getBoundingClientRect();
          return !node.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
        }));
      assert.deepEqual(blocked,[], 'Room controls at '+width);
    }
    assert.equal(await el('.desk-camera').getAttribute('href'), await el('.print.first').evaluate(a=>a.href));
    await el('#sit').click();
    await seated();
    assert.equal(resources.filter(url=>url.endsWith('.webp')).length,1);
    assert.equal(await el('.floor #resident.at-desk').count(),1);
    const checkLight = async () => {
      const offsets = await page.evaluate(() => {
        const box = selector => document.querySelector(selector).getBoundingClientRect();
        const lamp = box('.brass'), glow = box('.lamplight');
        return [
          Math.abs(lamp.x+.63*lamp.width-glow.x-.5*glow.width),
          Math.abs(lamp.y+.10*lamp.height-glow.y-.1*glow.height)
        ];
      });
      assert.ok(offsets.every(px=>px<6),'Lamp and glow aligned '+offsets);
    };
    await checkLight();
    assert.equal(await el('#resident .paws').isVisible(),true);
    assert.equal(await el('#resident .paws .left').evaluate(e=>getComputedStyle(e).opacity),'1');
    assert.equal(await el('.stand').getAttribute('aria-label'),'Back to room');
    const lamp = el('#desk .task-light');
    const initial = await lamp.getAttribute('aria-pressed');
    await lamp.click();
    const lit = await lamp.getAttribute('aria-pressed');
    assert.notEqual(lit,initial);
    assert.equal(lit,await el('.room .lamp').getAttribute('aria-pressed'));
    await el('#desk .binder').click();
    await el('#papers[open] article button').first().click();
    await escape();
    await el('#desk .binder.saved').waitFor();

    await page.setViewportSize({width:390,height:844});
    await el('.surface[src*="surface."]').first().waitFor();
    await checkLight();
    const table = await el('.table').boundingBox();
    assert.ok(table.width/table.height>2.6,'Avoid stretching portrait pages');
    const legs = await el('.legs').boundingBox();
    assert.ok(legs.y+.83*legs.height>844*.91,'Rear legs reach the floor');
    assert.equal(resources.filter(url=>url.endsWith('.webp')).length,1,'Rotation must reuse the surface');
    for (const [object,source] of [['.camera','.print.first'],['.mail','.letter']]) {
      const link = el('#desk '+object);
      await link.click({trial:true});
      assert.equal(await link.evaluate(a=>a.href),await el('.room '+source).evaluate(a=>a.href));
    }
    await el('#desk .tea').click();
    await el('.cup.catchlight').waitFor({state:'attached'});
    await el('.cup.catchlight').waitFor({state:'detached'});
    await el('#desk .journal').click();
    await el('#journal[open] li a').first().waitFor();
    await escape();
    await seated();
    await escape();
    await returned();
    assert.equal(new URL(page.url()).hash,'');
    assert.equal(await el('.room .lamp').getAttribute('aria-pressed'),lit);
    assert.ok(await el('.room .folder.filled').count());

    await page.goForward();
    await seated();
    await page.goBack();
    await returned();
    await page.goto('/nest/?weather=snow&period=night#desk');
    await seated();
    assert.equal(await el('.floor #resident.resting').count(),1,'Snowy night preserves sleep');
    assert.equal(await el('#resident.at-desk').count(),0);
    await el('.stand').click();
    await returned();
    assert.equal(new URL(page.url()).hash,'');
    await page.setViewportSize({width:1280,height:800});
    await checkTravel(page);
    assert.deepEqual(errors,[]);
  } finally {
    await page.close();
  }
}

// Use the normal frame clock. Reverse at three points on the camera curve
// and check that the room restores the exact controls and original surface.
async function checkTravel(page) {
  const room = page.locator('.room');
  const sit = page.locator('#sit');
  const surface = page.locator('.surface').first();
  const back = () => page.locator('.room:not([data-moving]) .remote:not([inert]) #sit').waitFor();
  await page.goto('/nest/?weather=clear&period=day');
  await page.locator('.room.ready').waitFor();
  await page.locator('.basket').click();
  await sit.click();
  await page.locator('.seated #desk').waitFor();
  assert.equal(await page.locator('.floor #resident.resting').count(),1);
  await page.keyboard.press('Escape');
  await back();
  await page.locator('#messenger').click();
  await page.mouse.move(640,400);
  await page.emulateMedia({reducedMotion:'no-preference'});
  const initial = await surface.boundingBox();
  for (const at of [.2,.5,.85]) {
    await sit.press('Enter');
    await page.waitForFunction(t => Number(document.querySelector('.room').style.getPropertyValue('--push')) >= t,at);
    const before = await surface.boundingBox();
    assert.ok(before.width > initial.width);
    assert.equal(await page.locator('#resident').count(),1);
    assert.equal(await page.locator('.floor.crossing').count(),1);
    await page.keyboard.press('Escape');
    await back();
    const restored = await surface.boundingBox();
    for (const key of ['x','y','width','height']) assert.ok(Math.abs(initial[key]-restored[key])<2,key);
    assert.equal(await room.locator('.floor #resident:not(.at-desk)').count(),1);
    assert.equal(await room.locator('#resident').count(),1);
    assert.equal(await page.evaluate(()=>document.activeElement.id),'sit');
    assert.equal(new URL(page.url()).hash,'');
  }
}

// Hold the module in flight. Both other requests must already be running
// and neither speculation nor a cancelled entry may replace the wide plate.
async function checkApproach(browser,baseURL) {
  const page = await browser.newPage({baseURL,reducedMotion:'reduce'});
  page.setDefaultTimeout(6500);
  const requests = [];
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  try {
    await page.route(/\/nest\/(table|surface)\./, async route => {
      const url = route.request().url();
      requests.push(url);
      if (url.endsWith('.js')) await gate;
      await route.continue();
    });
    await page.addInitScript(() => {
      Object.defineProperty(navigator,'connection',{value:{saveData:true}});
    });
    await page.goto('/nest/?weather=clear&period=day');
    await page.locator('.room.ready').waitFor();
    const sit = page.locator('#sit');
    await sit.hover();
    await page.waitForTimeout(430);
    assert.equal(requests.length,0);
    await page.mouse.move(5,5);
    await page.evaluate(()=>{ navigator.connection.saveData = false; });
    const started = ['js','css','webp'].map(ext=>page.waitForRequest(req=>
      /\/nest\/(table|surface)\./.test(req.url()) && req.url().endsWith('.'+ext)));
    await sit.hover();
    await Promise.all(started);
    assert.equal(await sit.getAttribute('aria-busy'),null);
    await sit.click();
    await page.keyboard.press('Escape');
    assert.equal(await sit.getAttribute('aria-busy'),null);
    assert.equal(await page.locator('.seated,.surface[src*="surface."]').count(),0);
    release();
    await sit.click();
    await page.locator('.seated #desk').waitFor();
    assert.equal(requests.length,3);
    assert.ok(await page.locator('.surface').first().evaluate(img=>img.naturalWidth>2000));
    assert.ok(await page.locator('canvas.page-turn').evaluate(el=>el.hidden),
      'No moving leaf when motion is reduced');
    const [base,lift,rest] = await page.locator('#resident').evaluate(pet => {
      const bottom = selector => pet.shadowRoot.querySelector('.paws .left '+selector).getBoundingClientRect().bottom;
      function position(lift,rest) {
        pet.style.setProperty('--grip-left',lift);
        pet.style.setProperty('--grip-rest',rest);
        return {paw:bottom('use'),shadow:bottom('ellipse')};
      }
      return [position(0,0),position(1,0),position(0,1)];
    });
    assert.ok(lift.paw < base.paw-1 && lift.shadow === base.shadow,'The shadow stays on the rail');
    assert.ok(Math.abs(rest.paw-base.paw)<1,'Resting paws stay planted');
  } finally {
    release();
    await page.close();
  }
}
