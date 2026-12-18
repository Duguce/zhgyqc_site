import assert from 'node:assert/strict';

export async function rangefinder(browser,baseURL) {
  const page = await browser.newPage({baseURL,viewport:{width:1200,height:760}});
  const errors = [], loads = [];
  page.setDefaultTimeout(12000);
  page.on('pageerror',e=>errors.push(e.message));
  page.on('request',r=>{ if (/\/nest\/(inspect|three|qy35)\./.test(r.url())) loads.push(r.url()); });
  const el = s=>page.locator(s);
  const open = async () => {
    await el('.camera').click();
    await page.waitForFunction(()=>{
      const dialog = document.querySelector('#inspect');
      return dialog.open && dialog.style.getPropertyValue('--lift') === '1';
    });
  };
  try {
    await page.goto('/nest/?weather=clear&period=day');
    await el('main[data-controls=ready]:not([inert]) .room.ready').waitFor();
    const supported = await page.evaluate(()=>!!document.createElement('canvas').getContext('webgl2'));
    assert.deepEqual(loads,[],'No inspection downloads on arrival');
    await page.evaluate(()=>{
      const get = HTMLCanvasElement.prototype.getContext;
      document.querySelector('#inspect canvas').getContext = function(type,...args) {
        if (type === 'webgl2') window.probed = true;
        return get.call(this,type,...args);
      };
    });
    await el('#sit').click();
    await el('.seated #desk:not([inert]) .camera').waitFor();
    await page.waitForFunction(()=>window.probed);
    if (supported) {
      await el('.lens.rendered canvas').waitFor();
      const lens = () => el('.lens canvas').evaluate(c=>c.toDataURL());
      const original = await lens();
      await el('.task-light').click();
      await page.waitForFunction(before=>document.querySelector('.lens canvas').toDataURL() !== before,original);
      assert.equal(loads.length,3);
      assert.equal(await el('.view-photo').evaluate(a=>a.href),await el('.desk-camera').evaluate(a=>a.href));
      await open();
      assert.ok(await el('.lens').isHidden());
      const display = el('#inspect canvas');
      const front = await display.screenshot();
      await page.mouse.move(480,350);
      await page.mouse.down();
      await page.mouse.move(870,380,{steps:8});
      await page.mouse.up();
      const back = await display.screenshot();
      assert.ok(!front.equals(back),'Drag rotates the camera');
      await page.mouse.wheel(0,150);
      assert.ok(!back.equals(await display.screenshot()),'Wheel zooms the object');
      await page.keyboard.press('Home');
      await page.keyboard.press('Escape');
      await el('#inspect').waitFor({state:'hidden'});
      await el('.lens.rendered canvas').waitFor();
      assert.equal(new URL(page.url()).hash,'#desk');
      const rear = async () => {
        await open();
        await el('#inspect .playback').click();
        await el('#inspect .playback[data-ready]').waitFor();
      };
      // Neither turning the model nor cancelling its return projects a photo.
      await rear();
      assert.equal(await el('#projector iframe').count(),0);
      const number = n=>page.waitForFunction(n=>parseInt(document.querySelector('#inspect output').value,10)===n,n);
      await number(1);
      await page.keyboard.press('PageDown');
      await number(2);
      const chosen = await el('.view-photo').evaluate(a=>a.href);
      assert.notEqual(chosen,await el('.camera').evaluate(a=>a.href));
      await el('#inspect .playback').click();
      await page.keyboard.press('Escape');
      await el('#inspect').waitFor({state:'hidden'});
      assert.equal(await el('#projector[open]').count(),0);
      assert.equal(await page.evaluate(()=>localStorage.getItem('xiaoman.nest.v1.photos')),null);
      await page.setViewportSize({width:390,height:844});
      await page.emulateMedia({reducedMotion:'reduce'});
      await rear();
      await number(1);
      // Rotate the rear wheel one notch. Dragging here must leave the
      // camera facing the viewer. Tapping the left rim reverses the step.
      const box = await display.boundingBox();
      const mm = box.width*.94/144;
      const x = box.x+box.width/2+40*mm, y = box.y+box.height/2+8*mm;
      await page.mouse.move(x,y-8*mm);
      await page.mouse.down();
      await page.mouse.move(x+7*mm,y-4*mm,{steps:5});
      await page.mouse.up();
      await number(2);
      await page.mouse.click(x-6*mm,y);
      await number(1);
      await el('.roll button').last().click();
      await number(2);
      const photo = await el('.view-photo').evaluate(a=>a.href);
      assert.equal(photo,chosen);
      // A drag starting on the LCD must not be treated as a tap.
      await page.mouse.move(170,425);
      await page.mouse.down();
      await page.mouse.move(180,426,{steps:3});
      await page.mouse.up();
      await page.mouse.click(170,425);
      const projected = el('#projector[data-phase=open] iframe:not([inert])');
      await projected.waitFor();
      assert.equal(await projected.evaluate(frame=>frame.contentDocument.URL),photo);
      assert.equal(await el('#inspect[open]').count(),0);
      await el('#projector .close').click();
      await el('#projector').waitFor({state:'hidden'});
      assert.ok(await el('.camera').evaluate(link=>link===document.activeElement));
      assert.equal(new URL(page.url()).hash,'#desk');
      await page.waitForFunction(href=>document.querySelector('.camera').href===href,chosen);
      await open();
      await page.mouse.click(195,410);
      assert.ok(await el('#inspect').isVisible(),'A tap on the model keeps it in hand');
      await page.mouse.click(25,245); // transparent corner inside the canvas
      await el('#inspect').waitFor({state:'hidden'});
      await open();
      assert.equal(loads.length,3,'Reopening reuses the rig');
      await display.evaluate(c=>c.dispatchEvent(new Event('webglcontextlost')));
      await el('#inspect').waitFor({state:'hidden'});
    }
    await el('.lens img').waitFor();
    assert.equal(await el('.camera').getAttribute('aria-haspopup'),null);
    assert.equal(await el('.camera').evaluate(a=>a.href),await el('.desk-camera').evaluate(a=>a.href));
    await page.addInitScript(()=>{
      const get = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function(type,...args) {
        if (type === 'webgl2' && this.closest('#inspect')) {
          window.probed = true;
          return null;
        }
        return get.call(this,type,...args);
      };
    });
    loads.length = 0;
    await page.reload();
    await el('.seated #desk:not([inert]) .camera').waitFor();
    await page.waitForFunction(()=>window.probed);
    assert.equal(loads.length,1,'Unavailable GPU skips engine and model');
    await el('.camera').click();
    await page.waitForURL('**/photos/**');
    assert.deepEqual(errors,[]);
    console.log('Rangefinder',supported ? 'rotation, zoom, recovery and fallback' : 'non-WebGL fallback','OK');
  } finally {
    await page.close();
  }
}
