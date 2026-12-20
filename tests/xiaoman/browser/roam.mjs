import assert from 'node:assert/strict';

// Step the existing visible-time clock, including slow frames. Keep network
// and CSS loading on real time so the optional import can finish normally.
// Explicitly use the vector actor for the simulated clock. SwiftShader
// otherwise queues thousands of GPU draws in a single browser task.
// Preflight and the Cascade suite exercise the real WebGL actor separately.
export async function roaming(browser,baseURL) {
  const page = await browser.newPage({baseURL,viewport:{width:1280,height:800},reducedMotion:'no-preference'});
  page.setDefaultTimeout(7000);
  const errors = [];
  page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(()=>{
    const raf = requestAnimationFrame.bind(window), frames = new Map();
    let now, id = -1;
    const cancel = cancelAnimationFrame.bind(window);
    window.cancelAnimationFrame = key=>key<0 ? frames.delete(key) : cancel(key);
    window.requestAnimationFrame = fn=>{
      if (!document.querySelector('.room.ready')) return raf(fn);
      frames.set(--id,fn);
      return id;
    };
    window.advance = n=>{
      now ??= performance.now();
      while (n-->0) {
        now+=50;
        for (const [key,fn] of [...frames]) {
          frames.delete(key);
          fn(now);
        }
      }
    };
  });
  const advance = n=>page.evaluate(n=>window.advance(n),n);
  const press = selector=>page.locator(selector).evaluate(el=>el.click());
  const actor = page.locator('#resident');
  const spot = ()=>actor.getAttribute('data-spot');
  const action = ()=>actor.locator('dialog').getAttribute('data-action');
  const pane = page.locator('.vista canvas');
  try {
    await page.goto('/nest/?xiaoman=2d&weather=rain&period=day&to=clear');
    await page.locator('.room.ready #resident[data-spot=rug]').waitFor({state:'attached'});
    await advance(150);
    assert.equal(await spot(),'window');
    await advance(70);
    assert.equal(await page.getAttribute('html','data-sky'),'clear');
    assert.ok(await pane.isVisible(),'Water should linger on the pane');
    await press('.bell');
    await advance(45);
    assert.equal(await spot(),'rug');
    assert.equal(await action(),'spread');
    await advance(200);
    assert.ok(await pane.isHidden());
    await press('.basket');
    await advance(9);
    await press('.bell');
    await advance(45);
    assert.equal(await spot(),'rug');
    assert.equal(await action(),'spread');
    await press('.basket');
    await advance(10);
    await page.setViewportSize({width:390,height:790});
    // Let the resize observer reproject the longer walk before stepping
    // the simulated clock across the gate and final leap.
    await page.evaluate(() => new Promise(resolve => {
      const observer = new ResizeObserver(() => {
        observer.disconnect();
        resolve();
      });
      observer.observe(document.querySelector('.room'));
    }));
    await advance(65);
    assert.equal(await spot(),'bed');
    assert.equal(await action(),'sleep');
    const pos = await page.locator('#messenger').boundingBox();
    assert.ok(pos.x+pos.width*.5<390 && pos.y>0 && pos.y+pos.height<790);
    await press('.bell');
    await advance(90);
    assert.equal(await spot(),'rug');
    await press('.basket');
    await advance(6);
    await page.emulateMedia({reducedMotion:'reduce'});
    await page.locator('#resident.resting').waitFor({state:'attached'});
    assert.equal(await spot(),'bed');
    assert.equal(await actor.getAttribute('data-walk'),null);
    await press('#messenger');
    assert.equal(await spot(),'rug');
    await page.emulateMedia({reducedMotion:'no-preference'});
    await page.goto('/nest/?xiaoman=2d&weather=clear&period=dusk&to=night&temp=24');
    await page.locator('.room.ready #resident[data-spot=rug]').waitFor({state:'attached'});
    await advance(150);
    assert.equal(await spot(),'sun');
    const x = await actor.evaluate(el=>el.style.left);
    await advance(60);
    assert.equal(await page.getAttribute('html','data-period'),'night');
    assert.equal(await actor.evaluate(el=>el.style.left),x,'No skating at sunset');
    await page.goto('/nest/?xiaoman=2d&weather=snow&temp=-9&period=night&to=clear&endTemp=10');
    await page.locator('.room.ready #resident[data-spot=bed]').waitFor({state:'attached'});
    assert.equal(await action(),'sleep');
    await press('.bell');
    await advance(330);
    const snow = ()=>page.evaluate(()=>Number(document.querySelector('.room').style.getPropertyValue('--snow')));
    const first = await snow();
    assert.ok(first>0 && first<.8);
    await advance(1000);
    assert.ok(await snow()<first);
    assert.equal(await spot(),'bed');
    assert.equal(await action(),'sleep');
    assert.deepEqual(errors,[]);
    console.log('Nest weather, walking, call, basket, reduced motion and autonomous bedtime OK');
  } finally { await page.close(); }
}
