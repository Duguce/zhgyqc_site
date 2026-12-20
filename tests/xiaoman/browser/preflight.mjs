import assert from 'node:assert/strict';

// Hold each GPU asset independently. Only a real first paint can unlock
// entry, even on a direct desk return with a viewport change in flight.
export async function preflight(browser,baseURL) {
  const page = await browser.newPage({baseURL,viewport:{width:1280,height:800}});
  page.setDefaultTimeout(14000);
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  const glb='**/models/xiaoman/*.glb', camera='**/nest/qy35.*.glb';
  const inspect = () => page.evaluate(()=>{
    const veil=document.querySelector('#arrival');
    return [getComputedStyle(veil).opacity, document.querySelector('main').inert,
      +veil.querySelector('[role=progressbar]').getAttribute('aria-valuenow') < 100];
  });
  const hold = async path => {
    let release;
    const gate=new Promise(resolve=>{release=resolve});
    await page.route(path,async route=>{
      await gate;
      await route.continue().catch(()=>{});
    },{times:1});
    return release;
  };
  const releaseActor=await hold(glb), releaseCamera=await hold(camera);
  try {
    await page.addInitScript(()=>{
      const samples=window.preflight=[];
      function sample() {
        const veil=document.querySelector('#arrival');
        const room=document.querySelector('.room');
        const root=document.querySelector('#resident')?.shadowRoot;
        if(room && (!veil || veil.classList.contains('leaving'))) {
          const model=root?.querySelector('dialog')?.dataset.renderer;
          const lens=!!room.querySelector('.lens.rendered canvas');
          const plate=room.querySelector('.surface');
          samples.push([model,lens,plate.complete && plate.naturalWidth>2000]);
        }
        if (!room?.classList.contains('ready')) requestAnimationFrame(sample);
      }
      requestAnimationFrame(sample);
    });
    const requests = [glb,camera].map(path=>page.waitForRequest(path));
    await page.goto('/nest/?weather=clear&period=day#desk',{waitUntil:'domcontentloaded'});
    await Promise.all(requests);
    await page.waitForFunction(()=>performance.getEntriesByName('nest:decoded').length);
    assert.deepEqual(await inspect(),['1',true,true]);
    releaseActor();
    await page.setViewportSize({width:1140,height:780});
    await page.waitForFunction(()=>+document.querySelector('[role=progressbar]').getAttribute('aria-valuenow')>=87);
    assert.deepEqual(await inspect(),['1',true,true]);
    releaseCamera();
    await page.locator('main[data-stage=desk]:not([inert])').waitFor();
    const frames=await page.evaluate(()=>window.preflight);
    assert.ok(frames.length && frames.every(([m,c,p])=>m==='webgl'&&c&&p),JSON.stringify(frames));
    assert.ok(await page.locator('#resident').evaluate(host=>host.shadowRoot.companionPortrait()?.eyes.length===2));
    // A failed actor must open in a stable 2D pose without disabling the desk.
    await page.route(glb,r=>r.abort(),{times:1});
    await page.goto('/nest/?weather=snow&period=night&temp=-5');
    await page.locator('main[data-stage=room]:not([inert])').waitFor();
    assert.equal(await page.locator('#resident dialog[data-renderer=fallback]').count(),1);
    assert.equal(await page.locator('.companion-model').count(),0);
    assert.deepEqual(errors,[]);
    console.log('Deferred actor, camera, direct desk, resize and 2D recovery OK');
  } finally {
    releaseActor();
    releaseCamera();
    await page.close();
  }
}
