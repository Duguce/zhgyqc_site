import assert from 'node:assert/strict';

// Isolate deliberately failed requests from the Studio console checks.
export async function arrival(browser, baseURL) {
  const page = await browser.newPage({
    baseURL, viewport:{width:390,height:844}, reducedMotion:'reduce'
  });
  page.setDefaultTimeout(8000);
  const gate = () => {
    let release;
    const wait = new Promise(resolve => { release = resolve; });
    return {wait, release};
  };
  const loft = gate(), study = gate(), api = gate();
  const images = [];
  const visit = () => page.goto('/nest/?weather=snow&period=night&temp=-9&season=winter',
    {waitUntil:'domcontentloaded'});
  const ready = () => page.locator('.room.ready').waitFor();
  const bar = page.getByRole('progressbar');
  try {
    page.on('request', request => {
      if (request.resourceType() === 'image') images.push(new URL(request.url()).pathname);
    });
    await page.route('**/nest/loft.*.webp', async route => {
      await loft.wait;
      await route.continue();
    });
    await page.route('**/nest/study.*.webp', async route => {
      await study.wait;
      await route.continue();
    });
    await visit();
    await page.locator('.print.second.mounted').waitFor({state:'attached'});
    await bar.waitFor();
    const value = Number(await bar.getAttribute('aria-valuenow'));
    assert.ok(value > 0 && value < 100);
    assert.equal(await page.locator('main[inert][aria-busy=true]').count(),1);
    assert.equal(await page.locator('.room.ready').count(),0);
    assert.equal(await page.locator('#arrival').evaluate(el => getComputedStyle(el).opacity),'1');
    assert.ok(images.some(path => path.includes('/loft.')));
    assert.ok(!images.some(path => /\/(study|square)\./.test(path)),images.join(', '));

    // Changing orientation while decoding must wait for the new plate.
    const wide = page.waitForRequest('**/nest/study.*.webp');
    await page.setViewportSize({width:1024,height:640});
    await wide;
    loft.release();
    await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
    assert.ok(await bar.isVisible());
    study.release();
    await ready();
    assert.equal(await page.locator('#arrival,main[inert]').count(),0);
    const timing = await page.evaluate(() => {
      const mark = name => performance.getEntriesByName('nest:'+name)[0].startTime;
      return {prepared:mark('prepared'),ready:mark('ready')};
    });
    assert.ok(timing.prepared > 0 && timing.ready >= timing.prepared);
    // Reduced motion must not pay for an artificial reveal delay.
    assert.ok(timing.ready - timing.prepared < 300, JSON.stringify(timing));
    assert.ok(await page.locator('.study,.snowcap,.hills,.print img').evaluateAll(images =>
      images.every(img => img.complete && img.naturalWidth > 0)));
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth),1024);

    await page.route('**/nest/ridge.*.webp', route => route.abort(),{times:1});
    await visit();
    await page.locator('.arr-actions a').waitFor();
    assert.equal(await page.locator('#arrival button').count(),0);
    assert.ok(await bar.isVisible());
    assert.equal(await page.locator('.room.ready').count(),0);
    await page.reload();
    await ready();

    // Weather can arrive later. The room must open with its local sky.
    await page.route('**/api/weather*', async route => {
      await api.wait;
      await route.fulfill({headers:{'Access-Control-Allow-Origin':'*'},
        json:{sky:'rain',day:true,wind:0,clouds:1,intensity:.6,temperature:8}});
    });
    const requested = page.waitForRequest('**/api/weather*');
    await page.goto('/nest/',{waitUntil:'domcontentloaded'});
    await requested;
    await ready();
    api.release();
    await page.waitForFunction(() => document.documentElement.dataset.sky === 'rain');
  } finally {
    loft.release();
    study.release();
    api.release();
    await page.close();
  }

  // WebKit can reuse a preloaded module across navigations without
  // issuing an interceptable request. Test a failed bundle on a cold visit.
  const cold = await browser.newPage({baseURL});
  cold.setDefaultTimeout(8000);
  try {
    await cold.route('**/nest/room.*.js', route => route.abort());
    await cold.goto('/nest/?weather=clear',{waitUntil:'domcontentloaded'});
    await cold.locator('.arr-actions a').waitFor();
    assert.equal(await cold.locator('#arrival button').count(),0);
    assert.equal(await cold.locator('.arr-actions a').getAttribute('href'),'/');
    await cold.unroute('**/nest/room.*.js');
    // Exercise the default renderer on a real browser clock, independently
    // of the deterministic walking and page-turn suites. Allow the actual
    // model preparation and first-frame watchdogs to finish on software GL.
    const model=cold.waitForResponse('**/models/xiaoman/*.glb',{timeout:15000});
    await cold.reload();
    assert.ok((await model).ok(),'The resident model must be served');
    await cold.locator('main:not([inert]) .room.ready').waitFor({timeout:45000});
    const actor=cold.locator('#resident dialog');
    const renderer=await actor.getAttribute('data-renderer');
    assert.ok(['webgl','fallback'].includes(renderer),'Unsettled resident: '+renderer);
    assert.equal(await actor.locator('.companion-model').count(),renderer==='webgl'?1:0);
    assert.ok(await actor.locator('#messenger').isVisible());
    console.log('Classic Nest cold start:',renderer);
  } finally {
    await cold.close();
  }
  console.log('Nest arrival, crop changes, manual reload, late weather and exit OK');
}
